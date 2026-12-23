import { describe, expect, it } from 'vitest';
import type { AjusteDaFatura } from '../dominio/limiteDaFatura';
import type { Lancamento } from '../dominio/lancamento';
import { aceitarAjuste, diferencaDoBanco, semAjustesDaFatura, ultimaConferencia } from './conferencia';
import { calcular, faturaNoCapi, informarFatura, type EntradaDoMotor } from './index';
import { ana, comCartao, entrada } from './teste/pessoas';

let n = 0;
const gasto = (data: string, valor: number, extra: Partial<Lancamento> = {}): Lancamento => ({
  id: `k${n++}`, data, valor, loja: 'Loja', categoriaId: 'compras', origem: 'applepay', criadoEm: data, ...extra,
});
const em = (extra: Partial<EntradaDoMotor> = {}) => entrada(ana, {
  hoje: '2026-12-16', cartoes: comCartao({ diaDeFechamento: 28, diaDeVencimento: 5 }),
  limitesDaFatura: [{ aPartirDe: '2026-09-01', valor: 272000 }], lancamentos: [gasto('2026-12-15', 10000)], ...extra,
});
const antigo: AjusteDaFatura = { id: 'antigo', cartaoId: 'principal', data: '2026-11-20', valor: 500, inicial: true };

describe('Conferir com o banco', () => {
  it('sem diferença, bateu', () => {
    expect(diferencaDoBanco(em(), 'principal', 10000)).toBe(0);
  });

  it('diz quanto falta no Capi ou quanto está a mais', () => {
    expect(diferencaDoBanco(em(), 'principal', 16400)).toBe(6400);
    expect(diferencaDoBanco(em(), 'principal', 7000)).toBe(-3000);
  });

  it('Fixo cadastrado fora do cartão, mas pago nele, continua na comparação', () => {
    const fixos = [{ id: 'a', versoes: [{ aPartirDe: '2026-01', nome: 'Academia', valor: 12000, dia: 15, categoriaId: 'treino', forma: 'fora' as const }] }];
    expect(diferencaDoBanco(em({ fixos, lancamentos: [gasto('2026-12-15', 12000, { loja: 'ACADEMIA CENTRO' })] }), 'principal', 12000)).toBe(0);
  });

  it('Pix e débito ficam de fora', () => {
    const lancamentos = [gasto('2026-12-15', 10000), gasto('2026-12-15', 9000, { origem: 'manual', categoriaId: 'pix-pessoas' })];
    expect(diferencaDoBanco(em({ lancamentos }), 'principal', 10000)).toBe(0);
  });

  it('aceitar o Ajuste deixa o total igual ao do banco', () => {
    for (const banco of [16400, 7000]) {
      expect(faturaNoCapi(em({ ajustesDaFatura: aceitarAjuste(em(), 'principal', banco, 'x') }), 'principal')).toBe(banco);
    }
  });

  it('o primeiro Ajuste corrige o começo: não desce desta semana', () => {
    const ajustesDaFatura = aceitarAjuste(em(), 'principal', 16400, 'x');
    expect(ajustesDaFatura[0]).toMatchObject({ inicial: true });
    expect(calcular(em({ ajustesDaFatura })).semana.gasto).toBe(10000);
  });

  it('os seguintes descontam da semana atual', () => {
    const e = em({ ajustesDaFatura: [antigo] });
    const antes = calcular(e).semana.resta;
    expect(calcular({ ...e, ajustesDaFatura: aceitarAjuste(e, 'principal', 16400, 'x') }).semana.resta).toBe(antes - 6400);
  });

  it('dois Ajustes no mesmo ciclo se somam', () => {
    const um = aceitarAjuste(em({ ajustesDaFatura: [antigo] }), 'principal', 16400, 'x');
    const dois = aceitarAjuste(em({ ajustesDaFatura: um }), 'principal', 20000, 'y');
    expect(dois.map((a) => [a.id, a.valor])).toEqual([['antigo', 500], ['x', 6400], ['y', 3600]]);
  });

  it('cada cartão tem a sua conferência, no próprio ciclo', () => {
    const cartoes = { cartoes: [...em().cartoes!.cartoes, { id: 'b', nome: 'B', banco: 'outro' as const, diaDeFechamento: 10, diaDeVencimento: 17 }], padrao: 'principal' };
    const lancamentos = [gasto('2026-12-15', 10000), gasto('2026-12-12', 4000, { cartaoId: 'b' }), gasto('2026-12-09', 9000, { cartaoId: 'b' })];
    expect(diferencaDoBanco(em({ cartoes, lancamentos }), 'b', 4000)).toBe(0);
    expect(diferencaDoBanco(em({ cartoes, lancamentos }), 'principal', 10000)).toBe(0);
  });
});

describe('Mudar o valor da Fatura depois de uma conferência', () => {
  it('não apaga o Ajuste nem devolve dinheiro à semana', () => {
    const e = em({ ajustesDaFatura: aceitarAjuste(em({ ajustesDaFatura: [{ ...antigo, data: '2026-12-01' }] }), 'principal', 80000, 'c') });
    const antes = calcular(e).semana;
    const novos = informarFatura(e, 'principal', 85000, 'n');
    const depois = calcular({ ...e, ajustesDaFatura: novos }).semana;
    expect(depois.gasto).toBe(antes.gasto);
    expect(depois.gastoAntes).toBe(antes.gastoAntes + 5000);
    expect(faturaNoCapi({ ...e, ajustesDaFatura: novos }, 'principal')).toBe(85000);
  });
});

describe('Previsão de fatura com Ajuste', () => {
  it('soma o Ajuste do ciclo, para bater com o banco', () => {
    const ajustesDaFatura = aceitarAjuste(em({ ajustesDaFatura: [antigo] }), 'principal', 16400, 'x');
    expect(calcular(em({ ajustesDaFatura })).previsao!.total).toBe(16400);
  });
});

describe('Importar a Fatura depois', () => {
  it('tira os Ajustes daquele cartão e daquele ciclo, para não contar em dobro', () => {
    const ajustes = [antigo, { ...antigo, id: 'dentro', data: '2026-12-16' }, { ...antigo, id: 'outro', cartaoId: 'b', data: '2026-12-16' }];
    expect(semAjustesDaFatura(ajustes, 'principal', { de: '2026-11-29', ate: '2026-12-28' }).map((a) => a.id)).toEqual(['antigo', 'outro']);
  });
});

describe('Última conferência', () => {
  it('é a mais recente do cartão', () => {
    const lista = [{ cartaoId: 'principal', data: '2026-12-06' }, { cartaoId: 'principal', data: '2026-12-13' }, { cartaoId: 'b', data: '2026-12-14' }];
    expect(ultimaConferencia(lista, 'principal')).toBe('2026-12-13');
    expect(ultimaConferencia([], 'principal')).toBeNull();
  });
});

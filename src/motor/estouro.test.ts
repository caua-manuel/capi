import { describe, expect, it } from 'vitest';
import type { Lancamento } from '../dominio/lancamento';
import type { EntradaDoMotor } from './index';
import { ana, comCartao, rodar } from './teste/pessoas';

const CARTAO = comCartao({ diaDeFechamento: 28, diaDeVencimento: 5 });
let n = 0;
const gasto = (data: string, valor: number): Lancamento => ({
  id: `e${n++}`, data, valor, loja: 'Loja', categoriaId: 'compras', origem: 'applepay', criadoEm: data,
});
// Ana: renda 4.000 e 480 de Fixos fora do cartão. Com Limite de 2.720, sobram 800 para guardar.
const semanaEm = (hoje: string, lancamentos: Lancamento[], extra: Partial<EntradaDoMotor> = {}) => rodar(ana, {
  hoje, lancamentos, cartoes: CARTAO, limitesDaFatura: [{ aPartirDe: '2026-12-01', valor: 272000 }], ...extra,
}).semana;
const passou780 = [gasto('2026-12-10', 350000)];

describe('Fatura fechada acima do Limite', () => {
  it('mostra quanto passou e ainda sem resposta', () => {
    const { estouro } = semanaEm('2026-12-29', passou780);
    expect(estouro).toMatchObject({ fechamento: '2026-12-28', valor: 78000, resposta: null });
  });

  it('sem resposta, tira das próximas semanas: Limite de 1.940', () => {
    expect(semanaEm('2027-01-06', passou780).limite).toBe(194000);
  });

  it('"das próximas semanas" vale só no ciclo seguinte e depois volta ao normal', () => {
    const respostas = { '2026-12-28': 'semanas' as const };
    expect(semanaEm('2027-01-06', passou780, { respostasDoEstouro: respostas }).limite).toBe(194000);
    expect(semanaEm('2027-02-03', passou780, { respostasDoEstouro: respostas }).limite).toBe(272000);
  });

  it('"do que ia guardar" mantém as semanas', () => {
    const s = semanaEm('2027-01-06', passou780, { respostasDoEstouro: { '2026-12-28': 'guardar' } });
    expect(s.limite).toBe(272000);
    expect(s.estouro).toMatchObject({ resposta: 'guardar' });
  });

  it('o que passa do valor a guardar ainda sai das semanas', () => {
    const s = semanaEm('2027-01-06', [gasto('2026-12-10', 372000)], { respostasDoEstouro: { '2026-12-28': 'guardar' } });
    expect(s.limite).toBe(272000 - 20000);
  });

  it('mostra o efeito de cada opção antes da escolha', () => {
    const { opcoes } = semanaEm('2027-01-06', passou780).estouro!;
    expect(opcoes.semanas).toEqual({ porSemana: Math.floor((194000 * 7) / 31), guardar: 80000 });
    expect(opcoes.guardar).toEqual({ porSemana: Math.floor((272000 * 7) / 31), guardar: 2000 });
  });

  it('dentro do Limite não há estouro', () => {
    expect(semanaEm('2026-12-29', [gasto('2026-12-10', 270000)]).estouro).toBeNull();
  });

  it('um ciclo anterior ao primeiro Limite confirmado não conta', () => {
    const s = semanaEm('2026-12-29', passou780, { limitesDaFatura: [{ aPartirDe: '2026-12-29', valor: 272000 }] });
    expect(s.estouro).toBeNull();
    expect(s.limite).toBe(272000);
  });

  it('dois estouros seguidos: o segundo é medido pelo Limite já reduzido', () => {
    const s = semanaEm('2027-02-03', [...passou780, gasto('2027-01-10', 200000)]);
    expect(s.estouro).toMatchObject({ fechamento: '2027-01-28', valor: 6000 });
    expect(s.limite).toBe(266000);
  });

  it('assinatura esperada que não foi cobrada não conta como gasto do ciclo fechado', () => {
    const linha = (data: string) => ({ id: data, data, loja: 'Netflix', valor: 4000, tipo: 'compra' as const });
    const faturas = ['2026-10', '2026-11'].map((m) => ({ id: m, cartaoId: 'principal', fechamento: `${m}-28`, vencimento: `${m}-28`, linhas: [linha(`${m}-09`)] }));
    expect(semanaEm('2026-12-29', [gasto('2026-12-10', 270000)], { faturas }).estouro).toBeNull();
  });
});

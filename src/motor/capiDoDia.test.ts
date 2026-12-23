import { describe, expect, it } from 'vitest';
import type { Lancamento } from '../dominio/lancamento';
import { fatoDaCapi } from './capiDoDia';
import { calcular } from './index';
import { ana, comCartao, entrada } from './teste/pessoas';

let n = 0;
const gasto = (data: string, valor: number, loja = 'Padaria'): Lancamento => ({
  id: `k${n}`, valor, loja, categoriaId: 'comida-fora', data, origem: 'applepay', criadoEm: `${data}T12:00:${String(n++).padStart(2, '0')}Z`,
});
const fato = (hoje: string, lancamentos: Lancamento[] = [], cartao = true) => fatoDaCapi({
  hoje, diaDoSalario: 5, lancamentos,
  semana: calcular(entrada({ ...ana, diaDoSalario: 5 }, {
    hoje, lancamentos, limitesDaFatura: [{ aPartirDe: '2026-09-01', valor: 272000 }],
    ...(cartao ? { cartoes: comCartao({ diaDeFechamento: 28, diaDeVencimento: 5 }) } : {}),
  })).semana,
});

describe('A Capi mostra um fato por vez', () => {
  it('Fatura fechando em até 3 dias vem antes de tudo', () => {
    expect(fato('2026-12-25', [gasto('2026-12-25', 900000)])).toEqual({ tipo: 'fatura-fechando', dias: 3 });
    expect(fato('2026-12-28')).toEqual({ tipo: 'fatura-fechando', dias: 0 });
    expect(fato('2026-12-24').tipo).not.toBe('fatura-fechando');
  });

  it('dia do salário', () => {
    expect(fato('2027-01-05', [gasto('2027-01-05', 900000)])).toEqual({ tipo: 'salario' });
  });

  it('semana que passou, com quanto', () => {
    const f = fato('2026-12-16', [gasto('2026-12-16', 100000)]);
    expect(f).toEqual({ tipo: 'semana-passou', valor: 100000 - Math.floor((272000 * 7) / 30) });
  });

  it('o último gasto de hoje, e se a semana segue no ritmo', () => {
    expect(fato('2026-12-16', [gasto('2026-12-16', 1200, 'Uber'), gasto('2026-12-16', 1200)])).toEqual({ tipo: 'gasto-novo', loja: 'Padaria', noRitmo: true });
    expect(fato('2026-12-14', [gasto('2026-12-14', 40000)])).toEqual({ tipo: 'gasto-novo', loja: 'Padaria', noRitmo: false });
  });

  it('sem registros hoje, diz só isso', () => {
    expect(fato('2026-12-16', [gasto('2026-12-15', 1200), gasto('2026-12-20', 1200)])).toEqual({ tipo: 'nada-registrado' });
  });

  it('sem cartão, o fim do ciclo não vira "Fatura fechando"', () => {
    expect(fato('2027-01-04', [], false)).toEqual({ tipo: 'nada-registrado' });
  });
});

import { expect, it } from 'vitest';
import type { Lancamento } from '../dominio/lancamento';
import { gastosPorMes } from './gastosPorDia';

let n = 0;
const g = (data: string, valor: number, hora = '12'): Lancamento => ({ id: `d${n++}`, valor, loja: 'L', categoriaId: 'outros', data, origem: 'manual', criadoEm: `${data}T${hora}:00:00Z` });

it('agrupa por mês e por dia, do mais novo para o mais antigo, com os totais', () => {
  const r = gastosPorMes([g('2026-11-30', 100), g('2026-12-02', 200, '08'), g('2026-12-02', 300, '20'), g('2026-12-01', 50)]);
  expect(r.map((m) => [m.mes, m.total])).toEqual([['2026-12', 550], ['2026-11', 100]]);
  expect(r[0]!.dias.map((d) => [d.data, d.total])).toEqual([['2026-12-02', 500], ['2026-12-01', 50]]);
  expect(r[0]!.dias[0]!.lancamentos.map((l) => l.valor)).toEqual([300, 200]);
});

it('sem gastos, não há meses', () => {
  expect(gastosPorMes([])).toEqual([]);
});

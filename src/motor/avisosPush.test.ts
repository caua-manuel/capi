import { expect, it } from 'vitest';
import type { Lancamento } from '../dominio/lancamento';
import { AVISOS_PUSH_DESLIGADOS, avisosParaAgendar } from './avisosPush';
import type { TetoDaCategoria } from './plano';

const base = { hoje: '2026-11-29', hora: '18:00', preferencias: AVISOS_PUSH_DESLIGADOS, tetos: [], previsao: null, lancamentos: [] };

it('agenda o Teto quando chega a 80% e a 100%, com chaves diferentes', () => {
  const teto = (categoriaId: string, uso: number): TetoDaCategoria => ({
    categoriaId, uso, teto: 10000, gasto: uso * 10000, restante: (1 - uso) * 10000, estado: 'normal', media: 10000,
  });
  expect(avisosParaAgendar({ ...base, preferencias: { ...AVISOS_PUSH_DESLIGADOS, teto: true },
    tetos: [teto('delivery', 0.8), teto('mercado', 1), teto('lazer', 0.79)],
  })).toEqual([
    expect.objectContaining({ id: 'teto:2026-11:delivery:80', percentual: 80 }),
    expect.objectContaining({ id: 'teto:2026-11:mercado:100', percentual: 100 }),
  ]);
});

it('agenda a Fatura três dias antes do fechamento, inclusive na virada do mês', () => {
  expect(avisosParaAgendar({ ...base, preferencias: { ...AVISOS_PUSH_DESLIGADOS, fatura: true },
    previsao: { ciclo: { de: '2026-11-03', ate: '2026-12-02', vencimento: '2026-12-10' }, diasAteFechamento: 3,
      total: 4250, porCategoria: [], itens: [] },
  })).toEqual([{ id: 'fatura:2026-12-02', data: '2026-11-29', hora: '09:00', tipo: 'fatura', total: 4250 }]);
});

it('soma a semana de segunda a domingo e identifica a Categoria de maior gasto', () => {
  const gasto = (data: string, valor: number, categoriaId: string): Lancamento => ({
    id: data, valor, categoriaId, data, loja: 'Loja', origem: 'manual', criadoEm: data,
  });
  const entrada = { ...base, preferencias: { ...AVISOS_PUSH_DESLIGADOS, resumo: true }, lancamentos: [
    gasto('2026-11-22', 90000, 'mercado'), gasto('2026-11-23', 4000, 'delivery'),
    gasto('2026-11-29', 6000, 'delivery'), gasto('2026-11-28', 9000, 'mercado'),
  ] };
  expect(avisosParaAgendar(entrada)).toEqual([{ id: 'resumo:2026-11-29', data: '2026-11-29', hora: '20:00',
    tipo: 'resumo', total: 19000, maiorCategoriaId: 'delivery' }]);
  expect(avisosParaAgendar({ ...entrada, hora: '20:00' })[0]).toMatchObject({ data: '2026-12-06', total: 0 });
  expect(avisosParaAgendar({ ...entrada, preferencias: AVISOS_PUSH_DESLIGADOS })).toEqual([]);
});

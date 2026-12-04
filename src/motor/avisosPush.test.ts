import { expect, it } from 'vitest';
import type { Lancamento } from '../dominio/lancamento';
import { AVISOS_PUSH_DESLIGADOS, avisosParaAgendar } from './avisosPush';
import type { TetoDaCategoria } from './plano';

const base = { hoje: '2026-11-29', hora: '18:00', preferencias: AVISOS_PUSH_DESLIGADOS, tetos: [], previsoes: [], lancamentos: [] };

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

const previsaoQueFecha = (ate: string, total: number) => ({
  ciclo: { de: '2026-11-03', ate, vencimento: '2026-12-10' }, diasAteFechamento: 3, total, porCategoria: [], itens: [],
});

it('agenda a Fatura três dias antes do fechamento, inclusive na virada do mês', () => {
  expect(avisosParaAgendar({ ...base, preferencias: { ...AVISOS_PUSH_DESLIGADOS, fatura: true },
    previsoes: [{ cartaoId: 'principal', nome: 'Principal', previsao: previsaoQueFecha('2026-12-02', 4250) }],
  })).toEqual([{ id: 'fatura:principal:2026-12-02', data: '2026-11-29', hora: '09:00', tipo: 'fatura', total: 4250, cartao: null }]);
});

it('com dois cartões agenda um aviso por cartão, cada um no próprio fechamento e com o nome do cartão', () => {
  expect(avisosParaAgendar({ ...base, preferencias: { ...AVISOS_PUSH_DESLIGADOS, fatura: true },
    previsoes: [
      { cartaoId: 'principal', nome: 'Itaú', previsao: previsaoQueFecha('2026-12-02', 4250) },
      { cartaoId: 'nubank', nome: 'Nubank', previsao: previsaoQueFecha('2026-12-10', 9900) },
    ],
  })).toEqual([
    expect.objectContaining({ id: 'fatura:principal:2026-12-02', data: '2026-11-29', total: 4250, cartao: 'Itaú' }),
    expect.objectContaining({ id: 'fatura:nubank:2026-12-10', data: '2026-12-07', total: 9900, cartao: 'Nubank' }),
  ]);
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

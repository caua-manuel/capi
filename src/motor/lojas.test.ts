import { describe, expect, it } from 'vitest';
import type { Lancamento } from '../dominio/lancamento';
import { lojasFrequentes, lojasQueMaisPesaram } from './lojas';

let n = 0;
const g = (loja: string, data: string, extra: Partial<Lancamento> = {}): Lancamento => ({
  id: `l${n++}`, valor: 4200, loja, categoriaId: 'delivery', data, origem: 'manual', criadoEm: `${data}T12:00:00Z`, ...extra,
});
const vezes = (loja: string, quantas: number, extra: Partial<Lancamento> = {}, dia = 1) =>
  Array.from({ length: quantas }, (_, i) => g(loja, `2026-12-${String(dia + i).padStart(2, '0')}`, extra));
const nomes = (lista: Lancamento[]) => lojasFrequentes(lista, '2026-12-17').map((l) => l.loja);

describe('Lojas frequentes', () => {
  it('são as três mais usadas, da maior para a menor', () => {
    expect(nomes([...vezes('Uber', 3), ...vezes('iFood', 5), ...vezes('Amazon', 2), ...vezes('Shein', 4)])).toEqual(['iFood', 'Shein', 'Uber']);
  });

  it('levam a Categoria mais recente da Loja', () => {
    const [ifood] = lojasFrequentes([g('iFood', '2026-12-01'), g('iFood', '2026-12-10', { categoriaId: 'mercado' })], '2026-12-17');
    expect(ifood).toEqual({ loja: 'iFood', categoriaId: 'mercado' });
  });

  it('uma compra só ainda não é frequente, e compras antigas não contam', () => {
    expect(nomes([g('iFood', '2026-12-01'), g('Uber', '2026-08-01'), g('Uber', '2026-08-02')])).toEqual([]);
  });

  it('juntam nomes diferentes da mesma Loja e mostram o que a pessoa escreveu', () => {
    expect(nomes([g('IFOOD *1234', '2026-12-12', { origem: 'importacao' }), g('iFood', '2026-12-03')])).toEqual(['iFood']);
  });

  it('nome que veio da Fatura fica legível', () => {
    expect(nomes(vezes('AMAZON BR', 2, { origem: 'importacao' }))).toEqual(['Amazon Br']);
  });

  it('Loja paga por aproximação fica de fora: ela já entra sozinha', () => {
    expect(nomes([...vezes('Padaria Real', 6, { origem: 'applepay' }), ...vezes('Uber', 2)])).toEqual(['Uber']);
  });

  it('assinaturas, Parcelas, gastos sem Loja e Pix ficam de fora', () => {
    expect(nomes([
      ...vezes('Netflix', 2, { categoriaId: 'assinaturas' }), ...vezes('Tenis', 3, { parcela: { atual: 2, total: 5 } }), ...vezes('', 4), ...vezes('João', 3, { categoriaId: 'pix-pessoas' }),
    ])).toEqual([]);
  });

  it('gasto ainda sem Categoria conta para a Loja, mas não escolhe por ela', () => {
    expect(lojasFrequentes(vezes('Banca', 2, { categoriaId: 'outros', semCategoria: true }), '2026-12-17')).toEqual([{ loja: 'Banca', categoriaId: null }]);
  });
});

it('as três Lojas que mais pesaram somam as compras e descontam o estorno', () => {
  const lista = [g('Uber', '2026-12-01'), g('UBER *123', '2026-12-02'), g('iFood', '2026-12-03', { valor: 9000 }), g('iFood', '2026-12-04', { valor: -3000 }), g('Banca', '2026-12-01', { valor: 100 }), g('Livraria', '2026-12-01', { valor: 7000 })];
  expect(lojasQueMaisPesaram(lista)).toEqual([{ loja: 'Uber', total: 8400 }, { loja: 'Livraria', total: 7000 }, { loja: 'iFood', total: 6000 }]);
});

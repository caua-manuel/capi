import { expect, it } from 'vitest';
import type { Lancamento } from '../dominio/lancamento';
import { categoriasMaisUsadas } from './categoriasMaisUsadas';

let n = 0;
const g = (categoriaId: string, data = '2026-12-10', extra: Partial<Lancamento> = {}): Lancamento => ({
  id: `c${n++}`, valor: 100, loja: 'L', categoriaId, data, origem: 'manual', criadoEm: data, ...extra,
});
const ids = ['mercado', 'delivery', 'lazer', 'saude', 'compras', 'treino', 'educacao', 'outros'];
const top = (l: Lancamento[], q = 3) => categoriasMaisUsadas(l, ids, '2026-12-17', q);

it('as mais usadas vêm primeiro e a ordem padrão completa o que faltar', () => {
  expect(top([g('lazer'), g('lazer'), g('saude')])).toEqual(['lazer', 'saude', 'mercado']);
});

it('sem histórico, vale a ordem padrão', () => {
  expect(top([])).toEqual(['mercado', 'delivery', 'lazer']);
});

it('ignora gasto antigo, sem Categoria ou de Categoria que não está na lista', () => {
  expect(top([g('saude', '2026-08-01'), g('outros', '2026-12-10', { semCategoria: true }), g('apagada')])).toEqual(['mercado', 'delivery', 'lazer']);
});

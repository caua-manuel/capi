import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { Lancamento } from '../dominio/lancamento';
import { abrirBanco, fecharBanco } from './banco';
import { gerarArquivoDeBackup, restaurarArquivoDeBackup } from './backup';
import { listarLancamentos, salvarLancamentoERegra } from './lancamentos';
import { lerRegras } from './regras';

const banca = (id: string, extra: Partial<Lancamento> = {}): Lancamento => ({
  id, valor: 1200, loja: 'Banca', categoriaId: 'outros', semCategoria: true, data: '2026-12-05', origem: 'manual', criadoEm: '2026-12-05T12:00:00Z', ...extra,
});
beforeEach(async () => { const db = await abrirBanco(); await db.clear('lancamentos'); await db.clear('regras'); });
afterEach(fecharBanco);

it('gasto sem Categoria não ensina a Loja', async () => {
  await salvarLancamentoERegra(banca('a'), []);
  expect(await lerRegras()).toEqual({});
});

it('escolher a Categoria ensina a Loja e resolve os outros gastos dela que esperavam', async () => {
  await salvarLancamentoERegra(banca('a'), []);
  await salvarLancamentoERegra(banca('b', { loja: 'BANCA *123' }), []);
  await salvarLancamentoERegra(banca('c', { loja: 'Outra' }), []);
  const { semCategoria: _s, ...escolhido } = banca('a', { categoriaId: 'lazer' });
  await salvarLancamentoERegra(escolhido, []);
  expect(await lerRegras()).toEqual({ banca: 'lazer' });
  const porId = Object.fromEntries((await listarLancamentos()).map((l) => [l.id, l]));
  expect(porId.b).toMatchObject({ categoriaId: 'lazer' });
  expect(porId.b).not.toHaveProperty('semCategoria');
  expect(porId.c).toMatchObject({ semCategoria: true });
});

it('o backup leva e devolve o gasto sem Categoria', async () => {
  await salvarLancamentoERegra(banca('a'), []);
  await restaurarArquivoDeBackup(await gerarArquivoDeBackup());
  expect(await listarLancamentos()).toEqual([banca('a')]);
});

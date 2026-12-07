import 'fake-indexeddb/auto';
import { afterEach, expect, it } from 'vitest';
import { fecharBanco } from './banco';
import { desfazerGastoSalvo, salvarLancamentoERegra } from './lancamentos';
import { gravarRegra, lerRegras } from './regras';
import { gravarPendentesDoAtalho, listarPendentesDoAtalho, salvarPendenteComoLancamento } from './pendentes';
import type { Lancamento } from '../dominio/lancamento';

afterEach(fecharBanco);

const gasto = (id: string, loja: string, categoriaId: string): Lancamento => ({
  id, valor: 1500, loja, categoriaId, data: '2026-12-05', origem: 'manual', criadoEm: '2026-12-05T12:00:00Z',
});

async function idsDosLancamentos(): Promise<string[]> {
  const { abrirBanco } = await import('./banco');
  return (await (await abrirBanco()).getAllKeys('lancamentos')).map(String);
}

it('Desfazer o gasto salvo à mão apaga o Lançamento e as Parcelas e devolve a Regra de estabelecimento anterior', async () => {
  await gravarRegra('Padaria Desfazer', 'mercado');
  const primeira = gasto('desfazer-1', 'Padaria Desfazer', 'comida-fora');
  const segunda = { ...gasto('desfazer-2', 'Padaria Desfazer', 'comida-fora'), data: '2027-01-05' };
  await salvarLancamentoERegra(primeira, [segunda]);
  await desfazerGastoSalvo({ lancamentos: [primeira, segunda], regraAnterior: 'mercado' });
  const ids = await idsDosLancamentos();
  expect(ids).not.toContain('desfazer-1');
  expect(ids).not.toContain('desfazer-2');
  expect((await lerRegras())['padaria desfazer']).toBe('mercado');
});

it('Desfazer o gasto de uma Loja nova apaga a Regra de estabelecimento criada por ele', async () => {
  const novo = gasto('desfazer-3', 'Loja Nunca Vista', 'lazer');
  await salvarLancamentoERegra(novo, []);
  await desfazerGastoSalvo({ lancamentos: [novo], regraAnterior: undefined });
  expect(await lerRegras()).not.toHaveProperty('loja nunca vista');
});

it('Desfazer não apaga um Lançamento editado depois de salvo', async () => {
  const salvo = gasto('desfazer-4', 'Banca', 'outros');
  await salvarLancamentoERegra(salvo, []);
  await salvarLancamentoERegra({ ...salvo, valor: 9900 }, []);
  await desfazerGastoSalvo({ lancamentos: [salvo], regraAnterior: undefined });
  expect(await idsDosLancamentos()).toContain('desfazer-4');
});

it('Desfazer o gasto do Apple Pay devolve o Pendente para revisão', async () => {
  const pendente = { id: 'pendente-desfazer', valor: 1500, loja: 'Cafeteria' };
  await gravarPendentesDoAtalho([pendente]);
  const salvo = { ...gasto('desfazer-5', 'Cafeteria', 'comida-fora'), origem: 'applepay' as const };
  await salvarPendenteComoLancamento(pendente.id, salvo, []);
  expect((await listarPendentesDoAtalho()).map((p) => p.id)).not.toContain(pendente.id);
  await desfazerGastoSalvo({ lancamentos: [salvo], regraAnterior: undefined, pendente });
  expect(await idsDosLancamentos()).not.toContain('desfazer-5');
  expect(await listarPendentesDoAtalho()).toContainEqual({ ...pendente, revisar: true });
});

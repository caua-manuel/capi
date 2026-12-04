import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { gravarAjuste } from './ajustes';
import { abrirBanco, fecharBanco } from './banco';
import { listarLancamentosDoMes } from './lancamentos';
import { apagarRegra, gravarRegra } from './regras';
import { CHAVE_SALVAR_LOJAS_CONHECIDAS, desfazerSalvamentosAutomaticos, gravarPendentesDoAtalho, listarPendentesDoAtalho, salvarLojasConhecidas } from './pendentes';

const data = '2026-11-30';
const padaria = { id: 'p1', loja: 'PADARIA SÃO JOSÉ *1234', valor: 3200 };

beforeEach(async () => {
  const db = await abrirBanco();
  await Promise.all(['ajustes', 'regras', 'pendentes', 'pendentesResolvidos', 'lancamentos'].map((loja) => (
    db.clear(loja as 'ajustes' | 'regras' | 'pendentes' | 'pendentesResolvidos' | 'lancamentos')
  )));
});
afterEach(fecharBanco);

it('salva uma Loja conhecida uma vez, com a Categoria mais recente, e deixa a desconhecida na fila', async () => {
  await gravarRegra('Padaria São José *9999', 'comida-fora');
  await gravarRegra('padaria sao jose', 'mercado');
  await gravarPendentesDoAtalho([padaria, { id: 'p2', loja: 'Outra loja', valor: 4800 }]);
  await Promise.all([salvarLojasConhecidas(data), salvarLojasConhecidas(data)]);
  expect(await listarLancamentosDoMes('2026-11')).toEqual([expect.objectContaining({ valor: 3200, origem: 'applepay', categoriaId: 'mercado' })]);
  expect((await listarPendentesDoAtalho()).map((p) => p.id)).toEqual(['p2']);
});

it('Desfazer devolve o Pendente para revisão e não salva de novo ao abrir', async () => {
  await gravarRegra('Padaria São José', 'mercado');
  await gravarPendentesDoAtalho([padaria]);
  await desfazerSalvamentosAutomaticos(await salvarLojasConhecidas(data));
  await gravarPendentesDoAtalho([padaria]);
  expect(await salvarLojasConhecidas(data)).toEqual([]);
  expect(await listarPendentesDoAtalho()).toEqual([{ ...padaria, revisar: true }]);
  expect(await listarLancamentosDoMes('2026-11')).toEqual([]);
});

it('respeita a opção desligada e uma Regra apagada', async () => {
  await gravarRegra('Padaria São José', 'mercado');
  await gravarPendentesDoAtalho([padaria]);
  await gravarAjuste(CHAVE_SALVAR_LOJAS_CONHECIDAS, false);
  expect(await salvarLojasConhecidas(data)).toEqual([]);
  await apagarRegra(padaria.loja);
  await gravarAjuste(CHAVE_SALVAR_LOJAS_CONHECIDAS, true);
  expect(await salvarLojasConhecidas(data)).toEqual([]);
  expect(await listarPendentesDoAtalho()).toEqual([padaria]);
});

it('o gasto salvo sozinho entra no cartão que o Capi casou com o nome mandado pelo Atalho', async () => {
  await gravarRegra('padaria sao jose', 'mercado');
  await gravarPendentesDoAtalho([{ ...padaria, cartao: 'Nubank Ultravioleta' }]);
  await salvarLojasConhecidas(data, (p) => (p.cartao?.startsWith('Nubank') ? 'nubank' : 'principal'));
  expect(await listarLancamentosDoMes('2026-11')).toEqual([expect.objectContaining({ valor: 3200, cartaoId: 'nubank' })]);
});

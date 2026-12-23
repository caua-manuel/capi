import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { gravarAjuste } from './ajustes';
import { abrirBanco, fecharBanco } from './banco';
import { listarLancamentosDoMes } from './lancamentos';
import { apagarRegra, gravarRegra } from './regras';
import { CHAVE_SALVAR_SOZINHO, desfazerSalvamentosAutomaticos, gravarPendentesDoAtalho, listarPendentesDoAtalho, salvarPendentesSozinho } from './pendentes';

const data = '2026-11-30';
const padaria = { id: 'p1', loja: 'PADARIA SÃO JOSÉ *1234', valor: 3200 };

beforeEach(async () => {
  const db = await abrirBanco();
  await Promise.all(['ajustes', 'regras', 'pendentes', 'pendentesResolvidos', 'lancamentos'].map((loja) => (
    db.clear(loja as 'ajustes' | 'regras' | 'pendentes' | 'pendentesResolvidos' | 'lancamentos')
  )));
});
afterEach(fecharBanco);

it('salva uma Loja conhecida uma vez, com a Categoria mais recente, e a desconhecida sem Categoria', async () => {
  await gravarRegra('Padaria São José *9999', 'comida-fora');
  await gravarRegra('padaria sao jose', 'mercado');
  await gravarPendentesDoAtalho([padaria, { id: 'p2', loja: 'Outra loja', valor: 4800 }]);
  await Promise.all([salvarPendentesSozinho(data), salvarPendentesSozinho(data)]);
  const salvos = (await listarLancamentosDoMes('2026-11')).sort((a, b) => a.valor - b.valor);
  expect(salvos).toEqual([
    expect.objectContaining({ valor: 3200, origem: 'applepay', categoriaId: 'mercado' }),
    expect.objectContaining({ valor: 4800, origem: 'applepay', categoriaId: 'outros', semCategoria: true }),
  ]);
  expect(salvos[0]).not.toHaveProperty('semCategoria');
  expect(await listarPendentesDoAtalho()).toEqual([]);
});

it('Desfazer devolve o Pendente para revisão e não salva de novo ao abrir', async () => {
  await gravarRegra('Padaria São José', 'mercado');
  await gravarPendentesDoAtalho([padaria]);
  await desfazerSalvamentosAutomaticos(await salvarPendentesSozinho(data));
  await gravarPendentesDoAtalho([padaria]);
  expect(await salvarPendentesSozinho(data)).toEqual([]);
  expect(await listarPendentesDoAtalho()).toEqual([{ ...padaria, revisar: true }]);
  expect(await listarLancamentosDoMes('2026-11')).toEqual([]);
});

it('respeita a opção desligada e uma Regra apagada', async () => {
  await gravarRegra('Padaria São José', 'mercado');
  await gravarPendentesDoAtalho([padaria]);
  await gravarAjuste(CHAVE_SALVAR_SOZINHO, false);
  expect(await salvarPendentesSozinho(data)).toEqual([]);
  await apagarRegra(padaria.loja);
  await gravarAjuste(CHAVE_SALVAR_SOZINHO, true);
  expect(await salvarPendentesSozinho(data)).toEqual([expect.objectContaining({ lancamento: expect.objectContaining({ semCategoria: true }) })]);
});

it('Loja nova que o Capi reconhece pelo nome já entra com a Categoria sugerida', async () => {
  await gravarPendentesDoAtalho([{ id: 'p3', loja: 'UBER *TRIP', valor: 1890 }]);
  const [salvo] = await salvarPendentesSozinho(data, undefined, (loja) => (/uber/i.test(loja) ? 'transporte-app' : null));
  expect(salvo!.lancamento).toMatchObject({ categoriaId: 'transporte-app' });
  expect(salvo!.lancamento).not.toHaveProperty('semCategoria');
});

it('o gasto salvo sozinho entra no cartão que o Capi casou com o nome mandado pelo Atalho', async () => {
  await gravarRegra('padaria sao jose', 'mercado');
  await gravarPendentesDoAtalho([{ ...padaria, cartao: 'Nubank Ultravioleta' }]);
  await salvarPendentesSozinho(data, (p) => (p.cartao?.startsWith('Nubank') ? 'nubank' : 'principal'));
  expect(await listarLancamentosDoMes('2026-11')).toEqual([expect.objectContaining({ valor: 3200, cartaoId: 'nubank' })]);
});

it('o gasto fica com a data do pagamento, não a do dia em que o Capi abriu', async () => {
  const em = new Date(2026, 10, 29, 23, 30).getTime();
  await gravarPendentesDoAtalho([{ ...padaria, em }]);
  const [salvo] = await salvarPendentesSozinho('2026-11-30');
  expect(salvo!.lancamento.data).toBe('2026-11-29');
});

import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { gravarAjuste, lerAjuste } from './ajustes';
import { gerarArquivoDeBackup, restaurarArquivoDeBackup } from './backup';
import { abrirBanco, fecharBanco } from './banco';
import { anotarAbertura, anotarConferencia, anotarNotificacao, anotarToque, apagarUso, lerUso } from './uso';

beforeEach(async () => { await (await abrirBanco()).clear('ajustes'); });
afterEach(fecharBanco);

it('a abertura depois de um toque na notificação fica marcada', async () => {
  await anotarNotificacao();
  await anotarToque();
  await anotarAbertura(false);
  expect((await lerUso()).aberturas).toEqual([expect.objectContaining({ por: 'notificacao' })]);
});

it('o backup não leva as medidas, e restaurar não apaga as deste aparelho', async () => {
  await gravarAjuste('modo-discreto', true);
  await anotarAbertura(false);
  await anotarConferencia('2026-12-17', 6400);
  const arquivo = await gerarArquivoDeBackup();
  expect(arquivo).not.toMatch(/aberturas|6400|meu-uso/);
  await restaurarArquivoDeBackup(arquivo);
  expect(await lerAjuste('modo-discreto')).toBe(true);
  expect((await lerUso()).conferencias).toEqual([{ data: '2026-12-17', diferenca: 6400 }]);
});

it('apagar remove todas as medidas', async () => {
  await anotarNotificacao();
  await anotarAbertura(false);
  await anotarConferencia('2026-12-17', 6400);
  await apagarUso();
  expect(await lerUso()).toMatchObject({ aberturas: [], conferencias: [], respostas: [] });
  expect((await (await abrirBanco()).getAllKeys('ajustes')).filter((k) => k.startsWith('meu-uso'))).toEqual([]);
});

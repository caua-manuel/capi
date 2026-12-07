// Teste ponta a ponta do aviso de nova versão (#116), sobre o build em dist/.
// Publica uma versão, abre o Capi, publica outra versão do service worker e confere que:
// o aviso "Nova versão do Capi" aparece, "Atualizar" recarrega com a versão nova e o IndexedDB fica intacto.
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, rm, appendFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { chromium } from 'playwright';

const pasta = await mkdtemp(join(tmpdir(), 'capi-atualizacao-'));
await cp('dist', pasta, { recursive: true });

const tipos = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml' };
const servidor = createServer(async (pedido, resposta) => {
  const caminho = normalize(decodeURIComponent(new URL(pedido.url, 'http://x').pathname)).replace(/^([/\\])+/, '');
  let arquivo = join(pasta, caminho || 'index.html');
  let corpo;
  try { corpo = await readFile(arquivo); } catch { arquivo = join(pasta, 'index.html'); corpo = await readFile(arquivo); }
  resposta.writeHead(200, { 'content-type': tipos[extname(arquivo)] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
  resposta.end(corpo);
});
await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${servidor.address().port}/`;

const navegador = await chromium.launch();
try {
  const pagina = await (await navegador.newContext({ viewport: { width: 390, height: 844 } })).newPage();
  await pagina.goto(url);
  await pagina.evaluate(() => navigator.serviceWorker.ready);
  if (!(await pagina.evaluate(() => Boolean(navigator.serviceWorker.controller)))) await pagina.reload();
  await pagina.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  // Uma marca no IndexedDB, que precisa sobreviver à atualização.
  await pagina.evaluate(() => new Promise((ok, erro) => {
    const pedido = indexedDB.open('marca-e2e', 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore('marca');
    pedido.onsuccess = () => {
      const tx = pedido.result.transaction('marca', 'readwrite');
      tx.objectStore('marca').put('antes da atualização', 'texto');
      tx.oncomplete = ok; tx.onerror = erro;
    };
  }));

  // Publica a versão nova e volta ao primeiro plano.
  await appendFile(join(pasta, 'sw.js'), '\n// versão nova\n');
  await pagina.evaluate(() => { window.__paginaAntiga = true; document.dispatchEvent(new Event('visibilitychange')); });
  const aviso = pagina.getByText('Nova versão do Capi');
  await aviso.waitFor({ timeout: 20_000 });
  if (process.env.CAPTURA) await pagina.screenshot({ path: process.env.CAPTURA });
  console.log('Aviso apareceu');

  await pagina.getByRole('button', { name: 'Atualizar', exact: true }).click();
  await pagina.waitForFunction(() => !window.__paginaAntiga, null, { timeout: 20_000 });
  await pagina.waitForLoadState('load');
  assert.equal(await pagina.evaluate(() => navigator.serviceWorker.controller?.state), 'activated');
  assert.equal(await pagina.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.waiting ?? null), null);
  assert.equal(await aviso.count(), 0, 'o aviso some depois de atualizar');
  console.log('Recarregou com a versão nova');

  const marca = await pagina.evaluate(() => new Promise((ok, erro) => {
    const pedido = indexedDB.open('marca-e2e', 1);
    pedido.onsuccess = () => {
      const leitura = pedido.result.transaction('marca').objectStore('marca').get('texto');
      leitura.onsuccess = () => ok(leitura.result); leitura.onerror = erro;
    };
  }));
  assert.equal(marca, 'antes da atualização');
  console.log('IndexedDB intacto');
} finally {
  await navegador.close();
  servidor.close();
  await rm(pasta, { recursive: true, force: true });
}

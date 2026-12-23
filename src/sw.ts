/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core';
import { cleanupOutdatedCaches, createHandlerBoundToURL, precacheAndRoute } from 'workbox-precaching';
import { ExpirationPlugin } from 'workbox-expiration';
import { NavigationRoute, registerRoute } from 'workbox-routing';
import { CacheFirst } from 'workbox-strategies';
import { textoDoRecibo, textoDoTeste } from './recibo';
import { fecharBanco } from './repositorio/banco';
import { anotarNotificacao, anotarToque } from './repositorio/uso';
import { hoje } from './telas/formato';

declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: (string | { url: string; revision: string | null })[] };

clientsClaim();
precacheAndRoute(self.__WB_MANIFEST);
cleanupOutdatedCaches();
registerRoute(new NavigationRoute(createHandlerBoundToURL('index.html')));

// O pdf.js fica fora do precache (instalação leve, ver vite.config.ts). Na primeira Importação
// ele baixa da rede; daí em diante sai deste cache, também offline. Os nomes têm hash, então
// uma versão guardada nunca fica velha; o limite só descarta as versões que saíram de uso.
const ARQUIVO_DO_PDFJS = /\/assets\/pdf(?:\.worker\.min)?-[\w-]+\.m?js$/;
registerRoute(
  ({ url }) => url.href.startsWith(self.registration.scope) && ARQUIVO_DO_PDFJS.test(url.pathname),
  new CacheFirst({ cacheName: 'capi-pdfjs', plugins: [new ExpirationPlugin({ maxEntries: 6 })] }),
);

self.addEventListener('message', (evento) => {
  if (evento.data?.type === 'SKIP_WAITING') evento.waitUntil(self.skipWaiting());
});

/** Quanto esperar o cálculo no aparelho antes de mostrar o texto que veio pronto. */
const ESPERA_DO_CALCULO = 5_000;

/** O texto calculado ou, se der erro ou demorar, nada. A notificação sempre aparece. */
function calcularTexto(calculo: () => Promise<string | null>): Promise<string | null> {
  return Promise.race([
    Promise.resolve().then(calculo).catch(() => null),
    new Promise<null>((ok) => { setTimeout(() => ok(null), ESPERA_DO_CALCULO); }),
  ]);
}

self.addEventListener('push', (evento) => {
  const conteudo = evento.data?.text();
  let body = conteudo || 'Toque para abrir o Capi';
  let tag: string | undefined;
  let pagamento: object | undefined;
  if (conteudo?.startsWith('{')) {
    try {
      const dados = JSON.parse(conteudo) as { id?: unknown; texto?: unknown; pagamento?: unknown } | null;
      if (typeof dados?.id === 'string' && typeof dados.texto === 'string') {
        body = dados.texto;
        tag = dados.id;
        if (dados.pagamento) pagamento = dados;
      } else {
        body = 'Toque para abrir o Capi';
      }
    } catch {
      body = 'Toque para abrir o Capi';
    }
  }
  const ehTeste = Boolean(conteudo) && !conteudo?.startsWith('{');
  evento.waitUntil((async () => {
    const calculado = ehTeste ? await calcularTexto(() => textoDoTeste(hoje()))
      : pagamento ? await calcularTexto(() => textoDoRecibo(pagamento, hoje())) : null;
    await self.registration.showNotification('Capi', {
      body: calculado ?? body,
      ...(tag ? { tag } : {}),
      icon: new URL('icone-192.png', self.registration.scope).href,
    });
    // Solta o banco, para não travar uma atualização do Capi, e mostra o gasto novo se ele estiver aberto.
    await anotarNotificacao().catch(() => {});
    await fecharBanco().catch(() => {});
    if (!pagamento) return;
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const janela of janelas ?? []) if (janela.url.startsWith(self.registration.scope)) janela.postMessage({ tipo: 'gasto-salvo' });
  })());
});

self.addEventListener('notificationclick', (evento) => {
  evento.notification.close();
  evento.waitUntil((async () => {
    // Antes de abrir o Capi, para ele saber que veio da notificação.
    await calcularTexto(async () => { await anotarToque(); return null; });
    const escopo = self.registration.scope;
    const janelas = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const janela = janelas.find(({ url }) => url.startsWith(escopo));
    if (janela) {
      await janela.focus();
      janela.postMessage({ tipo: 'buscar-pendentes-do-atalho' });
    } else {
      await self.clients.openWindow(escopo);
    }
  })());
});

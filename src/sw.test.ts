import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { registerRoute } from 'workbox-routing';

vi.mock('workbox-core', () => ({ clientsClaim: vi.fn() }));
vi.mock('workbox-precaching', () => ({
  precacheAndRoute: vi.fn(), cleanupOutdatedCaches: vi.fn(), createHandlerBoundToURL: vi.fn(),
}));
vi.mock('workbox-routing', () => ({ NavigationRoute: class {}, registerRoute: vi.fn() }));
vi.mock('workbox-strategies', () => ({ CacheFirst: class { constructor(public opcoes: unknown) {} } }));
vi.mock('workbox-expiration', () => ({ ExpirationPlugin: class { constructor(public opcoes: unknown) {} } }));

const { textoDoTeste, textoDoRecibo } = vi.hoisted(() => ({ textoDoTeste: vi.fn(), textoDoRecibo: vi.fn() }));
vi.mock('./recibo', () => ({ textoDoTeste, textoDoRecibo }));

vi.mock('./repositorio/uso', () => ({ anotarNotificacao: vi.fn(async () => {}), anotarToque: vi.fn(async () => {}) }));

const escopo = 'https://caua-manuel.github.io/capi/';
let rotas: unknown[] = [];
const ouvintes = new Map<string, (evento: object) => void>();
const showNotification = vi.fn();
const matchAll = vi.fn();
const openWindow = vi.fn();
const skipWaiting = vi.fn(async () => {});

beforeAll(async () => {
  vi.stubGlobal('self', {
    __WB_MANIFEST: [], skipWaiting,
    registration: { scope: escopo, showNotification }, clients: { matchAll, openWindow },
    addEventListener: (tipo: string, ouvinte: (evento: object) => void) => ouvintes.set(tipo, ouvinte),
  });
  await import('./sw');
  rotas = vi.mocked(registerRoute).mock.calls.map(([rota]) => rota);
});
beforeEach(() => vi.clearAllMocks());
afterAll(() => vi.unstubAllGlobals());

async function disparar(tipo: string, evento: object) {
  const waitUntil = vi.fn();
  ouvintes.get(tipo)?.({ ...evento, waitUntil });
  expect(waitUntil).toHaveBeenCalledOnce();
  await waitUntil.mock.calls[0]?.[0];
}

it('ativa a atualização quando o app pede e ignora outras mensagens', async () => {
  ouvintes.get('message')?.({ data: { type: 'outra-mensagem' } });
  expect(skipWaiting).not.toHaveBeenCalled();
  await disparar('message', { data: { type: 'SKIP_WAITING' } });
  expect(skipWaiting).toHaveBeenCalledOnce();
});

it('mostra a notificação de teste com o ícone dentro do escopo do Capi', async () => {
  const texto = 'Funcionou! Toque para abrir o Capi';
  await disparar('push', { data: { text: () => texto } });
  expect(showNotification).toHaveBeenCalledWith('Capi', { body: texto, icon: `${escopo}icone-192.png` });
});

it('o teste mostra o texto calculado no aparelho', async () => {
  textoDoTeste.mockResolvedValueOnce('Funcionou! Restam R$ 372 até domingo.');
  await disparar('push', { data: { text: () => 'Funcionou! Toque para abrir o Capi' } });
  expect(showNotification).toHaveBeenCalledExactlyOnceWith('Capi', expect.objectContaining({ body: 'Funcionou! Restam R$ 372 até domingo.' }));
});

it('se o cálculo falhar ou demorar, a notificação sai com o texto recebido', async () => {
  const texto = 'Funcionou! Toque para abrir o Capi';
  textoDoTeste.mockRejectedValueOnce(new Error('banco indisponível'));
  await disparar('push', { data: { text: () => texto } });
  vi.useFakeTimers();
  textoDoTeste.mockReturnValueOnce(new Promise(() => {}));
  const espera = disparar('push', { data: { text: () => texto } });
  await vi.advanceTimersByTimeAsync(10_000);
  await espera;
  vi.useRealTimers();
  expect(showNotification).toHaveBeenCalledTimes(2);
  expect(showNotification).toHaveBeenLastCalledWith('Capi', expect.objectContaining({ body: texto }));
});

it('mostra um texto padrão quando o push chega sem dados', async () => {
  await disparar('push', {});
  expect(showNotification).toHaveBeenCalledWith('Capi', expect.objectContaining({ body: 'Toque para abrir o Capi' }));
});

it('mostra o pagamento com seu identificador para manter as notificações distintas', async () => {
  const texto = 'R$ 42,50 · Mercadinho — toque para categorizar';
  const data = { text: () => JSON.stringify({ id: 'pendente-1', texto }) };
  await disparar('push', { data });
  expect(showNotification).toHaveBeenCalledWith('Capi', { body: texto, icon: `${escopo}icone-192.png`, tag: 'pendente-1' });
});

it('troca o texto do pagamento pelo recibo e avisa o Capi aberto', async () => {
  const postMessage = vi.fn();
  matchAll.mockResolvedValueOnce([{ url: escopo, postMessage }]);
  textoDoRecibo.mockResolvedValueOnce('Padaria, R$ 12. Restam R$ 372 até domingo.');
  const dados = { id: 'p1', texto: 'Padaria, R$ 12,00. Toque para ver sua semana.', pagamento: { valor: '12,00', loja: 'Padaria' } };
  await disparar('push', { data: { text: () => JSON.stringify(dados) } });
  expect(textoDoRecibo).toHaveBeenCalledWith(dados, expect.any(String));
  expect(showNotification).toHaveBeenCalledExactlyOnceWith('Capi', expect.objectContaining({ body: 'Padaria, R$ 12. Restam R$ 372 até domingo.', tag: 'p1' }));
  expect(postMessage).toHaveBeenCalledWith({ tipo: 'gasto-salvo' });
});

it('omite dados inválidos da notificação', async () => {
  await disparar('push', { data: { text: () => '{"id":"pendente-1"}' } });
  expect(showNotification).toHaveBeenCalledWith('Capi', { body: 'Toque para abrir o Capi', icon: `${escopo}icone-192.png` });
});

it('fecha a notificação e foca uma janela do Capi que já está aberta', async () => {
  const close = vi.fn();
  const focus = vi.fn();
  const outraJanela = vi.fn();
  const postMessage = vi.fn();
  matchAll.mockResolvedValue([{ url: `${escopo}atalho`, focus, postMessage }, { url: escopo.replace('/capi/', '/outro/'), focus: outraJanela }]);
  await disparar('notificationclick', { notification: { close } });
  expect(close).toHaveBeenCalledOnce();
  expect(matchAll).toHaveBeenCalledWith({ type: 'window', includeUncontrolled: true });
  expect(focus).toHaveBeenCalledOnce();
  expect(postMessage).toHaveBeenCalledExactlyOnceWith({ tipo: 'buscar-pendentes-do-atalho' });
  expect(outraJanela).not.toHaveBeenCalled();
  expect(openWindow).not.toHaveBeenCalled();
});

it('abre o escopo do Capi se a janela existente for de outro app', async () => {
  matchAll.mockResolvedValue([{ url: escopo.replace('/capi/', '/capi-outro/'), focus: vi.fn() }]);
  await disparar('notificationclick', { notification: { close: vi.fn() } });
  expect(openWindow).toHaveBeenCalledExactlyOnceWith(escopo);
});

it('guarda o pdf.js e o worker dele no cache depois do primeiro download', () => {
  const rotaDoPdf = rotas.find((r): r is (c: { url: URL }) => boolean => typeof r === 'function');
  expect(rotaDoPdf).toBeDefined();
  const passa = (caminho: string) => rotaDoPdf!({ url: new URL(caminho, escopo) });
  expect(passa('assets/pdf-rELvHkft.js')).toBe(true);
  expect(passa('assets/pdf.worker.min-B5Yc7dP4.mjs')).toBe(true);
  expect(passa('assets/pdf.worker.min-B7U8ptvh.js')).toBe(true);
  expect(passa('assets/index-Ab12Cd34.js')).toBe(false);
  expect(passa('fatura.pdf')).toBe(false);
  expect(passa('https://outro.site/assets/pdf-rELvHkft.js')).toBe(false);
});

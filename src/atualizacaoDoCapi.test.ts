import { afterEach, expect, it, vi } from 'vitest';
import { acompanharAtualizacao, mostraAvisoDeNovaVersao, procurarAtualizacao, type AtualizacaoDoCapi } from './atualizacaoDoCapi';

afterEach(() => vi.unstubAllGlobals());

function montarAmbiente({ waiting = null as object | null, onLine = true } = {}) {
  const anterior = {};
  const registro = Object.assign(new EventTarget(), {
    active: anterior,
    waiting,
    installing: null as (EventTarget & { state: string }) | null,
    update: vi.fn(async () => {}),
  });
  const serviceWorker = Object.assign(new EventTarget(), {
    controller: anterior as object | null,
    ready: Promise.resolve(registro),
    getRegistration: vi.fn(async () => registro),
  });
  const reload = vi.fn();
  const documento = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('navigator', { serviceWorker, onLine });
  vi.stubGlobal('window', Object.assign(new EventTarget(), { location: { reload }, setTimeout, clearTimeout, setInterval, clearInterval }));
  vi.stubGlobal('document', documento);
  return { registro, serviceWorker, reload, documento };
}

it('preserva o rascunho aberto durante a ativação e oferece atualizar de novo ao fechar o Novo gasto', async () => {
  const proxima = { postMessage: vi.fn() };
  const { registro, serviceWorker, reload } = montarAmbiente({ waiting: proxima });
  const estados: (AtualizacaoDoCapi | null)[] = [];
  let temRascunho = true;
  const parar = acompanharAtualizacao((atualizacao) => estados.push(atualizacao), () => !temRascunho);
  try {
    await serviceWorker.ready;
    const pronta = estados.at(-1);
    expect(pronta).toMatchObject({ aplicando: false });
    pronta?.aplicar();
    expect(proxima.postMessage).not.toHaveBeenCalled();

    temRascunho = false;
    pronta?.aplicar();
    expect(proxima.postMessage).toHaveBeenCalledOnce();
    temRascunho = true;
    registro.waiting = null;
    serviceWorker.controller = proxima;
    serviceWorker.dispatchEvent(new Event('controllerchange'));
    expect(reload).not.toHaveBeenCalled();

    temRascunho = false;
    expect(estados.at(-1)).toMatchObject({ aplicando: false });
    estados.at(-1)?.aplicar();
    expect(reload).toHaveBeenCalledOnce();
  } finally {
    parar();
  }
});

it('ao tocar em Atualizar, manda SKIP_WAITING e recarrega quando a versão nova assume', async () => {
  const proxima = { postMessage: vi.fn() };
  const { serviceWorker, reload } = montarAmbiente({ waiting: proxima });
  const estados: (AtualizacaoDoCapi | null)[] = [];
  const parar = acompanharAtualizacao((a) => estados.push(a), () => true);
  try {
    await serviceWorker.ready;
    estados.at(-1)?.aplicar();
    expect(proxima.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
    expect(estados.at(-1)).toMatchObject({ aplicando: true });
    serviceWorker.controller = proxima;
    serviceWorker.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledOnce();
  } finally {
    parar();
  }
});

it('avisa a nova versão assim que ela termina de instalar', async () => {
  const { registro, serviceWorker } = montarAmbiente();
  const estados: (AtualizacaoDoCapi | null)[] = [];
  const parar = acompanharAtualizacao((a) => estados.push(a), () => true);
  try {
    await serviceWorker.ready;
    expect(estados.at(-1)).toBeNull();
    const instalando = Object.assign(new EventTarget(), { state: 'installing', postMessage: vi.fn() });
    registro.installing = instalando;
    registro.dispatchEvent(new Event('updatefound'));
    expect(estados.at(-1)).toBeNull();
    registro.installing = null;
    registro.waiting = instalando;
    instalando.state = 'installed';
    instalando.dispatchEvent(new Event('statechange'));
    expect(estados.at(-1)).toMatchObject({ aplicando: false });
  } finally {
    parar();
  }
});

it('procura versão nova ao abrir o app e ao voltar ao primeiro plano', async () => {
  const { registro, serviceWorker, documento } = montarAmbiente();
  const parar = acompanharAtualizacao(() => {}, () => true);
  try {
    await serviceWorker.ready;
    await Promise.resolve();
    expect(registro.update).toHaveBeenCalledTimes(1);
    await new Promise((r) => setTimeout(r, 0));
    documento.visibilityState = 'hidden';
    documento.dispatchEvent(new Event('visibilitychange'));
    expect(registro.update).toHaveBeenCalledTimes(1);
    documento.visibilityState = 'visible';
    documento.dispatchEvent(new Event('visibilitychange'));
    expect(registro.update).toHaveBeenCalledTimes(2);
  } finally {
    parar();
  }
});

it('procurar na hora diz que há versão nova quando uma já espera', async () => {
  montarAmbiente({ waiting: {} });
  expect(await procurarAtualizacao()).toBe('nova');
});

it('procurar na hora baixa e espera a versão nova terminar de instalar', async () => {
  const { registro } = montarAmbiente();
  const instalando = Object.assign(new EventTarget(), { state: 'installing' });
  registro.update.mockImplementation(async () => { registro.installing = instalando; });
  const resultado = procurarAtualizacao();
  await new Promise((r) => setTimeout(r, 0));
  registro.installing = null;
  registro.waiting = instalando;
  instalando.state = 'installed';
  instalando.dispatchEvent(new Event('statechange'));
  expect(await resultado).toBe('nova');
});

it('procurar na hora diz que está em dia quando não há versão nova', async () => {
  montarAmbiente();
  expect(await procurarAtualizacao()).toBe('em-dia');
});

it('procurar na hora sem internet não tenta baixar', async () => {
  const { registro } = montarAmbiente({ onLine: false });
  expect(await procurarAtualizacao()).toBe('sem-conexao');
  expect(registro.update).not.toHaveBeenCalled();
});

it('procurar na hora num navegador sem service worker diz que não dá', async () => {
  vi.stubGlobal('navigator', { onLine: true });
  expect(await procurarAtualizacao()).toBe('indisponivel');
});

it('o aviso de nova versão some com o Novo gasto aberto, com outro aviso na tela ou depois de dispensado', () => {
  const atualizacao = { aplicar: () => {}, aplicando: false };
  expect(mostraAvisoDeNovaVersao({ atualizacao, folhaAberta: false, outroAvisoNaTela: false, dispensado: false })).toBe(true);
  expect(mostraAvisoDeNovaVersao({ atualizacao: null, folhaAberta: false, outroAvisoNaTela: false, dispensado: false })).toBe(false);
  expect(mostraAvisoDeNovaVersao({ atualizacao, folhaAberta: true, outroAvisoNaTela: false, dispensado: false })).toBe(false);
  expect(mostraAvisoDeNovaVersao({ atualizacao, folhaAberta: false, outroAvisoNaTela: true, dispensado: false })).toBe(false);
  expect(mostraAvisoDeNovaVersao({ atualizacao, folhaAberta: false, outroAvisoNaTela: false, dispensado: true })).toBe(false);
});

it('o aviso volta enquanto atualiza, mesmo depois de dispensado', () => {
  const atualizacao = { aplicar: () => {}, aplicando: true };
  expect(mostraAvisoDeNovaVersao({ atualizacao, folhaAberta: false, outroAvisoNaTela: false, dispensado: true })).toBe(true);
});

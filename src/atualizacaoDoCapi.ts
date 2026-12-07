export type AtualizacaoDoCapi = { aplicar: () => void; aplicando: boolean };

/** O aviso "Nova versão do Capi" fica fora do caminho do rascunho e dos outros avisos. */
export function mostraAvisoDeNovaVersao({ atualizacao, folhaAberta, outroAvisoNaTela, dispensado }: {
  atualizacao: AtualizacaoDoCapi | null; folhaAberta: boolean; outroAvisoNaTela: boolean; dispensado: boolean;
}): boolean {
  if (!atualizacao || folhaAberta) return false;
  if (atualizacao.aplicando) return true;
  return !dispensado && !outroAvisoNaTela;
}

export type ResultadoDaProcura = 'nova' | 'em-dia' | 'sem-conexao' | 'indisponivel';

const ESPERA_DA_INSTALACAO = 30_000;

function esperarInstalar(worker: ServiceWorker): Promise<void> {
  return new Promise((resolver) => {
    const prazo = setTimeout(terminar, ESPERA_DA_INSTALACAO);
    function terminar() {
      clearTimeout(prazo);
      worker.removeEventListener('statechange', aoMudar);
      resolver();
    }
    function aoMudar() {
      if (worker.state !== 'installing') terminar();
    }
    worker.addEventListener('statechange', aoMudar);
  });
}

/** Procura uma versão nova agora (botão "Atualizar Capi" de Ajustes). Não toca nos dados. */
export async function procurarAtualizacao(): Promise<ResultadoDaProcura> {
  const worker = navigator.serviceWorker;
  if (!worker) return 'indisponivel';
  const registro = await worker.getRegistration().catch(() => undefined);
  if (!registro) return 'indisponivel';
  if (registro.waiting) return 'nova';
  if (!navigator.onLine) return 'sem-conexao';
  try {
    await registro.update();
  } catch {
    return 'sem-conexao';
  }
  const instalando = registro.installing;
  if (instalando) await esperarInstalar(instalando);
  return registro.waiting ? 'nova' : 'em-dia';
}

export function acompanharAtualizacao(
  aoMudar: (atualizacao: AtualizacaoDoCapi | null) => void,
  podeRecarregar: () => boolean,
): () => void {
  const worker = navigator.serviceWorker;
  if (!worker) return () => {};

  let registro: ServiceWorkerRegistration | undefined;
  let instalando: ServiceWorker | null = null;
  let versaoDaPagina = worker.controller;
  let verificando = false;
  let encerrar = false;
  let prazo: number | undefined;
  let emAtivacao: ServiceWorker | null = null;

  const versaoMudou = () => Boolean(versaoDaPagina && worker.controller && worker.controller !== versaoDaPagina);
  const atualizarBotao = () => {
    const pronta = versaoMudou() || Boolean(registro?.waiting);
    aoMudar(pronta ? { aplicar, aplicando: prazo !== undefined } : null);
  };

  function aplicar() {
    if (prazo !== undefined || !podeRecarregar()) return;
    if (versaoMudou()) {
      window.location.reload();
      return;
    }
    const proxima = registro?.waiting;
    if (!proxima) return;
    emAtivacao = proxima;
    prazo = window.setTimeout(() => {
      prazo = undefined;
      emAtivacao = null;
      atualizarBotao();
    }, 15_000);
    try {
      proxima.postMessage({ type: 'SKIP_WAITING' });
    } catch {
      window.clearTimeout(prazo);
      prazo = undefined;
      emAtivacao = null;
    }
    atualizarBotao();
  }

  const mudouControle = () => {
    if (emAtivacao && (worker.controller === emAtivacao || versaoMudou())) {
      window.clearTimeout(prazo);
      emAtivacao = null;
      prazo = undefined;
      if (podeRecarregar()) {
        window.location.reload();
        return;
      }
    }
    versaoDaPagina ??= worker.controller;
    atualizarBotao();
  };

  const observarInstalacao = () => {
    instalando?.removeEventListener('statechange', atualizarBotao);
    instalando = registro?.installing ?? null;
    instalando?.addEventListener('statechange', atualizarBotao);
    atualizarBotao();
  };
  const verificar = () => {
    if (!registro || verificando || !navigator.onLine || document.visibilityState === 'hidden') return;
    verificando = true;
    void registro.update().catch(() => {}).finally(() => {
      verificando = false;
      if (!encerrar) atualizarBotao();
    });
  };

  worker.addEventListener('controllerchange', mudouControle);
  window.addEventListener('focus', verificar);
  window.addEventListener('online', verificar);
  document.addEventListener('visibilitychange', verificar);
  const intervalo = window.setInterval(verificar, 15 * 60_000);
  void worker.ready.then((pronto) => {
    if (encerrar) return;
    registro = pronto;
    versaoDaPagina ??= pronto.active;
    registro.addEventListener('updatefound', observarInstalacao);
    observarInstalacao();
    verificar();
  });
  return () => {
    encerrar = true;
    worker.removeEventListener('controllerchange', mudouControle);
    window.removeEventListener('focus', verificar);
    window.removeEventListener('online', verificar);
    document.removeEventListener('visibilitychange', verificar);
    registro?.removeEventListener('updatefound', observarInstalacao);
    instalando?.removeEventListener('statechange', atualizarBotao);
    window.clearInterval(intervalo);
    window.clearTimeout(prazo);
  };
}

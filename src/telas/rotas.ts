// Rotas simples pelo caminho do endereço, relativas à base do app (/capi/ no GitHub Pages).

const ROTAS = ['lancar', 'ajustes', 'atalho', 'categorias', 'lojas-aprendidas', 'onboarding', 'diagnostico', 'tetos', 'fixos', 'cartoes', 'metas', 'dividas', 'assinaturas', 'fatura', 'importar-fatura', 'lancamentos-da-fatura', 'conferir', 'gastos', 'posso-comprar', 'parametros', 'checkin', 'backup', 'instalar', 'compra-online', 'meu-uso'] as const;

/** Telas que saíram do app. O endereço antigo, guardado em algum Atalho, abre o Início. */
const RETIRADAS: readonly string[] = ['lembretes', 'dia-do-pagamento', 'fechamento', 'ese', 'analise', 'calendario'];

export type Rota = 'inicio' | 'nao-encontrada' | typeof ROTAS[number];

export function rotaAtual(): Rota {
  const base = import.meta.env.BASE_URL;
  const caminho = window.location.pathname.startsWith(base) ? window.location.pathname.slice(base.length) : window.location.pathname;
  const nome = caminho.replace(/^\/+|\/+$/g, '');
  if (nome === '' || nome === 'index.html' || RETIRADAS.includes(nome)) return 'inicio';
  return (ROTAS as readonly string[]).includes(nome) ? (nome as Rota) : 'nao-encontrada';
}

export function enderecoDaRota(rota: Rota): string {
  return `${import.meta.env.BASE_URL}${rota === 'inicio' || rota === 'nao-encontrada' ? '' : rota}`;
}

interface EstadoDaTela {
  /** Rolagem da tela, guardada ao sair dela. */
  y?: number;
  /** A tela foi aberta de dentro do app: dá para voltar no histórico. */
  dentro?: boolean;
}

const estado = () => (window.history.state ?? {}) as EstadoDaTela;

export function navegar(rota: Rota, substituir = false): void {
  const url = enderecoDaRota(rota);
  if (substituir) {
    window.history.replaceState({ ...estado(), y: 0 }, '', url);
  } else {
    window.history.replaceState({ ...estado(), y: window.scrollY }, '');
    window.history.pushState({ dentro: true, y: 0 }, '', url);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}

/** Volta para a tela de onde veio; quem abriu pelo endereço vai para o destino padrão. */
export function voltar(padrao: Rota): void {
  if (estado().dentro) window.history.back();
  else navegar(padrao, true);
}

/** A rolagem que a tela atual tinha quando foi deixada. */
export function rolagemSalva(): number {
  return estado().y ?? 0;
}

/** Endereço completo do app, para montar a URL do Atalho. */
export function enderecoCompleto(rota: Rota): string {
  return new URL(enderecoDaRota(rota), window.location.origin).toString();
}

export { ROTAS };

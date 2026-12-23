// Rotas simples pelo caminho do endereço, relativas à base do app (/capi/ no GitHub Pages).

const ROTAS = ['lancar', 'ajustes', 'atalho', 'categorias', 'lojas-aprendidas', 'onboarding', 'diagnostico', 'analise', 'fixos', 'cartoes', 'metas', 'dividas', 'assinaturas', 'fatura', 'importar-fatura', 'lancamentos-da-fatura', 'conferir', 'gastos', 'posso-comprar', 'parametros', 'calendario', 'fechamento', 'checkin', 'dia-do-pagamento', 'lembretes', 'backup', 'ese', 'instalar', 'meu-uso'] as const;

export type Rota = 'inicio' | 'nao-encontrada' | typeof ROTAS[number];

export function rotaAtual(): Rota {
  const base = import.meta.env.BASE_URL;
  const caminho = window.location.pathname.startsWith(base) ? window.location.pathname.slice(base.length) : window.location.pathname;
  const nome = caminho.replace(/^\/+|\/+$/g, '');
  if (nome === '' || nome === 'index.html') return 'inicio';
  return (ROTAS as readonly string[]).includes(nome) ? (nome as Rota) : 'nao-encontrada';
}

export function enderecoDaRota(rota: Rota): string {
  return `${import.meta.env.BASE_URL}${rota === 'inicio' || rota === 'nao-encontrada' ? '' : rota}`;
}

export function navegar(rota: Rota, substituir = false): void {
  const url = enderecoDaRota(rota);
  if (substituir) window.history.replaceState(null, '', url);
  else window.history.pushState(null, '', url);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

/** Endereço completo do app, para montar a URL do Atalho. */
export function enderecoCompleto(rota: Rota): string {
  return new URL(enderecoDaRota(rota), window.location.origin).toString();
}

export { ROTAS };

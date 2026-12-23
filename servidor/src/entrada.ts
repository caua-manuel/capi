export interface Inscricao {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export interface Pagamento {
  valor: number;
  loja: string;
  /** Nome do cartão ("Cartão ou Tíquete" no Atalho). Opcional. */
  cartao?: string;
  /** Qual automação mandou: "aviso" é a do aviso do banco. Ausente: a de Transação. */
  fonte?: 'aviso';
}

export interface Pendente {
  id: string;
  valor: string;
  loja: string;
  cartao?: string;
  /** Quando a ponte recebeu o pagamento, em milissegundos. */
  em?: number;
  fonte?: 'aviso';
}

export const ORIGEM_DO_APP = 'https://caua-manuel.github.io';
const TAMANHO_MAXIMO_DO_CORPO = 4096;
const CODIGO_DO_APARELHO = /^[\w-]{42}[AEIMQUYcgkosw048]$/;

export function objeto(dado: unknown): dado is Record<string, unknown> {
  return typeof dado === 'object' && dado !== null && !Array.isArray(dado);
}

export function codigoValido(dado: unknown): dado is string {
  return typeof dado === 'string' && CODIGO_DO_APARELHO.test(dado);
}

export async function lerCorpo(request: Request, limite = TAMANHO_MAXIMO_DO_CORPO): Promise<unknown> {
  if (!request.body || request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json') return null;
  const leitor = request.body.getReader();
  const bytes = new Uint8Array(limite);
  let tamanho = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    if (tamanho + value.length > bytes.length) {
      await leitor.cancel();
      return null;
    }
    bytes.set(value, tamanho);
    tamanho += value.length;
  }
  try {
    return JSON.parse(new TextDecoder('utf-8', { fatal: true, ignoreBOM: false }).decode(bytes.subarray(0, tamanho)));
  } catch {
    return null;
  }
}

export function lerInscricao(dado: unknown): Inscricao | null {
  if (!objeto(dado) || typeof dado.endpoint !== 'string' || !objeto(dado.keys)) return null;
  const { p256dh, auth } = dado.keys;
  if (typeof p256dh !== 'string' || !/^B[\w-]{85}[AEIMQUYcgkosw048]$/.test(p256dh)) return null;
  if (typeof auth !== 'string' || !/^[\w-]{21}[AQgw]$/.test(auth)) return null;

  const url = URL.parse(dado.endpoint);
  if (url?.protocol !== 'https:' || !url.hostname.endsWith('.push.apple.com')) return null;
  if (url.username || url.password || url.port || url.hash) return null;
  return { endpoint: url.href, keys: { p256dh, auth } };
}

export async function hashDoCodigo(codigo: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(codigo));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function valorEmCentavos(dado: unknown): number | null {
  if (typeof dado !== 'string' && typeof dado !== 'number') return null;
  const bruto = String(dado);
  if (/[-−]/.test(bruto) || /^\s*\([^)]*\)\s*$/.test(bruto)) return null;
  if (typeof dado === 'number' && !/^\d+(?:\.\d{1,2})?$/.test(bruto)) return null;

  const texto = bruto.replace(/[^\d.,]/g, '');
  const decimal = /[.,](\d{1,2})$/.exec(texto);
  const inteiro = texto.slice(0, decimal?.index ?? texto.length).replace(/[.,]/g, '');
  const fracao = decimal?.[1] ?? '';
  const valor = Number(inteiro + fracao.padEnd(2, '0'));
  return Number.isSafeInteger(valor) && valor > 0 ? valor : null;
}

export function lerPagamento(dado: unknown): Pagamento | null {
  if (!objeto(dado) || typeof dado.loja !== 'string' || dado.loja.length > 60) return null;
  const loja = limparTexto(dado.loja);
  const valor = valorEmCentavos(dado.valor);
  if (valor === null || !loja) return null;
  // O cartão é opcional: se vier estranho, o pagamento entra sem ele (e vai para o cartão padrão).
  const cartao = typeof dado.cartao === 'string' && dado.cartao.length <= 60 ? limparTexto(dado.cartao) : '';
  return { valor, loja, ...(cartao ? { cartao } : {}), ...(dado.fonte === 'aviso' ? { fonte: 'aviso' as const } : {}) };
}

function limparTexto(texto: string): string {
  return texto.replace(/\p{Bidi_Control}/gu, '').replace(/[\s\p{Cc}]+/gu, ' ').trim();
}

export function centavosParaTexto(valor: number, agrupar = false): string {
  const reais = Math.floor(valor / 100);
  return `${agrupar ? reais.toLocaleString('pt-BR') : reais},${String(valor % 100).padStart(2, '0')}`;
}

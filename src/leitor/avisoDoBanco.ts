// Aviso de compra do banco (ADR 0003, #143). O Atalhos separa o valor e a Loja no próprio iPhone com
// estas expressões: o texto do aviso nunca sai do aparelho.

/** "42,90" em "Compra de R$ 42,90 aprovada…". */
export const REGEX_DO_VALOR = '(?<=R\\$\\s?)[\\d.]+,\\d{2}';

/** O nome depois de "em", "no" ou "na", até o fim da frase ou a próxima informação. */
export const REGEX_DA_LOJA = '(?<=\\b(?:em|no|na) )(?!valor|cart|dia |cr[eé]dito|d[eé]bito|final|\\d)[^.,\\n]+?(?=\\s+(?:para|com|de R|no cart|cart|às|as \\d|em \\d|no dia|foi)|[.,\\n]|$)';

/** O que o Atalho vai entender de um aviso, para a pessoa conferir antes de montar. */
export function lerAvisoDoBanco(texto: string): { valor: string; loja: string } | null {
  const valor = new RegExp(REGEX_DO_VALOR, 'u').exec(texto)?.[0];
  const loja = new RegExp(REGEX_DA_LOJA, 'u').exec(texto)?.[0]?.trim();
  return valor && loja ? { valor, loja } : null;
}

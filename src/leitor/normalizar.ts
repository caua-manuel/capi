/** Minúsculas, sem acento e com espaços simples: a chave das Regras de estabelecimento. */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Descarta o identificador numérico que alguns cartões acrescentam à Loja. */
export function chaveDaLoja(loja: string): string {
  return normalizar(loja).replace(/(?:\s+\d+|\s*\*+\s*\d+)+$/, '').trim();
}

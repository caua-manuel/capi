/** O texto do valor depois de uma tecla: dígito, "," ou "apagar". */
export function digitar(texto: string, tecla: string): string {
  if (tecla === 'apagar') return texto.slice(0, -1);
  const [inteiro = '', centavos] = texto.split(',');
  if (tecla === ',') return centavos === undefined ? `${inteiro || '0'},` : texto;
  if (!/^\d$/.test(tecla)) return texto;
  if (centavos !== undefined) return centavos.length < 2 ? texto + tecla : texto;
  if (inteiro === '0') return tecla;
  return inteiro.length < 6 ? inteiro + tecla : texto;
}

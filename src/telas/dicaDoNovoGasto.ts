/** Por que "Salvar gasto" ainda está apagado, em poucas palavras. Nulo quando não há o que dizer. */
export function dicaParaSalvar({ texto, valor }: { texto: string; valor: number | null }): string | null {
  if (!texto.trim()) return null;
  if (valor === null || valor <= 0) return 'Escreva o valor, por exemplo banca 12';
  return null;
}

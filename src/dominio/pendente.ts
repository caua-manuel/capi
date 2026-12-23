export interface PendenteDoAtalho {
  id: string;
  valor: number;
  loja: string;
  /** Desfeito no aparelho, aguarda revisão mesmo se a Loja for conhecida. */
  revisar?: boolean;
  /** Nome do cartão que o Atalho mandou ("Cartão ou Tíquete"), quando mandou. */
  cartao?: string;
  /** Quando o pagamento chegou à ponte, em milissegundos. A ponte antiga não manda. */
  em?: number;
  /** Veio do aviso do banco (compra online). Ausente: da automação de Transação. */
  fonte?: 'aviso';
}

/** A data da compra no fuso do aparelho, AAAA-MM-DD. */
export function dataDoPagamento({ em }: PendenteDoAtalho): string | undefined {
  if (em === undefined) return undefined;
  const d = new Date(em);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

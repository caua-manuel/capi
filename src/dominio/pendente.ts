export interface PendenteDoAtalho {
  id: string;
  valor: number;
  loja: string;
  /** Desfeito no aparelho, aguarda revisão mesmo se a Loja for conhecida. */
  revisar?: boolean;
  /** Nome do cartão que o Atalho mandou ("Cartão ou Tíquete"), quando mandou. */
  cartao?: string;
}

export interface PendenteDoAtalho {
  id: string;
  valor: number;
  loja: string;
  /** Desfeito no aparelho, aguarda revisão mesmo se a Loja for conhecida. */
  revisar?: boolean;
}

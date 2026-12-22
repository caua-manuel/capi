import type { Centavos } from '../motor/dinheiro';

/**
 * Diferença entre o que o banco mostra na Fatura aberta e o que o Capi tem. Positivo: faltavam
 * gastos no Capi. O inicial corrige o começo do ciclo; os outros descontam da semana da data.
 */
export interface AjusteDaFatura {
  id: string;
  cartaoId: string;
  /** Dia em que a pessoa informou o valor, AAAA-MM-DD. */
  data: string;
  valor: Centavos;
  inicial?: boolean;
}

/** O Limite da Fatura confirmado. O histórico mantém os ciclos fechados como estavam. */
export interface LimiteDaFatura {
  /** Dia em que a pessoa confirmou, AAAA-MM-DD. Vale para o ciclo desse dia em diante. */
  aPartirDe: string;
  valor: Centavos;
}

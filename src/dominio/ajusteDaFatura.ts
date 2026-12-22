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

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

/** De onde sai o que passou do Limite: das próximas semanas ou do que ia guardar. */
export type RespostaDoEstouro = 'semanas' | 'guardar';

/** Uma resposta por Fatura fechada; a chave é a data do fechamento. */
export type RespostasDoEstouro = Readonly<Record<string, RespostaDoEstouro>>;

/** Uma comparação com o valor que o banco mostrou. */
export interface Conferencia {
  cartaoId: string;
  data: string;
}

/** O que a pessoa contou no primeiro dia e o Capi não tinha como saber. */
export interface ComecoDoUso {
  cartaoId: string;
  /** O primeiro dia, AAAA-MM-DD. */
  em: string;
  /** Fatura que já fechou e ainda vai ser paga. */
  faturaFechada: Centavos;
  /** Assinaturas e Parcelas que ainda entram na Fatura aberta. */
  aCair: Centavos;
}

import type { Centavos } from '../motor/dinheiro';

export type OrigemDoLancamento = 'manual' | 'applepay' | 'importacao';

export function lojaPreenchida(loja: string): string {
  const nome = loja.trim();
  return nome === 'Sem nome' ? '' : nome;
}

export interface Lancamento {
  id: string;
  valor: Centavos;
  loja: string;
  categoriaId: string;
  /** A pessoa ainda não escolheu a Categoria. Enquanto isso, o gasto conta em Outros. */
  semCategoria?: true;
  /** Data da compra, AAAA-MM-DD. */
  data: string;
  origem: OrigemDoLancamento;
  /** Momento do registro, ISO. */
  criadoEm: string;
  /** Linha da Fatura que este Lançamento representa, depois da Conciliação ou Importação. */
  idDaLinha?: string;
  /** Parcela "x/y", quando veio de uma compra parcelada. */
  parcela?: { atual: number; total: number };
  /** Compra parcelada digitada à mão: todas as Parcelas apontam para o id da primeira. */
  compraId?: string;
  /** Cartão em que foi pago. Ausente: o cartão padrão. */
  cartaoId?: string;
  /** Quando o pagamento chegou à ponte e por quais automações, para a mesma compra não entrar duas vezes. */
  pago?: { em: number; fontes: ('transacao' | 'aviso')[] };
}

/** O Lançamento com a Categoria escolhida: deixa de esperar. */
export function comCategoria(lancamento: Lancamento, categoriaId: string): Lancamento {
  const { semCategoria: _esperava, ...resto } = lancamento;
  return { ...resto, categoriaId };
}

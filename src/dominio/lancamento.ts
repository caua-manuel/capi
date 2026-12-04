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
}

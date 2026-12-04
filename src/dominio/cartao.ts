// O cartão de crédito do Usuário. O Capi aceita vários; os gastos manuais e do Apple Pay
// vão para o cartão padrão quando não se sabe de qual cartão são.

export type Banco = 'picpay' | 'inter' | 'nubank' | 'itau' | 'bradesco' | 'santander' | 'c6' | 'bb' | 'caixa' | 'outro';

export const NOMES_DOS_BANCOS: Record<Banco, string> = {
  picpay: 'PicPay', inter: 'Inter', nubank: 'Nubank', itau: 'Itaú', bradesco: 'Bradesco',
  santander: 'Santander', c6: 'C6', bb: 'Banco do Brasil', caixa: 'Caixa', outro: 'Outro banco',
};

export interface Cartao {
  id: string;
  /** Como o Usuário chama o cartão, por exemplo "Nubank" ou "Itaú da Ana". */
  nome: string;
  banco: Banco;
  diaDeFechamento: number;
  diaDeVencimento: number;
}

/** Só as datas: o que o ciclo da Fatura precisa. */
export type DatasDoCartao = Pick<Cartao, 'diaDeFechamento' | 'diaDeVencimento'>;

/** Os cartões cadastrados e qual é o padrão (nulo só quando não há nenhum). */
export interface CartoesDoUsuario {
  cartoes: Cartao[];
  padrao: string | null;
}

/** O cartão que recebe os dados de antes dos vários cartões. */
export const ID_DO_CARTAO_PRINCIPAL = 'principal';

export function cartaoPrincipal(datas: DatasDoCartao, banco: Banco = 'outro'): Cartao {
  return { id: ID_DO_CARTAO_PRINCIPAL, nome: 'Principal', banco, ...datas };
}

/**
 * De qual cartão é um Lançamento ou uma Fatura: o cartão gravado nele, se ainda existir;
 * senão, o padrão.
 */
export function cartaoDe(cartaoId: string | undefined, c: CartoesDoUsuario): string | null {
  if (cartaoId && c.cartoes.some((x) => x.id === cartaoId)) return cartaoId;
  return c.padrao;
}

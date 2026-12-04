// Escolhe o leitor da Fatura em PDF. Com PDF do PicPay, tenta primeiro o leitor dele, que
// confere cada Subtotal e o Total geral impresso. Se ele não fechar as contas, ou se o banco
// for outro, vale o leitor genérico: a pessoa confere o total na Tela. Nunca termina num erro sem saída.

import { lerFaturaGenerica, type LeituraGenerica, type LinhaLida } from './generico';
import type { PaginaDoPdf } from './pdf';
import { lerFaturaPicPay } from './picpayPdf';

export interface ResultadoDaLeitura {
  leitor: 'picpay' | 'generico';
  leitura: LeituraGenerica;
  /** O leitor do banco já bateu a soma com o total impresso. */
  conferida: boolean;
}

export function lerFatura(paginas: readonly PaginaDoPdf[]): ResultadoDaLeitura {
  const generica = lerFaturaGenerica(paginas);
  if (generica.banco === 'picpay') {
    const picpay = lerFaturaPicPay(paginas);
    if (picpay.fatura && picpay.erros.length === 0 && picpay.total.impresso !== null) {
      const { fechamento, vencimento } = picpay.fatura;
      const linhas = picpay.fatura.linhas.map((l): LinhaLida => {
        const lida: LinhaLida = {
          dia: Number(l.data.slice(8, 10)), mes: Number(l.data.slice(5, 7)), ano: Number(l.data.slice(0, 4)),
          loja: l.loja, valor: l.valor, tipo: l.tipo,
        };
        if (l.parcela) lida.parcela = l.parcela;
        if (l.emDolar) lida.emDolar = true;
        return lida;
      });
      const total = picpay.total.impresso;
      return {
        leitor: 'picpay',
        conferida: true,
        leitura: { banco: 'picpay', fechamento, vencimento, linhas, totais: [total], totalSugerido: total, ignoradas: picpay.pagamentosIgnorados },
      };
    }
  }
  return { leitor: 'generico', leitura: generica, conferida: false };
}

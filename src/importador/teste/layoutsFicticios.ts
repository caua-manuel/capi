// PDFs fictícios em layouts comuns de faturas de cartão no Brasil, para testar o leitor
// genérico. Nomes de loja e valores são inventados; nenhum vem de uma fatura real.

import { gerarPdf } from './pdfFicticio';

type Pedaco = [x: number, texto: string];
/** Uma linha impressa: a altura (y, de cima para baixo em pontos) e os pedaços nela. */
type LinhaImpressa = [y: number, pedacos: Pedaco[]];

const ALTURA = 841.88;

function pagina(linhas: LinhaImpressa[]) {
  return linhas.flatMap(([y, pedacos]) => pedacos.map(([x, texto]) => ({ x, y: ALTURA - y, texto, tamanho: 9 })));
}

export const pdfDe = (...paginas: LinhaImpressa[][]) => gerarPdf(paginas.map(pagina));

/** Lançamentos um embaixo do outro, a partir de `y`, com data, Loja e valor em colunas. */
export function tabela(y: number, linhas: [data: string, loja: string, valor: string][], x = { data: 40, loja: 95, valor: 480 }): LinhaImpressa[] {
  return linhas.map(([data, loja, valor], i) => [y + i * 14, [[x.data, data], [x.loja, loja], [x.valor, valor]]]);
}

/** Uma coluna, com rótulo e data na mesma linha e o total com o valor na linha de baixo. */
export function umaColuna(): Uint8Array {
  return pdfDe([
    [40, [[40, 'Cartão Itaú Fictício Platinum']]],
    [60, [[40, 'Vencimento: 10/11/2026'], [300, 'Fechamento: 01/11/2026']]],
    [80, [[40, 'Saldo anterior'], [480, '1.000,00']]],
    ...tabela(110, [
      ['20/10', 'PAGAMENTO EFETUADO', '-1.000,00'],
      ['05/10', 'MERCADO FICTICIO', '230,15'],
      ['07/10', 'LOJA DE ROUPA FICT 03/10', '89,90'],
      ['09/10', 'POSTO EXEMPLO', '1.250,00'],
      ['12/10', 'APP DE MUSICA FICT', '21,90'],
    ]),
    [200, [[40, 'Total da fatura']]],
    [214, [[40, 'R$ 1.591,95']]],
    [240, [[40, 'Limite total'], [480, '5.000,00']]],
    [254, [[40, 'Encargos financeiros'], [480, '12,99']]],
    [268, [[40, '20/11/2026 Seu limite pode mudar sem aviso. Juros de 12,99% ao mês.']]],
  ]);
}

/** Duas colunas lado a lado, com o rótulo em cima e a data embaixo, em duas páginas. */
export function duasColunas(): Uint8Array {
  const esquerda = { data: 30, loja: 70, valor: 250 };
  const direita = { data: 310, loja: 350, valor: 530 };
  const lojas = (de: number, ate: number) =>
    Array.from({ length: ate - de + 1 }, (_, i): [string, string, string] => [`${String(((de + i) % 28) + 1).padStart(2, '0')}/09`, `LOJA FICT ${de + i}`, `${10 + de + i},00`]);
  return pdfDe(
    [
      [40, [[30, 'Santander Fictício']]],
      [60, [[30, 'Vencimento'], [200, 'Data de corte'], [400, 'Total a pagar']]],
      [74, [[30, '15/10/2026'], [200, '05/10/2026'], [400, 'R$ 561,00']]],
      ...tabela(110, lojas(1, 10), esquerda),
      ...tabela(110, lojas(11, 20), direita),
    ],
    [
      ...tabela(60, lojas(21, 25), esquerda),
      ...tabela(60, [['30/09', 'ESTORNO LOJA FICT 3', '-14,00'], ['30/09', 'PAGAMENTO RECEBIDO', '-500,00']], direita),
    ],
  );
}

/** Data com o mês por extenso ("12 SET", dia e mês em pedaços separados) e R$ antes do valor. */
export function mesPorExtenso(): Uint8Array {
  return pdfDe([
    [40, [[40, 'Nubank Fictício']]],
    [60, [[40, 'Data de vencimento: 10 JAN 2027'], [300, 'Fechamento: 03 JAN 2027']]],
    [90, [[40, '28'], [55, 'DEZ'], [95, 'Padaria Exemplo'], [470, 'R$ 18,50']]],
    [104, [[40, '30'], [55, 'DEZ'], [95, 'Loja de Eletro - Parcela 2/6'], [470, 'R$ 250,00']]],
    [118, [[40, '02'], [55, 'JAN'], [95, 'Estorno de Padaria Exemplo'], [470, '-R$ 18,50']]],
    [132, [[40, '02'], [55, 'JAN'], [95, 'Pagamento recebido'], [470, '-R$ 600,00']]],
    [160, [[40, 'Total desta fatura'], [470, 'R$ 250,00']]],
  ]);
}

/** Crédito com o sinal no fim ("50,00-"), datas com ano e só a melhor data de compra. */
export function creditoNoFim(): Uint8Array {
  return pdfDe([
    [40, [[40, 'C6 Bank Fictício']]],
    [60, [[40, 'Vencimento 20/08/2026'], [300, 'Melhor data de compra 13/08/2026']]],
    ...tabela(90, [
      ['01/08/26', 'FARMACIA EXEMPLO', '50,00'],
      ['03/08/26', 'FARMACIA EXEMPLO', '50,00-'],
      ['05/08/2026', 'CINEMA FICT PARC 01/02', '40,00'],
      ['06/08/2026', 'TAXI FICT', '32,40'],
    ]),
    [160, [[40, 'Valor total'], [480, '72,40']]],
  ]);
}

/** Compra internacional: US$ e R$ na mesma linha, e o IOF numa linha à parte. */
export function internacional(): Uint8Array {
  return pdfDe([
    [40, [[40, 'Bradesco Fictício']]],
    [60, [[40, 'Vencimento 05/03/2026'], [300, 'Fechamento 25/02/2026']]],
    ...tabela(90, [
      ['10/02', 'STREAMING EXEMPLO.COM', 'US$ 10,00 R$ 52,30'],
      ['10/02', 'IOF TRANSACAO EXTERIOR', '1,83'],
      ['14/02', 'LIVRARIA FICT', 'R$ 45,00'],
    ]),
    [150, [[40, 'Total geral'], [480, '99,13']]],
  ]);
}

/** Banco que o leitor não conhece, sem fechamento e sem total impresso. */
export function semDatasNemTotal(): Uint8Array {
  return pdfDe([
    [40, [[40, 'Cartão Fictício Qualquer']]],
    [60, [[40, 'Vencimento 12/05/2026']]],
    ...tabela(90, [
      ['02/04', 'MERCADO FICT', '100,00'],
      ['03/04', 'PADARIA FICT', '12,00'],
    ]),
  ]);
}

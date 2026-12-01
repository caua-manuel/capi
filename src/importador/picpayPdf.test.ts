import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extrairPaginas } from './pdf';
import { lerFaturaPicPay } from './picpayPdf';
import { gerarFaturaFicticia, gerarPdf, type CartaoFicticio, type CompraFicticia, type FaturaFicticia } from './teste/pdfFicticio';

// Tudo aqui é fictício: o PDF é gerado no layout do PicPay com nomes e valores inventados.

async function ler(bytes: Uint8Array) {
  const documento = await getDocument({ data: bytes, verbosity: 0 }).promise;
  return lerFaturaPicPay(await extrairPaginas(documento));
}

/** 123456 → "1.234,56", como o PicPay imprime. */
function impresso(centavos: number): string {
  const sinal = centavos < 0 ? '-' : '';
  const abs = Math.abs(centavos);
  const reais = String(Math.floor(abs / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sinal}${reais},${String(abs % 100).padStart(2, '0')}`;
}

const somaDe = (valores: number[]) => valores.reduce((a, b) => a + b, 0);

/** Muitas compras, para encher a coluna da esquerda, a da direita e passar de página. */
const comprasEmSerie = (quantidade: number): { compras: CompraFicticia[]; centavos: number[] } => {
  const centavos = Array.from({ length: quantidade }, (_, i) => 1000 + i * 37);
  centavos[5] = 105000; // um valor com milhar
  const compras = centavos.map((c, i) => ({
    data: `${String((i % 27) + 1).padStart(2, '0')}/02`,
    loja: `LOJA FICTICIA ${i + 1}`,
    valor: impresso(c),
  }));
  return { compras, centavos };
};

function faturaBase(quantidade = 30): { fatura: FaturaFicticia; total: number } {
  const primeiro: CartaoFicticio = {
    titulo: ['Picpay Card'],
    nacionais: [
      { data: '10/02', loja: 'ASSINATURA EXEMPLO', valor: '15,00' },
      { data: '12/02', loja: 'PAGAMENTO DE FATURA', valor: '-800,00' },
      { data: '13/02', loja: 'IOF COMPRA INTERNACIONAL', valor: '1,75' },
    ],
    subtotal: '16,75',
  };
  const { compras, centavos } = comprasEmSerie(quantidade);
  const subtotalSegundo = somaDe(centavos) + 5000;
  const segundo: CartaoFicticio = {
    titulo: ['FULANA D T SOUSA', 'Picpay Card final 0000'],
    nacionais: compras,
    internacionais: [{ data: '20/02', loja: 'SERVICO EXEMPLO.COM', dolar: '10,00', cambio: '5,00', reais: '50,00' }],
    subtotal: impresso(subtotalSegundo),
  };
  const total = 1675 + subtotalSegundo;
  return {
    fatura: { vencimento: '12/03/2026', fechamento: '03/03/2026', cartoes: [primeiro, segundo], totalGeral: impresso(total) },
    total,
  };
}

describe('Leitor do PDF da Fatura do PicPay', () => {
  it('lê as linhas das duas colunas e das várias páginas, na ordem, com o ano do fechamento', async () => {
    const { fatura } = faturaBase(60);
    const leitura = await ler(gerarFaturaFicticia(fatura));

    expect(leitura.erros).toEqual([]);
    expect(leitura.fatura?.fechamento).toBe('2026-03-03');
    expect(leitura.fatura?.vencimento).toBe('2026-03-12');
    const linhas = leitura.fatura!.linhas;
    // 2 do primeiro cartão (o pagamento fica de fora) + 60 nacionais + 1 internacional
    expect(linhas).toHaveLength(63);
    expect(linhas.slice(2, 5).map((l) => l.loja)).toEqual(['LOJA FICTICIA 1', 'LOJA FICTICIA 2', 'LOJA FICTICIA 3']);
    expect(linhas[61]?.loja).toBe('LOJA FICTICIA 60');
    expect(linhas[2]).toMatchObject({ data: '2026-02-01', valor: 1000, tipo: 'compra' });
    expect(linhas[7]).toMatchObject({ loja: 'LOJA FICTICIA 6', valor: 105000 });
  });

  it('ignora o PAGAMENTO DE FATURA e marca o IOF COMPRA INTERNACIONAL como IOF', async () => {
    const leitura = await ler(gerarFaturaFicticia(faturaBase().fatura));

    const lojas = leitura.fatura!.linhas.map((l) => l.loja);
    expect(lojas).not.toContain('PAGAMENTO DE FATURA');
    expect(leitura.pagamentosIgnorados).toBe(1);
    expect(leitura.fatura!.linhas[1]).toMatchObject({ loja: 'IOF COMPRA INTERNACIONAL', tipo: 'iof', valor: 175, data: '2026-02-13' });
  });

  it('a compra internacional entra em reais, com a Loja da linha de cima', async () => {
    const leitura = await ler(gerarFaturaFicticia(faturaBase().fatura));

    const internacional = leitura.fatura!.linhas.at(-1);
    expect(internacional).toMatchObject({ data: '2026-02-20', loja: 'SERVICO EXEMPLO.COM', valor: 5000, tipo: 'compra', emDolar: true });
  });

  it('a soma lida bate com cada Subtotal e com o Total geral', async () => {
    const { fatura, total } = faturaBase();
    const leitura = await ler(gerarFaturaFicticia(fatura));

    expect(leitura.erros).toEqual([]);
    expect(leitura.subtotais.map((s) => s.secao)).toEqual(['Picpay Card', 'Picpay Card final 0000']);
    expect(leitura.subtotais.every((s) => s.lido === s.impresso)).toBe(true);
    expect(leitura.total).toEqual({ lido: total, impresso: total });
  });

  it('Subtotal que não bate vira erro, com o valor lido e o impresso', async () => {
    const { fatura } = faturaBase();
    fatura.cartoes[0]!.subtotal = '20,00';
    const leitura = await ler(gerarFaturaFicticia(fatura));

    expect(leitura.erros).toContainEqual({ tipo: 'subtotal', secao: 'Picpay Card', lido: 1675, impresso: 2000 });
  });

  it('Total geral que não bate vira erro', async () => {
    const { fatura, total } = faturaBase();
    fatura.totalGeral = impresso(total + 1);
    const leitura = await ler(gerarFaturaFicticia(fatura));

    expect(leitura.erros).toEqual([{ tipo: 'total', lido: total, impresso: total + 1 }]);
  });

  it('ignora tudo o que vem depois do Total geral', async () => {
    const { fatura } = faturaBase();
    fatura.depoisDoTotal = ['15/02 LOJA DEPOIS DO TOTAL 99,99', 'Melhor data de compra 04 de março'];
    const leitura = await ler(gerarFaturaFicticia(fatura));

    expect(leitura.erros).toEqual([]);
    expect(leitura.fatura!.linhas.map((l) => l.loja)).not.toContain('LOJA DEPOIS DO TOTAL');
  });

  it('lê a Parcela escrita como "PARCELA x/y" ou só "x/y" no nome', async () => {
    const fatura: FaturaFicticia = {
      vencimento: '12/03/2026', fechamento: '03/03/2026', totalGeral: '300,00',
      cartoes: [{
        titulo: ['Picpay Card'], subtotal: '300,00',
        nacionais: [
          { data: '15/11', loja: 'LOJA DE MOVEIS PARCELA 4/10', valor: '100,00' },
          { data: '20/01', loja: 'LOJA DE ROUPAS 02/03', valor: '150,00' },
          { data: '25/02', loja: 'MERCADO 24 HORAS', valor: '50,00' },
        ],
      }],
    };
    const linhas = (await ler(gerarFaturaFicticia(fatura))).fatura!.linhas;

    expect(linhas[0]).toMatchObject({ loja: 'LOJA DE MOVEIS', parcela: { atual: 4, total: 10 }, data: '2025-11-15' });
    expect(linhas[1]).toMatchObject({ loja: 'LOJA DE ROUPAS', parcela: { atual: 2, total: 3 }, data: '2026-01-20' });
    expect(linhas[2]?.parcela).toBeUndefined();
    expect(linhas[2]?.loja).toBe('MERCADO 24 HORAS');
  });

  it('estorno com valor negativo vira estorno e desconta do Subtotal', async () => {
    const fatura: FaturaFicticia = {
      vencimento: '12/03/2026', fechamento: '03/03/2026', totalGeral: '70,00',
      cartoes: [{
        titulo: ['Picpay Card'], subtotal: '70,00',
        nacionais: [
          { data: '10/02', loja: 'LOJA DE SAPATOS', valor: '100,00' },
          { data: '14/02', loja: 'ESTORNO LOJA DE SAPATOS', valor: '-30,00' },
        ],
      }],
    };
    const leitura = await ler(gerarFaturaFicticia(fatura));

    expect(leitura.erros).toEqual([]);
    expect(leitura.fatura!.linhas[1]).toMatchObject({ tipo: 'estorno', valor: 3000, data: '2026-02-14' });
  });

  it('compra de dezembro numa Fatura que fecha em janeiro fica no ano anterior', async () => {
    const fatura: FaturaFicticia = {
      vencimento: '12/01/2027', fechamento: '03/01/2027', totalGeral: '30,00',
      cartoes: [{
        titulo: ['Picpay Card'], subtotal: '30,00',
        nacionais: [
          { data: '28/12', loja: 'PADARIA DO BAIRRO', valor: '10,00' },
          { data: '02/01', loja: 'PADARIA DO BAIRRO', valor: '20,00' },
        ],
      }],
    };
    const linhas = (await ler(gerarFaturaFicticia(fatura))).fatura!.linhas;

    expect(linhas.map((l) => l.data)).toEqual(['2026-12-28', '2027-01-02']);
  });

  it('a mesma Fatura lida duas vezes dá os mesmos ids, sem repetir', async () => {
    const bytes = gerarFaturaFicticia(faturaBase().fatura);
    const a = await ler(bytes.slice());
    const b = await ler(bytes.slice());

    const ids = a.fatura!.linhas.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(b.fatura!.linhas.map((l) => l.id)).toEqual(ids);
    expect(a.fatura!.id).toBe(b.fatura!.id);
  });

  it('PDF que não é da Fatura do PicPay não importa nada', async () => {
    const bytes = gerarPdf([[{ x: 50, y: 700, texto: 'Um documento qualquer 10/02 15,00', tamanho: 10 }]]);
    const leitura = await ler(bytes);

    expect(leitura.fatura).toBeNull();
    expect(leitura.erros.map((e) => e.tipo)).toEqual(['sem-fechamento', 'sem-lancamentos', 'sem-total']);
  });
});

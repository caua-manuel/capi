import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { montarFatura, somaDasLinhas } from './generico';
import { lerFatura } from './lerFatura';
import { extrairPaginas } from './pdf';
import { lerFaturaPicPay } from './picpayPdf';
import { umaColuna } from './teste/layoutsFicticios';
import { gerarFaturaFicticia, type FaturaFicticia } from './teste/pdfFicticio';

// Tudo aqui é fictício.

const paginasDe = async (bytes: Uint8Array) => extrairPaginas(await getDocument({ data: bytes, verbosity: 0 }).promise);

const picpay = (totalGeral: string): FaturaFicticia => ({
  vencimento: '12/03/2026', fechamento: '03/03/2026', totalGeral,
  cartoes: [{
    titulo: ['Picpay Card'], subtotal: '70,00',
    nacionais: [
      { data: '10/02', loja: 'LOJA DE SAPATOS', valor: '100,00' },
      { data: '12/02', loja: 'LOJA DE SAPATOS PARCELA 2/3', valor: '20,00' },
      { data: '14/02', loja: 'ESTORNO LOJA DE SAPATOS', valor: '-50,00' },
    ],
  }],
});

describe('Escolha do leitor da Fatura', () => {
  it('Fatura do PicPay que bate usa o leitor do PicPay, já conferida e com os mesmos ids de antes', async () => {
    const paginas = await paginasDe(gerarFaturaFicticia(picpay('70,00')));
    const r = lerFatura(paginas);

    expect(r.leitor).toBe('picpay');
    expect(r.conferida).toBe(true);
    expect(r.leitura.totalSugerido).toBe(7000);
    expect(somaDasLinhas(r.leitura.linhas)).toBe(7000);
    const l = r.leitura;
    const montada = montarFatura({ banco: l.banco, fechamento: l.fechamento!, vencimento: l.vencimento!, linhas: l.linhas });
    expect(montada).toEqual(lerFaturaPicPay(paginas).fatura);
  });

  it('Fatura do PicPay que não bate cai no leitor genérico, sem erro, para a pessoa conferir', async () => {
    const r = lerFatura(await paginasDe(gerarFaturaFicticia(picpay('75,00'))));

    expect(r.leitor).toBe('generico');
    expect(r.conferida).toBe(false);
    expect(r.leitura.banco).toBe('picpay');
    expect(r.leitura.linhas).toHaveLength(3);
    expect(r.leitura.totalSugerido).toBe(7500);
    expect(somaDasLinhas(r.leitura.linhas)).toBe(7000);
  });

  it('Fatura de outro banco vai direto para o leitor genérico', async () => {
    const r = lerFatura(await paginasDe(umaColuna()));
    expect(r.leitor).toBe('generico');
    expect(r.leitura.banco).toBe('itau');
  });
});

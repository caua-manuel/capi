import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import type { Lancamento } from '../dominio/lancamento';
import { extrairPaginas } from '../importador/pdf';
import { lerFaturaPicPay } from '../importador/picpayPdf';
import { gerarFaturaFicticia } from '../importador/teste/pdfFicticio';
import { confirmarImportacao, prepararImportacao } from './importacao';

// PDF fictício no layout do PicPay, com nomes e valores inventados.
async function lerFicticia() {
  const bytes = gerarFaturaFicticia({
    vencimento: '12/11/2026', fechamento: '05/11/2026', totalGeral: '150,00',
    cartoes: [{
      titulo: ['Picpay Card'], subtotal: '150,00',
      nacionais: [
        { data: '10/10', loja: 'LOJA DE SAPATOS', valor: '100,00' },
        { data: '12/10', loja: 'MERCADO EXEMPLO', valor: '100,00' },
        { data: '20/10', loja: 'ESTORNO LOJA DE SAPATOS', valor: '-30,00' },
        { data: '22/10', loja: 'ESTORNO LOJA DE CASACOS', valor: '-20,00' },
      ],
    }],
  });
  const documento = await getDocument({ data: bytes, verbosity: 0 }).promise;
  return lerFaturaPicPay(await extrairPaginas(documento));
}

const casaco: Lancamento = {
  id: 'antigo', valor: 25000, loja: 'Loja de Casacos', categoriaId: 'compras', data: '2026-07-01', origem: 'manual', criadoEm: '2026-07-01T12:00:00Z',
};

describe('Estorno vindo do PDF da Fatura', () => {
  it('o estorno com par vira crédito na Categoria da compra; o sem par pede Categoria', async () => {
    const leitura = await lerFicticia();
    expect(leitura.erros).toEqual([]);

    // A compra do casaco foi há mais de 90 dias: o estorno dela fica sem par.
    const revisao = prepararImportacao({
      fatura: leitura.fatura!, lancamentos: [casaco], fixos: [], agora: '2026-11-06T10:00:00Z',
      sugerirCategoria: (loja) => (loja.includes('MERCADO') ? 'mercado' : null),
    });
    expect(revisao.itens.map((i) => i.tipo)).toEqual(['novo', 'novo', 'estorno', 'estorno-sem-par']);

    const semEscolha = confirmarImportacao(revisao, { categorias: { [leitura.fatura!.linhas[0]!.id]: 'compras' }, duvidosas: {} });
    expect(semEscolha.pronto).toBe(false);

    const idSemPar = leitura.fatura!.linhas[3]!.id;
    const c = confirmarImportacao(revisao, { categorias: { [leitura.fatura!.linhas[0]!.id]: 'compras', [idSemPar]: 'compras' }, duvidosas: {} });
    expect(c.pronto && c.lancamentos.map((l) => [l.loja, l.valor, l.categoriaId])).toEqual([
      ['LOJA DE SAPATOS', 10000, 'compras'],
      ['MERCADO EXEMPLO', 10000, 'mercado'],
      ['ESTORNO LOJA DE SAPATOS', -3000, 'compras'],
      ['ESTORNO LOJA DE CASACOS', -2000, 'compras'],
    ]);
  });
});

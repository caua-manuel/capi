import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { conferirTotal, lerFaturaGenerica, montarFatura, somaDasLinhas, type LeituraGenerica } from './generico';
import { extrairPaginas } from './pdf';
import { creditoNoFim, duasColunas, internacional, mesPorExtenso, semDatasNemTotal, umaColuna } from './teste/layoutsFicticios';

// Tudo aqui é fictício: os PDFs imitam layouts comuns, com nomes e valores inventados.

async function ler(bytes: Uint8Array): Promise<LeituraGenerica> {
  const documento = await getDocument({ data: bytes, verbosity: 0 }).promise;
  return lerFaturaGenerica(await extrairPaginas(documento));
}

/** A Fatura montada com as datas que o leitor achou. */
function fatura(leitura: LeituraGenerica) {
  return montarFatura({ banco: leitura.banco, fechamento: leitura.fechamento!, vencimento: leitura.vencimento!, linhas: leitura.linhas });
}

describe('Leitor genérico de Fatura em PDF', () => {
  it('lê uma coluna, ignora pagamento, saldo anterior, limite e encargos, e sugere o total impresso embaixo do rótulo', async () => {
    const leitura = await ler(umaColuna());

    expect(leitura.banco).toBe('itau');
    expect(leitura.fechamento).toBe('2026-11-01');
    expect(leitura.vencimento).toBe('2026-11-10');
    expect(leitura.linhas.map((l) => l.loja)).toEqual(['MERCADO FICTICIO', 'LOJA DE ROUPA FICT', 'POSTO EXEMPLO', 'APP DE MUSICA FICT']);
    expect(leitura.totalSugerido).toBe(159195);
    expect(somaDasLinhas(leitura.linhas)).toBe(159195);
    const f = fatura(leitura);
    expect(f.id).toBe('itau-2026-11-01');
    expect(f.linhas[1]).toMatchObject({ data: '2026-10-07', loja: 'LOJA DE ROUPA FICT', valor: 8990, tipo: 'compra', parcela: { atual: 3, total: 10 } });
    expect(f.linhas[2]).toMatchObject({ valor: 125000 });
  });

  it('lê duas colunas lado a lado em duas páginas, na ordem, com a data de corte como fechamento', async () => {
    const leitura = await ler(duasColunas());

    expect(leitura.banco).toBe('santander');
    expect(leitura.fechamento).toBe('2026-10-05');
    expect(leitura.vencimento).toBe('2026-10-15');
    expect(leitura.linhas).toHaveLength(26);
    expect(leitura.linhas.slice(0, 2).map((l) => l.loja)).toEqual(['LOJA FICT 1', 'LOJA FICT 2']);
    expect(leitura.linhas[10]?.loja).toBe('LOJA FICT 11');
    expect(leitura.linhas[24]?.loja).toBe('LOJA FICT 25');
    expect(leitura.linhas[25]).toMatchObject({ loja: 'LOJA FICT 3', valor: 1400, tipo: 'estorno' });
    expect(leitura.totalSugerido).toBe(56100);
    expect(somaDasLinhas(leitura.linhas)).toBe(56100);
  });

  it('lê a data com o mês por extenso, o "R$" antes do valor e a compra de dezembro numa Fatura que fecha em janeiro', async () => {
    const leitura = await ler(mesPorExtenso());

    expect(leitura.banco).toBe('nubank');
    expect(leitura.fechamento).toBe('2027-01-03');
    expect(leitura.vencimento).toBe('2027-01-10');
    const f = fatura(leitura);
    expect(f.linhas).toHaveLength(3);
    expect(f.linhas[0]).toMatchObject({ data: '2026-12-28', loja: 'Padaria Exemplo', valor: 1850, tipo: 'compra' });
    expect(f.linhas[1]).toMatchObject({ data: '2026-12-30', loja: 'Loja de Eletro', parcela: { atual: 2, total: 6 } });
    expect(f.linhas[2]).toMatchObject({ data: '2027-01-02', valor: 1850, tipo: 'estorno' });
    expect(leitura.totalSugerido).toBe(25000);
    expect(somaDasLinhas(leitura.linhas)).toBe(25000);
  });

  it('entende o crédito com "-" no fim, a data com ano e o fechamento na véspera da melhor data de compra', async () => {
    const leitura = await ler(creditoNoFim());

    expect(leitura.banco).toBe('c6');
    expect(leitura.fechamento).toBe('2026-08-12');
    expect(leitura.vencimento).toBe('2026-08-20');
    const f = fatura(leitura);
    expect(f.linhas.map((l) => [l.data, l.tipo, l.valor])).toEqual([
      ['2026-08-01', 'compra', 5000],
      ['2026-08-03', 'estorno', 5000],
      ['2026-08-05', 'compra', 4000],
      ['2026-08-06', 'compra', 3240],
    ]);
    expect(f.linhas[2]).toMatchObject({ loja: 'CINEMA FICT', parcela: { atual: 1, total: 2 } });
    expect(leitura.totalSugerido).toBe(7240);
  });

  it('marca a compra com US$ como internacional pelo valor em R$, e o IOF à parte', async () => {
    const leitura = await ler(internacional());

    expect(leitura.banco).toBe('bradesco');
    const f = fatura(leitura);
    expect(f.linhas[0]).toMatchObject({ loja: 'STREAMING EXEMPLO.COM', valor: 5230, emDolar: true, tipo: 'compra' });
    expect(f.linhas[1]).toMatchObject({ valor: 183, tipo: 'iof' });
    expect(f.linhas[2]).toMatchObject({ valor: 4500 });
    expect(f.linhas[2]?.emDolar).toBeUndefined();
    expect(leitura.totalSugerido).toBe(9913);
  });

  it('devolve "Outro banco", sem fechamento e sem total quando o PDF não traz, para a Tela perguntar', async () => {
    const leitura = await ler(semDatasNemTotal());

    expect(leitura.banco).toBe('outro');
    expect(leitura.fechamento).toBeNull();
    expect(leitura.vencimento).toBe('2026-05-12');
    expect(leitura.totalSugerido).toBeNull();
    expect(leitura.linhas).toHaveLength(2);
    const f = montarFatura({ banco: 'outro', fechamento: '2026-05-02', vencimento: '2026-05-12', linhas: leitura.linhas });
    expect(f.linhas.map((l) => l.data)).toEqual(['2026-04-02', '2026-04-03']);
  });

  it('ler a mesma Fatura duas vezes gera os mesmos ids, e compras iguais no mesmo dia não se confundem', async () => {
    const a = fatura(await ler(creditoNoFim()));
    const b = fatura(await ler(creditoNoFim()));
    expect(a.linhas.map((l) => l.id)).toEqual(b.linhas.map((l) => l.id));
    expect(new Set(a.linhas.map((l) => l.id)).size).toBe(a.linhas.length);
  });
});

describe('Conferência do total', () => {
  const linhas = [
    { valor: 10000, tipo: 'compra' as const },
    { valor: 2000, tipo: 'estorno' as const },
    { valor: 350, tipo: 'iof' as const },
  ];

  it('bate quando a soma das linhas, com o estorno descontado, é o total confirmado', () => {
    expect(conferirTotal(linhas, 8350)).toEqual({ soma: 8350, diferenca: 0, bate: true });
  });

  it('mostra quanto falta quando o total impresso é maior que a soma', () => {
    expect(conferirTotal(linhas, 9000)).toEqual({ soma: 8350, diferenca: 650, bate: false });
  });

  it('mostra quanto sobra quando a soma passa do total impresso', () => {
    expect(conferirTotal(linhas, 8000)).toMatchObject({ diferenca: -350, bate: false });
  });
});

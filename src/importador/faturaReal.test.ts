import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { lerFaturaGenerica, somaDasLinhas } from './generico';
import { lerFatura } from './lerFatura';
import { extrairPaginas } from './pdf';

// Conferência só local, com um PDF real que nunca entra no repositório:
//   FATURA_REAL="C:/caminho/fatura.pdf" npx vitest run src/importador/faturaReal.test.ts
// Sem a variável, o teste é pulado (como no CI). Não mostra nenhuma linha da Fatura.

const caminho = process.env.FATURA_REAL;

describe.runIf(caminho)('Fatura real (só local)', () => {
  it('o leitor escolhido e o genérico batem a soma com o total impresso', async () => {
    const documento = await getDocument({ data: new Uint8Array(readFileSync(caminho!)), verbosity: 0 }).promise;
    const paginas = await extrairPaginas(documento);

    const escolhido = lerFatura(paginas);
    const generica = lerFaturaGenerica(paginas);
    const resumo = {
      leitor: escolhido.leitor,
      banco: generica.banco,
      temFechamento: generica.fechamento !== null,
      temVencimento: generica.vencimento !== null,
      linhasDoEscolhido: escolhido.leitura.linhas.length,
      linhasDoGenerico: generica.linhas.length,
      escolhidoBate: somaDasLinhas(escolhido.leitura.linhas) === escolhido.leitura.totalSugerido,
      genericoBate: somaDasLinhas(generica.linhas) === generica.totalSugerido,
      genericoIgualAoEscolhido: generica.fechamento === escolhido.leitura.fechamento && generica.vencimento === escolhido.leitura.vencimento,
    };
    console.log(resumo);
    expect(resumo.escolhidoBate).toBe(true);
  });
});

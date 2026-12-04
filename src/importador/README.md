# Importador de fatura

Transforma a Fatura em linhas (data, Loja, valor, Parcela x/y, IOF, estorno). Todos os leitores são puros. Nunca use dados reais de fatura nos testes.

- `pdf.ts`: tira do PDF só o texto com a posição (x, y) de cada pedaço.
- `abrirPdf.ts`: abre o PDF no navegador com o pdf.js (carregado só na hora). O arquivo não sai do aparelho nem fica guardado.
- `picpayPdf.ts`: leitor da Fatura do PicPay em PDF. Separa as duas colunas pelo x, monta as linhas pelo y e confere a soma com cada "Subtotal dos lançamentos" e com o "Total geral". Se não bater, devolve erros e a Importação fica bloqueada.
- `generico.ts`: leitor genérico, para o PDF de qualquer banco. Colunas pelo x das datas, linhas pelo y; lançamento é data no começo e valor no fim. Acha fechamento, vencimento, banco e os totais impressos, e sugere o total: quem confirma é a pessoa. Para ignorar mais descrições, acrescente em `PALAVRAS_IGNORADAS`.
- `lerFatura.ts`: escolhe o leitor. PicPay primeiro quando o banco é PicPay; se não bater, cai no genérico.
- `faturaReal.test.ts`: conferência só local com um PDF real (variável `FATURA_REAL`); pulado no CI e não mostra linhas.
- `teste/layoutsFicticios.ts`: PDFs fictícios em layouts comuns (1 e 2 colunas, mês por extenso, crédito no fim, internacional).
- `teste/pdfFicticio.ts`: gera um PDF fictício no mesmo layout, para os testes.

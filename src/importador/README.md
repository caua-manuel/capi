# Importador de fatura

Transforma a Fatura em linhas (data, Loja, valor, Parcela x/y, IOF, estorno). Um leitor por banco, todos puros. Nunca use dados reais de fatura nos testes.

- `pdf.ts`: tira do PDF só o texto com a posição (x, y) de cada pedaço.
- `abrirPdf.ts`: abre o PDF no navegador com o pdf.js (carregado só na hora). O arquivo não sai do aparelho nem fica guardado.
- `picpayPdf.ts`: leitor da Fatura do PicPay em PDF. Separa as duas colunas pelo x, monta as linhas pelo y e confere a soma com cada "Subtotal dos lançamentos" e com o "Total geral". Se não bater, devolve erros e a Importação fica bloqueada.
- `teste/pdfFicticio.ts`: gera um PDF fictício no mesmo layout, para os testes.

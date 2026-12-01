// Abre o PDF escolhido pelo Usuário com o pdf.js, no próprio aparelho. O arquivo não sai
// dele e não é guardado: só o texto com as posições volta para o leitor do banco.
// O pdf.js é carregado só aqui (import dinâmico), para não pesar na abertura do app.
// A versão "legacy" funciona em iPhones com Safari mais antigo.

import { extrairPaginas, type PaginaDoPdf } from './pdf';

export async function lerPaginasDoArquivo(arquivo: Blob): Promise<PaginaDoPdf[]> {
  const [pdfjs, worker] = await Promise.all([
    import('pdfjs-dist/legacy/build/pdf.mjs'),
    import('pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const tarefa = pdfjs.getDocument({ data: new Uint8Array(await arquivo.arrayBuffer()) });
  try {
    return await extrairPaginas(await tarefa.promise);
  } finally {
    await tarefa.destroy();
  }
}

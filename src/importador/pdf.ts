// Tira do PDF só o texto com a posição de cada pedaço. Não interpreta nada: quem
// entende o layout de cada banco é o leitor dele (por exemplo, picpayPdf.ts).

/** Um pedaço de texto do PDF, com a posição em pontos (y cresce para cima, como no PDF). */
export interface ItemDeTexto {
  texto: string;
  x: number;
  y: number;
  largura: number;
}

export type PaginaDoPdf = ItemDeTexto[];

/** O mínimo que precisamos de um documento aberto pelo pdf.js, no navegador ou no teste. */
export interface DocumentoPdf {
  numPages: number;
  getPage(numero: number): Promise<{ getTextContent(): Promise<{ items: readonly unknown[] }> }>;
}

interface ItemDoPdfJs {
  str: string;
  transform: number[];
  width: number;
}

const ehItemDeTexto = (item: unknown): item is ItemDoPdfJs =>
  typeof item === 'object' && item !== null && 'str' in item && 'transform' in item;

export async function extrairPaginas(documento: DocumentoPdf): Promise<PaginaDoPdf[]> {
  const paginas: PaginaDoPdf[] = [];
  for (let numero = 1; numero <= documento.numPages; numero++) {
    const conteudo = await (await documento.getPage(numero)).getTextContent();
    paginas.push(
      conteudo.items
        .filter(ehItemDeTexto)
        .filter((item) => item.str.trim() !== '')
        .map((item) => ({ texto: item.str, x: item.transform[4] ?? 0, y: item.transform[5] ?? 0, largura: item.width })),
    );
  }
  return paginas;
}

// Gera, em memória, um PDF fictício no mesmo layout da Fatura do PicPay: cabeçalho em toda
// página, duas colunas de transações lado a lado e o texto depois do "Total geral".
// Só para testes: nomes e valores são inventados, nunca de uma fatura real.

interface Texto {
  x: number;
  y: number;
  texto: string;
  tamanho: number;
}

/** Monta um PDF mínimo com fonte Helvetica e cada texto na posição pedida. */
export function gerarPdf(paginas: Texto[][], largura = 595.28, altura = 841.88): Uint8Array {
  const objetos: string[] = [];
  const novo = (conteudo: string) => objetos.push(conteudo);
  const escapar = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

  novo('<< /Type /Catalog /Pages 2 0 R >>'); // 1
  novo(''); // 2: Pages, preenchido no fim
  novo('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'); // 3
  const kids: number[] = [];
  for (const textos of paginas) {
    const fluxo = textos
      .map((t) => `BT /F1 ${t.tamanho} Tf 1 0 0 1 ${t.x.toFixed(2)} ${t.y.toFixed(2)} Tm (${escapar(t.texto)}) Tj ET`)
      .join('\n');
    novo(`<< /Length ${Buffer.byteLength(fluxo, 'latin1')} >>\nstream\n${fluxo}\nendstream`);
    const conteudo = objetos.length;
    novo(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${largura} ${altura}] /Resources << /Font << /F1 3 0 R >> >> /Contents ${conteudo} 0 R >>`);
    kids.push(objetos.length);
  }
  objetos[1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;

  let saida = '%PDF-1.4\n';
  const posicoes: number[] = [];
  objetos.forEach((o, i) => {
    posicoes.push(Buffer.byteLength(saida, 'latin1'));
    saida += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const inicioXref = Buffer.byteLength(saida, 'latin1');
  saida += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n`;
  saida += posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('');
  saida += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R >>\nstartxref\n${inicioXref}\n%%EOF\n`;
  return new Uint8Array(Buffer.from(saida, 'latin1'));
}

export interface CompraFicticia {
  data: string;
  loja: string;
  /** Como aparece impresso: "1.234,56" ou "-10,00". */
  valor: string;
}

export interface InternacionalFicticia {
  data: string;
  loja: string;
  dolar: string;
  cambio: string;
  reais: string;
}

export interface CartaoFicticio {
  /** Linhas do título do cartão, por exemplo ["FULANA DE TAL", "Picpay Card final 0000"]. */
  titulo: string[];
  nacionais: CompraFicticia[];
  internacionais?: InternacionalFicticia[];
  subtotal: string;
}

export interface FaturaFicticia {
  vencimento: string;
  fechamento: string;
  cartoes: CartaoFicticio[];
  totalGeral: string;
  /** Algo depois do Total geral que o leitor tem que ignorar. */
  depoisDoTotal?: string[];
}

const COLUNAS = [
  { inicio: 23.5, nome: 63.5, fim: 295 },
  { inicio: 301.4, nome: 341.4, fim: 573 },
];
const TOPO = 720;
const BASE = 140;

/** Largura aproximada da Helvetica, para alinhar valores à direita como no PDF real. */
const larguraAproximada = (texto: string, tamanho: number) => texto.length * tamanho * 0.52;

/** O PDF fictício no layout do PicPay, pronto para o pdf.js. */
export function gerarFaturaFicticia(f: FaturaFicticia): Uint8Array {
  const paginas: Texto[][] = [];
  const cabecalho = (): Texto[] => [
    { x: 379.5, y: 816.2, texto: 'FULANA DE TAL SOUSA,', tamanho: 9 },
    { x: 303, y: 805.7, texto: 'RUA DAS FLORES, 000001, BAIRRO, 1 101,', tamanho: 7.5 },
    { x: 381.8, y: 784.6, texto: 'Vencimento:', tamanho: 7.5 },
    { x: 433.9, y: 784.6, texto: `${f.vencimento} |`, tamanho: 7.5 },
    { x: 478.4, y: 784.6, texto: 'Fechamento:', tamanho: 7.5 },
    { x: 532.1, y: 784.6, texto: f.fechamento, tamanho: 7.5 },
    { x: 468.3, y: 774, texto: 'Cartão Fictício® GOLD', tamanho: 7.5 },
  ];

  // Página 1: resumo em duas colunas, sem lançamentos.
  paginas.push([
    ...cabecalho(),
    { x: 24.3, y: 740, texto: 'Olá, FULANA!', tamanho: 15 },
    { x: 60, y: 690, texto: 'Total da sua fatura', tamanho: 10 },
    { x: 60, y: 670, texto: `R$ ${f.totalGeral}`, tamanho: 15 },
    { x: 23.5, y: 600, texto: 'Fatura anterior', tamanho: 9 },
    { x: 250, y: 600, texto: '500,00', tamanho: 9 },
    { x: 23.5, y: 585, texto: 'Pagamento recebido', tamanho: 9 },
    { x: 250, y: 585, texto: '-500,00', tamanho: 9 },
    { x: 310, y: 600, texto: 'Limite total', tamanho: 9 },
    { x: 540, y: 600, texto: '3.000,00', tamanho: 9 },
  ]);

  let pagina: Texto[] = cabecalho();
  paginas.push(pagina);
  let coluna = 0;
  let y = TOPO;

  const garantir = (altura: number) => {
    if (y - altura >= BASE) return;
    if (coluna === 0) {
      coluna = 1;
    } else {
      pagina = cabecalho();
      paginas.push(pagina);
      coluna = 0;
    }
    y = TOPO;
  };
  const col = () => COLUNAS[coluna] ?? COLUNAS[0]!;
  const texto = (x: number, yy: number, t: string, tamanho = 8) => pagina.push({ x, y: yy, texto: t, tamanho });
  const aDireita = (fim: number, yy: number, t: string, tamanho = 8) => texto(fim - larguraAproximada(t, tamanho), yy, t, tamanho);

  for (const cartao of f.cartoes) {
    for (const t of cartao.titulo) {
      garantir(16);
      texto(col().inicio, y, t, 11);
      y -= 16;
    }
    garantir(60);
    texto(col().inicio, y, 'Transações Nacionais', 10);
    y -= 25;
    texto(col().inicio, y, 'Data', 10);
    texto(col().nome, y, 'Estabelecimento', 10);
    aDireita(col().fim, y, 'Valor (R$)', 10);
    y -= 20;
    for (const c of cartao.nacionais) {
      garantir(20);
      texto(col().inicio, y, c.data);
      texto(col().nome, y, c.loja);
      aDireita(col().fim, y, c.valor);
      y -= 20;
    }
    if (cartao.internacionais?.length) {
      garantir(70);
      y -= 25;
      texto(col().inicio, y, 'Transações Internacionais', 10);
      y -= 25;
      texto(col().inicio, y, 'Data', 10);
      texto(col().nome, y, 'Estabelecimento', 10);
      texto(col().fim - 71, y, 'US$', 10);
      aDireita(col().fim, y, 'R$', 10);
      y -= 24;
      for (const i of cartao.internacionais) {
        garantir(40);
        texto(col().nome, y + 7.9, i.loja);
        texto(col().inicio, y, i.data);
        texto(col().nome, y - 1.2, 'Dólar:', 5.4);
        texto(col().nome + 17.2, y - 1.2, i.dolar, 5.4);
        texto(col().nome, y - 9, 'Câmbio do dia:', 5.4);
        texto(col().nome + 42, y - 9, `R$ ${i.cambio}`, 5.4);
        texto(col().fim - 70, y, i.dolar);
        aDireita(col().fim, y, i.reais);
        y -= 37;
      }
    }
    garantir(45);
    y -= 15;
    texto(col().inicio + 7, y, 'Subtotal dos lançamentos', 10);
    aDireita(col().fim - 7, y, cartao.subtotal, 10);
    y -= 45;
  }
  garantir(30);
  texto(col().inicio, y, 'Total geral dos lançamentos', 10);
  aDireita(col().fim, y, f.totalGeral, 10);

  // Depois do Total geral: encargos e limites, que o leitor ignora.
  const depois = [
    'Encargos',
    'Saques em espécie 17,80 % a.m',
    'Valor total financiado R$ 1.000,00',
    ...(f.depoisDoTotal ?? []),
  ];
  pagina = cabecalho();
  paginas.push(pagina);
  depois.forEach((t, i) => texto(23.5, TOPO - i * 20, t));

  paginas.forEach((p, i) => p.push({ x: 530.5, y: 25.9, texto: `Página ${i + 1}/${paginas.length}`, tamanho: 8 }));
  return gerarPdf(paginas);
}

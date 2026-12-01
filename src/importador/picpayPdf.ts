// Leitor do PDF da Fatura do PicPay. Puro: recebe o texto com as posições (pdf.ts) e
// devolve a Fatura e a conferência das somas. Nunca guarda o texto do PDF.
//
// Layout conhecido:
// - cabeçalho em toda página com "Vencimento: dd/mm/aaaa | Fechamento: dd/mm/aaaa";
// - transações em duas colunas lado a lado: as colunas saem do x, as linhas do y;
// - seções por cartão, com "Transações Nacionais", às vezes "Transações Internacionais",
//   e "Subtotal dos lançamentos"; no fim, "Total geral dos lançamentos";
// - internacional: a Loja numa linha, a data com "Dólar: X" e os valores em US$ e R$ na
//   linha de baixo, e "Câmbio do dia: R$ X" numa linha à parte;
// - depois do Total geral (encargos, limites, textos legais) nada interessa.

import type { Fatura, LinhaDeFatura, TipoDeLinha } from '../dominio/fatura';
import type { Centavos } from '../motor/dinheiro';
import type { ItemDeTexto, PaginaDoPdf } from './pdf';

export interface ConferenciaDoSubtotal {
  /** Nome do cartão impresso antes da seção, por exemplo "Picpay Card final 1234". */
  secao: string;
  lido: Centavos;
  impresso: Centavos;
}

export type ErroDeLeitura =
  | { tipo: 'sem-fechamento' }
  | { tipo: 'sem-lancamentos' }
  | { tipo: 'sem-total' }
  | { tipo: 'linha-nao-reconhecida'; texto: string }
  | { tipo: 'subtotal'; secao: string; lido: Centavos; impresso: Centavos }
  | { tipo: 'total'; lido: Centavos; impresso: Centavos };

export interface LeituraDaFatura {
  /** Nulo quando nem o fechamento foi achado. Só pode ser importada se não houver erros. */
  fatura: Fatura | null;
  subtotais: ConferenciaDoSubtotal[];
  total: { lido: Centavos; impresso: Centavos | null };
  pagamentosIgnorados: number;
  erros: ErroDeLeitura[];
}

// Tolerâncias em pontos do PDF.
const MESMA_LINHA = 2.5;
const ESPACO_ENTRE_PALAVRAS = 1;
const DISTANCIA_ENTRE_COLUNAS = 150;
/** Linha do nome do cartão logo abaixo do Vencimento/Fechamento, ainda no cabeçalho. */
const ALTURA_DO_FIM_DO_CABECALHO = 12;

const DATA_CURTA = /^(\d{2})\/(\d{2})(?=\s|$)/;
const DINHEIRO = /^[-−]?\s?\d{1,3}(?:\.\d{3})*,\d{2}$/;
const INICIO_DE_COLUNA = /^(\d{2}\/\d{2}(\s|$)|Transações (Nacionais|Internacionais)|Subtotal dos lançamentos|Total geral dos lançamentos)/;

export function lerFaturaPicPay(paginas: readonly PaginaDoPdf[]): LeituraDaFatura {
  const erros: ErroDeLeitura[] = [];
  const datas = acharDatasDoCabecalho(paginas);
  if (!datas) erros.push({ tipo: 'sem-fechamento' });

  const linhas: LinhaDeFatura[] = [];
  const subtotais: ConferenciaDoSubtotal[] = [];
  let pagamentosIgnorados = 0;
  let totalLido = 0;
  let totalImpresso: Centavos | null = null;

  let estado: 'fora' | 'nacional' | 'internacional' | 'fim' = 'fora';
  let secao = '';
  let somaDaSecao = 0;
  let lojaPendente = '';

  /** `valor` com sinal, como impresso: negativo é pagamento ou estorno. */
  const registrar = (ddmm: string, descricao: string, valor: Centavos, emDolar: boolean) => {
    const loja = descricao.replace(/\s+/g, ' ').trim();
    if (valor < 0 && /PAGAMENTO/i.test(loja)) {
      pagamentosIgnorados++;
      return;
    }
    const tipo: TipoDeLinha = valor < 0 ? 'estorno'
      : /^IOF\b/i.test(loja) ? 'iof'
      : /\b(JUROS|MULTA|ENCARGOS?|ANUIDADE|TARIFA)\b/i.test(loja) ? 'encargo'
      : 'compra';
    // O estorno desconta do Subtotal, como no Resumo da Fatura.
    somaDaSecao += valor;
    totalLido += valor;
    const { nome, parcela } = separarParcela(loja);
    const linha: LinhaDeFatura = {
      id: '',
      data: datas ? dataCompleta(ddmm, datas.fechamento) : '',
      loja: nome,
      valor: Math.abs(valor),
      tipo,
    };
    if (parcela) linha.parcela = parcela;
    if (emDolar) linha.emDolar = true;
    linhas.push(linha);
  };

  for (const texto of linhasEmOrdemDeLeitura(paginas)) {
    if (estado === 'fim') break;
    if (/^Página \d+\/\d+$/.test(texto)) continue;

    if (texto.startsWith('Total geral dos lançamentos')) {
      totalImpresso = ultimoValor(texto);
      estado = 'fim';
      continue;
    }
    if (texto.startsWith('Subtotal dos lançamentos')) {
      const impresso = ultimoValor(texto);
      if (impresso !== null) subtotais.push({ secao: secao || `Seção ${subtotais.length + 1}`, lido: somaDaSecao, impresso });
      somaDaSecao = 0;
      secao = '';
      estado = 'fora';
      continue;
    }
    if (texto.startsWith('Transações Nacionais')) {
      estado = 'nacional';
      continue;
    }
    if (texto.startsWith('Transações Internacionais')) {
      estado = 'internacional';
      lojaPendente = '';
      continue;
    }

    const data = DATA_CURTA.exec(texto);
    if (estado === 'fora') {
      // O nome do cartão vem antes de "Transações": a última linha de texto vira o nome da seção.
      if (!data && !/^Data\b/.test(texto)) secao = texto;
      continue;
    }
    if (!data) {
      if (estado === 'internacional' && !/^(Data\b|Dólar:|Câmbio do dia)/.test(texto)) lojaPendente = texto;
      continue;
    }

    const resto = texto.slice(data[0].length).trim();
    if (estado === 'nacional') {
      const m = /^(.+?)\s+([-−]?\s?\d{1,3}(?:\.\d{3})*,\d{2})$/.exec(resto);
      if (!m) {
        erros.push({ tipo: 'linha-nao-reconhecida', texto });
        continue;
      }
      registrar(data[0], m[1] ?? '', paraCentavos(m[2] ?? ''), false);
    } else {
      // "Dólar: 12,49 12,49 66,85": o último valor é o R$; antes dele vem o US$.
      const tokens = resto.replace(/Dólar:\s*[\d.,]+/, ' ').trim().split(/\s+/).filter(Boolean);
      const valores: string[] = [];
      while (DINHEIRO.test(tokens.at(-1) ?? '')) valores.unshift(tokens.pop()!);
      const nome = tokens.join(' ') || lojaPendente;
      const reais = valores.at(-1);
      lojaPendente = '';
      if (!reais || !nome) {
        erros.push({ tipo: 'linha-nao-reconhecida', texto });
        continue;
      }
      registrar(data[0], nome, paraCentavos(reais), true);
    }
  }

  if (!linhas.length) erros.push({ tipo: 'sem-lancamentos' });
  if (totalImpresso === null) erros.push({ tipo: 'sem-total' });
  for (const s of subtotais) {
    if (s.lido !== s.impresso) erros.push({ tipo: 'subtotal', ...s });
  }
  if (totalImpresso !== null && linhas.length && totalLido !== totalImpresso) {
    erros.push({ tipo: 'total', lido: totalLido, impresso: totalImpresso });
  }

  const fatura: Fatura | null = datas
    ? { id: `picpay-${datas.fechamento}`, fechamento: datas.fechamento, vencimento: datas.vencimento, linhas: comIds(linhas, datas.fechamento) }
    : null;
  return { fatura, subtotais, total: { lido: totalLido, impresso: totalImpresso }, pagamentosIgnorados, erros };
}

/** Ids estáveis: ler a mesma Fatura de novo gera os mesmos ids, e a Importação não duplica. */
function comIds(linhas: LinhaDeFatura[], fechamento: string): LinhaDeFatura[] {
  const vistos = new Map<string, number>();
  return linhas.map((l) => {
    const base = `picpay-${fechamento}-${l.data}-${l.valor}-${l.loja.toUpperCase().replace(/[^A-Z0-9]+/g, '')}`;
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    return { ...l, id: n === 1 ? base : `${base}-${n}` };
  });
}

/** "LOJA PARCELA 2/10" ou "LOJA 02/10" → Loja sem a parcela e a Parcela x/y. */
function separarParcela(loja: string): { nome: string; parcela?: { atual: number; total: number } } {
  const m = /(?:^|\s)(?:PARCELA|PARC\.?)?\s*(\d{1,2})\s*\/\s*(\d{1,2})(?=\s|$)/i.exec(loja);
  if (!m) return { nome: loja };
  const atual = Number(m[1]);
  const total = Number(m[2]);
  if (atual < 1 || total < 2 || atual > total) return { nome: loja };
  const nome = (loja.slice(0, m.index) + loja.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim();
  return { nome: nome || loja, parcela: { atual, total } };
}

/** "1.234,56" ou "-30,00" → centavos inteiros, sem passar por ponto flutuante. */
function paraCentavos(texto: string): Centavos {
  const valor = Number(texto.replace(/[^\d]/g, ''));
  return /^[-−]/.test(texto) ? -valor : valor;
}

function ultimoValor(texto: string): Centavos | null {
  const ultimo = texto.trim().split(/\s+/).pop() ?? '';
  return DINHEIRO.test(ultimo) ? paraCentavos(ultimo) : null;
}

const iso = (ddmmaaaa: string) => `${ddmmaaaa.slice(6, 10)}-${ddmmaaaa.slice(3, 5)}-${ddmmaaaa.slice(0, 2)}`;

/**
 * As datas das transações vêm sem ano. Vale o ano do fechamento, a não ser que a data fique
 * bem depois dele: aí a compra foi no ano anterior (dezembro numa Fatura que fecha em janeiro).
 */
function dataCompleta(ddmm: string, fechamento: string): string {
  const ano = Number(fechamento.slice(0, 4));
  const candidata = `${ano}-${ddmm.slice(3, 5)}-${ddmm.slice(0, 2)}`;
  const diasDepoisDoFechamento = (Date.parse(candidata) - Date.parse(fechamento)) / 86_400_000;
  return diasDepoisDoFechamento > 15 ? `${ano - 1}${candidata.slice(4)}` : candidata;
}

function acharDatasDoCabecalho(paginas: readonly PaginaDoPdf[]): { vencimento: string; fechamento: string } | null {
  for (const pagina of paginas) {
    const cabecalho = linhaDoCabecalho(pagina);
    if (!cabecalho) continue;
    const m = /Vencimento:\s*(\d{2}\/\d{2}\/\d{4})\s*\|?\s*Fechamento:\s*(\d{2}\/\d{2}\/\d{4})/.exec(cabecalho.texto);
    if (m?.[1] && m[2]) return { vencimento: iso(m[1]), fechamento: iso(m[2]) };
  }
  return null;
}

function linhaDoCabecalho(pagina: PaginaDoPdf): { texto: string; y: number } | null {
  const marca = pagina.find((i) => i.texto.includes('Fechamento:'));
  if (!marca) return null;
  const itens = pagina.filter((i) => Math.abs(i.y - marca.y) <= MESMA_LINHA);
  return { texto: juntar(itens), y: marca.y };
}

/** Todas as linhas do PDF na ordem de leitura: página por página, coluna da esquerda e depois a da direita. */
function linhasEmOrdemDeLeitura(paginas: readonly PaginaDoPdf[]): string[] {
  const saida: string[] = [];
  for (const pagina of paginas) {
    const cabecalho = linhaDoCabecalho(pagina);
    const corpo = cabecalho ? pagina.filter((i) => i.y < cabecalho.y - ALTURA_DO_FIM_DO_CABECALHO) : pagina;
    for (const coluna of separarColunas(corpo)) {
      for (const linha of agruparEmLinhas(coluna)) saida.push(juntar(linha));
    }
  }
  return saida;
}

/**
 * As linhas da tabela começam com a data ou com um título de seção. Os x desses começos
 * formam dois grupos quando a página tem duas colunas; a divisa fica logo antes do grupo da direita.
 */
function separarColunas(itens: ItemDeTexto[]): ItemDeTexto[][] {
  const inicios = [...new Set(itens.filter((i) => INICIO_DE_COLUNA.test(i.texto)).map((i) => i.x))].sort((a, b) => a - b);
  for (let i = 1; i < inicios.length; i++) {
    const anterior = inicios[i - 1] ?? 0;
    const atual = inicios[i] ?? 0;
    if (atual - anterior > DISTANCIA_ENTRE_COLUNAS) {
      const divisa = atual - 3;
      return [itens.filter((it) => it.x < divisa), itens.filter((it) => it.x >= divisa)];
    }
  }
  return [itens];
}

function agruparEmLinhas(itens: ItemDeTexto[]): ItemDeTexto[][] {
  const ordenados = [...itens].sort((a, b) => b.y - a.y || a.x - b.x);
  const linhas: { y: number; itens: ItemDeTexto[] }[] = [];
  for (const item of ordenados) {
    const atual = linhas[linhas.length - 1];
    if (atual && Math.abs(atual.y - item.y) <= MESMA_LINHA) atual.itens.push(item);
    else linhas.push({ y: item.y, itens: [item] });
  }
  return linhas.map((l) => l.itens);
}

/** Junta os pedaços de uma linha, com espaço só quando há distância entre eles. */
function juntar(itens: readonly ItemDeTexto[]): string {
  let texto = '';
  let fim = -Infinity;
  for (const item of [...itens].sort((a, b) => a.x - b.x)) {
    if (texto && item.x - fim > ESPACO_ENTRE_PALAVRAS) texto += ' ';
    texto += item.texto;
    fim = item.x + item.largura;
  }
  return texto.replace(/\s+/g, ' ').trim();
}

// Leitor genérico de Fatura em PDF: lê o PDF de qualquer banco sem conhecer o layout dele.
// Puro: recebe o texto com as posições (pdf.ts) e devolve o que achou. Nunca guarda o texto.
//
// Como lê:
// - as colunas saem do x onde as datas começam (faturas com 2 colunas lado a lado);
// - as linhas saem do y;
// - um lançamento é uma linha com data no começo e valor brasileiro no fim;
// - fechamento, vencimento e total saem de rótulos conhecidos, com a data ou o valor
//   ao lado ou logo embaixo.
// O que ele acha é uma sugestão: a Tela mostra, a pessoa confirma o total e corrige.

import type { Fatura, LinhaDeFatura, TipoDeLinha } from '../dominio/fatura';
import type { Centavos } from '../motor/dinheiro';
import type { ItemDeTexto, PaginaDoPdf } from './pdf';

export type Banco = 'picpay' | 'inter' | 'nubank' | 'itau' | 'bradesco' | 'santander' | 'c6' | 'bb' | 'caixa' | 'outro';

export const NOMES_DOS_BANCOS: Record<Banco, string> = {
  picpay: 'PicPay', inter: 'Inter', nubank: 'Nubank', itau: 'Itaú', bradesco: 'Bradesco',
  santander: 'Santander', c6: 'C6', bb: 'Banco do Brasil', caixa: 'Caixa', outro: 'Outro banco',
};

/** Como cada banco costuma aparecer no texto da Fatura (sem acento, minúsculo). */
const MARCAS_DOS_BANCOS: [Exclude<Banco, 'outro'>, RegExp][] = [
  ['picpay', /picpay/g],
  ['inter', /banco inter\b|bancointer|inter&co/g],
  ['nubank', /nubank|nu pagamentos/g],
  ['itau', /\bitau\b|itaucard/g],
  ['bradesco', /bradesco/g],
  ['santander', /santander/g],
  ['c6', /\bc6 ?bank\b|\bc6 carbon\b/g],
  ['bb', /banco do brasil|ourocard/g],
  ['caixa', /caixa economica|cartao caixa/g],
];

/**
 * Descrições que não são gasto e ficam de fora (sem acento, maiúsculas). Para ignorar mais
 * alguma coisa, basta acrescentar aqui.
 */
export const PALAVRAS_IGNORADAS = [
  'PAGAMENTO DE FATURA', 'PAGAMENTO FATURA', 'PAGAMENTO DA FATURA', 'PAGAMENTO RECEBIDO', 'PAGAMENTO EFETUADO',
  'PAGTO FATURA', 'PAGTO DE FATURA', 'PAGAMENTO MINIMO', 'SALDO ANTERIOR', 'SALDO EM ATRASO', 'SALDO FINANCIADO',
  'LIMITE', 'ENCARGOS', 'PARCELAMENTO DE FATURA', 'PARCELAMENTO DA FATURA', 'CREDITO ROTATIVO',
  'TOTAL', 'SUBTOTAL', 'VENCIMENTO', 'FECHAMENTO', 'CUSTO EFETIVO', 'CET ',
];

/** Uma linha lida, ainda sem o ano quando o PDF não traz: ele sai do fechamento. */
export interface LinhaLida {
  dia: number;
  mes: number;
  ano: number | null;
  loja: string;
  /** Sempre positivo; o tipo diz se é compra, estorno etc. */
  valor: Centavos;
  tipo: TipoDeLinha;
  parcela?: { atual: number; total: number };
  emDolar?: boolean;
}

export interface LeituraGenerica {
  banco: Banco;
  /** AAAA-MM-DD, ou nulo quando o PDF não traz: a Tela pergunta. */
  fechamento: string | null;
  vencimento: string | null;
  linhas: LinhaLida[];
  /** Totais impressos achados, na ordem do PDF. */
  totais: Centavos[];
  /** O total que a Tela sugere: o que bate com a soma, ou o primeiro achado. */
  totalSugerido: Centavos | null;
  /** Pagamentos, saldos e outras linhas com data e valor que ficaram de fora. */
  ignoradas: number;
}

// Tolerâncias em pontos do PDF.
const MESMA_LINHA = 2.5;
const ESPACO_ENTRE_PALAVRAS = 1;
const DISTANCIA_ENTRE_COLUNAS = 150;
const RODAPE_DO_ROTULO = 30;
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

const DATA_NUMERICA = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}|\d{2}))?(?=\s|$)/;
const DATA_COM_MES = /^(\d{1,2})\s*(?:de\s+|\/\s*)?(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)[a-zç]*\.?(?:\s+(?:de\s+)?(\d{4}))?(?=\s|$)/i;
const DINHEIRO = /(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}(?!\d)/;
const VALOR_NO_FIM = /(?:^|\s)([-−]?\s?(?:R\$\s?)?[-−]?\s?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2})(\s?[-−])?$/;

const semAcento = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

export function detectarBanco(texto: string): Banco {
  const t = semAcento(texto).toLowerCase();
  let melhor: Banco = 'outro';
  let vezes = 0;
  for (const [banco, marca] of MARCAS_DOS_BANCOS) {
    const n = t.match(marca)?.length ?? 0;
    if (n > vezes) {
      melhor = banco;
      vezes = n;
    }
  }
  return melhor;
}

export function lerFaturaGenerica(paginas: readonly PaginaDoPdf[]): LeituraGenerica {
  const linhasDaPagina = paginas.map((p) => agruparEmLinhas(p));
  const banco = detectarBanco(linhasDaPagina.flat().map((l) => l.texto).join('\n'));
  const { fechamento, vencimento } = acharDatas(linhasDaPagina.flat());

  const linhas: LinhaLida[] = [];
  let ignoradas = 0;
  for (const pagina of paginas) {
    for (const coluna of separarColunas(pagina)) {
      for (const linha of agruparEmLinhas(coluna)) {
        const lida = lerLancamento(linha.texto);
        if (lida === 'ignorada') ignoradas++;
        else if (lida) linhas.push(lida);
      }
    }
  }

  const totais = acharTotais(linhasDaPagina.flat());
  const soma = somaDasLinhas(linhas);
  const totalSugerido = totais.find((t) => t === soma) ?? totais[0] ?? null;
  return { banco, fechamento, vencimento, linhas, totais, totalSugerido, ignoradas };
}

/** O que a Fatura soma: compras, IOF e encargos, menos os estornos. */
export function somaDasLinhas(linhas: readonly Pick<LinhaLida, 'valor' | 'tipo'>[]): Centavos {
  return linhas.reduce((s, l) => (l.tipo === 'pagamento' ? s : l.tipo === 'estorno' ? s - l.valor : s + l.valor), 0);
}

/** Junta as linhas lidas (e corrigidas na Tela) com as datas confirmadas numa Fatura com ids estáveis. */
export function montarFatura(e: { banco: Banco; fechamento: string; vencimento: string; linhas: readonly LinhaLida[] }): Fatura {
  const vistos = new Map<string, number>();
  const linhas = e.linhas.map((l): LinhaDeFatura => {
    const data = dataCompleta(l, e.fechamento);
    const base = `${e.banco}-${e.fechamento}-${data}-${l.valor}-${l.loja.toUpperCase().replace(/[^A-Z0-9]+/g, '')}`;
    const n = (vistos.get(base) ?? 0) + 1;
    vistos.set(base, n);
    const linha: LinhaDeFatura = { id: n === 1 ? base : `${base}-${n}`, data, loja: l.loja, valor: l.valor, tipo: l.tipo };
    if (l.parcela) linha.parcela = l.parcela;
    if (l.emDolar) linha.emDolar = true;
    return linha;
  });
  return { id: `${e.banco}-${e.fechamento}`, fechamento: e.fechamento, vencimento: e.vencimento, linhas };
}

/**
 * Sem ano no PDF, vale o do fechamento, a não ser que a data fique bem depois dele: aí a
 * compra foi no ano anterior (dezembro numa Fatura que fecha em janeiro).
 */
export function dataCompleta(l: Pick<LinhaLida, 'dia' | 'mes' | 'ano'>, fechamento: string): string {
  const dd = String(l.dia).padStart(2, '0');
  const mm = String(l.mes).padStart(2, '0');
  if (l.ano) return `${l.ano}-${mm}-${dd}`;
  const ano = Number(fechamento.slice(0, 4));
  const candidata = `${ano}-${mm}-${dd}`;
  const diasDepois = (Date.parse(candidata) - Date.parse(fechamento)) / 86_400_000;
  return diasDepois > 15 ? `${ano - 1}-${mm}-${dd}` : candidata;
}

// --- Lançamentos -------------------------------------------------------------

/** Data no começo do texto: dia, mês, ano (ou nulo) e quanto texto ela ocupa. */
function dataNoComeco(texto: string): { dia: number; mes: number; ano: number | null; tamanho: number } | null {
  const n = DATA_NUMERICA.exec(texto);
  if (n) {
    const ano = n[3] ? Number(n[3].length === 2 ? `20${n[3]}` : n[3]) : null;
    return valida(Number(n[1]), Number(n[2]), ano, n[0].length);
  }
  const m = DATA_COM_MES.exec(texto);
  if (m) return valida(Number(m[1]), MESES.indexOf((m[2] ?? '').toLowerCase()) + 1, m[3] ? Number(m[3]) : null, m[0].length);
  return null;
}

function valida(dia: number, mes: number, ano: number | null, tamanho: number) {
  return dia >= 1 && dia <= 31 && mes >= 1 && mes <= 12 ? { dia, mes, ano, tamanho } : null;
}

const paraCentavos = (texto: string): Centavos => Number(texto.replace(/[^\d]/g, ''));

/** Uma linha de lançamento, 'ignorada' quando é pagamento, saldo etc., ou nulo quando não é lançamento. */
function lerLancamento(texto: string): LinhaLida | 'ignorada' | null {
  const data = dataNoComeco(texto);
  if (!data) return null;
  let resto = texto.slice(data.tamanho).trim();
  // Alguns bancos imprimem duas datas (compra e lançamento): fica a primeira.
  const segunda = dataNoComeco(resto);
  if (segunda && resto.length > segunda.tamanho) resto = resto.slice(segunda.tamanho).trim();

  const valor = VALOR_NO_FIM.exec(resto);
  if (!valor?.[1]) return null;
  const negativo = /[-−]/.test(valor[1]) || !!valor[2];
  const centavos = paraCentavos(valor[1]);
  let descricao = resto.slice(0, valor.index).trim();

  const emDolar = /US\$|USD|U\$/i.test(descricao);
  // Tira da descrição o valor em dólar e os símbolos de moeda que sobram antes do R$.
  descricao = descricao.replace(/(US\$|USD|U\$|R\$)\s?([-−]?\s?[\d.,]+)?/gi, ' ').replace(/\s+[\d.]+,\d{2}$/, '').replace(/\s+/g, ' ').trim();
  if (!descricao || !centavos) return null;

  const normalizada = semAcento(descricao).toUpperCase();
  if (PALAVRAS_IGNORADAS.some((p) => normalizada.includes(p)) || (negativo && normalizada.includes('PAGAMENTO'))) return 'ignorada';

  const ehEstorno = negativo || /\bESTORNO\b/.test(normalizada);
  const tipo: TipoDeLinha = ehEstorno ? 'estorno'
    : /\bIOF\b/.test(normalizada) ? 'iof'
    : /\b(JUROS|MULTA|ANUIDADE|TARIFA)\b/.test(normalizada) ? 'encargo'
    : 'compra';
  if (ehEstorno) descricao = descricao.replace(/^(ESTORNO|CR[EÉ]DITO)(\s+(DE|DA|DO))?\s+/i, '');

  const { nome, parcela } = separarParcela(descricao);
  const linha: LinhaLida = { dia: data.dia, mes: data.mes, ano: data.ano, loja: nome, valor: centavos, tipo };
  if (parcela) linha.parcela = parcela;
  if (emDolar) linha.emDolar = true;
  return linha;
}

/** "LOJA PARCELA 2/10", "LOJA PARC 02/10", "LOJA - Parcela 2 de 10" ou "LOJA 02/10" → Loja e Parcela. */
function separarParcela(loja: string): { nome: string; parcela?: { atual: number; total: number } } {
  const m = /(?:^|\s)(?:PARCELA|PARC\.?)\s*(\d{1,2})\s*(?:\/|DE)\s*(\d{1,2})(?=\s|$)/i.exec(loja)
    ?? /(?:^|\s)(\d{1,2})\s*\/\s*(\d{1,2})(?=\s|$)/.exec(loja);
  if (!m) return { nome: loja };
  const atual = Number(m[1]);
  const total = Number(m[2]);
  if (atual < 1 || total < 2 || atual > total) return { nome: loja };
  const nome = (loja.slice(0, m.index) + loja.slice(m.index + m[0].length)).replace(/\s+/g, ' ').replace(/[\s\-–—]+$/, '').trim();
  return { nome: nome || loja, parcela: { atual, total } };
}

// --- Datas e total impressos -------------------------------------------------

interface Linha {
  itens: ItemDeTexto[];
  texto: string;
  y: number;
}

type Rotulo = 'vencimento' | 'fechamento' | 'melhorData' | 'total';
const ROTULOS: [Rotulo, RegExp][] = [
  ['melhorData', /melhor (?:data|dia)(?: (?:de|para) compras?)?/g],
  ['vencimento', /vencimento/g],
  ['fechamento', /fechamento|data de corte/g],
  ['total', /\b(?:total da fatura|total desta fatura|total geral|valor total|total a pagar|total dos lancamentos|valor da fatura)/g],
];

/** Uma data completa em qualquer lugar do texto: dd/mm/aaaa, dd/mm/aa ou "10 JAN 2027". */
function dataCompletaNoTexto(texto: string): string | null {
  for (let i = 0; i < texto.length; i++) {
    if (i > 0 && /\d/.test(texto[i - 1] ?? '')) continue;
    const d = dataNoComeco(texto.slice(i));
    if (d?.ano) return `${d.ano}-${String(d.mes).padStart(2, '0')}-${String(d.dia).padStart(2, '0')}`;
  }
  return null;
}

function dinheiroNoTexto(texto: string): Centavos | null {
  const m = DINHEIRO.exec(texto);
  return m ? paraCentavos(m[0]) : null;
}

/**
 * Cada rótulo achado com o texto que vem depois dele na mesma linha (até o próximo rótulo)
 * e a linha de baixo, para quando o valor está embaixo do rótulo.
 */
function rotulosAchados(linhas: readonly Linha[]) {
  const achados: { rotulo: Rotulo; depois: string; x: number; abaixo: Linha | undefined }[] = [];
  linhas.forEach((linha, i) => {
    const texto = semAcento(linha.texto).toLowerCase();
    const marcas: { rotulo: Rotulo; inicio: number; fim: number }[] = [];
    for (const [rotulo, re] of ROTULOS) {
      for (const m of texto.matchAll(re)) {
        const inicio = m.index ?? 0;
        if (marcas.some((o) => inicio < o.fim && inicio + m[0].length > o.inicio)) continue;
        marcas.push({ rotulo, inicio, fim: inicio + m[0].length });
      }
    }
    marcas.sort((a, b) => a.inicio - b.inicio);
    const seguinte = linhas[i + 1];
    const abaixo = seguinte && seguinte.y < linha.y && linha.y - seguinte.y <= RODAPE_DO_ROTULO ? seguinte : undefined;
    marcas.forEach((m, j) => {
      const depois = linha.texto.slice(m.fim, marcas[j + 1]?.inicio ?? linha.texto.length);
      achados.push({ rotulo: m.rotulo, depois, x: xNoTexto(linha, m.inicio), abaixo });
    });
  });
  return achados;
}

/** O x do pedaço onde começa o caractere `posicao` do texto da linha. */
function xNoTexto(linha: Linha, posicao: number): number {
  let andado = 0;
  for (const item of [...linha.itens].sort((a, b) => a.x - b.x)) {
    andado += item.texto.length + 1;
    if (posicao < andado) return item.x;
  }
  return linha.itens[0]?.x ?? 0;
}

/** O pedaço da linha de baixo mais perto, no x, do rótulo de cima. */
function embaixo<T>(linha: Linha | undefined, x: number, ler: (texto: string) => T | null): T | null {
  if (!linha) return null;
  const candidatos = linha.itens
    .map((item) => ({ valor: ler(item.texto), distancia: Math.abs(item.x - x) }))
    .filter((c) => c.valor !== null && c.distancia < 120)
    .sort((a, b) => a.distancia - b.distancia);
  return candidatos[0]?.valor ?? null;
}

function acharDatas(linhas: readonly Linha[]): { fechamento: string | null; vencimento: string | null } {
  const datas: Partial<Record<Rotulo, string>> = {};
  for (const r of rotulosAchados(linhas)) {
    if (r.rotulo === 'total' || datas[r.rotulo]) continue;
    const vazio = /^[\s:]*$/.test(r.depois);
    const data = dataCompletaNoTexto(r.depois) ?? (vazio ? embaixo(r.abaixo, r.x, dataCompletaNoTexto) : null);
    if (data) datas[r.rotulo] = data;
  }
  // A melhor data de compra é o dia seguinte ao fechamento.
  const fechamento = datas.fechamento ?? (datas.melhorData ? somarDias(datas.melhorData, -1) : null);
  return { fechamento, vencimento: datas.vencimento ?? null };
}

function acharTotais(linhas: readonly Linha[]): Centavos[] {
  const totais: Centavos[] = [];
  for (const r of rotulosAchados(linhas)) {
    if (r.rotulo !== 'total') continue;
    const valor = dinheiroNoTexto(r.depois) ?? embaixo(r.abaixo, r.x, dinheiroNoTexto);
    if (valor !== null && !totais.includes(valor)) totais.push(valor);
  }
  return totais;
}

function somarDias(data: string, dias: number): string {
  const d = new Date(`${data}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

// --- Colunas e linhas ----------------------------------------------------------

const MES_NO_COMECO = new RegExp(`^(${MESES.join('|')})`, 'i');

/** O pedaço começa uma data: "12/09", "12/09/2026", "12 SET" ou o dia "12" com o mês logo ao lado. */
function comecaData(item: ItemDeTexto, pagina: readonly ItemDeTexto[]): boolean {
  const texto = item.texto.trim();
  if (dataNoComeco(texto)) return true;
  if (!/^\d{1,2}$/.test(texto)) return false;
  return pagina.some((o) => o !== item && Math.abs(o.y - item.y) <= MESMA_LINHA && o.x > item.x
    && o.x - (item.x + item.largura) < 30 && MES_NO_COMECO.test(o.texto.trim()));
}

/**
 * As datas dos lançamentos começam sempre no mesmo x em cada coluna. Com dois grupos
 * de x bem separados, a página tem duas colunas, e a divisa fica logo antes do grupo da direita.
 * Uma data solta (no cabeçalho, por exemplo) não conta como coluna.
 */
function separarColunas(pagina: readonly ItemDeTexto[]): ItemDeTexto[][] {
  const contagem = new Map<number, number>();
  for (const item of pagina) {
    if (!comecaData(item, pagina)) continue;
    const x = Math.round(item.x);
    contagem.set(x, (contagem.get(x) ?? 0) + 1);
  }
  const inicios = [...contagem].filter(([, n]) => n >= 2).map(([x]) => x).sort((a, b) => a - b);
  for (let i = 1; i < inicios.length; i++) {
    const atual = inicios[i] ?? 0;
    if (atual - (inicios[i - 1] ?? 0) > DISTANCIA_ENTRE_COLUNAS) {
      const divisa = atual - 3;
      return [pagina.filter((it) => it.x < divisa), pagina.filter((it) => it.x >= divisa)];
    }
  }
  return [[...pagina]];
}

function agruparEmLinhas(itens: readonly ItemDeTexto[]): Linha[] {
  const ordenados = [...itens].sort((a, b) => b.y - a.y || a.x - b.x);
  const grupos: { y: number; itens: ItemDeTexto[] }[] = [];
  for (const item of ordenados) {
    const atual = grupos[grupos.length - 1];
    if (atual && Math.abs(atual.y - item.y) <= MESMA_LINHA) atual.itens.push(item);
    else grupos.push({ y: item.y, itens: [item] });
  }
  return grupos.map((g) => ({ itens: g.itens, texto: juntar(g.itens), y: g.y }));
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

export interface ConferenciaDoTotal {
  soma: Centavos;
  /** Total impresso menos a soma: positivo quando falta linha, negativo quando sobra. */
  diferenca: Centavos;
  bate: boolean;
}

/** Compara a soma das linhas com o total que a pessoa confirmou. A Importação só segue quando bate. */
export function conferirTotal(linhas: readonly Pick<LinhaLida, 'valor' | 'tipo'>[], total: Centavos): ConferenciaDoTotal {
  const soma = somaDasLinhas(linhas);
  return { soma, diferenca: total - soma, bate: soma === total };
}

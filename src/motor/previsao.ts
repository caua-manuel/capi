import { nomesParecidos } from '../conciliacao/conciliacao';
import { cartaoDe, type CartoesDoUsuario, type DatasDoCartao } from '../dominio/cartao';
import type { AjusteDaFatura } from '../dominio/limiteDaFatura';
import type { Fatura } from '../dominio/fatura';
import type { Fixo } from '../dominio/fixo';
import { lojaPreenchida, type Lancamento } from '../dominio/lancamento';
import { dataNoMes, diferencaEmDias, diferencaEmMeses, mesDaData, somarDias, somarMeses } from './datas';
import type { Centavos } from './dinheiro';
import { fixosDoMes } from './fixos';
import { detectarRecorrentes, type Recorrente } from './recorrentes';

export type { Cartao, DatasDoCartao } from '../dominio/cartao';

export type OrigemDoItem = 'lancamento' | 'parcela' | 'recorrente' | 'fixo' | 'ajuste';

export interface ItemDaPrevisao {
  origem: OrigemDoItem;
  loja: string;
  valor: Centavos;
  categoriaId: string;
  /** Data da compra ou data esperada, AAAA-MM-DD. */
  data: string;
  parcela?: { atual: number; total: number };
}

export interface CategoriaNaPrevisao {
  categoriaId: string;
  total: Centavos;
  /** As Lojas que mais pesaram, da maior para a menor. */
  lojas: { loja: string; total: Centavos }[];
}

export interface PrevisaoDeFatura {
  ciclo: { de: string; ate: string; vencimento: string };
  diasAteFechamento: number;
  total: Centavos;
  porCategoria: CategoriaNaPrevisao[];
  itens: ItemDaPrevisao[];
}

const TOLERANCIA_DE_DIAS = 3;
const LOJAS_POR_CATEGORIA = 3;

/** Lançamento pago no cartão: o que veio da Fatura ou do Apple Pay, e os manuais que não são Pix. */
export function noCartao(l: Lancamento): boolean {
  if (l.origem !== 'manual') return true;
  return l.categoriaId !== 'pix-pessoas' && !/^pix\b/i.test(l.loja.trim());
}

export function cicloDaFatura(hoje: string, cartao: DatasDoCartao) {
  const mes = mesDaData(hoje);
  const fechaEsteMes = Number(hoje.slice(8, 10)) <= cartao.diaDeFechamento;
  const mesDoFechamento = fechaEsteMes ? mes : somarMeses(mes, 1);
  const ate = dataNoMes(mesDoFechamento, cartao.diaDeFechamento);
  const de = somarDias(dataNoMes(somarMeses(mesDoFechamento, -1), cartao.diaDeFechamento), 1);
  const mesDoVencimento = cartao.diaDeVencimento > cartao.diaDeFechamento ? mesDoFechamento : somarMeses(mesDoFechamento, 1);
  return { de, ate, vencimento: dataNoMes(mesDoVencimento, cartao.diaDeVencimento) };
}

export function ciclosDosLancamentos(hoje: string, cartao: DatasDoCartao, lancamentos: readonly Lancamento[]) {
  const mesAtual = mesDaData(cicloDaFatura(hoje, cartao).ate);
  const porMes = new Map<string, Lancamento[]>();
  let primeiroMes = somarMeses(mesAtual, -1);
  for (const lancamento of lancamentos) {
    if (!noCartao(lancamento)) continue;
    const mes = mesDaData(cicloDaFatura(lancamento.data, cartao).ate);
    if (mes > mesAtual) continue;
    const lista = porMes.get(mes) ?? [];
    lista.push(lancamento);
    porMes.set(mes, lista);
    if (mes < primeiroMes) primeiroMes = mes;
  }

  const ciclos = [];
  for (let mes = mesAtual; mes >= primeiroMes; mes = somarMeses(mes, -1)) {
    ciclos.push({ ...cicloDaFatura(`${mes}-01`, cartao), lancamentos: porMes.get(mes) ?? [] });
  }
  return ciclos;
}

export type OrdemDosLancamentos = 'recente' | 'antiga' | 'maior' | 'menor';

const maisRecente = (a: Lancamento, b: Lancamento) => b.data.localeCompare(a.data) || b.criadoEm.localeCompare(a.criadoEm);
const compararLancamentos: Record<OrdemDosLancamentos, (a: Lancamento, b: Lancamento) => number> = {
  recente: maisRecente,
  antiga: (a, b) => maisRecente(b, a),
  maior: (a, b) => b.valor - a.valor || maisRecente(a, b),
  menor: (a, b) => a.valor - b.valor || maisRecente(a, b),
};

export function filtrarLancamentosDaFatura(lancamentos: readonly Lancamento[], categorias: readonly string[], ordem: OrdemDosLancamentos) {
  const lista = lancamentos.filter((l) => categorias.length === 0 || categorias.includes(l.categoriaId));
  return { lista: lista.sort(compararLancamentos[ordem]), total: lista.reduce((soma, l) => soma + l.valor, 0) };
}

export interface EntradaDaPrevisao {
  hoje: string;
  cartao: DatasDoCartao;
  lancamentos: readonly Lancamento[];
  faturas: readonly Fatura[];
  fixos: readonly Fixo[];
  recorrentes: readonly Recorrente[];
  /** Diferenças aceitas na Conferência com o banco. */
  ajustes?: readonly AjusteDaFatura[];
  iofInternacional: number;
}

export function preverFatura(e: EntradaDaPrevisao): PrevisaoDeFatura {
  const ciclo = cicloDaFatura(e.hoje, e.cartao);
  const noCiclo = (data: string) => data >= ciclo.de && data <= ciclo.ate;
  const mesesDoCiclo = [mesDaData(ciclo.de), mesDaData(ciclo.ate)].filter((m, i, l) => l.indexOf(m) === i);
  const itens: ItemDaPrevisao[] = [];

  // 1. Lançamentos do ciclo pagos no cartão (data da compra).
  const lancados = e.lancamentos.filter((l) => noCartao(l) && noCiclo(l.data));
  for (const l of lancados) itens.push({ origem: 'lancamento', loja: l.loja, valor: l.valor, categoriaId: l.categoriaId, data: l.data, ...(l.parcela ? { parcela: l.parcela } : {}) });

  // 2. A próxima Parcela das compras parceladas da última Fatura antes deste ciclo.
  const anteriores = e.faturas.filter((f) => f.fechamento < ciclo.ate).sort((a, b) => b.fechamento.localeCompare(a.fechamento));
  const ultima = anteriores[0];
  if (ultima) {
    const passos = diferencaEmMeses(mesDaData(ultima.fechamento), mesDaData(ciclo.ate));
    for (const linha of ultima.linhas) {
      if (linha.tipo !== 'compra' || !linha.parcela) continue;
      const atual = linha.parcela.atual + passos;
      if (passos < 1 || atual > linha.parcela.total) continue;
      // Parcela já lançada à mão neste ciclo: não conta de novo.
      const total = linha.parcela.total;
      if (lancados.some((l) => l.parcela?.atual === atual && l.parcela.total === total && nomesParecidos(l.loja, linha.loja))) continue;
      itens.push({
        origem: 'parcela', loja: linha.loja, valor: linha.valor, categoriaId: linha.categoriaId ?? 'outros', data: ciclo.ate,
        parcela: { atual, total: linha.parcela.total },
      });
    }
  }

  // 3. Fixos no cartão que caem neste ciclo.
  const fixos = mesesDoCiclo.flatMap((m) => fixosDoMes(e.fixos, m)).filter((f) => f.forma === 'cartao' && noCiclo(f.data));
  for (const f of fixos) itens.push({ origem: 'fixo', loja: f.nome, valor: f.valor, categoriaId: f.categoriaId, data: f.data });

  // 4. Recorrentes esperados no ciclo que ainda não foram lançados (e que não são um Fixo já contado).
  for (const r of e.recorrentes) {
    const data = mesesDoCiclo.map((m) => dataNoMes(m, r.dia)).find(noCiclo);
    if (!data) continue;
    const jaLancado = lancados.some((l) => nomesParecidos(l.loja, r.loja) && Math.abs(l.valor - r.valor) <= r.valor * 0.1);
    const ehFixo = fixos.some((f) => f.valor === r.valor && Math.abs(diferencaEmDias(f.data, data)) <= TOLERANCIA_DE_DIAS);
    if (jaLancado || ehFixo) continue;
    const valor = Math.round(r.valor * (r.emDolar ? 1 + e.iofInternacional : 1));
    itens.push({ origem: 'recorrente', loja: r.loja, valor, categoriaId: r.categoriaId ?? 'assinaturas', data });
  }

  for (const a of e.ajustes ?? []) {
    if (noCiclo(a.data)) itens.push({ origem: 'ajuste', loja: 'Ajuste', valor: a.valor, categoriaId: 'outros', data: a.data });
  }

  return {
    ciclo,
    diasAteFechamento: diferencaEmDias(e.hoje, ciclo.ate),
    total: itens.reduce((s, i) => s + i.valor, 0),
    porCategoria: agruparPorCategoria(itens),
    itens,
  };
}

function agruparPorCategoria(itens: readonly ItemDaPrevisao[]): CategoriaNaPrevisao[] {
  const porCategoria = new Map<string, { total: Centavos; lojas: Map<string, Centavos> }>();
  for (const i of itens) {
    const c = porCategoria.get(i.categoriaId) ?? { total: 0, lojas: new Map() };
    c.total += i.valor;
    const loja = lojaPreenchida(i.loja);
    c.lojas.set(loja, (c.lojas.get(loja) ?? 0) + i.valor);
    porCategoria.set(i.categoriaId, c);
  }
  return [...porCategoria].map(([categoriaId, c]) => ({
    categoriaId, total: c.total,
    lojas: [...c.lojas].map(([loja, total]) => ({ loja, total })).sort((a, b) => b.total - a.total).slice(0, LOJAS_POR_CATEGORIA),
  })).sort((a, b) => b.total - a.total);
}

export interface PrevisaoDoCartao {
  cartaoId: string;
  nome: string;
  previsao: PrevisaoDeFatura;
}

export interface EntradaDasPrevisoes {
  hoje: string;
  cartoes: CartoesDoUsuario;
  lancamentos: readonly Lancamento[];
  faturas: readonly Fatura[];
  fixos: readonly Fixo[];
  ajustes?: readonly AjusteDaFatura[];
  iofInternacional: number;
}

/**
 * Uma Previsão de fatura para cada cartão, na ordem dos cartões. Cada uma usa os Lançamentos,
 * as Faturas e os Recorrentes do próprio cartão; os Fixos no cartão entram no cartão padrão.
 */
export function preverFaturasPorCartao(e: EntradaDasPrevisoes): PrevisaoDoCartao[] {
  return e.cartoes.cartoes.map((cartao) => {
    const doCartao = (cartaoId: string | undefined) => cartaoDe(cartaoId, e.cartoes) === cartao.id;
    const faturas = e.faturas.filter((f) => doCartao(f.cartaoId));
    const previsao = preverFatura({
      hoje: e.hoje, cartao, faturas, ajustes: (e.ajustes ?? []).filter((a) => a.cartaoId === cartao.id),
      lancamentos: e.lancamentos.filter((l) => doCartao(l.cartaoId)),
      fixos: cartao.id === e.cartoes.padrao ? e.fixos : [],
      recorrentes: detectarRecorrentes(faturas, e.iofInternacional),
      iofInternacional: e.iofInternacional,
    });
    return { cartaoId: cartao.id, nome: cartao.nome, previsao };
  });
}

/**
 * O total de todos os cartões. O ciclo e os dias até o fechamento são os do cartão que fecha
 * primeiro. Com um cartão só, é a Previsão dele.
 */
export function somarPrevisoes(lista: readonly PrevisaoDoCartao[]): PrevisaoDeFatura | null {
  const [unica] = lista;
  if (!unica) return null;
  if (lista.length === 1) return unica.previsao;
  const primeira = [...lista].sort((a, b) => a.previsao.ciclo.ate.localeCompare(b.previsao.ciclo.ate))[0]!.previsao;
  const itens = lista.flatMap((p) => p.previsao.itens);
  return {
    ciclo: primeira.ciclo,
    diasAteFechamento: primeira.diasAteFechamento,
    total: lista.reduce((s, p) => s + p.previsao.total, 0),
    porCategoria: agruparPorCategoria(itens),
    itens,
  };
}

// Análise de gastos: para onde vai o dinheiro, só com regras (docs/motor-financeiro.md,
// "Análise de gastos"). Puro: recebe Lançamentos e Recorrentes e devolve números e achados.

import type { Categoria, Grupo } from '../dominio/categorias';
import { lojaPreenchida, type Lancamento } from '../dominio/lancamento';
import { mesDaData, somarMeses } from './datas';
import type { Centavos } from './dinheiro';
import { chaveDaLoja, type Recorrente } from './recorrentes';

/** Meses fechados analisados: o mês em andamento ainda está incompleto. */
const MESES_ANALISADOS = 3;
/** Compra pequena: abaixo de R$ 50. */
const LIMITE_DO_PEQUENO = 5000;
/** Uma Loja entra nos "pequenos que somam" a partir de 3 compras pequenas. */
const REPETICOES_DO_PEQUENO = 3;
/** Alta: o último mês ficou 20% e R$ 50 acima da média dos dois anteriores. */
const ALTA_PERCENTUAL = 20;
const ALTA_MINIMA = 5000;
/** Achados: Categoria que pesa a partir de 25% do total; Loja, a partir de 15%. */
const CATEGORIA_PESA = 25;
const LOJA_PESA = 15;
/** Pequenos viram achado a partir de 10% do total ou R$ 100 por mês. */
const PEQUENOS_PESAM = 10;
const PEQUENOS_MINIMO_POR_MES = 10000;
const LOJAS_NO_RANKING = 5;
const LOJAS_DOS_PEQUENOS = 3;

export interface EntradaDaAnalise {
  hoje: string;
  lancamentos: readonly Lancamento[];
  categorias: readonly Categoria[];
  recorrentes: readonly Recorrente[];
}

export interface TotalDaLoja {
  /** Nome como apareceu por último. */
  loja: string;
  quantidade: number;
  total: Centavos;
}

export type Achado =
  | { tipo: 'categoria-pesa'; categoriaId: string; percentual: number; porMes: Centavos }
  | { tipo: 'alta'; categoriaId: string; diferenca: Centavos; porMes: Centavos }
  | { tipo: 'pequenos'; quantidade: number; percentual: number; porMes: Centavos }
  | { tipo: 'recorrentes'; quantidade: number; porMes: Centavos }
  | { tipo: 'loja-pesa'; loja: string; percentual: number; porMes: Centavos };

export interface AnaliseDeGastos {
  /** Meses fechados analisados, AAAA-MM, do mais antigo ao mais novo. */
  meses: string[];
  mesesComGasto: number;
  /** Falso quando não há gasto nos meses fechados: a Tela explica o que falta. */
  suficiente: boolean;
  total: Centavos;
  /** Média dos meses que tiveram gasto. */
  mediaMensal: Centavos;
  porGrupo: { grupo: Grupo; total: Centavos; percentual: number }[];
  porCategoria: { categoriaId: string; total: Centavos; percentual: number; mediaMensal: Centavos }[];
  altas: { categoriaId: string; ultimoMes: Centavos; mediaAnterior: Centavos; diferenca: Centavos }[];
  pequenos: { limite: Centavos; quantidade: number; total: Centavos; percentual: number; lojas: TotalDaLoja[] };
  lojas: (TotalDaLoja & { percentual: number })[];
  recorrentes: { quantidade: number; porMes: Centavos; porAno: Centavos; duplicadas: number };
  fimDeSemana: { total: Centavos; percentual: number };
  /** Em ordem do impacto por mês, do maior para o menor. */
  achados: Achado[];
}

const somar = (lista: readonly Lancamento[]) => lista.reduce((s, l) => s + l.valor, 0);

/** Agrupa por Loja: "IFOOD*LANCHES" entra em "iFood", mas "Mercado Central" e "Mercado do Bairro" ficam separados. */
function porLoja(lancamentos: readonly Lancamento[]): (TotalDaLoja & { categorias: Set<string> })[] {
  const comChave = lancamentos
    .map((l) => ({ l, chave: chaveDaLoja(lojaPreenchida(l.loja)) }))
    .filter((x) => x.chave);
  const chaves = [...new Set(comChave.map((x) => x.chave))].sort((a, b) => a.length - b.length);
  const raiz = new Map<string, string>();
  for (const chave of chaves) {
    const menor = chaves.find((c) => c.length < chave.length && chave.startsWith(`${c} `));
    raiz.set(chave, menor ? (raiz.get(menor) ?? menor) : chave);
  }
  const grupos = new Map<string, TotalDaLoja & { ultimaData: string; categorias: Set<string> }>();
  for (const { l, chave } of comChave) {
    const r = raiz.get(chave) ?? chave;
    const g = grupos.get(r) ?? { loja: l.loja, quantidade: 0, total: 0, ultimaData: '', categorias: new Set<string>() };
    g.categorias.add(l.categoriaId);
    g.quantidade++;
    g.total += l.valor;
    if (l.data >= g.ultimaData) {
      g.ultimaData = l.data;
      g.loja = l.loja.trim();
    }
    grupos.set(r, g);
  }
  return [...grupos.values()]
    .map(({ loja, quantidade, total, categorias }) => ({ loja, quantidade, total, categorias }))
    .sort((a, b) => b.total - a.total || b.quantidade - a.quantidade);
}

export function analisarGastos(e: EntradaDaAnalise): AnaliseDeGastos {
  const atual = mesDaData(e.hoje);
  const meses = Array.from({ length: MESES_ANALISADOS }, (_, i) => somarMeses(atual, i - MESES_ANALISADOS));
  // Estornos (crédito, valor negativo) descontam dos totais; pequenos, Lojas e fim de semana contam só compras.
  const doPeriodo = e.lancamentos.filter((l) => meses.includes(mesDaData(l.data)));
  const compras = doPeriodo.filter((l) => l.valor > 0);
  const doMes = (mes: string, lista: readonly Lancamento[] = doPeriodo) => lista.filter((l) => mesDaData(l.data) === mes);

  const mesesComGasto = meses.filter((m) => doMes(m, compras).length > 0).length;
  const divisor = Math.max(1, mesesComGasto);
  const total = somar(doPeriodo);
  const pct = (valor: Centavos) => (total > 0 ? Math.round((valor * 100) / total) : 0);
  const porMes = (valor: Centavos) => Math.round(valor / divisor);

  // Categorias e Grupos
  const idsDasCategorias = [...new Set(doPeriodo.map((l) => l.categoriaId))];
  const porCategoria = idsDasCategorias
    .map((categoriaId) => {
      const t = somar(doPeriodo.filter((l) => l.categoriaId === categoriaId));
      return { categoriaId, total: t, percentual: pct(t), mediaMensal: porMes(t) };
    })
    .sort((a, b) => b.total - a.total);
  const grupoDe = (id: string): Grupo => e.categorias.find((c) => c.id === id)?.grupo ?? 'estilo-de-vida';
  const totaisPorGrupo = new Map<Grupo, Centavos>();
  for (const c of porCategoria) totaisPorGrupo.set(grupoDe(c.categoriaId), (totaisPorGrupo.get(grupoDe(c.categoriaId)) ?? 0) + c.total);
  const porGrupo = [...totaisPorGrupo].map(([grupo, t]) => ({ grupo, total: t, percentual: pct(t) })).sort((a, b) => b.total - a.total);

  // Altas: último mês fechado contra a média dos dois anteriores
  const [primeiro, segundo, ultimo] = meses as [string, string, string];
  const altas = idsDasCategorias
    .map((categoriaId) => {
      const daCategoria = doPeriodo.filter((l) => l.categoriaId === categoriaId);
      const ultimoMes = somar(doMes(ultimo, daCategoria));
      const mediaAnterior = Math.round((somar(doMes(primeiro, daCategoria)) + somar(doMes(segundo, daCategoria))) / 2);
      return { categoriaId, ultimoMes, mediaAnterior, diferenca: ultimoMes - mediaAnterior };
    })
    .filter((a) => a.diferenca >= ALTA_MINIMA && a.ultimoMes * 100 >= a.mediaAnterior * (100 + ALTA_PERCENTUAL))
    .sort((a, b) => b.diferenca - a.diferenca);

  // Pequenos que somam
  const pequenosLista = compras.filter((l) => l.valor < LIMITE_DO_PEQUENO);
  const totalPequenos = somar(pequenosLista);
  const pequenos = {
    limite: LIMITE_DO_PEQUENO,
    quantidade: pequenosLista.length,
    total: totalPequenos,
    percentual: pct(totalPequenos),
    lojas: porLoja(pequenosLista).filter((l) => l.quantidade >= REPETICOES_DO_PEQUENO).slice(0, LOJAS_DOS_PEQUENOS).map(({ loja, quantidade, total }) => ({ loja, quantidade, total })),
  };

  const lojasComCategorias = porLoja(compras).slice(0, LOJAS_NO_RANKING);
  const lojas = lojasComCategorias.map(({ loja, quantidade, total }) => ({ loja, quantidade, total, percentual: pct(total) }));

  const porAno = e.recorrentes.reduce((s, r) => s + r.custoAnual, 0);
  const recorrentes = {
    quantidade: e.recorrentes.length,
    porMes: Math.round(porAno / 12),
    porAno,
    duplicadas: e.recorrentes.filter((r) => r.duplicada).length,
  };

  // Sábado e domingo, pela data da compra
  const ehFimDeSemana = (data: string) => [0, 6].includes(new Date(`${data}T12:00:00Z`).getUTCDay());
  const totalFimDeSemana = somar(compras.filter((l) => ehFimDeSemana(l.data)));
  const fimDeSemana = { total: totalFimDeSemana, percentual: pct(totalFimDeSemana) };

  const achados: Achado[] = [];
  const maior = porCategoria[0];
  if (maior && maior.percentual >= CATEGORIA_PESA) achados.push({ tipo: 'categoria-pesa', categoriaId: maior.categoriaId, percentual: maior.percentual, porMes: maior.mediaMensal });
  for (const a of altas) achados.push({ tipo: 'alta', categoriaId: a.categoriaId, diferenca: a.diferenca, porMes: a.diferenca });
  if (pequenos.quantidade && (pequenos.percentual >= PEQUENOS_PESAM || porMes(totalPequenos) >= PEQUENOS_MINIMO_POR_MES)) {
    achados.push({ tipo: 'pequenos', quantidade: pequenos.quantidade, percentual: pequenos.percentual, porMes: porMes(totalPequenos) });
  }
  if (recorrentes.quantidade) achados.push({ tipo: 'recorrentes', quantidade: recorrentes.quantidade, porMes: recorrentes.porMes });
  // A Loja não repete o achado da Categoria: só conta se não for toda da Categoria que já pesa.
  const lojaMaior = lojas[0];
  const categoriasDaLoja = lojasComCategorias[0]?.categorias;
  const repete = !!maior && maior.percentual >= CATEGORIA_PESA && categoriasDaLoja?.size === 1 && categoriasDaLoja.has(maior.categoriaId);
  if (lojaMaior && lojaMaior.percentual >= LOJA_PESA && !repete) achados.push({ tipo: 'loja-pesa', loja: lojaMaior.loja, percentual: lojaMaior.percentual, porMes: porMes(lojaMaior.total) });
  achados.sort((a, b) => b.porMes - a.porMes);

  return {
    meses, mesesComGasto, suficiente: mesesComGasto > 0, total, mediaMensal: Math.round(total / divisor),
    porGrupo, porCategoria, altas, pequenos, lojas, recorrentes, fimDeSemana, achados,
  };
}

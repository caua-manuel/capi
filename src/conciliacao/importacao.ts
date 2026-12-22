// Importação com Conciliação, em duas etapas puras:
// 1. prepararImportacao: junta a Fatura lida com os Lançamentos e os Fixos no cartão e
//    monta o Revisar (já lançado, já importado, novo com Categoria sugerida, duvidosa).
// 2. confirmarImportacao: aplica as escolhas do Usuário e devolve o que gravar.
// Nada é gravado aqui: quem grava é o Repositório, e só depois da confirmação.

import type { Fatura, LinhaDeFatura } from '../dominio/fatura';
import type { Fixo } from '../dominio/fixo';
import type { Lancamento } from '../dominio/lancamento';
import { dataNoMes, diferencaEmDias, mesDaData, somarDias, somarMeses } from '../motor/datas';
import { fixosDoMes } from '../motor/fixos';
import { chaveDaLoja } from '../motor/recorrentes';
import { conciliar } from './conciliacao';

const ID_OUTROS = 'outros';
/** O estorno procura a compra original até 90 dias antes dele. */
export const DIAS_DO_ESTORNO = 90;

/** "ESTORNO LOJA X" e "LOJA X" são a mesma Loja; "LOJA X" e "LOJA Y", não. */
function mesmaLoja(a: string, b: string): boolean {
  const x = chaveDaLoja(a.replace(/^(estorno|cr[eé]dito)\s+(de\s+)?/i, ''));
  const y = chaveDaLoja(b);
  if (!x || !y) return false;
  return x === y || x.startsWith(`${y} `) || y.startsWith(`${x} `);
}

export interface EntradaDaImportacao {
  fatura: Fatura;
  /** Lançamentos do ciclo da Fatura, com folga: 3 dias depois e 90 antes (para achar a compra de um estorno). */
  lancamentos: readonly Lancamento[];
  fixos: readonly Fixo[];
  /** Categoria pela Loja aprendida (Regra de estabelecimento) ou por palavra-chave. */
  sugerirCategoria: (loja: string) => string | null;
  /** Momento da Importação, ISO. */
  agora: string;
  /** Cartão padrão: Lançamentos sem cartão são dele, e os Fixos no cartão também. */
  cartaoPadrao?: string | null;
}

export type ItemDaImportacao =
  /** A linha já virou Lançamento numa Importação anterior. */
  | { tipo: 'ja-importado'; linha: LinhaDeFatura; categoriaId?: string }
  /** A linha já existia como Lançamento (manual ou Apple Pay) ou como Fixo no cartão. */
  | { tipo: 'ja-lancado'; linha: LinhaDeFatura; lancamento?: Lancamento; fixo?: string; categoriaId: string }
  /** Linha nova: vira Lançamento com a Categoria sugerida, que o Usuário pode trocar. */
  | { tipo: 'novo'; linha: LinhaDeFatura; lancamento: Lancamento; sugerida: string | null }
  /** Mesmo valor e data de um Lançamento, mas nome diferente: o Usuário decide. */
  | { tipo: 'duvidosa'; linha: LinhaDeFatura; lancamento: Lancamento; novo: Lancamento; sugerida: string | null }
  /** Estorno com a compra original achada: vira crédito (valor negativo) na Categoria dela. */
  | { tipo: 'estorno'; linha: LinhaDeFatura; lancamento: Lancamento; original: { loja: string; data: string; linhaId?: string; categoriaId?: string } }
  /** Estorno sem a compra original: o Usuário escolhe a Categoria do crédito. */
  | { tipo: 'estorno-sem-par'; linha: LinhaDeFatura; lancamento: Lancamento };

export interface RevisaoDaImportacao {
  fatura: Fatura;
  /** Na ordem da Fatura. Pagamentos ficam de fora. */
  itens: ItemDaImportacao[];
  /** Lançamentos do ciclo que não apareceram na Fatura. Só um aviso: nada muda neles. */
  semPar: Lancamento[];
  /** Pagamentos da fatura anterior. */
  ignoradas: number;
}

export interface EscolhasDaImportacao {
  /** Categoria escolhida por linha (id da linha). Sem escolha, vale a sugerida. */
  categorias: Readonly<Record<string, string>>;
  /** Para cada linha duvidosa: é o mesmo gasto do Lançamento ou é outro. */
  duvidosas: Readonly<Record<string, 'mesmo' | 'outro'>>;
}

export type ConfirmacaoDaImportacao =
  | { pronto: false; faltam: string[] }
  | { pronto: true; fatura: Fatura; lancamentos: Lancamento[]; regras: { loja: string; categoriaId: string }[] };

/** Ciclo da Fatura pela data de compra: do dia seguinte ao fechamento anterior até o fechamento. */
export function periodoDaFatura(fechamento: string): { de: string; ate: string } {
  const dia = Number(fechamento.slice(8, 10));
  return { de: somarDias(dataNoMes(somarMeses(mesDaData(fechamento), -1), dia), 1), ate: fechamento };
}

function novoLancamento(linha: LinhaDeFatura, categoriaId: string, agora: string): Lancamento {
  return {
    id: `imp-${linha.id}`,
    valor: linha.valor,
    loja: linha.tipo === 'iof' ? 'IOF' : linha.loja,
    categoriaId,
    data: linha.data,
    origem: 'importacao',
    criadoEm: agora,
    idDaLinha: linha.id,
    ...(linha.parcela ? { parcela: linha.parcela } : {}),
  };
}

/** A Fatura prevalece em data e valor; a Categoria do Usuário é mantida. */
function juntar(existente: Lancamento, linha: LinhaDeFatura): Lancamento {
  return { ...existente, data: linha.data, valor: linha.valor, idDaLinha: linha.id, ...(linha.parcela ? { parcela: linha.parcela } : {}) };
}

/** Procura a compra original do estorno: mesma Loja, valor igual ou maior, até 90 dias antes. A mais recente vence. */
function itemDoEstorno(linha: LinhaDeFatura, e: EntradaDaImportacao): ItemDaImportacao {
  const credito: Lancamento = { ...novoLancamento(linha, ID_OUTROS, e.agora), valor: -linha.valor };
  const serve = (loja: string, valor: number, data: string) => {
    const dias = diferencaEmDias(data, linha.data);
    return valor >= linha.valor && dias >= 0 && dias <= DIAS_DO_ESTORNO && mesmaLoja(linha.loja, loja);
  };
  const candidatos: { loja: string; data: string; linhaId?: string; categoriaId?: string }[] = [
    ...e.lancamentos.filter((l) => l.valor > 0 && serve(l.loja, l.valor, l.data))
      .map((l) => ({ loja: l.loja, data: l.data, categoriaId: l.categoriaId })),
    ...e.fatura.linhas.filter((l) => l.tipo === 'compra' && serve(l.loja, l.valor, l.data))
      .map((l) => ({ loja: l.loja, data: l.data, linhaId: l.id })),
  ].sort((a, b) => b.data.localeCompare(a.data));
  const original = candidatos[0];
  if (!original) return { tipo: 'estorno-sem-par', linha, lancamento: credito };
  return { tipo: 'estorno', linha, lancamento: { ...credito, categoriaId: original.categoriaId ?? ID_OUTROS }, original };
}

export function prepararImportacao(entrada: EntradaDaImportacao): RevisaoDaImportacao {
  // Com cartão na Fatura, só conta o que é desse cartão: a compra de um cartão não casa com a Fatura de outro.
  const cartaoId = entrada.fatura.cartaoId;
  const doCartao = (id: string | undefined) => !cartaoId || (id ?? entrada.cartaoPadrao ?? cartaoId) === cartaoId;
  const e: EntradaDaImportacao = { ...entrada, lancamentos: entrada.lancamentos.filter((l) => doCartao(l.cartaoId)) };
  const periodo = periodoDaFatura(e.fatura.fechamento);
  const meses = [...new Set([mesDaData(periodo.de), mesDaData(periodo.ate)])];
  const fixosNoCartao = doCartao(undefined)
    ? meses.flatMap((mes) => fixosDoMes(e.fixos, mes)).filter((f) => f.forma === 'cartao')
    : [];
  const r = conciliar({ linhas: e.fatura.linhas, lancamentos: e.lancamentos, fixosNoCartao, periodo, sugerirCategoria: e.sugerirCategoria, agora: e.agora });

  const porId = new Map(e.lancamentos.map((l) => [l.id, l]));
  const pelaLinha = new Map(e.lancamentos.flatMap((l) => (l.idDaLinha ? [[l.idDaLinha, l] as const] : [])));
  const atualizados = new Map(r.atualizados.flatMap((l) => (l.idDaLinha ? [[l.idDaLinha, l] as const] : [])));
  const novos = new Map(r.novos.flatMap((l) => (l.idDaLinha ? [[l.idDaLinha, l] as const] : [])));
  const pares = new Map(r.pares.map((p) => [p.linhaId, p]));
  const duvidosas = new Map(r.revisar.flatMap((i) => (i.motivo === 'linha-duvidosa' ? [[i.linhaId, i.lancamentoId] as const] : [])));
  const semCategoria = new Set(r.revisar.flatMap((i) => (i.motivo === 'sem-categoria' ? [i.linhaId] : [])));
  const jaImportadas = new Set(r.jaImportadas);
  const ignoradas = new Set(r.ignoradas);

  const itens: ItemDaImportacao[] = [];
  for (const linha of e.fatura.linhas) {
    if (linha.tipo === 'estorno' && !jaImportadas.has(linha.id)) {
      itens.push(itemDoEstorno(linha, e));
      continue;
    }
    if (ignoradas.has(linha.id)) continue;
    if (jaImportadas.has(linha.id)) {
      const categoriaId = pelaLinha.get(linha.id)?.categoriaId;
      itens.push({ tipo: 'ja-importado', linha, ...(categoriaId ? { categoriaId } : {}) });
      continue;
    }
    const par = pares.get(linha.id);
    if (par && 'fixoId' in par) {
      const fixo = fixosNoCartao.find((f) => f.fixoId === par.fixoId);
      itens.push({ tipo: 'ja-lancado', linha, fixo: fixo?.nome ?? 'Fixo', categoriaId: fixo?.categoriaId ?? ID_OUTROS });
      continue;
    }
    const atualizado = atualizados.get(linha.id);
    if (atualizado) {
      itens.push({ tipo: 'ja-lancado', linha, lancamento: atualizado, categoriaId: atualizado.categoriaId });
      continue;
    }
    const duvidoso = porId.get(duvidosas.get(linha.id) ?? '');
    if (duvidoso) {
      const sugerida = linha.categoriaId ?? e.sugerirCategoria(linha.loja);
      itens.push({ tipo: 'duvidosa', linha, lancamento: duvidoso, novo: novoLancamento(linha, sugerida ?? ID_OUTROS, e.agora), sugerida });
      continue;
    }
    const novo = novos.get(linha.id);
    if (novo) itens.push({ tipo: 'novo', linha, lancamento: novo, sugerida: semCategoria.has(linha.id) ? null : novo.categoriaId });
  }

  const semPar = r.revisar.flatMap((i) => {
    const l = i.motivo === 'lancamento-sem-par' ? porId.get(i.lancamentoId) : undefined;
    return l ? [l] : [];
  });
  const pagamentos = e.fatura.linhas.filter((l) => l.tipo === 'pagamento' && ignoradas.has(l.id)).length;
  return { fatura: e.fatura, itens, semPar, ignoradas: pagamentos };
}

export function confirmarImportacao(r: RevisaoDaImportacao, escolhas: EscolhasDaImportacao): ConfirmacaoDaImportacao {
  const faltam = r.itens
    .filter((i) => (i.tipo === 'duvidosa' && !escolhas.duvidosas[i.linha.id]) || (i.tipo === 'estorno-sem-par' && !escolhas.categorias[i.linha.id]))
    .map((i) => i.linha.id);
  if (faltam.length) return { pronto: false, faltam };

  const lancamentos: Lancamento[] = [];
  const regras: { loja: string; categoriaId: string }[] = [];
  const categoriaDaLinha = new Map<string, string>();

  const comCategoria = (linha: LinhaDeFatura, lancamento: Lancamento, sugerida: string | null): Lancamento => {
    const escolhida = escolhas.categorias[linha.id];
    // A escolha do Usuário vira Regra de estabelecimento quando muda o que o Capi sugeriu.
    if (escolhida && escolhida !== sugerida && linha.tipo === 'compra') regras.push({ loja: linha.loja, categoriaId: escolhida });
    if (escolhida) return { ...lancamento, categoriaId: escolhida };
    return sugerida || linha.tipo !== 'compra' ? lancamento : { ...lancamento, semCategoria: true };
  };

  for (const item of r.itens) {
    let final: Lancamento | null = null;
    if (item.tipo === 'estorno' || item.tipo === 'estorno-sem-par') continue;
    if (item.tipo === 'ja-importado') {
      if (item.categoriaId) categoriaDaLinha.set(item.linha.id, item.categoriaId);
      continue;
    }
    if (item.tipo === 'ja-lancado') {
      categoriaDaLinha.set(item.linha.id, item.categoriaId);
      final = item.lancamento ?? null;
    } else if (item.tipo === 'novo') {
      final = comCategoria(item.linha, item.lancamento, item.sugerida);
    } else {
      final = escolhas.duvidosas[item.linha.id] === 'mesmo' ? juntar(item.lancamento, item.linha) : comCategoria(item.linha, item.novo, item.sugerida);
    }
    if (final) {
      lancamentos.push(final);
      categoriaDaLinha.set(item.linha.id, final.categoriaId);
    }
  }

  // Estornos por último: o da compra desta mesma Fatura usa a Categoria escolhida para ela.
  for (const item of r.itens) {
    if (item.tipo !== 'estorno' && item.tipo !== 'estorno-sem-par') continue;
    const escolhida = escolhas.categorias[item.linha.id];
    const daOriginal = item.tipo === 'estorno' ? (item.original.linhaId ? categoriaDaLinha.get(item.original.linhaId) : item.original.categoriaId) : undefined;
    const categoriaId = escolhida ?? daOriginal ?? ID_OUTROS;
    lancamentos.push({ ...item.lancamento, categoriaId });
    categoriaDaLinha.set(item.linha.id, categoriaId);
  }

  const fatura: Fatura = {
    ...r.fatura,
    linhas: r.fatura.linhas.map((l) => {
      const categoriaId = categoriaDaLinha.get(l.id);
      return categoriaId ? { ...l, categoriaId } : l;
    }),
  };
  // Tudo o que entra por esta Fatura fica no cartão dela.
  const cartaoId = r.fatura.cartaoId;
  return { pronto: true, fatura, lancamentos: cartaoId ? lancamentos.map((l) => ({ ...l, cartaoId })) : lancamentos, regras };
}

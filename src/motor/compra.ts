import { diferencaEmMeses } from './datas';
import type { Centavos } from './dinheiro';
import { calcular, type EntradaDoMotor } from './index';

export interface Compra {
  preco: Centavos;
  /** 1 = à vista. */
  parcelas: number;
  categoriaId: string;
}

export type Veredito = 'cabe' | 'aperta' | 'nao-cabe';

export interface RespostaDaCompra {
  /** O que pesa neste mês: o preço à vista ou a primeira parcela. */
  valorNoMes: Centavos;
  parcelasFuturas: { quantidade: number; valor: Centavos } | null;
  /** Nulo quando a Categoria não tem Teto neste mês. */
  teto: { restanteAntes: Centavos; restanteDepois: Centavos; cabe: boolean } | null;
  /** O Resta da semana antes e depois da compra. */
  semana: { restaAntes: Centavos; restaDepois: Centavos; cabe: boolean };
  /** O que ainda resta do Limite no ciclo inteiro. */
  limite: { aindaAntes: Centavos; aindaDepois: Centavos; cabe: boolean };
  /** A Fatura do cartão padrão, onde a compra entra. Nulo sem cartão. */
  previsao: { cartao: string; antes: Centavos; depois: Centavos } | null;
  metas: { id: string; nome: string; dataAntes: string | null; dataDepois: string | null; mesesDeAtraso: number | null }[];
  veredito: Veredito;
}

/** Uma compra guardada pela regra das 24 horas. */
export interface CompraEmEspera extends Compra {
  id: string;
  descricao: string;
  /** Momento em que foi guardada, ISO. */
  guardadaEm: string;
}

const UM_DIA_EM_MS = 24 * 60 * 60 * 1000;

function parcelaDoMes(c: Compra): { primeira: Centavos; demais: Centavos } {
  if (c.parcelas <= 1) return { primeira: c.preco, demais: 0 };
  const demais = Math.floor(c.preco / c.parcelas);
  return { primeira: c.preco - demais * (c.parcelas - 1), demais };
}

/** "Posso comprar?": o impacto no Teto, na semana, no Limite da Fatura, na Previsão de fatura e na data das Metas. */
export function avaliarCompra(entrada: EntradaDoMotor, compra: Compra): RespostaDaCompra {
  const antes = calcular(entrada);
  const depois = calcular({ ...entrada, compra: { valor: compra.preco, parcelas: compra.parcelas } });
  const { primeira, demais } = parcelaDoMes(compra);

  const t = antes.plano.tetos.find((x) => x.categoriaId === compra.categoriaId);
  const teto = t ? { restanteAntes: t.restante, restanteDepois: t.restante - primeira, cabe: primeira <= t.restante } : null;
  const restaAntes = antes.semana.resta;
  const semana = { restaAntes, restaDepois: restaAntes - primeira, cabe: primeira <= restaAntes };
  const aindaAntes = antes.semana.paraGastar - antes.semana.gastoAntes - antes.semana.gasto;
  const limite = { aindaAntes, aindaDepois: aindaAntes - primeira, cabe: primeira <= aindaAntes };
  // Pix não passa pelo cartão: não mexe na Fatura.
  const noCartao = compra.categoriaId !== 'pix-pessoas';
  const doPadrao = antes.previsoes.find((p) => p.cartaoId === entrada.cartoes?.padrao);
  const previsao = doPadrao
    ? { cartao: doPadrao.nome, antes: doPadrao.previsao.total, depois: doPadrao.previsao.total + (noCartao ? primeira : 0) }
    : null;

  const metas = antes.metas.escada.map((m) => {
    const d = depois.metas.escada.find((x) => x.id === m.id);
    const dataDepois = d?.dataNoRitmo ?? null;
    const mesesDeAtraso = m.dataNoRitmo && dataDepois ? Math.max(0, diferencaEmMeses(m.dataNoRitmo, dataDepois)) : null;
    return { id: m.id, nome: m.nome, dataAntes: m.dataNoRitmo, dataDepois, mesesDeAtraso };
  });

  const veredito: Veredito = !limite.cabe ? 'nao-cabe' : !semana.cabe || (teto && !teto.cabe) ? 'aperta' : 'cabe';
  return {
    valorNoMes: primeira,
    parcelasFuturas: compra.parcelas > 1 ? { quantidade: compra.parcelas - 1, valor: demais } : null,
    teto, semana, limite, previsao, metas, veredito,
  };
}

/** Compras guardadas há 24 horas ou mais: aparecem na próxima abertura. */
export function comprasParaLembrar(pendentes: readonly CompraEmEspera[], agora: string): CompraEmEspera[] {
  return pendentes.filter((p) => Date.parse(agora) - Date.parse(p.guardadaEm) >= UM_DIA_EM_MS);
}

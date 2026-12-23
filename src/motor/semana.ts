import { nomesParecidos } from '../conciliacao/conciliacao';
import type { AjusteDaFatura, ComecoDoUso, LimiteDaFatura, RespostaDoEstouro, RespostasDoEstouro } from '../dominio/limiteDaFatura';
import { cartaoDe, type CartoesDoUsuario } from '../dominio/cartao';
import type { Fatura } from '../dominio/fatura';
import type { Fixo } from '../dominio/fixo';
import type { Lancamento } from '../dominio/lancamento';
import { dataNoMes, diferencaEmDias, mesDaData, somarDias, somarMeses } from './datas';
import type { Centavos } from './dinheiro';
import { fixosDoMes } from './fixos';
import { cicloDaFatura, noCartao, preverFatura } from './previsao';
import { detectarRecorrentes } from './recorrentes';
import { dataDoSalario } from './salario';

/** A Fatura anterior fechou acima do Limite. */
export interface EstouroDaFatura {
  fechamento: string;
  valor: Centavos;
  /** Nula até a pessoa escolher; enquanto isso, sai das próximas semanas. */
  resposta: RespostaDoEstouro | null;
  /** O efeito de cada escolha: a semana de 7 dias e quanto sobra para guardar. */
  opcoes: Record<RespostaDoEstouro, { porSemana: Centavos; guardar: Centavos }>;
}

export interface ValorDaSemana {
  /** Do dia seguinte a um fechamento até o próximo. Sem cartão, de um salário ao outro (ou o mês). */
  ciclo: { de: string; ate: string; doCartao: boolean };
  /** Termina no domingo ou no fechamento, o que vier antes. */
  semana: { de: string; ate: string; dias: number };
  diasDoCiclo: number;
  /** Já sem o estouro levado da Fatura anterior. */
  limite: Centavos;
  estouro: EstouroDaFatura | null;
  /** O que a Fatura anterior tirou do Limite deste ciclo. */
  levado: Centavos;
  /** Falso enquanto o Limite é só a sugestão do Motor. */
  limiteConfirmado: boolean;
  /** Parcelas, Recorrentes e Fixos no cartão deste ciclo, já cobrados ou não. */
  compromissos: Centavos;
  paraGastar: Centavos;
  /** O que já saiu do Para gastar antes desta semana. */
  gastoAntes: Centavos;
  valor: Centavos;
  gasto: Centavos;
  /** Negativo quando a semana passou do valor. */
  resta: Centavos;
  /** O Resta dividido pelos dias que faltam, contando hoje. */
  porDia: Centavos;
  /** O que sobra além do ritmo do ciclo. Não aumenta as semanas seguintes. */
  folga: Centavos;
  motivo: 'compromissos-passam-do-limite' | 'limite-ja-usado' | null;
}

export interface EntradaDaSemana {
  hoje: string;
  limiteSugerido: Centavos;
  limites: readonly LimiteDaFatura[];
  /** Renda menos os Fixos fora do cartão, as Dívidas e os Anuais: o que se divide entre a Fatura e guardar. */
  disponivel: Centavos;
  respostasDoEstouro: RespostasDoEstouro;
  diaDoSalario?: number;
  cartoes?: CartoesDoUsuario;
  lancamentos: readonly Lancamento[];
  faturas: readonly Fatura[];
  fixos: readonly Fixo[];
  ajustes: readonly AjusteDaFatura[];
  comeco?: ComecoDoUso;
  iofInternacional: number;
}

const MENOR_SEMANA = 3;
const TOLERANCIA_DE_DIAS = 3;
const TOLERANCIA_DE_VALOR = 0.1;

const diaDaSemana = (data: string) => new Date(`${data}T12:00:00Z`).getUTCDay();
const contarDias = (de: string, ate: string) => diferencaEmDias(de, ate) + 1;
const somar = (lista: readonly { valor: Centavos }[]) => lista.reduce((s, x) => s + x.valor, 0);

function cicloSemCartao(hoje: string, diaDoSalario: number | undefined) {
  const mes = mesDaData(hoje);
  if (!diaDoSalario) return { de: `${mes}-01`, ate: dataNoMes(mes, 31) };
  const { ultimo } = dataDoSalario(hoje, diaDoSalario);
  return { de: ultimo, ate: somarDias(dataNoMes(somarMeses(mesDaData(ultimo), 1), diaDoSalario), -1) };
}

/** As semanas do ciclo, de segunda a domingo. As pontas com menos de 3 dias se juntam à vizinha. */
function semanasDoCiclo(ciclo: { de: string; ate: string }): { de: string; ate: string }[] {
  const semanas: { de: string; ate: string }[] = [];
  for (let de = ciclo.de; de <= ciclo.ate;) {
    const domingo = somarDias(de, (7 - diaDaSemana(de)) % 7);
    const ate = domingo < ciclo.ate ? domingo : ciclo.ate;
    semanas.push({ de, ate });
    de = somarDias(ate, 1);
  }
  const curta = (s: { de: string; ate: string }) => contarDias(s.de, s.ate) < MENOR_SEMANA;
  if (semanas.length > 1 && curta(semanas[semanas.length - 1]!)) {
    const ultima = semanas.pop()!;
    semanas[semanas.length - 1]!.ate = ultima.ate;
  }
  if (semanas.length > 1 && curta(semanas[0]!)) {
    const primeira = semanas.shift()!;
    semanas[0]!.de = primeira.de;
  }
  return semanas;
}

interface Compromisso {
  valor: Centavos;
  data: string;
  cartaoId: string | null;
  origem: 'parcela' | 'fixo' | 'recorrente' | 'cobrado';
}

/** O Limite confirmado que vale no ciclo que termina em `ate`. */
function limiteNoCiclo(limites: readonly LimiteDaFatura[], ate: string): Centavos | undefined {
  return limites.filter((l) => l.aPartirDe <= ate).sort((a, b) => a.aPartirDe.localeCompare(b.aPartirDe)).pop()?.valor;
}

/** Confirma um Limite hoje. Os ciclos já fechados continuam com o Limite de antes. */
export function informarLimite(limites: readonly LimiteDaFatura[], valor: Centavos, hoje: string): LimiteDaFatura[] {
  return [...limites.filter((l) => l.aPartirDe !== hoje), { aPartirDe: hoje, valor }];
}

/** Separa os compromissos do ciclo (Parcelas, Fixos e Recorrentes do cartão) dos gastos livres. */
function separarCompromissos(e: EntradaDaSemana, ciclo: { de: string; ate: string }): { compromissos: Compromisso[]; livres: Lancamento[] } {
  const cartaoDoGasto = (l: Lancamento) => (e.cartoes ? cartaoDe(l.cartaoId, e.cartoes) : null);
  const noCiclo = e.lancamentos.filter((l) => l.data >= ciclo.de && l.data <= ciclo.ate);
  const ehParcelaSeguinte = (l: Lancamento) => (l.parcela?.atual ?? 1) > 1;
  const compromissos: Compromisso[] = noCiclo.filter(ehParcelaSeguinte)
    .map((l) => ({ valor: l.valor, data: l.data, cartaoId: cartaoDoGasto(l), origem: 'parcela' }));
  let livres = noCiclo.filter((l) => !ehParcelaSeguinte(l));
  const tirarDosLivres = (casa: (l: Lancamento) => boolean) => {
    const achado = livres.find(casa);
    if (achado) livres = livres.filter((l) => l !== achado);
    return achado;
  };
  // O Fixo fora do cartão já saiu do Limite: o pagamento dele, lançado como gasto, não desce de novo.
  const meses = [...new Set([mesDaData(ciclo.de), mesDaData(ciclo.ate)])];
  for (const f of meses.flatMap((m) => fixosDoMes(e.fixos, m)).filter((x) => x.forma === 'fora')) {
    tirarDosLivres((l) => l.valor === f.valor && Math.abs(diferencaEmDias(l.data, f.data)) <= TOLERANCIA_DE_DIAS && nomesParecidos(l.loja, f.nome));
  }
  const padrao = e.cartoes?.cartoes.find((c) => c.id === e.cartoes?.padrao);
  if (!e.cartoes || !padrao) return { compromissos, livres };

  for (const cartao of e.cartoes.cartoes) {
    const doCartao = (id: string | undefined) => cartaoDe(id, e.cartoes!) === cartao.id;
    const faturas = e.faturas.filter((f) => doCartao(f.cartaoId));
    const recorrentes = detectarRecorrentes(faturas, e.iofInternacional);
    // O ciclo é sempre o do Cartão padrão: os outros descontam pela data da compra.
    const { itens } = preverFatura({
      hoje: e.hoje, cartao: padrao, faturas, recorrentes, iofInternacional: e.iofInternacional,
      lancamentos: noCiclo.filter((l) => doCartao(l.cartaoId)), fixos: cartao.id === padrao.id ? e.fixos : [],
    });
    const ultimoAjuste = e.ajustes.filter((a) => a.cartaoId === cartao.id && a.data >= ciclo.de && a.data <= e.hoje)
      .reduce((m, a) => (a.data > m ? a.data : m), '');
    // No primeiro ciclo, a pessoa disse quanto ainda ia cair. A primeira Conferência já traz o que caiu.
    if (e.comeco?.cartaoId === cartao.id && e.comeco.aCair > 0 && e.comeco.em >= ciclo.de && e.comeco.em <= ciclo.ate && ultimoAjuste <= e.comeco.em) {
      const previstos = somar(itens.filter((i) => i.origem === 'recorrente' || i.origem === 'parcela'));
      compromissos.push({ origem: 'recorrente', valor: Math.max(0, e.comeco.aCair - previstos), data: ciclo.ate, cartaoId: cartao.id });
    }
    // O valor informado pelo banco já inclui o Recorrente com data passada.
    for (const { origem, valor, data } of itens) {
      if (origem === 'lancamento' || origem === 'ajuste' || (origem === 'recorrente' && data <= ultimoAjuste)) continue;
      compromissos.push({ origem, valor, data, cartaoId: cartao.id });
    }

    const tirar = (casa: (l: Lancamento) => boolean) => tirarDosLivres((l) => doCartao(l.cartaoId) && noCartao(l) && casa(l));
    // O Fixo já está nos itens: o gasto igual a ele é a mesma cobrança.
    for (const f of itens.filter((i) => i.origem === 'fixo')) {
      tirar((l) => l.valor === f.valor && Math.abs(diferencaEmDias(l.data, f.data)) <= TOLERANCIA_DE_DIAS);
    }
    for (const r of recorrentes) {
      const cobrado = tirar((l) => nomesParecidos(l.loja, r.loja) && Math.abs(l.valor - r.valor) <= r.valor * TOLERANCIA_DE_VALOR);
      if (cobrado) compromissos.push({ origem: 'cobrado', valor: cobrado.valor, data: cobrado.data, cartaoId: cartao.id });
    }
  }
  return { compromissos, livres };
}

function cicloDe(e: EntradaDaSemana, hoje: string) {
  const padrao = e.cartoes?.cartoes.find((c) => c.id === e.cartoes?.padrao);
  return { ...(padrao ? cicloDaFatura(hoje, padrao) : cicloSemCartao(hoje, e.diaDoSalario)), doCartao: Boolean(padrao) };
}

/** Quanto o ciclo que já fechou passou do Limite dele, e quanto disso vai para o ciclo seguinte. */
function estouroDoCiclo(e: EntradaDaSemana, fechamento: string): { valor: Centavos; levado: Centavos; gasto: Centavos; limite: Centavos | null } {
  const base = limiteNoCiclo(e.limites, fechamento);
  const levarPara = (valor: Centavos, limiteBase: Centavos) =>
    (e.respostasDoEstouro[fechamento] === 'guardar' ? Math.max(0, valor - Math.max(0, e.disponivel - limiteBase)) : valor);
  if (base === undefined) {
    // A Fatura que já estava fechada no primeiro dia: só o que passa do Limite pesa no ciclo seguinte.
    const primeiro = e.limites[0]?.valor;
    const fechadaNoComeco = e.comeco && e.comeco.faturaFechada > 0 && primeiro !== undefined && somarDias(cicloDe(e, e.comeco.em).de, -1) === fechamento;
    const valor = fechadaNoComeco ? Math.max(0, e.comeco!.faturaFechada - primeiro) : 0;
    return { valor, levado: levarPara(valor, primeiro ?? 0), gasto: 0, limite: null };
  }
  const { de, ate } = cicloDe(e, fechamento);
  const limite = base - estouroDoCiclo(e, somarDias(de, -1)).levado;
  const { compromissos, livres } = separarCompromissos({ ...e, hoje: ate }, { de, ate });
  // Recorrente que não foi cobrado não virou gasto.
  const gasto = somar(compromissos.filter((c) => c.origem !== 'recorrente')) + somar(livres)
    + somar(e.ajustes.filter((a) => a.data >= de && a.data <= ate));
  const valor = Math.max(0, gasto - limite);
  return { valor, levado: levarPara(valor, base), gasto, limite };
}

/** O último ciclo da Fatura que fechou: quanto custou e qual era o Limite. Nulo sem cartão ou sem Limite confirmado na época. */
export function ultimaFaturaFechada(e: EntradaDaSemana): { fechamento: string; total: Centavos; limite: Centavos } | null {
  const ciclo = cicloDe(e, e.hoje);
  if (!ciclo.doCartao) return null;
  const fechamento = somarDias(ciclo.de, -1);
  const { gasto, limite } = estouroDoCiclo(e, fechamento);
  return limite === null ? null : { fechamento, total: gasto, limite };
}

/** Quanto ainda dá para gastar até domingo, dentro do Limite da Fatura. */
export function valorDaSemana(e: EntradaDaSemana): ValorDaSemana {
  const { de, ate, doCartao } = cicloDe(e, e.hoje);
  const semana = semanasDoCiclo({ de, ate }).find((s) => e.hoje >= s.de && e.hoje <= s.ate)!;
  const dias = contarDias(semana.de, semana.ate);
  const diasDoCiclo = contarDias(de, ate);
  const diasQueFaltam = contarDias(semana.de, ate);

  const confirmado = limiteNoCiclo(e.limites, ate);
  const base = confirmado ?? e.limiteSugerido;
  const fechamento = somarDias(de, -1);
  const { valor: estourou, levado } = estouroDoCiclo(e, fechamento);
  const limite = base - levado;
  const separados = separarCompromissos(e, { de, ate });
  const { livres } = separados;
  const compromissos = somar(separados.compromissos);
  const paraGastar = limite - compromissos;
  const guardar = Math.max(0, e.disponivel - base);
  const porSemana = (tirado: Centavos) => Math.floor((Math.max(0, base - tirado - compromissos) * 7) / diasDoCiclo);
  const estouro: EstouroDaFatura | null = estourou > 0 ? {
    fechamento, valor: estourou, resposta: e.respostasDoEstouro[fechamento] ?? null,
    opcoes: {
      semanas: { porSemana: porSemana(estourou), guardar },
      guardar: { porSemana: porSemana(Math.max(0, estourou - guardar)), guardar: Math.max(0, guardar - estourou) },
    },
  } : null;

  const ajustes = e.ajustes.filter((a) => a.data >= de && a.data <= e.hoje);
  const saidas = [...livres.filter((l) => l.data <= e.hoje), ...ajustes.filter((a) => !a.inicial)];
  const gastoAntes = somar(ajustes.filter((a) => a.inicial)) + somar(saidas.filter((x) => x.data < semana.de));
  const gasto = somar(saidas.filter((x) => x.data >= semana.de));

  const livre = paraGastar - gastoAntes;
  const ritmo = Math.max(0, paraGastar) / diasDoCiclo;
  const valor = Math.floor(Math.min((Math.max(0, paraGastar) * dias) / diasDoCiclo, (Math.max(0, livre) * dias) / diasQueFaltam));
  const resta = valor - gasto;
  return {
    ciclo: { de, ate, doCartao }, semana: { ...semana, dias }, diasDoCiclo,
    limite, estouro, levado, limiteConfirmado: confirmado !== undefined, compromissos, paraGastar, gastoAntes,
    valor, gasto, resta, porDia: Math.floor(Math.max(0, resta) / contarDias(e.hoje, semana.ate)),
    folga: Math.max(0, Math.floor(livre - ritmo * diasQueFaltam)),
    motivo: paraGastar <= 0 ? 'compromissos-passam-do-limite' : livre <= 0 ? 'limite-ja-usado' : null,
  };
}

/** Um Fixo cadastrado fora do cartão, mas pago nele, está na Fatura como qualquer gasto. */
const soNoCartao = (fixos: readonly Fixo[]): Fixo[] =>
  fixos.map((f) => ({ ...f, versoes: f.versoes.filter((v) => v.forma === 'cartao') }));

/**
 * O total da Fatura aberta de um cartão segundo o Capi, para comparar com o do banco. As Parcelas do
 * ciclo já contam; Fixos e Recorrentes, só depois de cobrados. Pix e débito ficam de fora.
 */
export function totalDaFatura(e: EntradaDaSemana, cartaoId: string): Centavos {
  const cartao = e.cartoes?.cartoes.find((c) => c.id === cartaoId);
  if (!e.cartoes || !cartao) return 0;
  const { de, ate } = cicloDaFatura(e.hoje, cartao);
  // Cada cartão é comparado no próprio ciclo; os Fixos no cartão são só do padrão.
  const { compromissos, livres } = separarCompromissos({
    ...e, cartoes: { ...e.cartoes, padrao: cartaoId }, fixos: cartaoId === e.cartoes.padrao ? soNoCartao(e.fixos) : [],
    lancamentos: e.lancamentos.map((l) => ({ ...l, cartaoId: cartaoDe(l.cartaoId, e.cartoes!) ?? undefined })),
    faturas: e.faturas.map((f) => ({ ...f, cartaoId: cartaoDe(f.cartaoId, e.cartoes!) ?? undefined })),
  }, { de, ate });
  const cobrados = compromissos.filter((c) => c.cartaoId === cartaoId
    && (c.origem === 'parcela' || c.origem === 'cobrado' || (c.origem === 'fixo' && c.data <= e.hoje)));
  return somar(cobrados)
    + somar(livres.filter((l) => l.cartaoId === cartaoId && noCartao(l) && l.data <= e.hoje))
    + somar(e.ajustes.filter((a) => a.cartaoId === cartaoId && a.data >= de && a.data <= e.hoje));
}

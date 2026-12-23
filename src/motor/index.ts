import type { Categoria } from '../dominio/categorias';
import type { Fixo } from '../dominio/fixo';
import type { Lancamento } from '../dominio/lancamento';
import type { RespostasDoOnboarding } from '../dominio/onboarding';
import { mesDaData } from './datas';
import { diagnosticar, type Diagnostico } from './diagnostico';
import type { Centavos } from './dinheiro';
import { fixosDoMes, type OcorrenciaDeFixo } from './fixos';
import type { Parametros } from './parametros';
import { aplicarCortes, planejar, type AjustesDoPlano, type Plano } from './plano';
import { planejarMetas, type PlanoDasMetas } from './metas';
import type { Meta } from '../dominio/meta';
import { analisarDividas, type AnaliseDasDividas } from './dividas';
import { detectarRecorrentes, type Recorrente } from './recorrentes';
import type { Fatura } from '../dominio/fatura';
import type { CartoesDoUsuario } from '../dominio/cartao';
import { cicloDaFatura, preverFaturasPorCartao, somarPrevisoes, type PrevisaoDeFatura, type PrevisaoDoCartao } from './previsao';
import { escolherAvisos, type Aviso, type AvisoMostrado } from './avisos';
import { gerarDicas, type Dica } from './dicas';
import { totalDaFatura, ultimaFaturaFechada, valorDaSemana, type EntradaDaSemana, type ValorDaSemana } from './semana';
import type { AjusteDaFatura, LimiteDaFatura, RespostasDoEstouro } from '../dominio/limiteDaFatura';

import { evolucaoDaFatura, type EvolucaoDaFatura } from './evolucao';
import { sugerirInvestimento, type SugestaoDeInvestimento } from './investir';

/** Tudo o que o Motor precisa. As Telas leem do Repositório e passam aqui. */
export interface EntradaDoMotor {
  /** Dia de hoje, AAAA-MM-DD. */
  hoje: string;
  onboarding: RespostasDoOnboarding;
  fixos: readonly Fixo[];
  /** Todas as Categorias (padrão e próprias, inclusive escondidas). */
  categorias: readonly Categoria[];
  /** Lançamentos dos últimos meses. */
  lancamentos: readonly Lancamento[];
  parametros: Parametros;
  /** Metas criadas pelo Usuário. */
  metas?: readonly Meta[];
  /** Faturas já importadas (só as linhas, nunca o texto colado). */
  faturas?: readonly Fatura[];
  /** Os cartões e o padrão; sem cartão não há Previsão de fatura. */
  cartoes?: CartoesDoUsuario;
  /** Avisos já mostrados, para o limite de 3 por semana. */
  avisosMostrados?: readonly AvisoMostrado[];
  /** Dia em que o app foi aberto pela última vez antes de hoje, AAAA-MM-DD. */
  ultimaAbertura?: string;
  /** O que o Usuário aplicou pelo simulador "E se…". */
  ajustesDoPlano?: AjustesDoPlano;
  /** Os Limites da Fatura que o Usuário confirmou. Sem nenhum, vale o sugerido. */
  limitesDaFatura?: readonly LimiteDaFatura[];
  /** De onde sai o que cada Fatura fechada passou do Limite. */
  respostasDoEstouro?: RespostasDoEstouro;
  /** Diferenças entre o banco e o Capi. */
  ajustesDaFatura?: readonly AjusteDaFatura[];
  /** Compra simulada pelo "Posso comprar?". */
  compra?: { valor: Centavos; parcelas: number };
}

export interface MesDoPlano {
  /** AAAA-MM */
  mes: string;
  /** Fixos que entram sozinhos neste mês, no dia de cada um. */
  fixos: OcorrenciaDeFixo[];
  /** Só os Fixos pagos no cartão: os que vão aparecer na Fatura. */
  fixosNoCartao: OcorrenciaDeFixo[];
  totalDosFixos: Centavos;
}

export interface SaidaDoMotor {
  diagnostico: Diagnostico;
  mesDoPlano: MesDoPlano;
  plano: Plano;
  /** O número principal: quanto dá para gastar até domingo, dentro do Limite da Fatura. */
  semana: ValorDaSemana;
  metas: PlanoDasMetas;
  /** Nulo quando não há Dívidas. */
  dividas: AnaliseDasDividas | null;
  recorrentes: Recorrente[];
  /** O total de todos os cartões (com um só, a Previsão dele). Nulo sem cartão. */
  previsao: PrevisaoDeFatura | null;
  /** Uma por cartão, na ordem dos cartões. */
  previsoes: PrevisaoDoCartao[];
  avisos: Aviso[];
  dicas: Dica[];
  /** Só quando o objetivo inclui investir e o perfil foi respondido. */
  investimento: SugestaoDeInvestimento | null;
  /** Os últimos 6 meses do cartão por Grupo e o destaque de alta seguida. */
  evolucao: EvolucaoDaFatura;
}

function entradaDaSemana(e: EntradaDoMotor): Omit<EntradaDaSemana, 'limiteSugerido' | 'disponivel'> {
  return {
    hoje: e.hoje, limites: e.limitesDaFatura ?? [], respostasDoEstouro: e.respostasDoEstouro ?? {}, diaDoSalario: e.onboarding.diaDoSalario, cartoes: e.cartoes,
    lancamentos: e.lancamentos, faturas: e.faturas ?? [], fixos: e.fixos, ajustes: e.ajustesDaFatura ?? [],
    iofInternacional: e.parametros.iofInternacional,
  };
}

/** O que se divide entre a Fatura e guardar: a renda menos os Fixos fora do cartão, as Dívidas e os Anuais. */
function disponivelPorMes(d: Diagnostico, fixos: readonly OcorrenciaDeFixo[]): Centavos {
  return d.renda - fixos.filter((f) => f.forma === 'fora').reduce((s, f) => s + f.valor, 0) - d.parcelas - d.anuaisPorMes;
}

/** A última Fatura fechada, com o Limite que valia. */
export function faturaFechadaAntesDe(e: EntradaDoMotor): { fechamento: string; total: Centavos; limite: Centavos } | null {
  const { diagnostico, mesDoPlano } = calcular(e);
  return ultimaFaturaFechada({ ...entradaDaSemana(e), disponivel: disponivelPorMes(diagnostico, mesDoPlano.fixos), limiteSugerido: 0 });
}

/** O total da Fatura aberta de um cartão no Capi, para comparar com o que o banco mostra. */
export function faturaNoCapi(e: EntradaDoMotor, cartaoId: string): Centavos {
  return totalDaFatura({ ...entradaDaSemana(e), limiteSugerido: 0, disponivel: 0 }, cartaoId);
}

/** A função de entrada do Motor: puro, sem tela e sem ler nem gravar dados. */
export function calcular(e: EntradaDoMotor): SaidaDoMotor {
  const mes = mesDaData(e.hoje);
  const doMes = fixosDoMes(e.fixos, mes);
  const diagnostico = diagnosticar({
    hoje: e.hoje, onboarding: e.onboarding, fixosDoMes: doMes, categorias: e.categorias, lancamentos: e.lancamentos, parametros: e.parametros,
  });
  const mesDoPlano: MesDoPlano = {
    mes, fixos: doMes, fixosNoCartao: doMes.filter((f) => f.forma === 'cartao'), totalDosFixos: doMes.reduce((s, f) => s + f.valor, 0),
  };
  const planoBase = planejar({ hoje: e.hoje, diagnostico, fixosDoMes: doMes, categorias: e.categorias, lancamentos: e.lancamentos });
  const plano = e.ajustesDoPlano ? { ...planoBase, tetos: aplicarCortes(planoBase.tetos, e.ajustesDoPlano.cortes) } : planoBase;
  const metasCom = (extra: Centavos) => planejarMetas({
    hoje: e.hoje, metas: e.metas ?? [], dividas: e.onboarding.dividas, diagnostico: { ...diagnostico, sobra: diagnostico.sobra + extra },
    plano: planoBase, categorias: e.categorias, rendimentoMensal: e.parametros.rendimentoMensalConservador, compra: e.compra,
    guardaPorMes: e.onboarding.guardaPorMes,
  });
  const metas = metasCom(0);
  const disponivel = disponivelPorMes(diagnostico, doMes);
  const semana = valorDaSemana({ ...entradaDaSemana(e), disponivel, limiteSugerido: Math.max(0, disponivel - planoBase.guardarPorMes) });
  const dividas = analisarDividas(e.onboarding.dividas, diagnostico.sobra, diagnostico.renda, e.onboarding.pagaAlemDasParcelas);
  const recorrentes = detectarRecorrentes(e.faturas ?? [], e.parametros.iofInternacional);
  const previsoes = e.cartoes ? preverFaturasPorCartao({
    hoje: e.hoje, cartoes: e.cartoes, lancamentos: e.lancamentos, faturas: e.faturas ?? [], fixos: e.fixos,
    ajustes: e.ajustesDaFatura, iofInternacional: e.parametros.iofInternacional,
  }) : [];
  const previsao = somarPrevisoes(previsoes);
  const avisos = escolherAvisos({
    hoje: e.hoje, onboarding: e.onboarding, plano, semana, metas, recorrentes, avisosMostrados: e.avisosMostrados ?? [], ultimaAbertura: e.ultimaAbertura,
  });
  const dicas = gerarDicas({
    hoje: e.hoje, onboarding: e.onboarding, diagnostico, plano, metas, recorrentes, lancamentos: e.lancamentos, faturas: e.faturas ?? [],
    parametros: e.parametros, metasComExtra: metasCom,
  });
  const reservaCompleta = metas.escada.find((m) => m.id === 'reserva')?.feita ?? false;
  const investimento = e.onboarding.objetivos.includes('investir') && e.onboarding.perfilDeInvestidor
    ? sugerirInvestimento(e.onboarding.perfilDeInvestidor, reservaCompleta)
    : null;
  const evolucao = evolucaoDaFatura({ hoje: e.hoje, lancamentos: e.lancamentos, categorias: e.categorias });
  return { diagnostico, mesDoPlano, plano, semana, metas, dividas, recorrentes, previsao, previsoes, avisos, dicas, investimento, evolucao };
}

/**
 * Guarda a diferença entre a Fatura aberta no banco e a do Capi, no lugar do valor inicial informado antes neste
 * ciclo. Os Ajustes das conferências ficam: eles já desceram da semana.
 */
export function informarFatura(e: EntradaDoMotor, cartaoId: string, valorNoBanco: Centavos, id: string): AjusteDaFatura[] {
  const cartao = e.cartoes?.cartoes.find((c) => c.id === cartaoId);
  const atuais = [...(e.ajustesDaFatura ?? [])];
  if (!cartao) return atuais;
  const { de, ate } = cicloDaFatura(e.hoje, cartao);
  const outros = atuais.filter((a) => !a.inicial || a.cartaoId !== cartaoId || a.data < de || a.data > ate);
  const valor = valorNoBanco - faturaNoCapi({ ...e, ajustesDaFatura: outros }, cartaoId);
  return valor === 0 ? outros : [...outros, { id, cartaoId, data: e.hoje, valor, inicial: true }];
}

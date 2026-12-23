import { dataDoSalario } from './salario';
import { diferencaEmDias, somarDias } from './datas';
import type { Centavos } from './dinheiro';
import type { PrevisaoDoCartao } from './previsao';

// O recibo do pagamento não passa por aqui: ele responde a uma compra e não tem limite.
export interface PreferenciasDeAvisosPush {
  fimDeSemana: boolean;
  fatura: boolean;
  salario: boolean;
  manha: boolean;
}

export const AVISOS_PUSH_DESLIGADOS: PreferenciasDeAvisosPush = { fimDeSemana: false, fatura: false, salario: false, manha: false };

/** As preferências salvas. As da versão anterior (Teto e resumo) deixaram de existir. */
export function lerPreferencias(salvas: unknown): PreferenciasDeAvisosPush {
  const s = (salvas ?? {}) as Partial<Record<keyof PreferenciasDeAvisosPush, unknown>>;
  return { fimDeSemana: s.fimDeSemana === true, fatura: s.fatura === true, salario: s.salario === true, manha: s.manha === true };
}

export type AvisoParaPush = { id: string; data: string; hora: string } & (
  | { tipo: 'fim-de-semana' | 'salario' | 'manha' }
  /** `cartao` é o nome, só quando há mais de um cartão. */
  | { tipo: 'fatura'; total: Centavos; cartao: string | null }
);

interface Entrada {
  hoje: string;
  hora: string;
  preferencias: PreferenciasDeAvisosPush;
  /** Uma por cartão: cada cartão avisa 3 dias antes do próprio fechamento. */
  previsoes: readonly PrevisaoDoCartao[];
  diaDoSalario?: number;
  /** Última Conferência com o banco. */
  conferidoEm: string | null;
  /** Dias dos avisos que já saíram, para o limite. */
  enviados: readonly string[];
  /** Primeiro dia em que os avisos voltam. */
  pausadoAte?: string;
}

const DIAS_DA_AGENDA = 7;
const POR_SEMANA = 2;
const MANHA = '09:00';
const NOITE_DE_SEXTA = '19:00';

const diaDaSemana = (data: string) => new Date(`${data}T12:00:00Z`).getUTCDay();

/** Cabe mais um aviso neste dia: nenhum no mesmo dia e no máximo 2 em qualquer intervalo de 7 dias. */
function cabe(data: string, dias: readonly string[]): boolean {
  if (dias.includes(data)) return false;
  for (let i = 0; i < DIAS_DA_AGENDA; i++) {
    const inicio = somarDias(data, -i);
    if (dias.filter((d) => d >= inicio && diferencaEmDias(inicio, d) < DIAS_DA_AGENDA).length >= POR_SEMANA) return false;
  }
  return true;
}

/** Os avisos dos próximos 7 dias, já dentro do limite. A ordem dos candidatos é a prioridade. */
export function avisosParaAgendar(e: Entrada): AvisoParaPush[] {
  const { hoje, preferencias: p } = e;
  const candidatos: AvisoParaPush[] = [];
  if (p.fatura) {
    for (const { cartaoId, nome, previsao } of e.previsoes) {
      candidatos.push({ id: `fatura:${cartaoId}:${previsao.ciclo.ate}`, data: somarDias(previsao.ciclo.ate, -3), hora: MANHA, tipo: 'fatura',
        total: previsao.total, cartao: e.previsoes.length > 1 ? nome : null });
    }
  }
  if (p.salario && e.diaDoSalario) {
    const { proximo } = dataDoSalario(hoje, e.diaDoSalario);
    candidatos.push({ id: `salario:${proximo}`, data: proximo, hora: MANHA, tipo: 'salario' });
  }
  if (p.fimDeSemana) {
    const sexta = somarDias(hoje, (5 - diaDaSemana(hoje) + 7) % 7);
    if (e.conferidoEm !== sexta) candidatos.push({ id: `fim-de-semana:${sexta}`, data: sexta, hora: NOITE_DE_SEXTA, tipo: 'fim-de-semana' });
  }
  if (p.manha) {
    // Hoje a pessoa abriu. Se passar o dia de amanhã inteiro sem abrir, a primeira manhã é a de depois.
    for (const n of [2, 3]) candidatos.push({ id: `manha:${somarDias(hoje, n)}`, data: somarDias(hoje, n), hora: MANHA, tipo: 'manha' });
  }

  const agenda: AvisoParaPush[] = [];
  for (const c of candidatos) {
    const dias = diferencaEmDias(hoje, c.data);
    if (dias < 0 || dias >= DIAS_DA_AGENDA || (dias === 0 && c.hora <= e.hora) || (e.pausadoAte && c.data < e.pausadoAte)) continue;
    if (cabe(c.data, [...e.enviados, ...agenda.map((a) => a.data)])) agenda.push(c);
  }
  return agenda.sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora));
}

/** Quantos avisos da manhã saíram desde a última abertura do Capi. Com 2, ele se desliga sozinho. */
export function manhasIgnoradas(historico: ReadonlyMap<string, number>, ultimaAbertura: number, agora: number): number {
  return [...historico].filter(([id, em]) => id.startsWith('manha:') && em > ultimaAbertura && em <= agora).length;
}

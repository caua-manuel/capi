import type { Centavos } from './dinheiro';

// Medidas que ficam só no aparelho, para saber se a pessoa voltou por conta própria. Fora do backup.

export interface Abertura {
  /** Milissegundos. */
  em: number;
  por: 'icone' | 'notificacao';
  /** Houve uma notificação na última hora: não conta como "por conta própria". */
  aposNotificacao: boolean;
}

export type RespostaDoBanco = 'sim' | 'nao' | 'nao-precisei';

export interface Uso {
  /** Primeira abertura medida; nula para quem já usava o Capi antes. */
  comecouEm: number | null;
  aberturas: readonly Abertura[];
  /** Banco menos Capi em cada Conferência. */
  conferencias: readonly { data: string; diferenca: Centavos }[];
  /** "Nesta semana, olhou aqui antes do banco?", respondida no domingo. */
  respostas: readonly { data: string; resposta: RespostaDoBanco }[];
}

export const USO_VAZIO: Uso = { comecouEm: null, aberturas: [], conferencias: [], respostas: [] };

const MINUTO = 60_000;
const HORA = 60 * MINUTO;
const DIA = 24 * HORA;
const MESMA_ABERTURA = 5 * MINUTO;
const TOQUE_RECENTE = 20_000;
const DIAS_GUARDADOS = 90;

export function registrarAbertura(uso: Uso, a: { em: number; ultimoToque?: number; ultimaNotificacao?: number; jaUsava: boolean }): Uso {
  const ultima = uso.aberturas[uso.aberturas.length - 1];
  if (ultima && a.em - ultima.em < MESMA_ABERTURA) return uso;
  const recente = (quando: number | undefined, prazo: number) => quando !== undefined && a.em >= quando && a.em - quando < prazo;
  const abertura: Abertura = {
    em: a.em, por: recente(a.ultimoToque, TOQUE_RECENTE) ? 'notificacao' : 'icone', aposNotificacao: recente(a.ultimaNotificacao, HORA),
  };
  return {
    ...uso, comecouEm: uso.aberturas.length === 0 && uso.comecouEm === null && !a.jaUsava ? a.em : uso.comecouEm,
    aberturas: [...uso.aberturas.filter((x) => a.em - x.em < DIAS_GUARDADOS * DIA), abertura],
  };
}

export interface ResumoDoUso {
  diasDeUso: number;
  /** Dias com ao menos uma abertura pelo ícone, sem notificação na última hora. */
  diasPorContaPropria: number;
  peloIcone: number;
  pelaNotificacao: number;
  minutosAteOPrimeiroGasto: number | null;
}

/** Os últimos 7 dias, contando hoje. */
export function resumirUso(uso: Uso, agora: number, primeiroGasto?: number): ResumoDoUso {
  const inicio = new Date(agora);
  inicio.setHours(0, 0, 0, 0);
  inicio.setDate(inicio.getDate() - 6);
  const daSemana = uso.aberturas.filter((a) => a.em >= inicio.getTime() && a.em <= agora);
  const dias = (lista: readonly Abertura[]) => new Set(lista.map((a) => new Date(a.em).toDateString())).size;
  return {
    diasDeUso: dias(daSemana),
    diasPorContaPropria: dias(daSemana.filter((a) => a.por === 'icone' && !a.aposNotificacao)),
    peloIcone: daSemana.filter((a) => a.por === 'icone').length,
    pelaNotificacao: daSemana.filter((a) => a.por === 'notificacao').length,
    minutosAteOPrimeiroGasto: uso.comecouEm !== null && primeiroGasto !== undefined && primeiroGasto >= uso.comecouEm
      ? Math.round((primeiroGasto - uso.comecouEm) / MINUTO) : null,
  };
}

export function perguntarDoBanco(uso: Uso, hoje: string): boolean {
  return new Date(`${hoje}T12:00:00Z`).getUTCDay() === 0 && !uso.respostas.some((r) => r.data === hoje);
}

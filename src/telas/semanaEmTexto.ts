import type { ValorDaSemana } from '../motor/semana';

export const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const ehDomingo = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay() === 0;

/** "até domingo" ou "até 28/12, quando a Fatura fecha". */
export function ateQuando(s: ValorDaSemana): string {
  if (s.semana.ate === s.ciclo.ate && s.ciclo.doCartao) return `até ${ddmm(s.semana.ate)}, quando a Fatura fecha`;
  return ehDomingo(s.semana.ate) ? 'até domingo' : `até ${ddmm(s.semana.ate)}`;
}

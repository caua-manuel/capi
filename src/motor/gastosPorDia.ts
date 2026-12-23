import type { Lancamento } from '../dominio/lancamento';
import type { Centavos } from './dinheiro';

export interface DiaDeGastos { data: string; total: Centavos; lancamentos: Lancamento[] }
export interface MesDeGastos { mes: string; total: Centavos; dias: DiaDeGastos[] }

/** Os gastos por mês e por dia, do mais novo para o mais antigo. */
export function gastosPorMes(lancamentos: readonly Lancamento[]): MesDeGastos[] {
  const meses: MesDeGastos[] = [];
  for (const l of [...lancamentos].sort((a, b) => (b.data + b.criadoEm).localeCompare(a.data + a.criadoEm))) {
    const mes = l.data.slice(0, 7);
    let m = meses[meses.length - 1];
    if (!m || m.mes !== mes) meses.push(m = { mes, total: 0, dias: [] });
    let d = m.dias[m.dias.length - 1];
    if (!d || d.data !== l.data) m.dias.push(d = { data: l.data, total: 0, lancamentos: [] });
    d.lancamentos.push(l);
    d.total += l.valor;
    m.total += l.valor;
  }
  return meses;
}

import type { Lancamento } from '../dominio/lancamento';
import { diferencaEmDias } from './datas';
import type { Centavos } from './dinheiro';
import { dataDoSalario } from './salario';
import type { ValorDaSemana } from './semana';

/** O que a Capi conta no Início: um fato real por vez, nunca um sorteio. */
export type FatoDaCapi =
  | { tipo: 'fatura-fechando'; dias: number }
  | { tipo: 'salario' }
  | { tipo: 'semana-passou'; valor: Centavos }
  | { tipo: 'gasto-novo'; loja: string; noRitmo: boolean }
  | { tipo: 'nada-registrado' };

const DIAS_ANTES_DE_FECHAR = 3;

export function fatoDaCapi({ hoje, semana: s, diaDoSalario, lancamentos }: {
  hoje: string; semana: ValorDaSemana; diaDoSalario?: number; lancamentos: readonly Lancamento[];
}): FatoDaCapi {
  const dias = diferencaEmDias(hoje, s.ciclo.ate);
  if (s.ciclo.doCartao && dias <= DIAS_ANTES_DE_FECHAR) return { tipo: 'fatura-fechando', dias };
  if (diaDoSalario && dataDoSalario(hoje, diaDoSalario).ehHoje) return { tipo: 'salario' };
  if (s.resta < 0) return { tipo: 'semana-passou', valor: -s.resta };
  const ultimo = lancamentos.filter((l) => l.data === hoje).reduce<Lancamento | null>((m, l) => (!m || l.criadoEm > m.criadoEm ? l : m), null);
  if (ultimo) {
    const diasPassados = diferencaEmDias(s.semana.de, hoje) + 1;
    return { tipo: 'gasto-novo', loja: ultimo.loja, noRitmo: s.gasto <= (s.valor * diasPassados) / s.semana.dias };
  }
  return { tipo: 'nada-registrado' };
}

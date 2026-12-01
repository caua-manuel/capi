import { dataNoMes, diferencaEmDias, mesDaData, somarMeses } from './datas';
import type { Lancamento } from '../dominio/lancamento';
import type { Centavos } from './dinheiro';

export interface DataDoSalario {
  /** Próxima vez que o salário cai (hoje, se for o dia), AAAA-MM-DD. */
  proximo: string;
  /** Última vez que caiu (hoje, se for o dia), AAAA-MM-DD. */
  ultimo: string;
  diasAteOProximo: number;
  ehHoje: boolean;
}

/** Quando o salário cai: dia 31 vira o último dia dos meses mais curtos. */
export function dataDoSalario(hoje: string, dia: number): DataDoSalario {
  const mes = mesDaData(hoje);
  const neste = dataNoMes(mes, dia);
  const jaCaiu = neste <= hoje;
  const proximo = neste >= hoje ? neste : dataNoMes(somarMeses(mes, 1), dia);
  const ultimo = jaCaiu ? neste : dataNoMes(somarMeses(mes, -1), dia);
  return { proximo, ultimo, diasAteOProximo: diferencaEmDias(hoje, proximo), ehHoje: neste === hoje };
}

export interface GastoAteOSalario {
  renda: Centavos;
  fixos: Centavos;
  aportes: Centavos;
  jaGasto: Centavos;
  restante: Centavos;
  porDia: Centavos;
  dias: number;
  proximoSalario: string;
}

/** Verba diária de hoje até a véspera do próximo salário. */
export function gastoAteOSalario(
  hoje: string, diaDoSalario: number | undefined, renda: Centavos, fixos: Centavos, aportes: Centavos, lancamentos: readonly Lancamento[],
): GastoAteOSalario | null {
  if (!diaDoSalario) return null;
  const mes = mesDaData(hoje);
  const salario = dataDoSalario(hoje, diaDoSalario);
  const proximoSalario = salario.ehHoje ? dataNoMes(somarMeses(mes, 1), diaDoSalario) : salario.proximo;
  const dias = diferencaEmDias(hoje, proximoSalario);
  const jaGasto = lancamentos.filter((l) => mesDaData(l.data) === mes && l.data <= hoje).reduce((soma, l) => soma + l.valor, 0);
  const restante = renda - fixos - aportes - jaGasto;
  return { renda, fixos, aportes, jaGasto, restante, dias, proximoSalario, porDia: Math.floor(Math.max(0, restante) / dias) };
}

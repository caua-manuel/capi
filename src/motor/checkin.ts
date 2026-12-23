import type { Conferencia } from '../dominio/limiteDaFatura';
import type { Lancamento } from '../dominio/lancamento';
import { diferencaEmDias, somarDias } from './datas';
import type { Centavos } from './dinheiro';
import { calcular, faturaFechadaAntesDe, type EntradaDoMotor } from './index';

export interface Checkin {
  /** Ainda não houve Conferência com o banco neste fim de semana. */
  faltaConferir: boolean;
  /** Gastos do último mês que esperam a Categoria. */
  semCategoria: Lancamento[];
  /** O Valor da próxima semana, já com o que aconteceu nesta. */
  proxima: { de: string; ate: string; valor: Centavos };
  /** A Fatura que fechou há até 7 dias. */
  faturaFechada: { fechamento: string; total: Centavos; limite: Centavos } | null;
  lembrarBackup: boolean;
  /** Nenhum passo pendente. */
  tudoCerto: boolean;
}

const DIAS_PARA_ESCOLHER = 31;
const DIAS_DA_FATURA_FECHADA = 7;
const DIAS_SEM_BACKUP = 30;
const HORA_DE_ABRIR = 18;

const diaDaSemana = (data: string) => new Date(`${data}T12:00:00Z`).getUTCDay();

/** O Check-in abre na sexta às 18h e fica até o fim do domingo. */
export function horaDoCheckin(hoje: string, hora: number): boolean {
  const dia = diaDaSemana(hoje);
  return dia === 6 || dia === 0 || (dia === 5 && hora >= HORA_DE_ABRIR);
}

/** A sexta-feira mais recente, contando hoje. */
const ultimaSexta = (hoje: string) => somarDias(hoje, -((diaDaSemana(hoje) + 2) % 7));

/** A pessoa já fechou o Check-in deste fim de semana, mesmo pulando passos. */
export function jaFezCheckin(fechadoEm: string | undefined, hoje: string): boolean {
  return fechadoEm !== undefined && fechadoEm >= ultimaSexta(hoje);
}

export function fazerCheckin(e: EntradaDoMotor, fora: { conferencias: readonly Conferencia[]; ultimoBackup?: string }): Checkin {
  const { semana } = calcular(e);
  const padrao = e.cartoes?.padrao;
  const faltaConferir = Boolean(padrao) && !fora.conferencias.some((c) => c.cartaoId === padrao && c.data >= ultimaSexta(e.hoje));
  const semCategoria = e.lancamentos.filter((l) => {
    const dias = diferencaEmDias(l.data, e.hoje);
    return l.semCategoria && dias >= 0 && dias <= DIAS_PARA_ESCOLHER;
  });
  const seguinte = calcular({ ...e, hoje: somarDias(semana.semana.ate, 1) }).semana;
  const fechada = faturaFechadaAntesDe(e);
  const lembrarBackup = !fora.ultimoBackup || diferencaEmDias(fora.ultimoBackup, e.hoje) > DIAS_SEM_BACKUP;
  return {
    faltaConferir, semCategoria, lembrarBackup,
    proxima: { de: seguinte.semana.de, ate: seguinte.semana.ate, valor: seguinte.valor },
    faturaFechada: fechada && diferencaEmDias(fechada.fechamento, e.hoje) <= DIAS_DA_FATURA_FECHADA ? fechada : null,
    tudoCerto: !faltaConferir && semCategoria.length === 0 && !lembrarBackup,
  };
}

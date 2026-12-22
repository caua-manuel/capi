import type { AjusteDaFatura, Conferencia } from '../dominio/limiteDaFatura';
import type { Centavos } from './dinheiro';
import { faturaNoCapi, type EntradaDoMotor } from './index';

/** Quanto o banco mostra a mais que o Capi na Fatura aberta. Negativo: o Capi tem gastos a mais. */
export function diferencaDoBanco(e: EntradaDoMotor, cartaoId: string, valorNoBanco: Centavos): Centavos {
  return valorNoBanco - faturaNoCapi(e, cartaoId);
}

/** Aceita a diferença como um Ajuste. O primeiro do cartão corrige o começo; os outros descem da semana. */
export function aceitarAjuste(e: EntradaDoMotor, cartaoId: string, valorNoBanco: Centavos, id: string): AjusteDaFatura[] {
  const atuais = [...(e.ajustesDaFatura ?? [])];
  const valor = diferencaDoBanco(e, cartaoId, valorNoBanco);
  if (valor === 0) return atuais;
  const primeiro = !atuais.some((a) => a.cartaoId === cartaoId);
  return [...atuais, { id, cartaoId, data: e.hoje, valor, ...(primeiro ? { inicial: true } : {}) }];
}

/** A Fatura importada traz os gastos de verdade: os Ajustes do mesmo cartão e ciclo saem. */
export function semAjustesDaFatura(ajustes: readonly AjusteDaFatura[], cartaoId: string, ciclo: { de: string; ate: string }): AjusteDaFatura[] {
  return ajustes.filter((a) => a.cartaoId !== cartaoId || a.data < ciclo.de || a.data > ciclo.ate);
}

export function ultimaConferencia(lista: readonly Conferencia[], cartaoId: string): string | null {
  return lista.filter((c) => c.cartaoId === cartaoId).reduce<string | null>((m, c) => (!m || c.data > m ? c.data : m), null);
}

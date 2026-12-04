import type { Lancamento } from '../dominio/lancamento';
import { mesDaData, somarDias } from './datas';
import type { Centavos } from './dinheiro';
import type { TetoDaCategoria } from './plano';
import type { PrevisaoDoCartao } from './previsao';

export interface PreferenciasDeAvisosPush {
  teto: boolean;
  fatura: boolean;
  resumo: boolean;
}

export const AVISOS_PUSH_DESLIGADOS: PreferenciasDeAvisosPush = { teto: false, fatura: false, resumo: false };

type AvisoParaPush = { id: string; data: string; hora: string } & (
  | { tipo: 'teto'; categoriaId: string; percentual: 80 | 100 }
  /** `cartao` é o nome, só quando há mais de um cartão. */
  | { tipo: 'fatura'; total: Centavos; cartao: string | null }
  | { tipo: 'resumo'; total: Centavos; maiorCategoriaId: string | null }
);

interface Entrada {
  hoje: string;
  hora: string;
  preferencias: PreferenciasDeAvisosPush;
  tetos: readonly TetoDaCategoria[];
  /** Uma por cartão: cada cartão avisa 3 dias antes do próprio fechamento. */
  previsoes: readonly PrevisaoDoCartao[];
  lancamentos: readonly Lancamento[];
}

export function avisosParaAgendar({ hoje, hora, preferencias, tetos, previsoes, lancamentos }: Entrada): AvisoParaPush[] {
  const agenda: AvisoParaPush[] = [];
  if (preferencias.teto) {
    for (const teto of tetos) {
      if (teto.teto <= 0 || teto.uso < 0.8) continue;
      const percentual = teto.uso >= 1 ? 100 : 80;
      agenda.push({ id: `teto:${mesDaData(hoje)}:${teto.categoriaId}:${percentual}`, data: hoje, hora,
        tipo: 'teto', categoriaId: teto.categoriaId, percentual });
    }
  }

  if (preferencias.fatura) {
    for (const { cartaoId, nome, previsao } of previsoes) {
      const data = somarDias(previsao.ciclo.ate, -3);
      if (data < hoje) continue;
      agenda.push({ id: `fatura:${cartaoId}:${previsao.ciclo.ate}`, data, hora: '09:00', tipo: 'fatura', total: previsao.total,
        cartao: previsoes.length > 1 ? nome : null });
    }
  }

  if (preferencias.resumo) {
    const diaDaSemana = new Date(`${hoje}T00:00:00Z`).getUTCDay();
    const diasAteDomingo = diaDaSemana === 0 ? (hora >= '20:00' ? 7 : 0) : 7 - diaDaSemana;
    const domingo = somarDias(hoje, diasAteDomingo);
    const segunda = somarDias(domingo, -6);
    const gastos = new Map<string, Centavos>();
    let total = 0;
    for (const l of lancamentos) {
      if (l.data < segunda || l.data > hoje) continue;
      total += l.valor;
      gastos.set(l.categoriaId, (gastos.get(l.categoriaId) ?? 0) + l.valor);
    }
    const maiorCategoriaId = [...gastos].sort(([a, va], [b, vb]) => vb - va || a.localeCompare(b))[0]?.[0] ?? null;
    agenda.push({ id: `resumo:${domingo}`, data: domingo, hora: '20:00', tipo: 'resumo', total, maiorCategoriaId });
  }
  return agenda;
}

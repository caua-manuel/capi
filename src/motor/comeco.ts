import type { RespostasDoOnboarding } from '../dominio/onboarding';
import type { Centavos } from './dinheiro';

export interface PrimeirasRespostas {
  renda: Centavos;
  diaDoSalario?: number;
  /** Soma das contas pagas fora do cartão. */
  contas: Centavos;
  guardar: Centavos;
}

const PARTE_ESSENCIAL = 0.6;

/**
 * As três telas do primeiro dia viram as respostas do Onboarding e o Limite da Fatura. O resto fica
 * estimado: dá para detalhar depois em Suas respostas.
 */
export function comecar(r: PrimeirasRespostas, hoje: string): { onboarding: RespostasDoOnboarding; limite: Centavos } {
  const limite = Math.max(0, r.renda - r.contas - r.guardar);
  const essencial = Math.round(limite * PARTE_ESSENCIAL);
  return {
    limite,
    onboarding: {
      renda: { valor: r.renda, tipo: 'fixa', ultimosMeses: [] }, diaDoSalario: r.diaDoSalario, trabalho: 'outro',
      moradia: { comQuem: 'sozinho', valor: 0 },
      fixos: r.contas > 0 ? [{ id: 'contas', nome: 'Contas fora do cartão', valor: r.contas, categoriaId: 'casa-contas', dia: 10 }] : [],
      // Sem histórico, o dia a dia é o próprio Limite: assim o Diagnóstico não supõe que tudo é guardado.
      variaveis: { essencial, estiloDeVida: limite - essencial },
      anuais: [], dividas: [], guardado: { valor: 0, onde: 'conta' }, guardaPorMes: r.guardar, objetivos: [],
      estimado: ['variaveis', 'guardado'], respondidoEm: hoje,
    },
  };
}

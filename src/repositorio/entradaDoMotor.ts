import { montarCategorias } from '../dominio/categorias';
import type { AjusteDaFatura, ComecoDoUso, LimiteDaFatura, RespostasDoEstouro } from '../dominio/limiteDaFatura';
import type { EntradaDoMotor } from '../motor';
import { mesDaData, somarMeses } from '../motor/datas';
import type { AjustesDoPlano } from '../motor/plano';
import { lerAjuste } from './ajustes';
import { lerCartoes } from './cartoes';
import { lerEscondidas, listarCategoriasProprias } from './categorias';
import { listarFaturas } from './faturas';
import { listarFixos } from './fixos';
import { listarLancamentosDesde } from './lancamentos';
import { listarMetas } from './metas';
import { lerOnboarding } from './onboarding';
import { lerParametros } from './parametros';

/** Os dados do aparelho prontos para o Motor, para quem calcula sem tela (o service worker). Nulo antes do Onboarding. */
export async function lerEntradaDoMotor(hoje: string): Promise<EntradaDoMotor | null> {
  const onboarding = await lerOnboarding();
  if (!onboarding) return null;
  const [lancamentos, fixos, metas, faturas, cartoes, parametros, proprias, escondidas, limites, ajustes, respostas, ajustesDoPlano, comeco] = await Promise.all([
    listarLancamentosDesde(somarMeses(mesDaData(hoje), -5)), listarFixos(), listarMetas(), listarFaturas(), lerCartoes(), lerParametros(),
    listarCategoriasProprias(), lerEscondidas(), lerAjuste<LimiteDaFatura[]>('limites-da-fatura'), lerAjuste<AjusteDaFatura[]>('ajustes-da-fatura'),
    lerAjuste<RespostasDoEstouro>('respostas-do-estouro'), lerAjuste<AjustesDoPlano>('ajustes-do-plano'), lerAjuste<ComecoDoUso>('comeco'),
  ]);
  return {
    hoje, onboarding, fixos, metas, faturas, cartoes, lancamentos, categorias: montarCategorias(proprias, escondidas).todas, parametros: parametros.valores,
    limitesDaFatura: limites, ajustesDaFatura: ajustes, respostasDoEstouro: respostas, ajustesDoPlano, comeco,
  };
}

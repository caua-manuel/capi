import { calcular } from './motor';
import { salvarPagamentosQueChegaram } from './leitor/pagamentos';
import { interpretarPendentes } from './leitor/pushDoAtalho';
import { CHAVE_MODO_DISCRETO, lerAjuste } from './repositorio/ajustes';
import { lerEntradaDoMotor } from './repositorio/entradaDoMotor';
import { gravarPendentesDoAtalho, listarPendentesDoAtalho, registrarRecebidoPorPush } from './repositorio/pendentes';
import { formatarReais, formatarReaisInteiros } from './telas/formato';
import { ateQuando } from './telas/semanaEmTexto';

// Textos calculados no aparelho quando a notificação chega (ADR 0005). O servidor não conhece o Resta.

/** "Restam R$ 372 até domingo." Nulo antes do Onboarding. */
async function restaEmTexto(hoje: string): Promise<string | null> {
  const [entrada, discreto] = await Promise.all([lerEntradaDoMotor(hoje), lerAjuste<boolean>(CHAVE_MODO_DISCRETO)]);
  if (!entrada) return null;
  if (discreto) return 'Toque para ver sua semana.';
  const { semana } = calcular(entrada);
  return semana.resta >= 0 ? `Restam ${formatarReaisInteiros(semana.resta)} ${ateQuando(semana)}.` : `Passou ${formatarReaisInteiros(-semana.resta)} nesta semana.`;
}

export async function textoDoTeste(hoje: string): Promise<string | null> {
  const resta = await restaEmTexto(hoje);
  return resta && `Funcionou! ${resta}`;
}

/**
 * Grava o pagamento que veio na notificação e devolve o recibo. Nulo quando não é um pagamento, quando ele
 * ainda espera a pessoa na fila ou antes do Onboarding: aí vale o texto que veio pronto.
 */
export async function textoDoRecibo(dados: unknown, hoje: string): Promise<string | null> {
  const { id, pagamento } = (dados ?? {}) as { id?: unknown; pagamento?: object };
  const [pendente] = interpretarPendentes([{ ...pagamento, id }]);
  if (!pendente) return null;
  await gravarPendentesDoAtalho([pendente]);
  await registrarRecebidoPorPush(pendente.id, pendente.em ?? Date.now());
  let repetido = false;
  await salvarPagamentosQueChegaram(hoje, () => { repetido = true; });
  if ((await listarPendentesDoAtalho()).some((p) => p.id === pendente.id)) return null;
  const resta = await restaEmTexto(hoje);
  if (!resta) return null;
  const loja = pendente.loja.slice(0, 40);
  if (await lerAjuste<boolean>(CHAVE_MODO_DISCRETO)) return `${loja}. ${resta}`;
  return `${loja}, ${formatarReais(pendente.valor).replace(/,00$/, '')}${repetido ? ', já contado' : ''}. ${resta}`;
}

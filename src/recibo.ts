import { calcular } from './motor';
import { CHAVE_MODO_DISCRETO, lerAjuste } from './repositorio/ajustes';
import { lerEntradaDoMotor } from './repositorio/entradaDoMotor';
import { formatarReaisInteiros } from './telas/formato';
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

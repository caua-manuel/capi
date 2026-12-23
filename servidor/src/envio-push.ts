import { buildPushPayload, type VapidKeys } from '@block65/webcrypto-web-push';
import type { Ambiente } from './coordenacao';
import { ORIGEM_DO_APP, type Inscricao } from './entrada';

export async function enviarPush(env: Ambiente, inscricao: Inscricao, data: string | { id: string; texto: string; pagamento?: { valor: string; loja: string; cartao?: string; fonte?: string; em: number } }, ttl = 300): Promise<number> {
  const { publicKey, privateKey } = JSON.parse(env.VAPID) as VapidKeys;
  const envio = await buildPushPayload(
    { data, options: { ttl } }, { ...inscricao, expirationTime: null },
    { subject: ORIGEM_DO_APP, publicKey, privateKey },
  );
  const resposta = await fetch(inscricao.endpoint, { ...envio, redirect: 'manual', signal: AbortSignal.timeout(8_000) });
  await resposta.body?.cancel();
  if (resposta.status === 404 || resposta.status === 410) return 410;
  return resposta.ok ? 204 : 502;
}

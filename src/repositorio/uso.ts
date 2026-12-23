import type { Centavos } from '../motor/dinheiro';
import { registrarAbertura, USO_VAZIO, type RespostaDoBanco, type Uso } from '../motor/uso';
import { abrirBanco } from './banco';

const CHAVE = 'meu-uso';
/** O que o service worker anota. Chave própria, para não disputar com o app. */
const CHAVE_DOS_SINAIS = 'meu-uso-sinais';

interface Sinais { toque?: number; notificacao?: number }

async function mudar<T>(chave: string, vazio: T, mudanca: (atual: T) => T): Promise<T> {
  const db = await abrirBanco();
  const tx = db.transaction('ajustes', 'readwrite');
  const novo = mudanca(((await tx.store.get(chave)) as T | undefined) ?? vazio);
  await Promise.all([tx.store.put(novo, chave), tx.done]);
  return novo;
}

export async function lerUso(): Promise<Uso> {
  return ((await (await abrirBanco()).get('ajustes', CHAVE)) as Uso | undefined) ?? USO_VAZIO;
}

export async function anotarNotificacao(): Promise<void> {
  await mudar<Sinais>(CHAVE_DOS_SINAIS, {}, (s) => ({ ...s, notificacao: Date.now() }));
}

export async function anotarToque(): Promise<void> {
  await mudar<Sinais>(CHAVE_DOS_SINAIS, {}, (s) => ({ ...s, toque: Date.now() }));
}

export async function anotarAbertura(jaUsava: boolean): Promise<Uso> {
  const sinais = (await (await abrirBanco()).get('ajustes', CHAVE_DOS_SINAIS)) as Sinais | undefined;
  return mudar(CHAVE, USO_VAZIO, (uso) => registrarAbertura(uso, { em: Date.now(), ultimoToque: sinais?.toque, ultimaNotificacao: sinais?.notificacao, jaUsava }));
}

export function anotarConferencia(data: string, diferenca: Centavos): Promise<Uso> {
  return mudar(CHAVE, USO_VAZIO, (uso) => ({ ...uso, conferencias: [...uso.conferencias, { data, diferenca }].slice(-50) }));
}

export function anotarRespostaDoBanco(data: string, resposta: RespostaDoBanco): Promise<Uso> {
  return mudar(CHAVE, USO_VAZIO, (uso) => ({ ...uso, respostas: [...uso.respostas.filter((r) => r.data !== data), { data, resposta }].slice(-26) }));
}

export async function apagarUso(): Promise<void> {
  const db = await abrirBanco();
  const tx = db.transaction('ajustes', 'readwrite');
  await Promise.all([tx.store.delete(CHAVE), tx.store.delete(CHAVE_DOS_SINAIS), tx.done]);
}

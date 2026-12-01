import type { RegrasDeEstabelecimento } from '../leitor/leitor';
import { chaveDaLoja } from '../leitor/normalizar';
import { abrirBanco } from './banco';

export async function lerRegras(): Promise<RegrasDeEstabelecimento> {
  const db = await abrirBanco();
  const tx = db.transaction('regras');
  const regras: RegrasDeEstabelecimento = Object.create(null);
  for await (const cursor of tx.store) regras[cursor.key] = cursor.value;
  return regras;
}

/** A Categoria escolhida para uma Loja passa a valer sempre. */
export async function gravarRegra(loja: string, categoriaId: string): Promise<void> {
  const chave = chaveDaLoja(loja);
  if (!chave) return;
  const db = await abrirBanco();
  await db.put('regras', categoriaId, chave);
}

export async function apagarRegra(loja: string): Promise<void> {
  const db = await abrirBanco();
  await db.delete('regras', chaveDaLoja(loja));
}

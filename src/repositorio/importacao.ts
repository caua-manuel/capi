import type { Fatura } from '../dominio/fatura';
import type { Lancamento } from '../dominio/lancamento';
import { chaveDaLoja } from '../leitor/normalizar';
import { abrirBanco } from './banco';

/** Lançamentos com data da compra entre duas datas (AAAA-MM-DD), inclusive. */
export async function listarLancamentosEntre(de: string, ate: string): Promise<Lancamento[]> {
  const db = await abrirBanco();
  return db.getAllFromIndex('lancamentos', 'por-data', IDBKeyRange.bound(de, ate));
}

/**
 * Grava a Importação confirmada numa transação só: a Fatura, os Lançamentos (novos e
 * juntados) e as Regras de estabelecimento. Se algo falhar, nada fica gravado pela metade.
 */
export async function gravarImportacao(
  fatura: Fatura,
  lancamentos: readonly Lancamento[],
  regras: readonly { loja: string; categoriaId: string }[],
): Promise<void> {
  const db = await abrirBanco();
  const tx = db.transaction(['faturas', 'lancamentos', 'regras'], 'readwrite');
  const pedidos: Promise<unknown>[] = [tx.objectStore('faturas').put(fatura)];
  for (const l of lancamentos) pedidos.push(tx.objectStore('lancamentos').put(l));
  for (const r of regras) {
    const chave = chaveDaLoja(r.loja);
    if (chave) pedidos.push(tx.objectStore('regras').put(r.categoriaId, chave));
  }
  await Promise.all([...pedidos, tx.done]);
}

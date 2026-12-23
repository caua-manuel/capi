import { comCategoria, type Lancamento } from '../dominio/lancamento';
import type { PendenteDoAtalho } from '../dominio/pendente';
import { chaveDaLoja } from '../leitor/normalizar';
import { abrirBanco } from './banco';

export async function salvarLancamento(lancamento: Lancamento): Promise<void> {
  const db = await abrirBanco();
  await db.put('lancamentos', lancamento);
}

export async function salvarLancamentoERegra(lancamento: Lancamento, demais: readonly Lancamento[]): Promise<void> {
  const db = await abrirBanco();
  const tx = db.transaction(['lancamentos', 'regras'], 'readwrite');
  const loja = lancamento.semCategoria ? '' : chaveDaLoja(lancamento.loja);
  await Promise.all([tx.done, (async () => {
    const guardados = tx.objectStore('lancamentos');
    for (const parcela of [lancamento, ...demais]) await guardados.put(parcela);
    if (!loja) return;
    await tx.objectStore('regras').put(lancamento.categoriaId, loja);
    // Escolher uma vez resolve os outros gastos da mesma Loja que esperavam a Categoria.
    for await (const cursor of guardados) {
      const l = cursor.value;
      if (l.semCategoria && chaveDaLoja(l.loja) === loja) await cursor.update(comCategoria(l, lancamento.categoriaId));
    }
  })()]);
}

export async function apagarLancamento(id: string): Promise<void> {
  const db = await abrirBanco();
  await db.delete('lancamentos', id);
}

export async function listarLancamentos(): Promise<Lancamento[]> {
  const db = await abrirBanco();
  return db.getAllFromIndex('lancamentos', 'por-data');
}

/** Lançamentos a partir de um mês (AAAA-MM), pela data da compra, para o Motor. */
export async function listarLancamentosDesde(mes: string): Promise<Lancamento[]> {
  const db = await abrirBanco();
  return db.getAllFromIndex('lancamentos', 'por-data', IDBKeyRange.lowerBound(`${mes}-01`));
}

/** Lançamentos de um mês (AAAA-MM), pela data da compra, do mais novo para o mais antigo. */
export async function listarLancamentosDoMes(mes: string): Promise<Lancamento[]> {
  const db = await abrirBanco();
  const lista = await db.getAllFromIndex('lancamentos', 'por-data', IDBKeyRange.bound(`${mes}-01`, `${mes}-31`));
  return lista.sort((a, b) => (b.data + b.criadoEm).localeCompare(a.data + a.criadoEm));
}

/**
 * Apaga um Lançamento e, se for Parcela de uma compra parcelada, as Parcelas seguintes.
 * Devolve tudo o que apagou, para dar para desfazer.
 */
export async function apagarComSeguintes(id: string): Promise<Lancamento[]> {
  const db = await abrirBanco();
  const alvo = await db.get('lancamentos', id);
  if (!alvo) return [];
  const apagados = [alvo];
  if (alvo.compraId) {
    const todos = await db.getAllFromIndex('lancamentos', 'por-data', IDBKeyRange.lowerBound(alvo.data));
    apagados.push(...todos.filter((l) => l.compraId === alvo.compraId && l.id !== alvo.id));
  }
  for (const l of apagados) await db.delete('lancamentos', l.id);
  return apagados;
}

/** Desfazer: devolve os Lançamentos apagados, do jeito que eram. */
export async function restaurarLancamentos(lista: readonly Lancamento[]): Promise<void> {
  const db = await abrirBanco();
  for (const l of lista) await db.put('lancamentos', l);
}

/** O que o Desfazer do "Gasto salvo" precisa para voltar atrás. */
export interface GastoSalvo {
  /** O Lançamento e as Parcelas seguintes, como foram gravados. */
  lancamentos: readonly Lancamento[];
  /** A Categoria que a Loja tinha antes de salvar; sem Regra antes, undefined. */
  regraAnterior: string | undefined;
  /** Se veio do Atalho do Apple Pay, o Pendente volta para revisão. */
  pendente?: PendenteDoAtalho;
}

/** Desfaz um "Gasto salvo": apaga o que foi gravado, se ninguém mexeu depois, e devolve Regra e Pendente. */
export async function desfazerGastoSalvo({ lancamentos, regraAnterior, pendente }: GastoSalvo): Promise<void> {
  const primeiro = lancamentos[0];
  if (!primeiro) return;
  const db = await abrirBanco();
  const tx = db.transaction(['lancamentos', 'regras', 'pendentes'], 'readwrite');
  await Promise.all([tx.done, (async () => {
    const guardados = tx.objectStore('lancamentos');
    for (const l of lancamentos) {
      const gravado = await guardados.get(l.id);
      if (gravado && JSON.stringify(gravado) === JSON.stringify(l)) await guardados.delete(l.id);
    }
    const loja = primeiro.semCategoria ? '' : chaveDaLoja(primeiro.loja);
    const regras = tx.objectStore('regras');
    if (loja && await regras.get(loja) === primeiro.categoriaId) {
      await (regraAnterior === undefined ? regras.delete(loja) : regras.put(regraAnterior, loja));
    }
    if (pendente) {
      const fila = tx.objectStore('pendentes');
      if (await fila.getKey(pendente.id) === undefined) {
        const primeiroDaFila = await fila.index('por-ordem').openKeyCursor();
        await fila.put({ ...pendente, revisar: true, ordem: (primeiroDaFila?.key ?? 1) - 1 });
      }
    }
  })()]);
}

import type { Lancamento } from '../dominio/lancamento';
import { dataDoPagamento, type PendenteDoAtalho } from '../dominio/pendente';
import { CATEGORIAS_PADRAO, ID_OUTROS } from '../dominio/categorias';
import { chaveDaLoja } from '../leitor/normalizar';
import { abrirBanco } from './banco';

export const CHAVE_SALVAR_SOZINHO = 'salvar-lojas-conhecidas';

export interface SalvamentoAutomatico {
  pendente: PendenteDoAtalho & { ordem: number };
  lancamento: Lancamento;
}

export async function listarPendentesDoAtalho(): Promise<PendenteDoAtalho[]> {
  const db = await abrirBanco();
  const fila = await db.getAllFromIndex('pendentes', 'por-ordem');
  return fila.map(({ ordem: _ordem, ...pendente }) => pendente);
}

export async function gravarPendentesDoAtalho(pendentes: readonly PendenteDoAtalho[]): Promise<void> {
  if (pendentes.length === 0) return;
  const db = await abrirBanco();
  const tx = db.transaction(['pendentes', 'pendentesResolvidos'], 'readwrite', { durability: 'strict' });
  await Promise.all([tx.done, (async () => {
    const fila = tx.objectStore('pendentes');
    const resolvidos = tx.objectStore('pendentesResolvidos');
    const ultimo = await fila.index('por-ordem').openKeyCursor(null, 'prev');
    let ordem = ultimo?.key ?? 0;
    for (const pendente of pendentes) {
      if (await fila.getKey(pendente.id) === undefined && await resolvidos.getKey(pendente.id) === undefined) {
        await fila.add({ ...pendente, ordem: ++ordem });
      }
    }
    const vencidos = await resolvidos.index('por-expiracao').getAllKeys(IDBKeyRange.upperBound(Date.now()));
    for (const id of vencidos) await resolvidos.delete(id);
  })()]);
}

/** Sem valor ou Loja. Evita reabrir o Pendente se a confirmação da ponte ainda estiver em trânsito. */
function resolvido(id: string) {
  return { id, expirarEm: Date.now() + 48 * 60 * 60 * 1000 };
}

export async function descartarPendenteDoAtalho(id: string): Promise<void> {
  const db = await abrirBanco();
  const tx = db.transaction(['pendentes', 'pendentesResolvidos'], 'readwrite');
  await Promise.all([
    tx.objectStore('pendentes').delete(id),
    tx.objectStore('pendentesResolvidos').put(resolvido(id)),
    tx.done,
  ]);
}

export async function salvarPendenteComoLancamento(id: string, lancamento: Lancamento, demais: readonly Lancamento[]): Promise<void> {
  const db = await abrirBanco();
  const tx = db.transaction(['pendentes', 'pendentesResolvidos', 'lancamentos', 'regras'], 'readwrite');
  await Promise.all([tx.done, (async () => {
    const pendentes = tx.objectStore('pendentes');
    if (await pendentes.getKey(id) === undefined) return;
    const lancamentos = tx.objectStore('lancamentos');
    for (const parcela of [lancamento, ...demais]) await lancamentos.add(parcela);
    const loja = lancamento.semCategoria ? '' : chaveDaLoja(lancamento.loja);
    if (loja) await tx.objectStore('regras').put(lancamento.categoriaId, loja);
    await tx.objectStore('pendentesResolvidos').put(resolvido(id));
    await pendentes.delete(id);
  })()]);
}

/**
 * Salva sozinhos os Pendentes: a Loja conhecida com a Categoria dela, a nova com a sugerida ou sem Categoria.
 * `cartaoDoPendente` diz em que cartão cada um entra. Os desfeitos esperam a revisão.
 */
export async function salvarPendentesSozinho(
  data: string, cartaoDoPendente: (p: PendenteDoAtalho) => string | null = () => null, sugerir: (loja: string) => string | null = () => null,
): Promise<SalvamentoAutomatico[]> {
  const db = await abrirBanco();
  const tx = db.transaction(['ajustes', 'categorias', 'regras', 'pendentes', 'pendentesResolvidos', 'lancamentos'], 'readwrite');
  const pendentes = tx.objectStore('pendentes');
  const resolvidos = tx.objectStore('pendentesResolvidos');
  const lancamentos = tx.objectStore('lancamentos');
  const regras = tx.objectStore('regras');
  const salvos: SalvamentoAutomatico[] = [];
  await Promise.all([tx.done, (async () => {
    if (await tx.objectStore('ajustes').get(CHAVE_SALVAR_SOZINHO) === false) return;
    const categorias = new Set([...CATEGORIAS_PADRAO.map((c) => c.id), ...await tx.objectStore('categorias').getAllKeys()]);
    for (const pendente of await pendentes.index('por-ordem').getAll()) {
      const loja = chaveDaLoja(pendente.loja);
      if (pendente.revisar) continue;
      const aprendida = loja ? await regras.get(loja) : undefined;
      const categoriaId = aprendida && categorias.has(aprendida) ? aprendida : sugerir(pendente.loja);
      const lancamento: Lancamento = {
        id: crypto.randomUUID(), valor: pendente.valor, loja: pendente.loja, categoriaId: categoriaId ?? ID_OUTROS, ...(categoriaId ? {} : { semCategoria: true }),
        data: dataDoPagamento(pendente) ?? data, origem: 'applepay', criadoEm: new Date().toISOString(),
      };
      const cartaoId = cartaoDoPendente(pendente);
      if (cartaoId) lancamento.cartaoId = cartaoId;
      await lancamentos.add(lancamento);
      await resolvidos.put(resolvido(pendente.id));
      await pendentes.delete(pendente.id);
      salvos.push({ pendente, lancamento });
    }
  })()]);
  return salvos;
}

export async function desfazerSalvamentosAutomaticos(salvos: readonly SalvamentoAutomatico[]): Promise<void> {
  const db = await abrirBanco();
  const tx = db.transaction(['pendentes', 'lancamentos'], 'readwrite');
  const pendentes = tx.objectStore('pendentes');
  const lancamentos = tx.objectStore('lancamentos');
  await Promise.all([tx.done, (async () => {
    for (const { pendente, lancamento } of salvos) {
      const gravado = await lancamentos.get(lancamento.id);
      if (JSON.stringify(gravado) !== JSON.stringify(lancamento)) continue;
      await lancamentos.delete(lancamento.id);
      await pendentes.put({ ...pendente, revisar: true });
    }
  })()]);
}

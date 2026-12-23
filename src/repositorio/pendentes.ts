import type { Lancamento } from '../dominio/lancamento';
import { dataDoPagamento, type PendenteDoAtalho } from '../dominio/pendente';
import { CATEGORIAS_PADRAO, ID_OUTROS } from '../dominio/categorias';
import { chaveDaLoja } from '../leitor/normalizar';
import { abrirBanco } from './banco';

export const CHAVE_SALVAR_SOZINHO = 'salvar-lojas-conhecidas';

const MESMA_COMPRA = 10 * 60 * 1000;
const diaDe = (em: number) => dataDoPagamento({ id: '', loja: '', valor: 0, em })!;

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
  /** Chamado quando o pagamento já estava gravado pela outra automação. */
  aoRepetir: (jaGravado: Lancamento) => void = () => {},
): Promise<SalvamentoAutomatico[]> {
  const db = await abrirBanco();
  const tx = db.transaction(['ajustes', 'categorias', 'regras', 'pendentes', 'pendentesResolvidos', 'lancamentos'], 'readwrite');
  const pendentes = tx.objectStore('pendentes');
  const resolvidos = tx.objectStore('pendentesResolvidos');
  const lancamentos = tx.objectStore('lancamentos');
  const regras = tx.objectStore('regras');
  const salvos: SalvamentoAutomatico[] = [];
  /** Mesmo valor, até 10 minutos e só pela outra automação: é a mesma compra. */
  const acharPelaOutraAutomacao = async (em: number, valor: number, fonte: 'transacao' | 'aviso') => {
    const perto = await lancamentos.index('por-data').getAll(IDBKeyRange.bound(diaDe(em - MESMA_COMPRA), diaDe(em + MESMA_COMPRA)));
    return perto.filter((l) => l.valor === valor && l.pago && !l.pago.fontes.includes(fonte) && Math.abs(l.pago.em - em) <= MESMA_COMPRA)
      .sort((a, b) => Math.abs(a.pago!.em - em) - Math.abs(b.pago!.em - em))[0];
  };
  await Promise.all([tx.done, (async () => {
    if (await tx.objectStore('ajustes').get(CHAVE_SALVAR_SOZINHO) === false) return;
    const categorias = new Set([...CATEGORIAS_PADRAO.map((c) => c.id), ...await tx.objectStore('categorias').getAllKeys()]);
    for (const pendente of await pendentes.index('por-ordem').getAll()) {
      const loja = chaveDaLoja(pendente.loja);
      if (pendente.revisar) continue;
      const fonte = pendente.fonte ?? 'transacao';
      const jaGravado = pendente.em === undefined ? undefined : await acharPelaOutraAutomacao(pendente.em, pendente.valor, fonte);
      if (jaGravado?.pago) {
        await lancamentos.put({ ...jaGravado, pago: { ...jaGravado.pago, fontes: [...jaGravado.pago.fontes, fonte] } });
        await resolvidos.put(resolvido(pendente.id));
        await pendentes.delete(pendente.id);
        aoRepetir(jaGravado);
        continue;
      }
      const aprendida = loja ? await regras.get(loja) : undefined;
      const categoriaId = aprendida && categorias.has(aprendida) ? aprendida : sugerir(pendente.loja);
      const lancamento: Lancamento = {
        id: crypto.randomUUID(), valor: pendente.valor, loja: pendente.loja, categoriaId: categoriaId ?? ID_OUTROS, ...(categoriaId ? {} : { semCategoria: true }),
        data: dataDoPagamento(pendente) ?? data, origem: 'applepay', criadoEm: new Date().toISOString(),
        ...(pendente.em === undefined ? {} : { pago: { em: pendente.em, fontes: [fonte] } }),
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

const CHAVE_RECEBIDOS_POR_PUSH = 'recebidos-por-push';
/** Um pouco menos que as 48 horas da ponte, para a diferença entre os relógios. */
const PRAZO_NA_PONTE = 47 * 60 * 60 * 1000;

/** Lembra um pagamento que chegou pela notificação e a ponte ainda não sabe que foi entregue. */
export async function registrarRecebidoPorPush(id: string, em: number): Promise<void> {
  const db = await abrirBanco();
  const tx = db.transaction('ajustes', 'readwrite');
  const lista = ((await tx.store.get(CHAVE_RECEBIDOS_POR_PUSH)) as { id: string; em: number }[] | undefined) ?? [];
  if (!lista.some((r) => r.id === id)) await tx.store.put([...lista, { id, em }], CHAVE_RECEBIDOS_POR_PUSH);
  await tx.done;
}

/**
 * Tira da lista os que a ponte acabou de entregar e devolve quantos expiraram lá, mas já estavam
 * gravados aqui: esses não são pagamentos perdidos.
 */
export async function resolverRecebidosPorPush(entregues: readonly string[]): Promise<number> {
  const db = await abrirBanco();
  const tx = db.transaction('ajustes', 'readwrite');
  const lista = ((await tx.store.get(CHAVE_RECEBIDOS_POR_PUSH)) as { id: string; em: number }[] | undefined) ?? [];
  const esperando = lista.filter((r) => !entregues.includes(r.id));
  const atuais = esperando.filter((r) => Date.now() - r.em < PRAZO_NA_PONTE);
  if (atuais.length !== lista.length) await tx.store.put(atuais, CHAVE_RECEBIDOS_POR_PUSH);
  await tx.done;
  return esperando.length - atuais.length;
}

import { cartaoPrincipal, ID_DO_CARTAO_PRINCIPAL, NOMES_DOS_BANCOS, type Banco, type Cartao, type CartoesDoUsuario, type DatasDoCartao } from '../dominio/cartao';
import { abrirBanco } from './banco';

// Os cartões ficam em Ajustes. Antes dos vários cartões havia só as datas, em 'cartao'.
const CHAVE_DOS_CARTOES = 'cartoes';
const CHAVE_DO_PADRAO = 'cartao-padrao';
const CHAVE_ANTIGA = 'cartao';

const bancoConhecido = (texto: string | undefined): Banco | undefined =>
  texto && texto in NOMES_DOS_BANCOS ? (texto as Banco) : undefined;

/**
 * Os cartões do Usuário. Na primeira leitura depois dos vários cartões (ou depois de restaurar
 * um backup antigo), migra: as datas antigas viram o cartão "Principal", que fica padrão, e os
 * Lançamentos e Faturas sem cartão passam a ser dele. A Fatura ganha o código cartão + fechamento.
 */
export async function lerCartoes(): Promise<CartoesDoUsuario> {
  const db = await abrirBanco();
  const tx = db.transaction(['ajustes', 'lancamentos', 'faturas'], 'readwrite');
  const ajustes = tx.objectStore('ajustes');
  const [cartoes, padrao, antigo] = await Promise.all([
    ajustes.get(CHAVE_DOS_CARTOES), ajustes.get(CHAVE_DO_PADRAO), ajustes.get(CHAVE_ANTIGA) as Promise<DatasDoCartao | undefined>,
  ]);
  // Migra quando não há lista ou quando ela está vazia e as datas antigas apareceram depois.
  if (Array.isArray(cartoes) && (cartoes.length > 0 || !antigo)) {
    await tx.done;
    return { cartoes: cartoes as Cartao[], padrao: typeof padrao === 'string' ? padrao : null };
  }

  const faturas = tx.objectStore('faturas');
  const antigas = (await faturas.getAll()).filter((f) => !f.cartaoId);
  // O banco das Faturas já importadas (o código delas começava pelo banco) vira o banco do Principal.
  const banco = bancoConhecido(antigas[0]?.id.split('-')[0]);
  const migrado: CartoesDoUsuario = antigo?.diaDeFechamento && antigo.diaDeVencimento
    ? { cartoes: [cartaoPrincipal({ diaDeFechamento: antigo.diaDeFechamento, diaDeVencimento: antigo.diaDeVencimento }, banco)], padrao: ID_DO_CARTAO_PRINCIPAL }
    : { cartoes: [], padrao: null };

  for (const f of antigas) {
    await faturas.delete(f.id);
    await faturas.put({ ...f, id: `${ID_DO_CARTAO_PRINCIPAL}-${f.fechamento}`, cartaoId: ID_DO_CARTAO_PRINCIPAL });
  }
  const lancamentos = tx.objectStore('lancamentos');
  for (const l of await lancamentos.getAll()) {
    if (!l.cartaoId) await lancamentos.put({ ...l, cartaoId: ID_DO_CARTAO_PRINCIPAL });
  }
  await ajustes.put(migrado.cartoes, CHAVE_DOS_CARTOES);
  await ajustes.put(migrado.padrao, CHAVE_DO_PADRAO);
  // As datas antigas já estão no Principal. Sem elas, apagar todos os cartões não traz o Principal de volta.
  if (antigo) await ajustes.delete(CHAVE_ANTIGA);
  await tx.done;
  return migrado;
}

/** Grava a lista e o padrão. O padrão precisa ser um dos cartões (ou nulo sem cartões). */
export async function salvarCartoes(c: CartoesDoUsuario): Promise<void> {
  const padrao = c.cartoes.some((x) => x.id === c.padrao) ? c.padrao : (c.cartoes[0]?.id ?? null);
  const db = await abrirBanco();
  const tx = db.transaction('ajustes', 'readwrite');
  await Promise.all([
    tx.store.put(c.cartoes, CHAVE_DOS_CARTOES),
    tx.store.put(padrao, CHAVE_DO_PADRAO),
    tx.done,
  ]);
}

/**
 * Apaga um cartão. Os Lançamentos e as Faturas dele passam para o padrão que fica (se o
 * apagado era o padrão, o primeiro dos que sobram). O último cartão não pode ser apagado.
 */
export async function apagarCartao(id: string): Promise<CartoesDoUsuario> {
  const atual = await lerCartoes();
  const cartoes = atual.cartoes.filter((c) => c.id !== id);
  if (cartoes.length === 0 || cartoes.length === atual.cartoes.length) return atual;
  const padrao = atual.padrao !== id && atual.padrao ? atual.padrao : cartoes[0]!.id;

  const db = await abrirBanco();
  const tx = db.transaction(['ajustes', 'lancamentos', 'faturas'], 'readwrite');
  for (const nome of ['lancamentos', 'faturas'] as const) {
    const loja = tx.objectStore(nome);
    for (const item of await loja.getAll()) {
      if (item.cartaoId === id) await loja.put({ ...item, cartaoId: padrao });
    }
  }
  await tx.objectStore('ajustes').put(cartoes, CHAVE_DOS_CARTOES);
  await tx.objectStore('ajustes').put(padrao, CHAVE_DO_PADRAO);
  await tx.done;
  return { cartoes, padrao };
}

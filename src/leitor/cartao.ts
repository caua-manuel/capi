// Casa o nome do cartão que o Atalho do Apple Pay manda ("Cartão ou Tíquete", como aparece
// na Carteira) com um cartão do Capi. Sem casar com certeza, devolve nulo e o gasto vai
// para o cartão padrão.

import type { Banco, Cartao } from '../dominio/cartao';
import { normalizar } from './normalizar';

/** Como cada banco costuma aparecer no nome do cartão na Carteira (normalizado). */
const BANCO_NO_NOME: [Exclude<Banco, 'outro'>, RegExp][] = [
  ['nubank', /\bnu(bank)?\b/],
  ['inter', /\binter\b/],
  ['itau', /\bitau/],
  ['c6', /\bc6\b/],
  ['picpay', /\bpicpay\b/],
  ['bradesco', /\bbradesco\b/],
  ['santander', /\bsantander\b/],
  ['bb', /\bbb\b|banco do brasil|ourocard/],
  ['caixa', /\bcaixa\b/],
];

const palavras = (texto: string) => normalizar(texto).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const contemPalavras = (maior: string, menor: string) => menor !== '' && ` ${maior} `.includes(` ${menor} `);
const finais = (texto: string) => /(?:^|\D)(\d{4})(?!.*\d)/.exec(texto)?.[1] ?? null;

/** O único cartão que passa no teste, ou nulo quando nenhum passa, ou 'varios' no empate. */
function unico(cartoes: readonly Cartao[], teste: (c: Cartao) => boolean): string | null | 'varios' {
  const achados = cartoes.filter(teste);
  if (achados.length === 0) return null;
  return achados.length === 1 ? achados[0]!.id : 'varios';
}

/**
 * Em ordem: o mesmo nome; um nome dentro do outro; os mesmos 4 dígitos finais; o mesmo banco.
 * A primeira regra que acha um cartão só decide. Empate ou nada: nulo.
 */
export function casarCartao(nomeDoAtalho: string | undefined, cartoes: readonly Cartao[]): string | null {
  const alvo = palavras(nomeDoAtalho ?? '');
  if (!alvo || cartoes.length === 0) return null;
  const banco = BANCO_NO_NOME.find(([, marca]) => marca.test(alvo))?.[0];
  const digitos = finais(alvo);
  const regras: ((c: Cartao) => boolean)[] = [
    (c) => palavras(c.nome) === alvo,
    (c) => contemPalavras(alvo, palavras(c.nome)) || contemPalavras(palavras(c.nome), alvo),
    (c) => digitos !== null && finais(palavras(c.nome)) === digitos,
    (c) => banco !== undefined && c.banco === banco,
  ];
  for (const regra of regras) {
    const r = unico(cartoes, regra);
    if (r === 'varios') return null;
    if (r) return r;
  }
  return null;
}

/** O banco que aparece no nome do cartão ("Itaú da Ana" é Itaú); sem nenhum, 'outro'. */
export function bancoPeloNome(nome: string): Banco {
  const texto = palavras(nome);
  return BANCO_NO_NOME.find(([, padrao]) => padrao.test(texto))?.[0] ?? 'outro';
}

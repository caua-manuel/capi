import type { Lancamento } from '../dominio/lancamento';
import { chaveDaLoja } from '../leitor/normalizar';
import { somarDias } from './datas';

export interface LojaFrequente {
  loja: string;
  /** Nula enquanto a pessoa não escolheu a Categoria da Loja. */
  categoriaId: string | null;
}

const DIAS_DE_USO = 60;
const COMPRAS_PARA_SER_FREQUENTE = 2;
const QUANTAS = 3;

/** A chave da Loja com iniciais maiúsculas, quando só há o nome que veio da Fatura. */
const legivel = (chave: string) => chave.replace(/(^|\s)(\p{L})/gu, (_, espaco: string, letra: string) => espaco + letra.toUpperCase());

/**
 * As Lojas para lançar em um toque: as mais usadas nos últimos 60 dias. Ficam de fora as que já entram
 * sozinhas pelo Apple Pay, as assinaturas, as Parcelas e o Pix para pessoas.
 */
export function lojasFrequentes(lancamentos: readonly Lancamento[], hoje: string): LojaFrequente[] {
  const desde = somarDias(hoje, -DIAS_DE_USO);
  const porLoja = new Map<string, Lancamento[]>();
  for (const l of lancamentos) {
    const chave = chaveDaLoja(l.loja);
    if (!chave || l.data < desde || l.data > hoje || l.valor <= 0 || (l.parcela?.atual ?? 1) > 1) continue;
    if (l.categoriaId === 'assinaturas' || l.categoriaId === 'pix-pessoas') continue;
    porLoja.set(chave, [...(porLoja.get(chave) ?? []), l]);
  }
  return [...porLoja]
    .filter(([, compras]) => compras.length >= COMPRAS_PARA_SER_FREQUENTE && compras.filter((l) => l.origem === 'applepay').length * 2 <= compras.length)
    .map(([chave, compras]) => {
      const recentes = [...compras].sort((a, b) => (b.data + b.criadoEm).localeCompare(a.data + a.criadoEm));
      const escrita = recentes.find((l) => l.origem === 'manual')?.loja;
      return {
        loja: escrita ?? legivel(chave), categoriaId: recentes.find((l) => !l.semCategoria)?.categoriaId ?? null,
        quantas: compras.length, ultima: recentes[0]!.data,
      };
    })
    .sort((a, b) => b.quantas - a.quantas || b.ultima.localeCompare(a.ultima))
    .slice(0, QUANTAS)
    .map(({ loja, categoriaId }) => ({ loja, categoriaId }));
}

/** As três Lojas com o maior total, para mostrar depois de importar uma Fatura. */
export function lojasQueMaisPesaram(lancamentos: readonly Lancamento[]): { loja: string; total: number }[] {
  const porLoja = new Map<string, { loja: string; total: number }>();
  for (const l of lancamentos) {
    const chave = chaveDaLoja(l.loja);
    if (!chave) continue;
    const atual = porLoja.get(chave) ?? { loja: l.loja, total: 0 };
    porLoja.set(chave, { ...atual, total: atual.total + l.valor });
  }
  return [...porLoja.values()].filter((l) => l.total > 0).sort((a, b) => b.total - a.total).slice(0, QUANTAS);
}

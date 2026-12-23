import { describe, expect, it } from 'vitest';
import type { Fatura, LinhaDeFatura } from '../dominio/fatura';
import type { Lancamento } from '../dominio/lancamento';
import { confirmarImportacao, prepararImportacao } from './importacao';

const linha: LinhaDeFatura = { id: 'l1', data: '2026-12-05', loja: 'BANCA CENTRAL', valor: 1200, tipo: 'compra' };
const fatura: Fatura = { id: 'f', cartaoId: 'principal', fechamento: '2026-12-28', vencimento: '2027-01-05', linhas: [linha] };
const banca: Lancamento = { id: 'a', valor: 1200, loja: 'Banca', categoriaId: 'outros', semCategoria: true, data: '2026-12-05', origem: 'manual', criadoEm: '2026-12-05' };
const importar = (lancamentos: Lancamento[], sugestao: string | null, categorias: Record<string, string> = {}) => {
  const r = confirmarImportacao(prepararImportacao({
    fatura, lancamentos, fixos: [], agora: '2026-12-29', cartaoPadrao: 'principal', sugerirCategoria: () => sugestao,
  }), { categorias, duvidosas: {} });
  if (!r.pronto) throw new Error('faltou escolha');
  return r.lancamentos;
};

describe('Importação e gastos sem Categoria', () => {
  it('a Fatura dá a Categoria que ela sugere ao gasto que esperava', () => {
    const [l] = importar([banca], 'lazer');
    expect(l).toMatchObject({ id: 'a', categoriaId: 'lazer' });
    expect(l).not.toHaveProperty('semCategoria');
  });

  it('sem sugestão, o gasto continua esperando a Categoria', () => {
    expect(importar([banca], null)[0]).toMatchObject({ id: 'a', semCategoria: true });
  });

  it('linha nova sem sugestão entra sem Categoria; a escolhida entra pronta', () => {
    expect(importar([], null)[0]).toMatchObject({ categoriaId: 'outros', semCategoria: true });
    expect(importar([], null, { l1: 'lazer' })[0]).not.toHaveProperty('semCategoria');
  });
});

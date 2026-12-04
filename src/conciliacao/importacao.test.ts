import { describe, expect, it } from 'vitest';
import type { Fatura, LinhaDeFatura } from '../dominio/fatura';
import type { Fixo } from '../dominio/fixo';
import type { Lancamento } from '../dominio/lancamento';
import { confirmarImportacao, prepararImportacao, type EntradaDaImportacao } from './importacao';

// Dados fictícios. Nenhuma fatura real.
const linha = (id: string, data: string, loja: string, valor: number, extra: Partial<LinhaDeFatura> = {}): LinhaDeFatura => ({
  id, data, loja, valor, tipo: 'compra', ...extra,
});
const lancamento = (id: string, data: string, loja: string, valor: number, extra: Partial<Lancamento> = {}): Lancamento => ({
  id, data, loja, valor, categoriaId: 'delivery', origem: 'manual', criadoEm: `${data}T12:00:00Z`, ...extra,
});
const fatura = (linhas: LinhaDeFatura[]): Fatura => ({ id: 'picpay-2026-11-05', fechamento: '2026-11-05', vencimento: '2026-11-12', linhas });
const academia: Fixo = { id: 'academia', versoes: [{ aPartirDe: '2026-01', nome: 'Academia', valor: 9990, dia: 20, categoriaId: 'treino', forma: 'cartao' }] };

const aprendidas: Record<string, string> = { 'MERCADO CENTRAL': 'mercado', 'POSTO EXEMPLO': 'transporte' };
const base = (parcial: Partial<EntradaDaImportacao>): EntradaDaImportacao => ({
  fatura: fatura([]), lancamentos: [], fixos: [],
  sugerirCategoria: (loja) => aprendidas[loja] ?? null,
  agora: '2026-11-06T10:00:00Z', ...parcial,
});

describe('Importação com Conciliação', () => {
  it('linha que já foi lançada pelo Apple Pay aparece como já lançado, e a Fatura prevalece em data e valor', () => {
    const r = prepararImportacao(base({
      fatura: fatura([linha('l1', '2026-10-21', 'IFOOD *LANCHES', 4250)]),
      lancamentos: [lancamento('a1', '2026-10-20', 'iFood', 4250, { origem: 'applepay', categoriaId: 'lanche' })],
    }));

    expect(r.itens).toEqual([expect.objectContaining({ tipo: 'ja-lancado', linha: expect.objectContaining({ id: 'l1' }) })]);
    const c = confirmarImportacao(r, { categorias: {}, duvidosas: {} });
    expect(c.pronto && c.lancamentos).toEqual([
      expect.objectContaining({ id: 'a1', data: '2026-10-21', valor: 4250, categoriaId: 'lanche', origem: 'applepay', idDaLinha: 'l1' }),
    ]);
  });

  it('linha nova vai para o Revisar com a Categoria da Loja aprendida', () => {
    const r = prepararImportacao(base({ fatura: fatura([linha('l1', '2026-10-10', 'MERCADO CENTRAL', 18240), linha('l2', '2026-10-11', 'LOJA DESCONHECIDA', 5000)]) }));

    expect(r.itens.map((i) => i.tipo === 'novo' && i.sugerida)).toEqual(['mercado', null]);
    const c = confirmarImportacao(r, { categorias: {}, duvidosas: {} });
    expect(c.pronto && c.lancamentos.map((l) => [l.loja, l.categoriaId, l.origem])).toEqual([
      ['MERCADO CENTRAL', 'mercado', 'importacao'],
      ['LOJA DESCONHECIDA', 'outros', 'importacao'],
    ]);
    expect(c.pronto && c.regras).toEqual([]);
  });

  it('escolher a Categoria de uma linha nova vira Regra de estabelecimento', () => {
    const r = prepararImportacao(base({ fatura: fatura([linha('l1', '2026-10-11', 'LOJA DESCONHECIDA', 5000), linha('l2', '2026-10-12', 'MERCADO CENTRAL', 1000)]) }));
    const c = confirmarImportacao(r, { categorias: { l1: 'casa', l2: 'mercado' }, duvidosas: {} });

    expect(c.pronto && c.lancamentos[0]?.categoriaId).toBe('casa');
    expect(c.pronto && c.regras).toEqual([{ loja: 'LOJA DESCONHECIDA', categoriaId: 'casa' }]);
  });

  it('linha duvidosa pede escolha: sem escolher, nada é confirmado', () => {
    const r = prepararImportacao(base({
      fatura: fatura([linha('l1', '2026-10-21', 'PAG*JOSE SILVA', 3000)]),
      lancamentos: [lancamento('m1', '2026-10-21', 'Cabeleireiro', 3000, { categoriaId: 'beleza' })],
    }));

    expect(r.itens[0]).toMatchObject({ tipo: 'duvidosa', lancamento: { id: 'm1' } });
    expect(confirmarImportacao(r, { categorias: {}, duvidosas: {} })).toEqual({ pronto: false, faltam: ['l1'] });
  });

  it('na duvidosa, "é o mesmo gasto" junta e "é outro gasto" cria um Lançamento novo', () => {
    const entrada = base({
      fatura: fatura([linha('l1', '2026-10-21', 'PAG*JOSE SILVA', 3000)]),
      lancamentos: [lancamento('m1', '2026-10-20', 'Cabeleireiro', 3000, { categoriaId: 'beleza' })],
    });
    const mesmo = confirmarImportacao(prepararImportacao(entrada), { categorias: {}, duvidosas: { l1: 'mesmo' } });
    const outro = confirmarImportacao(prepararImportacao(entrada), { categorias: {}, duvidosas: { l1: 'outro' } });

    expect(mesmo.pronto && mesmo.lancamentos).toEqual([expect.objectContaining({ id: 'm1', data: '2026-10-21', categoriaId: 'beleza', idDaLinha: 'l1' })]);
    expect(outro.pronto && outro.lancamentos).toEqual([expect.objectContaining({ loja: 'PAG*JOSE SILVA', origem: 'importacao', idDaLinha: 'l1' })]);
  });

  it('Fixo no cartão do mesmo valor e dia aparece como já lançado e não vira Lançamento', () => {
    const r = prepararImportacao(base({ fatura: fatura([linha('l1', '2026-10-21', 'SMARTFIT', 9990)]), fixos: [academia] }));

    expect(r.itens[0]).toMatchObject({ tipo: 'ja-lancado', fixo: 'Academia' });
    const c = confirmarImportacao(r, { categorias: {}, duvidosas: {} });
    expect(c.pronto && c.lancamentos).toEqual([]);
  });

  it('pagamento não vira Lançamento; IOF entra em Outros', () => {
    const r = prepararImportacao(base({
      fatura: fatura([linha('l1', '2026-10-12', 'PAGAMENTO DE FATURA', 80000, { tipo: 'pagamento' }), linha('l2', '2026-10-13', 'IOF COMPRA INTERNACIONAL', 175, { tipo: 'iof' })]),
    }));
    const c = confirmarImportacao(r, { categorias: {}, duvidosas: {} });

    expect(r.ignoradas).toBe(1);
    expect(c.pronto && c.lancamentos.map((l) => [l.loja, l.categoriaId])).toEqual([['IOF', 'outros']]);
  });

  describe('Estorno', () => {
    const roupa = lancamento('c1', '2026-09-20', 'LOJA DE ROUPAS', 15000, { origem: 'importacao', categoriaId: 'compras', idDaLinha: 'antiga' });

    it('vira crédito na Categoria da compra original, quando acha o par', () => {
      const r = prepararImportacao(base({
        fatura: fatura([linha('e1', '2026-10-15', 'ESTORNO LOJA DE ROUPAS', 5000, { tipo: 'estorno' })]),
        lancamentos: [roupa],
      }));

      expect(r.itens[0]).toMatchObject({ tipo: 'estorno', original: { loja: 'LOJA DE ROUPAS', data: '2026-09-20' } });
      const c = confirmarImportacao(r, { categorias: {}, duvidosas: {} });
      expect(c.pronto && c.lancamentos).toEqual([expect.objectContaining({ valor: -5000, categoriaId: 'compras', origem: 'importacao', idDaLinha: 'e1' })]);
    });

    it('acha o par numa compra da mesma Fatura e usa a Categoria escolhida para ela', () => {
      const r = prepararImportacao(base({
        fatura: fatura([linha('c1', '2026-10-02', 'LOJA DE SAPATOS', 20000), linha('e1', '2026-10-10', 'LOJA DE SAPATOS', 20000, { tipo: 'estorno' })]),
      }));
      const c = confirmarImportacao(r, { categorias: { c1: 'compras' }, duvidosas: {} });

      expect(c.pronto && c.lancamentos.map((l) => [l.valor, l.categoriaId])).toEqual([[20000, 'compras'], [-20000, 'compras']]);
    });

    it('não junta com compra de valor menor, de outra Loja ou de mais de 90 dias antes', () => {
      const r = prepararImportacao(base({
        fatura: fatura([linha('e1', '2026-10-15', 'ESTORNO LOJA DE ROUPAS', 5000, { tipo: 'estorno' })]),
        lancamentos: [
          lancamento('m1', '2026-10-01', 'LOJA DE ROUPAS', 4000),
          lancamento('m2', '2026-10-01', 'LOJA DE MOVEIS', 9000),
          lancamento('m3', '2026-07-01', 'LOJA DE ROUPAS', 9000),
        ],
      }));

      expect(r.itens[0]?.tipo).toBe('estorno-sem-par');
    });

    it('sem par, pede a Categoria no Revisar e não confirma sem ela', () => {
      const r = prepararImportacao(base({ fatura: fatura([linha('e1', '2026-10-15', 'CREDITO LOJA X', 5000, { tipo: 'estorno' })]) }));

      expect(confirmarImportacao(r, { categorias: {}, duvidosas: {} })).toEqual({ pronto: false, faltam: ['e1'] });
      const c = confirmarImportacao(r, { categorias: { e1: 'casa' }, duvidosas: {} });
      expect(c.pronto && c.lancamentos).toEqual([expect.objectContaining({ valor: -5000, categoriaId: 'casa' })]);
      expect(c.pronto && c.regras).toEqual([]);
    });
  });

  it('a Parcela da linha vai junto para o Lançamento novo, e a Categoria fica na linha da Fatura', () => {
    const r = prepararImportacao(base({ fatura: fatura([linha('l1', '2026-08-15', 'LOJA DE MOVEIS', 25000, { parcela: { atual: 3, total: 10 } })]) }));
    const c = confirmarImportacao(r, { categorias: { l1: 'casa' }, duvidosas: {} });

    expect(c.pronto && c.lancamentos[0]?.parcela).toEqual({ atual: 3, total: 10 });
    expect(c.pronto && c.fatura.linhas[0]?.categoriaId).toBe('casa');
  });

  it('importar a mesma Fatura duas vezes não duplica nada', () => {
    const entrada = base({ fatura: fatura([linha('l1', '2026-10-10', 'MERCADO CENTRAL', 18240)]) });
    const primeira = confirmarImportacao(prepararImportacao(entrada), { categorias: {}, duvidosas: {} });
    const segunda = prepararImportacao({ ...entrada, lancamentos: primeira.pronto ? primeira.lancamentos : [] });

    expect(segunda.itens).toEqual([expect.objectContaining({ tipo: 'ja-importado' })]);
    const c = confirmarImportacao(segunda, { categorias: {}, duvidosas: {} });
    expect(c.pronto && c.lancamentos).toEqual([]);
  });

  it('Lançamento do ciclo que não aparece na Fatura é avisado, sem mudar nada', () => {
    const r = prepararImportacao(base({
      fatura: fatura([linha('l1', '2026-10-10', 'MERCADO CENTRAL', 18240)]),
      lancamentos: [lancamento('m9', '2026-10-25', 'Padaria', 1200), lancamento('m8', '2026-09-01', 'Antigo', 500), lancamento('p1', '2026-10-25', 'Pix Ana', 5000, { categoriaId: 'pix-pessoas' })],
    }));

    expect(r.semPar.map((l) => l.id)).toEqual(['m9']);
  });
});

describe('Importação com vários cartões', () => {
  const doNubank = (linhas: LinhaDeFatura[]): Fatura => ({ ...fatura(linhas), id: 'nubank-2026-11-05', cartaoId: 'nubank' });

  it('Lançamento de outro cartão não casa com a linha desta Fatura', () => {
    const r = prepararImportacao(base({
      cartaoPadrao: 'principal',
      fatura: doNubank([linha('l1', '2026-10-21', 'IFOOD *LANCHES', 4250)]),
      lancamentos: [lancamento('a1', '2026-10-21', 'iFood', 4250, { origem: 'applepay', cartaoId: 'principal' })],
    }));
    expect(r.itens.map((i) => i.tipo)).toEqual(['novo']);
    expect(r.semPar).toEqual([]);
  });

  it('Lançamento do mesmo cartão casa, e tudo o que entra fica no cartão da Fatura', () => {
    const r = prepararImportacao(base({
      cartaoPadrao: 'principal',
      fatura: doNubank([linha('l1', '2026-10-21', 'IFOOD *LANCHES', 4250), linha('l2', '2026-10-22', 'MERCADO CENTRAL', 3000)]),
      lancamentos: [lancamento('a1', '2026-10-21', 'iFood', 4250, { origem: 'applepay', cartaoId: 'nubank' })],
    }));
    expect(r.itens.map((i) => i.tipo)).toEqual(['ja-lancado', 'novo']);
    const c = confirmarImportacao(r, { categorias: {}, duvidosas: {} });
    expect(c.pronto && c.lancamentos.map((l) => l.cartaoId)).toEqual(['nubank', 'nubank']);
  });

  it('Fixo no cartão só casa com a Fatura do cartão padrão', () => {
    const linhas = [linha('l1', '2026-10-20', 'SMARTFIT', 9990)];
    const naoPadrao = prepararImportacao(base({ cartaoPadrao: 'principal', fixos: [academia], fatura: doNubank(linhas) }));
    expect(naoPadrao.itens.map((i) => i.tipo)).toEqual(['novo']);
    const padrao = prepararImportacao(base({ cartaoPadrao: 'nubank', fixos: [academia], fatura: doNubank(linhas) }));
    expect(padrao.itens.map((i) => i.tipo)).toEqual(['ja-lancado']);
  });
});

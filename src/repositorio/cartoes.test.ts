import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { abrirBanco, fecharBanco } from './banco';
import { gerarArquivoDeBackup, restaurarArquivoDeBackup } from './backup';
import { apagarCartao, lerCartoes, salvarCartoes } from './cartoes';
import { listarFaturas } from './faturas';
import { listarLancamentos } from './lancamentos';
import { gravarImportacao, listarLancamentosEntre } from './importacao';
import { confirmarImportacao, prepararImportacao } from '../conciliacao/importacao';
import { montarFatura } from '../importador/generico';

// Um backup de antes dos vários cartões, com dados fictícios: só as datas em 'cartao',
// Lançamentos sem cartão e a Fatura com o código do banco.
const backupAntigo = JSON.stringify({
  formato: 'capi-backup', versao: 1, cifrado: false, criadoEm: '2026-11-20T10:00:00Z',
  conteudo: {
    ajustes: [['cartao', { diaDeFechamento: 3, diaDeVencimento: 12 }], ['modo-discreto', false]],
    regras: [],
    lancamentos: [
      { id: 'l1', valor: 4200, loja: 'iFood', categoriaId: 'delivery', data: '2026-10-10', origem: 'manual', criadoEm: '2026-10-10T20:00:00Z' },
      { id: 'imp-x', valor: 9990, loja: 'LOJA FICT', categoriaId: 'compras', data: '2026-09-20', origem: 'importacao', criadoEm: '2026-10-04T10:00:00Z', idDaLinha: 'picpay-2026-10-03-x' },
    ],
    categorias: [], fixos: [], metas: [],
    faturas: [{ id: 'picpay-2026-10-03', fechamento: '2026-10-03', vencimento: '2026-10-12', linhas: [] }],
  },
});

async function limparTudo() {
  const db = await abrirBanco();
  for (const nome of ['ajustes', 'lancamentos', 'faturas'] as const) await db.clear(nome);
}

describe('Vários cartões no Repositório', () => {
  beforeEach(limparTudo);
  afterEach(fecharBanco);

  it('backup antigo restaurado vira o cartão Principal, padrão, com os Lançamentos e a Fatura nele', async () => {
    await restaurarArquivoDeBackup(backupAntigo);
    const c = await lerCartoes();

    expect(c).toEqual({
      cartoes: [{ id: 'principal', nome: 'Principal', banco: 'picpay', diaDeFechamento: 3, diaDeVencimento: 12 }],
      padrao: 'principal',
    });
    const lancamentos = await listarLancamentos();
    expect(lancamentos.map((l) => l.cartaoId)).toEqual(['principal', 'principal']);
    // A linha continua com o mesmo id: reimportar a Fatura não duplica os Lançamentos.
    expect(lancamentos.find((l) => l.id === 'imp-x')?.idDaLinha).toBe('picpay-2026-10-03-x');
    expect(await listarFaturas()).toEqual([{ id: 'principal-2026-10-03', cartaoId: 'principal', fechamento: '2026-10-03', vencimento: '2026-10-12', linhas: [] }]);
  });

  it('a migração roda uma vez só: o Principal editado continua editado', async () => {
    await restaurarArquivoDeBackup(backupAntigo);
    const c = await lerCartoes();
    await salvarCartoes({ ...c, cartoes: [{ ...c.cartoes[0]!, nome: 'PicPay', diaDeFechamento: 5 }] });

    expect((await lerCartoes()).cartoes[0]).toMatchObject({ id: 'principal', nome: 'PicPay', diaDeFechamento: 5 });
  });

  it('sem datas antigas, fica sem cartões, mas os Lançamentos já ficam no Principal para quando ele for criado', async () => {
    const db = await abrirBanco();
    await db.put('lancamentos', { id: 'l1', valor: 100, loja: 'X', categoriaId: 'outros', data: '2026-10-10', origem: 'manual', criadoEm: '2026-10-10T10:00:00Z' });

    expect(await lerCartoes()).toEqual({ cartoes: [], padrao: null });
    expect((await listarLancamentos())[0]?.cartaoId).toBe('principal');
  });

  it('backup feito depois dos vários cartões volta com os mesmos cartões', async () => {
    const nubank = { id: 'nubank', nome: 'Nubank', banco: 'nubank' as const, diaDeFechamento: 20, diaDeVencimento: 28 };
    await restaurarArquivoDeBackup(backupAntigo);
    const c = await lerCartoes();
    await salvarCartoes({ cartoes: [...c.cartoes, nubank], padrao: 'nubank' });
    const arquivo = await gerarArquivoDeBackup();
    await limparTudo();

    await restaurarArquivoDeBackup(arquivo);
    expect(await lerCartoes()).toEqual({ cartoes: [...c.cartoes, nubank], padrao: 'nubank' });
  });

  it('datas antigas que chegam depois de uma migração vazia viram o Principal, uma vez só', async () => {
    expect(await lerCartoes()).toEqual({ cartoes: [], padrao: null });
    const db = await abrirBanco();
    await db.put('ajustes', { diaDeFechamento: 5, diaDeVencimento: 10 }, 'cartao');

    expect((await lerCartoes()).cartoes).toEqual([{ id: 'principal', nome: 'Principal', banco: 'outro', diaDeFechamento: 5, diaDeVencimento: 10 }]);
    await salvarCartoes({ cartoes: [], padrao: null });
    expect(await lerCartoes()).toEqual({ cartoes: [], padrao: null });
  });

  it('apagar um cartão passa os Lançamentos e as Faturas dele para o Cartão padrão', async () => {
    const a = { id: 'a', nome: 'A', banco: 'outro' as const, diaDeFechamento: 1, diaDeVencimento: 10 };
    const b = { id: 'b', nome: 'B', banco: 'outro' as const, diaDeFechamento: 5, diaDeVencimento: 15 };
    await salvarCartoes({ cartoes: [a, b], padrao: 'b' });
    const db = await abrirBanco();
    await db.put('lancamentos', { id: 'l1', valor: 100, loja: 'X', categoriaId: 'outros', data: '2026-10-10', origem: 'manual', criadoEm: '2026-10-10T10:00:00Z', cartaoId: 'b' });
    await db.put('faturas', { id: 'b-2026-10-05', cartaoId: 'b', fechamento: '2026-10-05', vencimento: '2026-10-15', linhas: [] });

    expect(await apagarCartao('b')).toEqual({ cartoes: [a], padrao: 'a' });
    expect((await listarLancamentos())[0]?.cartaoId).toBe('a');
    expect((await listarFaturas())[0]?.cartaoId).toBe('a');
    expect(await lerCartoes()).toEqual({ cartoes: [a], padrao: 'a' });
  });

  it('o último cartão não pode ser apagado', async () => {
    const a = { id: 'a', nome: 'A', banco: 'outro' as const, diaDeFechamento: 1, diaDeVencimento: 10 };
    await salvarCartoes({ cartoes: [a], padrao: 'a' });
    expect(await apagarCartao('a')).toEqual({ cartoes: [a], padrao: 'a' });
  });

  it('padrão que não é um dos cartões vira o primeiro', async () => {
    const um = { id: 'a', nome: 'A', banco: 'outro' as const, diaDeFechamento: 1, diaDeVencimento: 10 };
    await salvarCartoes({ cartoes: [um], padrao: 'sumiu' });
    expect((await lerCartoes()).padrao).toBe('a');
  });

  it('reimportar a mesma Fatura no mesmo cartão não cria outra Fatura nem outros Lançamentos', async () => {
    const nubank = { id: 'nubank', nome: 'Nubank', banco: 'nubank' as const, diaDeFechamento: 20, diaDeVencimento: 28 };
    await salvarCartoes({ cartoes: [nubank], padrao: 'nubank' });
    const importar = async () => {
      const fatura = montarFatura({
        banco: 'nubank', cartaoId: 'nubank', fechamento: '2026-11-20', vencimento: '2026-11-28',
        linhas: [
          { dia: 5, mes: 11, ano: 2026, loja: 'MERCADO FICTICIO', valor: 12345, tipo: 'compra' },
          { dia: 9, mes: 11, ano: 2026, loja: 'POSTO FICTICIO', valor: 8000, tipo: 'compra' },
        ],
      });
      const revisao = prepararImportacao({
        fatura, lancamentos: await listarLancamentosEntre('2026-08-01', '2026-11-30'), fixos: [],
        agora: '2026-11-21T10:00:00Z', cartaoPadrao: 'nubank', sugerirCategoria: () => 'outros',
      });
      const c = confirmarImportacao(revisao, { categorias: {}, duvidosas: {} });
      if (!c.pronto) throw new Error('faltou escolher');
      await gravarImportacao(c.fatura, c.lancamentos, c.regras);
    };

    await importar();
    await importar();

    expect((await listarFaturas()).map((f) => f.id)).toEqual(['nubank-2026-11-20']);
    const lancamentos = await listarLancamentos();
    expect(lancamentos).toHaveLength(2);
    expect(lancamentos.every((l) => l.cartaoId === 'nubank')).toBe(true);
  });
});

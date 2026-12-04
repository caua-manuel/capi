import { describe, expect, it } from 'vitest';
import type { Fatura, LinhaDeFatura } from '../dominio/fatura';
import type { Fixo } from '../dominio/fixo';
import type { Lancamento } from '../dominio/lancamento';
import { ana, comCartao, rodar } from './teste/pessoas';
import { ciclosDosLancamentos, filtrarLancamentosDaFatura } from './previsao';

// Dados fictícios. Nenhuma fatura real.
const cartao = { diaDeFechamento: 5, diaDeVencimento: 15 };
let seq = 0;
const gasto = (valor: number, categoriaId: string, data: string, loja = 'Loja', extra: Partial<Lancamento> = {}): Lancamento => ({
  id: `v${++seq}`, valor, loja, categoriaId, data, origem: 'manual', criadoEm: `${data}T12:00:00Z`, ...extra,
});
const linha = (data: string, loja: string, valor: number, extra: Partial<LinhaDeFatura> = {}): LinhaDeFatura => ({
  id: `fl${++seq}`, data, loja, valor, tipo: 'compra', ...extra,
});
const fatura = (fechamento: string, linhas: LinhaDeFatura[]): Fatura => ({ id: fechamento, fechamento, vencimento: fechamento, linhas });
const fixo = (id: string, valor: number, dia: number, forma: 'cartao' | 'fora', categoriaId = 'treino'): Fixo => ({
  id, versoes: [{ aPartirDe: '2026-01', nome: id, valor, dia, categoriaId, forma }],
});

describe('Lançamentos da Fatura', () => {
  it('agrupa pelo fechamento, inclui ciclos antigos e vazios e exclui Pix e ciclos futuros', () => {
    const noFechamento = gasto(2000, 'compras', '2026-12-05', 'Loja', { origem: 'applepay' });
    const aposFechamento = gasto(1000, 'compras', '2026-12-06');
    const antigo = gasto(4000, 'mercado', '2026-08-07', 'Mercado', { origem: 'importacao' });
    const pix = gasto(3000, 'pix-pessoas', '2026-12-10');
    const pixAntigo = gasto(3000, 'pix-pessoas', '2026-01-10');
    const futura = gasto(5100, 'compras', '2027-01-06', 'Loja', { parcela: { atual: 2, total: 3 } });
    const ciclos = ciclosDosLancamentos('2026-12-10', cartao, [pix, pixAntigo, antigo, noFechamento, futura, aposFechamento]);
    expect(ciclos.map((c) => c.ate)).toEqual(['2027-01-05', '2026-12-05', '2026-11-05', '2026-10-05', '2026-09-05']);
    expect(ciclos.map((c) => c.lancamentos)).toEqual([[aposFechamento], [noFechamento], [], [], [antigo]]);
  });

  it('soma as Categorias selecionadas e oferece as quatro ordens', () => {
    const antiga = gasto(4000, 'compras', '2026-12-06');
    const recente = gasto(3000, 'mercado', '2026-12-10');
    const outra = gasto(1000, 'delivery', '2026-12-09');
    const lancamentos = [outra, antiga, recente];
    const categorias = ['compras', 'mercado'];
    expect(filtrarLancamentosDaFatura(lancamentos, categorias, 'recente')).toEqual({ lista: [recente, antiga], total: 7000 });
    expect(filtrarLancamentosDaFatura(lancamentos, categorias, 'antiga').lista).toEqual([antiga, recente]);
    expect(filtrarLancamentosDaFatura(lancamentos, categorias, 'maior').lista).toEqual([antiga, recente]);
    expect(filtrarLancamentosDaFatura(lancamentos, [], 'menor')).toEqual({ lista: [outra, recente, antiga], total: 8000 });
  });
});

describe('Ciclo da Fatura', () => {
  it('depois do fechamento, a próxima Fatura fecha no mês seguinte', () => {
    const { previsao } = rodar(ana, { cartoes: comCartao(cartao) }); // hoje 10/12
    expect(previsao!.ciclo).toEqual({ de: '2026-12-06', ate: '2027-01-05', vencimento: '2027-01-15' });
    expect(previsao!.diasAteFechamento).toBe(26);
  });

  it('antes do fechamento, a Fatura atual fecha neste mês', () => {
    const { previsao } = rodar(ana, { cartoes: comCartao(cartao), hoje: '2026-12-03' });
    expect(previsao!.ciclo).toEqual({ de: '2026-11-06', ate: '2026-12-05', vencimento: '2026-12-15' });
    expect(previsao!.diasAteFechamento).toBe(2);
  });

  it('respeita o dia de fechamento do cartão do Usuário', () => {
    const { previsao } = rodar(ana, { cartoes: comCartao({ diaDeFechamento: 20, diaDeVencimento: 28 }) });
    expect(previsao!.ciclo).toEqual({ de: '2026-11-21', ate: '2026-12-20', vencimento: '2026-12-28' });
  });

  it('sem o dia de fechamento não há Previsão', () => {
    expect(rodar(ana).previsao).toBeNull();
  });
});

describe('Previsão de fatura', () => {
  it('soma na mesma Loja os Lançamentos sem Loja antigos e novos', () => {
    const lancamentos = [
      gasto(4200, 'delivery', '2026-12-07', 'Sem nome'),
      gasto(3800, 'delivery', '2026-12-08', ''),
    ];
    const { previsao } = rodar(ana, { cartoes: comCartao(cartao), lancamentos });
    expect(previsao!.porCategoria[0]!.lojas).toEqual([{ loja: '', total: 8000 }]);
  });

  it('soma os Lançamentos do ciclo pagos no cartão, sem Pix e sem os de fora do ciclo', () => {
    const lancamentos = [
      gasto(4200, 'delivery', '2026-12-07', 'iFood'),
      gasto(5000, 'pix-pessoas', '2026-12-08', 'pix joão'),
      gasto(9000, 'mercado', '2026-12-05', 'Mercado'),
    ];
    expect(rodar(ana, { cartoes: comCartao(cartao), lancamentos }).previsao!.total).toBe(4200);
  });

  it('soma a próxima Parcela das compras parceladas da última Fatura', () => {
    const faturas = [fatura('2026-12-05', [
      linha('2026-09-10', 'LOJA DE MOVEIS', 20000, { parcela: { atual: 3, total: 10 }, categoriaId: 'compras' }),
      linha('2026-03-10', 'CELULAR', 15000, { parcela: { atual: 10, total: 10 }, categoriaId: 'compras' }),
    ])];
    const { previsao } = rodar(ana, { cartoes: comCartao(cartao), faturas });
    expect(previsao!.total).toBe(20000);
    expect(previsao!.itens).toEqual([expect.objectContaining({ origem: 'parcela', loja: 'LOJA DE MOVEIS', parcela: { atual: 4, total: 10 } })]);
  });

  it('soma os Recorrentes que ainda não foram lançados neste ciclo', () => {
    const faturas = [
      fatura('2026-11-05', [linha('2026-10-20', 'SPOTIFY', 2190, { categoriaId: 'assinaturas' })]),
      fatura('2026-12-05', [linha('2026-11-20', 'SPOTIFY', 2190, { categoriaId: 'assinaturas' })]),
    ];
    expect(rodar(ana, { cartoes: comCartao(cartao), faturas }).previsao!.total).toBe(2190);
    const jaLancado = [gasto(2190, 'assinaturas', '2026-12-20', 'Spotify', { origem: 'applepay' })];
    expect(rodar(ana, { cartoes: comCartao(cartao), faturas, lancamentos: jaLancado, hoje: '2026-12-21' }).previsao!.total).toBe(2190);
  });

  it('soma os Fixos no cartão do ciclo e deixa de fora os Fixos fora do cartão', () => {
    const fixos = [fixo('academia', 9990, 20, 'cartao'), fixo('aluguel', 150000, 10, 'fora', 'casa-contas')];
    expect(rodar(ana, { cartoes: comCartao(cartao), fixos }).previsao!.total).toBe(9990);
  });

  it('separa por Categoria e mostra as Lojas que mais pesaram', () => {
    const lancamentos = [
      gasto(4200, 'delivery', '2026-12-07', 'iFood'),
      gasto(3800, 'delivery', '2026-12-08', 'iFood'),
      gasto(2500, 'delivery', '2026-12-09', 'Rappi'),
      gasto(23000, 'mercado', '2026-12-09', 'Mercado Central'),
    ];
    const { previsao } = rodar(ana, { cartoes: comCartao(cartao), lancamentos });
    expect(previsao!.porCategoria.map((c) => [c.categoriaId, c.total])).toEqual([['mercado', 23000], ['delivery', 10500]]);
    expect(previsao!.porCategoria[1]!.lojas).toEqual([{ loja: 'iFood', total: 8000 }, { loja: 'Rappi', total: 2500 }]);
  });
});

describe('Compra parcelada lançada à mão', () => {
  const parcela = (data: string, atual: number, total = 3) => gasto(10000, 'compras', data, 'Notebook', { parcela: { atual, total } });

  it('a Parcela do ciclo entra na Previsão com o "x/y", e as dos meses seguintes ficam para as próximas Faturas', () => {
    const { previsao } = rodar(ana, { cartoes: comCartao(cartao), lancamentos: [parcela('2026-12-08', 1), parcela('2027-01-08', 2), parcela('2027-02-08', 3)] });
    const itens = previsao!.itens.filter((i) => i.loja === 'Notebook');
    expect(itens).toHaveLength(1);
    expect(itens[0]).toMatchObject({ valor: 10000, parcela: { atual: 1, total: 3 } });
  });

  it('a Previsão do ciclo seguinte já conta a Parcela 2', () => {
    const { previsao } = rodar(ana, { cartoes: comCartao(cartao), hoje: '2027-01-10', lancamentos: [parcela('2026-12-08', 1), parcela('2027-01-08', 2), parcela('2027-02-08', 3)] });
    expect(previsao!.itens.filter((i) => i.loja === 'Notebook').map((i) => i.parcela?.atual)).toEqual([2]);
  });

  it('não conta duas vezes a Parcela que também veio de uma Fatura importada', () => {
    const importada = fatura('2026-12-05', [linha('2026-11-20', 'NOTEBOOK', 10000, { parcela: { atual: 2, total: 10 } })]);
    const { previsao } = rodar(ana, { cartoes: comCartao(cartao), faturas: [importada], lancamentos: [parcela('2026-12-20', 3, 10)] });
    expect(previsao!.itens.filter((i) => /notebook/i.test(i.loja))).toHaveLength(1);
  });
});

describe('Previsão de fatura com vários cartões', () => {
  // Itaú (Principal, padrão) fecha dia 5; Nubank fecha dia 20. Hoje 10/12.
  const itau = { id: 'principal', nome: 'Itaú', banco: 'itau' as const, diaDeFechamento: 5, diaDeVencimento: 15 };
  const nubank = { id: 'nubank', nome: 'Nubank', banco: 'nubank' as const, diaDeFechamento: 20, diaDeVencimento: 28 };
  const cartoes = { cartoes: [itau, nubank], padrao: 'principal' };

  it('cada cartão soma só os próprios Lançamentos, e o total soma os dois', () => {
    const lancamentos = [
      gasto(3000, 'mercado', '2026-12-08', 'Mercado', { cartaoId: 'principal' }),
      gasto(5000, 'compras', '2026-12-09', 'Loja', { cartaoId: 'nubank' }),
      gasto(1000, 'delivery', '2026-12-09', 'iFood'),
    ];
    const { previsoes, previsao } = rodar(ana, { cartoes, lancamentos });

    expect(previsoes.map((p) => [p.nome, p.previsao.total])).toEqual([['Itaú', 4000], ['Nubank', 5000]]);
    expect(previsoes[1]!.previsao.ciclo).toEqual({ de: '2026-11-21', ate: '2026-12-20', vencimento: '2026-12-28' });
    expect(previsao!.total).toBe(9000);
    expect(previsao!.ciclo.ate).toBe('2026-12-20');
  });

  it('o total começa pelo cartão que fecha primeiro e junta as Categorias dos dois', () => {
    const lancamentos = [
      gasto(3000, 'mercado', '2026-12-08', 'Mercado', { cartaoId: 'principal' }),
      gasto(2000, 'mercado', '2026-12-09', 'Feira', { cartaoId: 'nubank' }),
    ];
    const { previsao } = rodar(ana, { cartoes, lancamentos });
    expect(previsao!.ciclo.ate).toBe('2026-12-20');
    expect(previsao!.diasAteFechamento).toBe(10);
    expect(previsao!.porCategoria).toEqual([{ categoriaId: 'mercado', total: 5000, lojas: [{ loja: 'Mercado', total: 3000 }, { loja: 'Feira', total: 2000 }] }]);
  });

  it('Lançamento sem cartão ou de um cartão apagado vai para o padrão', () => {
    const lancamentos = [gasto(1000, 'compras', '2026-12-08'), gasto(2000, 'compras', '2026-12-08', 'Loja', { cartaoId: 'apagado' })];
    const { previsoes } = rodar(ana, { cartoes, lancamentos });
    expect(previsoes.map((p) => p.previsao.total)).toEqual([3000, 0]);
  });

  it('Fixos no cartão entram só no cartão padrão', () => {
    const { previsoes } = rodar(ana, { cartoes, fixos: [fixo('academia', 9990, 20, 'cartao')], hoje: '2026-12-10' });
    expect(previsoes.map((p) => p.previsao.total)).toEqual([9990, 0]);
  });

  it('as Parcelas da última Fatura de cada cartão entram só nele', () => {
    const faturas: Fatura[] = [
      { ...fatura('2026-12-05', [linha('2026-09-10', 'MOVEIS', 20000, { parcela: { atual: 3, total: 10 } })]), cartaoId: 'principal' },
      { ...fatura('2026-11-20', [linha('2026-10-10', 'CELULAR', 15000, { parcela: { atual: 1, total: 5 } })]), cartaoId: 'nubank' },
    ];
    const { previsoes } = rodar(ana, { cartoes, faturas });
    expect(previsoes.map((p) => p.previsao.itens.map((i) => i.loja))).toEqual([['MOVEIS'], ['CELULAR']]);
  });

  it('com um cartão só, o total é a Previsão dele', () => {
    const { previsoes, previsao } = rodar(ana, { cartoes: comCartao(cartao), lancamentos: [gasto(1000, 'compras', '2026-12-08')] });
    expect(previsoes).toHaveLength(1);
    expect(previsao).toEqual(previsoes[0]!.previsao);
  });

  it('sem cartão não há Previsão', () => {
    const { previsoes, previsao } = rodar(ana, { cartoes: { cartoes: [], padrao: null } });
    expect(previsoes).toEqual([]);
    expect(previsao).toBeNull();
  });
});

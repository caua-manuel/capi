import { describe, expect, it } from 'vitest';
import { CATEGORIAS_PADRAO } from '../dominio/categorias';
import type { Lancamento } from '../dominio/lancamento';
import { analisarGastos, type EntradaDaAnalise } from './analise';
import type { Recorrente } from './recorrentes';

// Dados fictícios. Hoje é 01/12/2026: os meses fechados são setembro, outubro e novembro.
let seq = 0;
const gasto = (data: string, categoriaId: string, valor: number, loja = 'Loja Exemplo'): Lancamento => ({
  id: `g${++seq}`, data, categoriaId, valor, loja, origem: 'manual', criadoEm: `${data}T12:00:00Z`,
});
const recorrente = (loja: string, valor: number, extra: Partial<Recorrente> = {}): Recorrente => ({
  loja, chave: loja.toLowerCase(), valor, valorAnterior: valor, dia: 10, faturas: 3, custoAnual: valor * 12,
  emDolar: false, aumento: false, duplicada: false, nomeGenerico: false, ...extra,
});
const base = (parcial: Partial<EntradaDaAnalise>): EntradaDaAnalise => ({
  hoje: '2026-12-01', lancamentos: [], categorias: CATEGORIAS_PADRAO, recorrentes: [], ...parcial,
});

describe('Análise de gastos', () => {
  it('sem Lançamentos nos meses fechados, diz que ainda não há dados', () => {
    const a = analisarGastos(base({ lancamentos: [gasto('2026-12-01', 'mercado', 5000)] }));

    expect(a.suficiente).toBe(false);
    expect(a.meses).toEqual(['2026-09', '2026-10', '2026-11']);
  });

  it('usa só os 3 meses fechados e tira a média dos meses que tiveram gasto', () => {
    const a = analisarGastos(base({
      lancamentos: [gasto('2026-08-31', 'mercado', 99900), gasto('2026-10-10', 'mercado', 30000), gasto('2026-11-10', 'mercado', 10000), gasto('2026-12-01', 'mercado', 99900)],
    }));

    expect(a.suficiente).toBe(true);
    expect(a.mesesComGasto).toBe(2);
    expect(a.total).toBe(40000);
    expect(a.mediaMensal).toBe(20000);
  });

  it('estorno (crédito) desconta da Categoria, mas não conta como compra nem como Loja', () => {
    const a = analisarGastos(base({
      lancamentos: [gasto('2026-11-03', 'compras', 20000, 'LOJA DE SAPATOS'), gasto('2026-11-10', 'compras', -5000, 'ESTORNO LOJA DE SAPATOS'), gasto('2026-11-04', 'mercado', 15000, 'MERCADO')],
    }));

    expect(a.total).toBe(30000);
    expect(a.porCategoria[0]).toMatchObject({ categoriaId: 'compras', total: 15000 });
    expect(a.pequenos.quantidade).toBe(0);
    expect(a.lojas.map((l) => l.total)).toEqual([20000, 15000]);
  });

  it('mostra as Categorias e os Grupos em ordem do que mais pesa, com a porcentagem', () => {
    const a = analisarGastos(base({
      lancamentos: [gasto('2026-11-03', 'mercado', 30000), gasto('2026-11-04', 'delivery', 60000), gasto('2026-11-05', 'delivery', 10000)],
    }));

    expect(a.porCategoria.map((c) => [c.categoriaId, c.total, c.percentual])).toEqual([['delivery', 70000, 70], ['mercado', 30000, 30]]);
    expect(a.porGrupo[0]).toMatchObject({ grupo: 'estilo-de-vida', total: 70000, percentual: 70 });
  });

  it('Categoria que subiu no último mês em relação à média dos dois anteriores vira alta', () => {
    const a = analisarGastos(base({
      lancamentos: [
        gasto('2026-09-10', 'delivery', 20000), gasto('2026-10-10', 'delivery', 20000), gasto('2026-11-10', 'delivery', 45000),
        gasto('2026-09-10', 'mercado', 50000), gasto('2026-10-10', 'mercado', 50000), gasto('2026-11-10', 'mercado', 52000),
      ],
    }));

    expect(a.altas).toEqual([{ categoriaId: 'delivery', ultimoMes: 45000, mediaAnterior: 20000, diferenca: 25000 }]);
  });

  it('junta os gastos pequenos que somam e mostra as Lojas onde mais se repetem', () => {
    const cafe = ['2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'].map((d) => gasto(d, 'comida-fora', 900, 'CAFE DA ESQUINA'));
    const a = analisarGastos(base({ lancamentos: [...cafe, gasto('2026-11-07', 'mercado', 4000, 'PADARIA'), gasto('2026-11-08', 'mercado', 50000, 'MERCADO')] }));

    expect(a.pequenos).toMatchObject({ limite: 5000, quantidade: 5, total: 7600 });
    expect(a.pequenos.lojas).toEqual([{ loja: 'CAFE DA ESQUINA', quantidade: 4, total: 3600 }]);
  });

  it('as Lojas que mais pesam juntam nomes diferentes da mesma Loja', () => {
    const a = analisarGastos(base({
      lancamentos: [gasto('2026-11-03', 'delivery', 3000, 'IFOOD*LANCHES'), gasto('2026-11-04', 'delivery', 4000, 'iFood'), gasto('2026-11-05', 'mercado', 5000, 'MERCADO CENTRAL'), gasto('2026-11-06', 'outros', 9000, 'Sem nome')],
    }));

    expect(a.lojas.slice(0, 2).map((l) => [l.quantidade, l.total])).toEqual([[2, 7000], [1, 5000]]);
    expect(a.lojas.map((l) => l.loja)).not.toContain('Sem nome');
  });

  it('soma os Recorrentes por mês e por ano', () => {
    const a = analisarGastos(base({
      lancamentos: [gasto('2026-11-03', 'mercado', 10000)],
      recorrentes: [recorrente('STREAMING A', 3990), recorrente('STREAMING B', 2990, { duplicada: true })],
    }));

    expect(a.recorrentes).toEqual({ quantidade: 2, porMes: 6980, porAno: 83760, duplicadas: 1 });
  });

  it('mostra quanto do gasto cai no fim de semana', () => {
    const a = analisarGastos(base({
      lancamentos: [gasto('2026-11-07', 'comida-fora', 6000), gasto('2026-11-08', 'comida-fora', 2000), gasto('2026-11-10', 'mercado', 12000)],
    }));

    expect(a.fimDeSemana).toEqual({ total: 8000, percentual: 40 });
  });

  it('a Loja não repete o achado quando tudo dela é da Categoria que já pesa', () => {
    const a = analisarGastos(base({
      lancamentos: [gasto('2026-11-03', 'mercado', 50000, 'MERCADO CENTRAL'), gasto('2026-11-04', 'delivery', 30000, 'IFOOD'), gasto('2026-11-05', 'transporte', 20000, 'POSTO')],
    }));

    expect(a.achados.map((x) => x.tipo)).toContain('categoria-pesa');
    expect(a.achados.map((x) => x.tipo)).not.toContain('loja-pesa');
  });

  it('lista os achados em ordem do impacto por mês', () => {
    const a = analisarGastos(base({
      lancamentos: [
        gasto('2026-09-10', 'delivery', 20000), gasto('2026-10-10', 'delivery', 20000), gasto('2026-11-10', 'delivery', 80000, 'IFOOD'),
        ...Array.from({ length: 12 }, (_, i) => gasto(`2026-11-${String(i + 11).padStart(2, '0')}`, 'comida-fora', 1500, 'CAFE')),
      ],
      recorrentes: [recorrente('STREAMING A', 3990)],
    }));

    const tipos = a.achados.map((x) => x.tipo);
    // Delivery subiu R$ 600 no último mês: pesa mais que a média dela (R$ 400 por mês).
    expect(tipos[0]).toBe('alta');
    expect(tipos).toEqual(expect.arrayContaining(['categoria-pesa', 'pequenos', 'recorrentes']));
    const impactos = a.achados.map((x) => x.porMes);
    expect([...impactos].sort((x, y) => y - x)).toEqual(impactos);
  });
});

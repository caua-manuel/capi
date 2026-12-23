import { describe, expect, it } from 'vitest';
import type { Lancamento } from '../dominio/lancamento';
import { PARAMETROS_PADRAO } from './parametros';
import { ana, bruno, carla, rodar } from './teste/pessoas';

let seq = 0;
const gasto = (valor: number, categoriaId: string, data: string): Lancamento => ({
  id: `a${++seq}`, valor, loja: 'Loja', categoriaId, data, origem: 'manual', criadoEm: `${data}T12:00:00Z`,
});
const tresMeses = (valor: number, categoriaId: string) => ['2026-09-10', '2026-10-10', '2026-11-10'].map((d) => gasto(valor, categoriaId, d));

describe('Dicas', () => {
  it('comida fora acima de 15% da renda: teto semanal, com a economia e o efeito na data da Meta', () => {
    const dica = rodar(ana, { lancamentos: tresMeses(70000, 'delivery') }).dicas.find((d) => d.tipo === 'comida-fora')!;
    expect(dica.economiaPorMes).toBe(21000);
    expect(dica.metaId).toBe('reserva');
    expect(dica.mesesAntes).toBeGreaterThanOrEqual(0);
  });

  it('dinheiro parado na poupança: a diferença para o rendimento conservador', () => {
    const p = PARAMETROS_PADRAO;
    const dica = rodar(ana).dicas.find((d) => d.tipo === 'dinheiro-parado')!;
    expect(dica.economiaPorMes).toBe(Math.round(500000 * (p.rendimentoMensalConservador - p.poupancaMensal)));
  });

  it('dívida no rotativo: trocar por juros menores', () => {
    expect(rodar(bruno).dicas.map((d) => d.tipo)).toContain('rotativo');
  });

  it('sem gatilho, sem dicas', () => {
    expect(rodar(carla).dicas).toEqual([]);
  });
});

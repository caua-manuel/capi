import { describe, expect, it } from 'vitest';
import type { Lancamento } from '../dominio/lancamento';
import { somarDias } from './datas';
import { ana, rodar } from './teste/pessoas';

const porDia = (de: string, ate: string, valor = 3000): Lancamento[] => {
  const lista: Lancamento[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) lista.push({ id: d, data: d, valor, loja: 'Mercado', categoriaId: 'mercado', origem: 'importacao', criadoEm: d });
  return lista;
};
const teto = (lancamentos: Lancamento[]) => rodar(ana, { hoje: '2026-12-10', lancamentos }).plano.tetos.find((t) => t.categoriaId === 'mercado')!.teto;

describe('Tetos com o primeiro mês pela metade', () => {
  it('Fatura que atravessa dois meses não corta o Teto pela metade', () => {
    expect(teto(porDia('2026-10-29', '2026-11-28'))).toBeGreaterThan(80000);
    expect(teto(porDia('2026-10-29', '2026-11-28'))).toBeLessThanOrEqual(93000);
  });

  it('meses completos continuam com o mesmo Teto', () => {
    expect(teto(porDia('2026-11-01', '2026-11-30'))).toBe(90000);
    expect(teto(porDia('2026-09-01', '2026-11-30', 1000))).toBe(30000);
  });

  it('poucos dias de dados não viram um Teto enorme', () => {
    expect(teto(porDia('2026-11-28', '2026-11-28', 60000))).toBe(60000);
  });

  it('só o primeiro mês de todos conta em parte: quem já tinha gastos antes não muda', () => {
    const antigo = porDia('2026-07-10', '2026-07-10');
    const compras = [...porDia('2026-10-20', '2026-10-20', 40000), ...porDia('2026-11-05', '2026-11-05', 40000)];
    expect(teto([...antigo, ...compras])).toBe(40000);
  });
});

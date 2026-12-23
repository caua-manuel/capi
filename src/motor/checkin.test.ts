import { describe, expect, it } from 'vitest';
import type { Lancamento } from '../dominio/lancamento';
import { fazerCheckin, horaDoCheckin, jaFezCheckin } from './checkin';
import { calcular, type EntradaDoMotor } from './index';
import { ana, comCartao, entrada } from './teste/pessoas';

let seq = 0;
const gasto = (valor: number, data: string, extra: Partial<Lancamento> = {}): Lancamento => ({
  id: `c${++seq}`, valor, loja: 'Loja', categoriaId: 'compras', data, origem: 'manual', criadoEm: `${data}T12:00:00Z`, ...extra,
});
// 2026-12-18 é sexta-feira. A Fatura fecha dia 28.
const em = (hoje: string, extra: Partial<EntradaDoMotor> = {}) => entrada(ana, {
  hoje, cartoes: comCartao({ diaDeFechamento: 28, diaDeVencimento: 5 }), limitesDaFatura: [{ aPartirDe: '2026-09-01', valor: 272000 }], ...extra,
});
const checkin = (hoje: string, extra: Partial<EntradaDoMotor> = {}, fora: Partial<Parameters<typeof fazerCheckin>[1]> = {}) =>
  fazerCheckin(em(hoje, extra), { conferencias: [], ultimoBackup: hoje, ...fora });

describe('Janela do Check-in', () => {
  it('abre na sexta às 18h e vai até o fim do domingo', () => {
    expect(horaDoCheckin('2026-12-18', 17)).toBe(false);
    expect(horaDoCheckin('2026-12-18', 18)).toBe(true);
    expect(horaDoCheckin('2026-12-19', 9)).toBe(true);
    expect(horaDoCheckin('2026-12-20', 23)).toBe(true);
    expect(horaDoCheckin('2026-12-21', 9)).toBe(false);
  });
});

describe('Fechar o Check-in', () => {
  it('vale pelo fim de semana inteiro e o próximo volta a chamar', () => {
    expect(jaFezCheckin('2026-12-18', '2026-12-20')).toBe(true);
    expect(jaFezCheckin('2026-12-18', '2026-12-25')).toBe(false);
    expect(jaFezCheckin(undefined, '2026-12-19')).toBe(false);
  });
});

describe('Check-in de fim de semana', () => {
  it('pede a conferência com o banco uma vez por fim de semana', () => {
    expect(checkin('2026-12-19').faltaConferir).toBe(true);
    expect(checkin('2026-12-19', {}, { conferencias: [{ cartaoId: 'principal', data: '2026-12-13' }] }).faltaConferir).toBe(true);
    expect(checkin('2026-12-20', {}, { conferencias: [{ cartaoId: 'principal', data: '2026-12-18' }] }).faltaConferir).toBe(false);
  });

  it('sem cartão não há o que conferir', () => {
    expect(fazerCheckin(entrada(ana, { hoje: '2026-12-19' }), { conferencias: [], ultimoBackup: '2026-12-19' }).faltaConferir).toBe(false);
  });

  it('lista os gastos sem Categoria do último mês, de qualquer origem', () => {
    const lancamentos = [
      gasto(1200, '2026-12-09', { loja: 'Banca', categoriaId: 'outros', semCategoria: true }), gasto(900, '2026-12-09', { loja: 'Presente', categoriaId: 'outros' }),
      gasto(700, '2026-11-20', { loja: 'Antiga', categoriaId: 'outros', semCategoria: true }), gasto(700, '2026-10-20', { loja: 'Velha', categoriaId: 'outros', semCategoria: true }),
    ];
    expect(checkin('2026-12-19', { lancamentos }).semCategoria.map((l) => l.loja)).toEqual(['Banca', 'Antiga']);
  });

  it('mostra a próxima semana já com o que aconteceu nesta', () => {
    const lancamentos = [gasto(150000, '2026-12-16')];
    const { proxima } = checkin('2026-12-19', { lancamentos });
    expect(proxima).toEqual({ de: '2026-12-21', ate: '2026-12-28', valor: calcular(em('2026-12-21', { lancamentos })).semana.valor });
  });

  it('mostra a Fatura que fechou nos últimos 7 dias, com o Limite dela', () => {
    const lancamentos = [gasto(200000, '2026-12-10')];
    expect(checkin('2027-01-02', { lancamentos }).faturaFechada).toEqual({ fechamento: '2026-12-28', total: 200000, limite: 272000 });
    expect(checkin('2027-01-09', { lancamentos }).faturaFechada).toBeNull();
  });

  it('lembra do backup com mais de 30 dias ou nunca feito', () => {
    expect(checkin('2026-12-19', {}, { ultimoBackup: '2026-11-19' }).lembrarBackup).toBe(false);
    expect(checkin('2026-12-19', {}, { ultimoBackup: '2026-11-18' }).lembrarBackup).toBe(true);
    expect(checkin('2026-12-19', {}, { ultimoBackup: undefined }).lembrarBackup).toBe(true);
  });

  it('sem pendências, está tudo certo', () => {
    expect(checkin('2026-12-20', {}, { conferencias: [{ cartaoId: 'principal', data: '2026-12-20' }] }).tudoCerto).toBe(true);
    expect(checkin('2026-12-20').tudoCerto).toBe(false);
  });
});

import { describe, expect, it } from 'vitest';
import type { ComecoDoUso } from '../dominio/limiteDaFatura';
import { comecar } from './comeco';
import { calcular, informarFatura, type EntradaDoMotor } from './index';
import { sincronizarFixosDoOnboarding } from './fixos';
import { comCartao, entrada } from './teste/pessoas';
import { aceitarAjuste } from './conferencia';

// 22/12/2026, terça. A Fatura fecha dia 28 e a semana vai de 21 a 28/12.
const hoje = '2026-12-22';
const respostas = { renda: 400000, diaDoSalario: 5, contas: 60000, guardar: 68000 };
const { onboarding, limite } = comecar(respostas, hoje);
const cartoes = comCartao({ diaDeFechamento: 28, diaDeVencimento: 5 });
const base = (extra: Partial<EntradaDoMotor> = {}) => entrada(onboarding, {
  hoje, cartoes, fixos: sincronizarFixosDoOnboarding([], onboarding, '2026-12'), limitesDaFatura: [{ aPartirDe: hoje, valor: limite }], ...extra,
});
const comeco = (parcial: Partial<ComecoDoUso>): ComecoDoUso => ({ cartaoId: 'principal', em: hoje, faturaFechada: 0, aCair: 0, ...parcial });
const comFatura = (valor: number, extra: Partial<EntradaDoMotor> = {}) => { const e = base(extra); return { ...e, ajustesDaFatura: informarFatura(e, 'principal', valor, 'x') }; };

describe('Primeiro dia em três telas', () => {
  it('o Limite é a renda menos as contas e o que quero guardar', () => {
    expect(limite).toBe(272000);
    const { semana } = calcular(base());
    expect([semana.limite, semana.limiteConfirmado]).toEqual([272000, true]);
  });

  it('o que a Fatura já mostra entra na primeira conta', () => {
    expect(calcular(comFatura(250000)).semana.valor).toBe(22000);
    expect(calcular(base()).semana.valor).toBeGreaterThan(22000);
  });

  it('o que ainda vai cair fica reservado neste ciclo, e só nele', () => {
    const e = { ...comFatura(200000), comeco: comeco({ aCair: 30000 }) };
    expect(calcular(e).semana.compromissos).toBe(30000);
    expect(calcular(e).semana.valor).toBe(42000);
    expect(calcular({ ...e, hoje: '2026-12-30' }).semana.compromissos).toBe(0);
  });

  it('depois de conferir com o banco, a reserva não conta em dobro', () => {
    const e = { ...comFatura(200000), comeco: comeco({ aCair: 30000 }), hoje: '2026-12-26' };
    const conferido = { ...e, ajustesDaFatura: aceitarAjuste(e, 'principal', 230000, 'y') };
    expect(calcular(conferido).semana.compromissos).toBe(0);
  });

  it('Fatura fechada a pagar dentro do Limite não tira nada; acima, a diferença vira estouro', () => {
    expect(calcular({ ...base(), comeco: comeco({ faturaFechada: 250000 }) }).semana.limite).toBe(272000);
    const s = calcular({ ...base(), comeco: comeco({ faturaFechada: 300000 }) }).semana;
    expect(s.estouro).toMatchObject({ fechamento: '2026-11-28', valor: 28000, resposta: null });
    expect(s.limite).toBe(244000);
  });

  it('o Diagnóstico não diz que a pessoa guarda 100% da renda', () => {
    const { diagnostico } = calcular(base());
    expect(Math.round(diagnostico.taxaDePoupanca * 100)).toBe(17);
    expect(diagnostico.reservaRecomendada).toBeGreaterThan(0);
  });

  it('contas e guardar maiores que a renda deixam o Limite em zero', () => {
    expect(comecar({ ...respostas, contas: 390000 }, hoje).limite).toBe(0);
  });
});

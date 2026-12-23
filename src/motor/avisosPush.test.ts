import { describe, expect, it } from 'vitest';
import { AVISOS_PUSH_DESLIGADOS, avisosParaAgendar, lerPreferencias, manhasIgnoradas, type PreferenciasDeAvisosPush } from './avisosPush';

const TODOS: PreferenciasDeAvisosPush = { fimDeSemana: true, fatura: true, salario: true, manha: true };
const fatura = (ate: string, total = 118000, cartaoId = 'principal', nome = 'Principal') => ({
  cartaoId, nome, previsao: { ciclo: { de: '2026-11-29', ate, vencimento: '2027-01-05' }, diasAteFechamento: 3, total, porCategoria: [], itens: [] },
});
// 2026-12-14 é segunda-feira.
const agendar = (extra: Partial<Parameters<typeof avisosParaAgendar>[0]> = {}) => avisosParaAgendar({
  hoje: '2026-12-14', hora: '10:00', preferencias: TODOS, previsoes: [], conferidoEm: null, enviados: [], ...extra,
});
const so = (p: Partial<PreferenciasDeAvisosPush>) => ({ ...AVISOS_PUSH_DESLIGADOS, ...p });
const resumo = (lista: ReturnType<typeof agendar>) => lista.map((a) => `${a.tipo} ${a.data} ${a.hora}`);

describe('Cada aviso', () => {
  it('fim de semana: sexta às 19h, se ainda não conferiu naquela sexta', () => {
    const preferencias = so({ fimDeSemana: true });
    expect(resumo(agendar({ preferencias }))).toEqual(['fim-de-semana 2026-12-18 19:00']);
    expect(agendar({ preferencias, hoje: '2026-12-18', conferidoEm: '2026-12-18' })).toEqual([]);
    expect(agendar({ preferencias, hoje: '2026-12-18', hora: '19:30' })).toEqual([]);
  });

  it('Fatura: 3 dias antes de fechar, às 9h, uma por cartão', () => {
    const preferencias = so({ fatura: true });
    expect(agendar({ preferencias, previsoes: [fatura('2026-12-20')] })).toEqual([
      { id: 'fatura:principal:2026-12-20', tipo: 'fatura', data: '2026-12-17', hora: '09:00', total: 118000, cartao: null },
    ]);
    expect(agendar({ preferencias, previsoes: [fatura('2026-12-18', 1, 'a', 'Itaú'), fatura('2026-12-21', 1, 'b', 'Nubank')] }))
      .toEqual([expect.objectContaining({ data: '2026-12-15', cartao: 'Itaú' }), expect.objectContaining({ data: '2026-12-18', cartao: 'Nubank' })]);
  });

  it('salário: no dia, às 9h', () => {
    expect(resumo(agendar({ preferencias: so({ salario: true }), diaDoSalario: 20 }))).toEqual(['salario 2026-12-20 09:00']);
    expect(agendar({ preferencias: so({ salario: true }) })).toEqual([]);
  });

  it('manhã: só depois de um dia inteiro sem abrir, e no máximo duas', () => {
    expect(resumo(agendar({ preferencias: so({ manha: true }) }))).toEqual(['manha 2026-12-16 09:00', 'manha 2026-12-17 09:00']);
  });

  it('horário que já passou hoje não vira aviso atrasado', () => {
    expect(agendar({ preferencias: so({ fatura: true }), previsoes: [fatura('2026-12-17')] })).toEqual([]);
  });
});

describe('Limite dos avisos', () => {
  it('no máximo 1 por dia: Fatura vence, depois salário, fim de semana e manhã', () => {
    const lista = agendar({ previsoes: [fatura('2026-12-21')], diaDoSalario: 18 });
    expect(lista.filter((a) => a.data === '2026-12-18').map((a) => a.tipo)).toEqual(['fatura']);
  });

  it('no máximo 2 em qualquer intervalo de 7 dias', () => {
    const lista = agendar({ previsoes: [fatura('2026-12-18')], diaDoSalario: 17 });
    expect(resumo(lista)).toEqual(['fatura 2026-12-15 09:00', 'salario 2026-12-17 09:00']);
  });

  it('os já enviados contam no limite', () => {
    expect(resumo(agendar({ previsoes: [fatura('2026-12-20')], enviados: ['2026-12-12', '2026-12-13'] }))).toEqual([]);
    expect(resumo(agendar({ preferencias: so({ fimDeSemana: true }), enviados: ['2026-12-11', '2026-12-10'] }))).toEqual(['fim-de-semana 2026-12-18 19:00']);
  });

  it('nenhum aviso depois das 20h, em nenhuma combinação', () => {
    for (let dia = 1; dia <= 31; dia++) {
      for (const a of agendar({ hoje: `2026-12-${String(dia).padStart(2, '0')}`, hora: '00:00', previsoes: [fatura('2026-12-28')], diaDoSalario: 5 })) expect(a.hora <= '20:00').toBe(true);
    }
  });

  it('pausado por 7 dias, só agenda depois da pausa', () => {
    expect(agendar({ pausadoAte: '2026-12-21' })).toEqual([]);
    expect(resumo(agendar({ pausadoAte: '2026-12-18' }))).toEqual(['fim-de-semana 2026-12-18 19:00']);
    expect(resumo(agendar({ hoje: '2026-12-18', hora: '08:00', pausadoAte: '2026-12-18', preferencias: so({ fimDeSemana: true }) }))).toEqual(['fim-de-semana 2026-12-18 19:00']);
  });
});

describe('Preferências', () => {
  it('quem vem da versão anterior mantém só o aviso da Fatura', () => {
    expect(lerPreferencias({ teto: true, fatura: true, resumo: true })).toEqual(so({ fatura: true }));
    expect(lerPreferencias(undefined)).toEqual(AVISOS_PUSH_DESLIGADOS);
  });

  it('duas manhãs enviadas desde a última abertura contam como ignoradas', () => {
    const historico = new Map([['manha:2026-12-16', 100], ['manha:2026-12-17', 200], ['fatura:x', 150]]);
    expect(manhasIgnoradas(historico, 50, 300)).toBe(2);
    expect(manhasIgnoradas(historico, 150, 300)).toBe(1);
    expect(manhasIgnoradas(historico, 50, 150)).toBe(1);
  });
});

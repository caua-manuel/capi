import { describe, expect, it } from 'vitest';
import type { Fatura } from '../dominio/fatura';
import type { Fixo } from '../dominio/fixo';
import type { Lancamento } from '../dominio/lancamento';
import { somarDias } from './datas';
import { faturaNoCapi, informarFatura, type EntradaDoMotor } from './index';
import { gerarParcelas } from './parcelas';
import { informarLimite } from './semana';
import { ana, bruno, comCartao, entrada, rodar } from './teste/pessoas';

const CARTAO = comCartao({ diaDeFechamento: 28, diaDeVencimento: 5 });
const LIMITE = 272000;
const LIMITES = [{ aPartirDe: '2026-01-01', valor: LIMITE }];
let n = 0;
const gasto = (data: string, valor: number, extra: Partial<Lancamento> = {}): Lancamento => ({
  id: `g${n++}`, data, valor, loja: 'Loja', categoriaId: 'compras', origem: 'applepay', criadoEm: data, ...extra,
});
/** O ciclo que fecha em 28/12 vai de 29/11 a 28/12. */
const semanaEm = (hoje: string, lancamentos: Lancamento[] = [], extra: Partial<EntradaDoMotor> = {}) =>
  rodar({ ...ana, diaDoSalario: 5 }, { hoje, lancamentos, cartoes: CARTAO, limitesDaFatura: LIMITES, ...extra }).semana;
const todoDia = (de: string, ate: string, valor: number) => {
  const lista: Lancamento[] = [];
  for (let d = de; d <= ate; d = somarDias(d, 1)) lista.push(gasto(d, valor));
  return lista;
};

describe('Valor da semana', () => {
  it('é a parte do Limite que cabe aos dias da semana, de segunda a domingo', () => {
    const s = semanaEm('2026-12-09');
    expect(s.semana).toEqual({ de: '2026-12-07', ate: '2026-12-13', dias: 7 });
    expect(s.valor).toBe(Math.floor((LIMITE * 7) / 30));
    expect(s.resta).toBe(s.valor);
  });

  it('gasto à vista desce exatamente o que foi gasto', () => {
    const antes = semanaEm('2026-12-09').resta;
    expect(semanaEm('2026-12-09', [gasto('2026-12-09', 5000)]).resta).toBe(antes - 5000);
  });

  it('Pix também desce', () => {
    const antes = semanaEm('2026-12-09').resta;
    expect(semanaEm('2026-12-09', [gasto('2026-12-09', 5000, { origem: 'manual', categoriaId: 'pix-pessoas', loja: 'João' })]).resta).toBe(antes - 5000);
  });

  it('compra parcelada desce só a Parcela e compromete os dois ciclos seguintes', () => {
    let id = 0;
    const tenis = gerarParcelas(gasto('2026-12-09', 30000), 3, () => `p${id++}`);
    expect(semanaEm('2026-12-09', tenis).resta).toBe(semanaEm('2026-12-09').resta - 10000);
    expect(semanaEm('2027-01-13', tenis).compromissos).toBe(10000);
    expect(semanaEm('2027-02-10', tenis).compromissos).toBe(10000);
    expect(semanaEm('2027-03-10', tenis).compromissos).toBe(0);
  });

  it('não dispara na virada do mês nem na véspera do salário', () => {
    const gastos = todoDia('2026-11-29', '2027-01-10', 6000);
    for (const dia of ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03', '2027-01-04', '2027-01-05']) {
      const s = semanaEm(dia, gastos.filter((g) => g.data <= dia));
      expect(s.valor / s.semana.dias).toBeLessThanOrEqual(LIMITE / s.diasDoCiclo);
    }
    expect(semanaEm('2027-01-01').valor).toBe(semanaEm('2026-12-31').valor);
  });

  it('gastar pouco no começo não aumenta as semanas seguintes: vira Folga', () => {
    const s = semanaEm('2026-12-16', todoDia('2026-11-29', '2026-12-13', 1000));
    expect(s.valor).toBe(Math.floor((LIMITE * 7) / 30));
    expect(s.folga).toBeGreaterThan(0);
  });

  it('gastar demais em uma semana ajusta a seguinte', () => {
    const cheia = semanaEm('2026-12-16').valor;
    const s = semanaEm('2026-12-16', [gasto('2026-12-10', 200000)]);
    expect(s.valor).toBeLessThan(cheia);
    expect(s.folga).toBe(0);
  });

  it('quem passa do Valor da semana vê o Resta negativo', () => {
    const s = semanaEm('2026-12-09');
    expect(semanaEm('2026-12-09', [gasto('2026-12-08', s.valor + 3000)]).resta).toBe(-3000);
  });

  it('semana com menos de 3 dias se junta à vizinha e termina no fechamento', () => {
    expect(semanaEm('2026-12-28').semana).toEqual({ de: '2026-12-21', ate: '2026-12-28', dias: 8 });
    expect(semanaEm('2026-11-29').semana).toEqual({ de: '2026-11-29', ate: '2026-12-06', dias: 8 });
  });

  it('seguir todas as semanas nunca passa do Limite', () => {
    const gastos: Lancamento[] = [];
    for (let d = '2026-11-29'; d <= '2026-12-28';) {
      const s = semanaEm(d, gastos);
      gastos.push(gasto(d, s.valor));
      d = somarDias(s.semana.ate, 1);
    }
    expect(gastos.reduce((t, g) => t + g.valor, 0)).toBeLessThanOrEqual(LIMITE);
  });
});

describe('Compromissos do ciclo', () => {
  const fixoNoCartao = (valor: number): Fixo => ({
    id: 'f', versoes: [{ aPartirDe: '2026-01', nome: 'Curso', valor, dia: 10, categoriaId: 'educacao', forma: 'cartao' }],
  });

  it('saem do Limite antes de dividir pelas semanas', () => {
    const s = semanaEm('2026-12-09', [], { fixos: [fixoNoCartao(120000)] });
    expect(s.compromissos).toBe(120000);
    expect(s.valor).toBe(Math.floor((152000 * 7) / 30));
  });

  it('com compromissos, gastar pouco no começo também não infla a semana', () => {
    const s = semanaEm('2026-12-16', [gasto('2026-12-01', 10000), gasto('2026-12-08', 10000)], { fixos: [fixoNoCartao(120000)] });
    expect(s.valor).toBe(Math.floor((152000 * 7) / 30));
  });

  it('maiores que o Limite mostram zero com o motivo', () => {
    const s = semanaEm('2026-12-09', [], { fixos: [fixoNoCartao(300000)] });
    expect(s.valor).toBe(0);
    expect(s.motivo).toBe('compromissos-passam-do-limite');
  });

  it('Fixo no cartão que entrou como gasto não conta duas vezes', () => {
    const s = semanaEm('2026-12-11', [gasto('2026-12-10', 120000, { loja: 'CURSO LTDA' })], { fixos: [fixoNoCartao(120000)] });
    expect(s.gasto).toBe(0);
    expect(s.compromissos).toBe(120000);
  });

  it('Fixo fora do cartão lançado à mão não desce da semana: já saiu do Limite', () => {
    const fixos: Fixo[] = [{ id: 'a', versoes: [{ aPartirDe: '2026-01', nome: 'Aluguel', valor: 90000, dia: 10, categoriaId: 'casa-contas', forma: 'fora' }] }];
    const pagar = (loja: string, data: string) => semanaEm('2026-12-11', [gasto(data, 90000, { loja, origem: 'manual' })], { fixos }).gasto;
    expect(pagar('aluguel dezembro', '2026-12-09')).toBe(0);
    expect(pagar('Loja de móveis', '2026-12-09')).toBe(90000);
    expect(semanaEm('2026-12-11', [gasto('2026-12-09', 90000, { loja: 'aluguel' }), gasto('2026-12-10', 90000, { loja: 'aluguel' })], { fixos }).gasto).toBe(90000);
  });

  it('sem cartão, o Fixo lançado à mão também não conta duas vezes', () => {
    const fixos: Fixo[] = [{ id: 'a', versoes: [{ aPartirDe: '2026-01', nome: 'Aluguel', valor: 90000, dia: 10, categoriaId: 'casa-contas', forma: 'fora' }] }];
    expect(rodar(ana, { hoje: '2026-12-11', fixos, lancamentos: [gasto('2026-12-09', 90000, { loja: 'Aluguel' })] }).semana.gasto).toBe(0);
  });

  it('Recorrente já cobrado continua como compromisso e não desce da semana', () => {
    const fatura = (fechamento: string, data: string): Fatura => ({
      id: `principal-${fechamento}`, cartaoId: 'principal', fechamento, vencimento: somarDias(fechamento, 7),
      linhas: [{ id: `l${data}`, data, loja: 'Netflix', valor: 4000, tipo: 'compra', categoriaId: 'assinaturas' }],
    });
    const faturas = [fatura('2026-10-28', '2026-10-09'), fatura('2026-11-28', '2026-11-09')];
    expect(semanaEm('2026-12-08', [], { faturas }).compromissos).toBe(4000);
    const cobrado = semanaEm('2026-12-09', [gasto('2026-12-09', 4000, { loja: 'Netflix' })], { faturas });
    expect(cobrado.compromissos).toBe(4000);
    expect(cobrado.gasto).toBe(0);
  });
});

describe('Limite da Fatura', () => {
  it('sugerido desconta Fixos fora do cartão, Dívidas e o que quero guardar', () => {
    const r = rodar({ ...bruno, diaDoSalario: 5 }, { hoje: '2026-12-09', cartoes: CARTAO });
    expect(r.semana.limite).toBe(r.diagnostico.renda - r.mesDoPlano.totalDosFixos - r.diagnostico.parcelas - r.plano.guardarPorMes);
    expect(r.semana.limiteConfirmado).toBe(false);
  });

  it('mudar o Limite vale do ciclo atual em diante, sem mexer nos ciclos já fechados', () => {
    const limites = informarLimite(LIMITES, 300000, '2027-01-13');
    expect(semanaEm('2027-01-13', [], { limitesDaFatura: limites }).limite).toBe(300000);
    expect(semanaEm('2026-12-20', [], { limitesDaFatura: limites }).limite).toBe(LIMITE);
  });

  it('mudar duas vezes no mesmo dia guarda só a última', () => {
    expect(informarLimite(informarLimite([], 1000, '2027-01-13'), 2000, '2027-01-13')).toEqual([{ aPartirDe: '2027-01-13', valor: 2000 }]);
  });

  it('confirmado vale no lugar do sugerido', () => {
    const s = semanaEm('2026-12-09');
    expect(s.limite).toBe(LIMITE);
    expect(s.limiteConfirmado).toBe(true);
  });
});

describe('Valor da Fatura informado', () => {
  it('conta o que já foi gasto antes de usar o Capi, sem descer desta semana', () => {
    const s = semanaEm('2026-12-16', [], { ajustesDaFatura: [{ id: 'a', cartaoId: 'principal', data: '2026-12-16', valor: 200000, inicial: true }] });
    expect(s.gasto).toBe(0);
    expect(s.valor).toBe(Math.floor((72000 * 7) / 15));
  });

  it('só vale no ciclo em que foi informado', () => {
    const s = semanaEm('2027-01-13', [], { ajustesDaFatura: [{ id: 'a', cartaoId: 'principal', data: '2026-12-16', valor: 200000, inicial: true }] });
    expect(s.folga).toBeGreaterThan(0);
    expect(s.valor).toBe(Math.floor((LIMITE * 7) / 31));
  });
});

describe('Sem cartão', () => {
  it('o ciclo vai de um salário ao outro', () => {
    const r = rodar({ ...ana, diaDoSalario: 5 }, { hoje: '2027-01-04' }).semana;
    expect(r.ciclo).toEqual({ de: '2026-12-05', ate: '2027-01-04', doCartao: false });
  });

  it('sem cartão e sem dia do salário, vale o mês', () => {
    expect(rodar(ana, { hoje: '2026-12-09' }).semana.ciclo).toEqual({ de: '2026-12-01', ate: '2026-12-31', doCartao: false });
  });
});

describe('Vários cartões', () => {
  it('o outro cartão desconta pela data da compra, no ciclo do padrão', () => {
    const cartoes = { cartoes: [...CARTAO.cartoes, { id: 'b', nome: 'B', banco: 'outro' as const, diaDeFechamento: 10, diaDeVencimento: 17 }], padrao: 'principal' };
    const s = semanaEm('2026-12-16', [gasto('2026-12-15', 7000, { cartaoId: 'b' })], { cartoes });
    expect(s.ciclo.ate).toBe('2026-12-28');
    expect(s.gasto).toBe(7000);
  });
});

describe('Total da Fatura no Capi, para comparar com o banco', () => {
  const total = (hoje: string, extra: Partial<EntradaDoMotor>) => faturaNoCapi(entrada(ana, { hoje, cartoes: CARTAO, ...extra }), 'principal');

  it('soma os gastos do cartão até hoje e deixa o Pix de fora', () => {
    expect(total('2026-12-16', { lancamentos: [
      gasto('2026-12-10', 5000), gasto('2026-12-11', 9000, { origem: 'manual', categoriaId: 'pix-pessoas' }), gasto('2026-11-20', 7000),
    ] })).toBe(5000);
  });

  it('já conta a Parcela do ciclo, mesmo antes do dia dela', () => {
    let id = 0;
    const tenis = gerarParcelas(gasto('2026-11-20', 30000), 3, () => `t${id++}`);
    expect(total('2026-12-02', { lancamentos: tenis })).toBe(10000);
  });

  it('conta o Fixo no cartão só depois do dia dele', () => {
    const fixos: Fixo[] = [{ id: 'f', versoes: [{ aPartirDe: '2026-01', nome: 'Curso', valor: 8000, dia: 10, categoriaId: 'educacao', forma: 'cartao' }] }];
    expect(total('2026-12-09', { fixos })).toBe(0);
    expect(total('2026-12-10', { fixos })).toBe(8000);
  });

  it('com o valor informado, fica igual ao do banco', () => {
    const lancamentos = [gasto('2026-12-10', 5000)];
    const falta = 90000 - total('2026-12-16', { lancamentos });
    expect(total('2026-12-16', { lancamentos, ajustesDaFatura: [{ id: 'a', cartaoId: 'principal', data: '2026-12-16', valor: falta, inicial: true }] })).toBe(90000);
  });
});

describe('Aviso de ritmo da semana', () => {
  it('aparece quando a semana vai mais rápido que os dias, com o mesmo número do Início', () => {
    const r = rodar(ana, { hoje: '2026-12-08', cartoes: CARTAO, limitesDaFatura: LIMITES, lancamentos: [gasto('2026-12-08', 40000)] });
    expect(r.avisos).toContainEqual(expect.objectContaining({ tipo: 'ritmo-da-semana', resta: r.semana.resta, porDia: r.semana.porDia }));
  });

  it('não aparece dentro do ritmo', () => {
    const r = rodar(ana, { hoje: '2026-12-08', cartoes: CARTAO, limitesDaFatura: LIMITES, lancamentos: [gasto('2026-12-08', 1000)] });
    expect(r.avisos.map((a) => a.tipo)).not.toContain('ritmo-da-semana');
  });
});

describe('Informar o valor da Fatura aberta', () => {
  const lancamentos = [gasto('2026-12-10', 5000)];
  const base = entrada(ana, { hoje: '2026-12-16', cartoes: CARTAO, lancamentos });

  it('guarda só a diferença entre o banco e o Capi', () => {
    expect(informarFatura(base, 'principal', 90000, 'x')).toEqual([{ id: 'x', cartaoId: 'principal', data: '2026-12-16', valor: 85000, inicial: true }]);
  });

  it('informar de novo no mesmo ciclo troca o valor anterior', () => {
    const uma = informarFatura(base, 'principal', 90000, 'x');
    const duas = informarFatura({ ...base, ajustesDaFatura: uma }, 'principal', 70000, 'y');
    expect(duas).toEqual([{ id: 'y', cartaoId: 'principal', data: '2026-12-16', valor: 65000, inicial: true }]);
  });

  it('mantém os Ajustes de outros ciclos e cartões', () => {
    const outros = [
      { id: 'a', cartaoId: 'principal', data: '2026-11-10', valor: 1000, inicial: true },
      { id: 'b', cartaoId: 'b', data: '2026-12-15', valor: 2000, inicial: true },
    ];
    expect(informarFatura({ ...base, ajustesDaFatura: outros }, 'principal', 90000, 'x').map((a) => a.id)).toEqual(['a', 'b', 'x']);
  });
});

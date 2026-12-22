import { describe, expect, it } from 'vitest';
import { perguntarDoBanco, registrarAbertura, resumirUso, USO_VAZIO, type Uso } from './uso';

const as = (dia: number, hora: number, minuto = 0) => new Date(2026, 11, dia, hora, minuto).getTime();
const MIN = 60_000;
const abrir = (uso: Uso, em: number, extra: { toque?: number; notificacao?: number; jaUsava?: boolean } = {}) =>
  registrarAbertura(uso, { em, ultimoToque: extra.toque, ultimaNotificacao: extra.notificacao, jaUsava: extra.jaUsava ?? false });
// Quinta, 17/12/2026.
const resumo = (uso: Uso, primeiroGasto?: number) => resumirUso(uso, as(17, 20), primeiroGasto);

describe('Meu uso: aberturas', () => {
  it('abrir pelo ícone sem notificação na última hora conta como "por conta própria"', () => {
    expect(resumo(abrir(USO_VAZIO, as(17, 9)))).toMatchObject({ diasDeUso: 1, diasPorContaPropria: 1, peloIcone: 1, pelaNotificacao: 0 });
  });

  it('tocar na notificação não conta como por conta própria', () => {
    expect(resumo(abrir(USO_VAZIO, as(17, 9), { toque: as(17, 9) - 2000 }))).toMatchObject({ diasDeUso: 1, diasPorContaPropria: 0, pelaNotificacao: 1 });
  });

  it('abrir pelo ícone logo depois de uma notificação também não conta', () => {
    expect(resumo(abrir(USO_VAZIO, as(17, 9), { notificacao: as(17, 8, 30) }))).toMatchObject({ diasPorContaPropria: 0, peloIcone: 1 });
    expect(resumo(abrir(USO_VAZIO, as(17, 9), { notificacao: as(17, 7, 59) }))).toMatchObject({ diasPorContaPropria: 1 });
  });

  it('voltar ao Capi em menos de 5 minutos é a mesma abertura', () => {
    const uma = abrir(USO_VAZIO, as(17, 9));
    expect(abrir(uma, as(17, 9) + 4 * MIN).aberturas).toHaveLength(1);
    expect(abrir(uma, as(17, 9) + 6 * MIN).aberturas).toHaveLength(2);
  });

  it('conta dias, não aberturas, e só os últimos 7', () => {
    let uso = USO_VAZIO;
    for (const [d, h] of [[9, 9], [10, 9], [11, 9], [11, 18], [15, 9], [17, 9]] as const) uso = abrir(uso, as(d, h));
    expect(resumo(uso)).toMatchObject({ diasDeUso: 3, diasPorContaPropria: 3, peloIcone: 4 });
  });

  it('esquece aberturas com mais de 90 dias', () => {
    const antiga = abrir(USO_VAZIO, new Date(2026, 5, 1).getTime());
    expect(abrir(antiga, as(17, 9)).aberturas).toHaveLength(1);
  });
});

describe('Meu uso: primeiro lançamento', () => {
  it('mede da primeira abertura ao primeiro gasto', () => {
    expect(resumo(abrir(USO_VAZIO, as(17, 9)), as(17, 9, 3)).minutosAteOPrimeiroGasto).toBe(3);
  });

  it('quem já usava o Capi antes da medida não tem esse tempo', () => {
    expect(resumo(abrir(USO_VAZIO, as(17, 9), { jaUsava: true }), as(10, 9)).minutosAteOPrimeiroGasto).toBeNull();
  });
});

describe('Pergunta do domingo', () => {
  it('aparece só no domingo e uma vez por semana', () => {
    expect(perguntarDoBanco(USO_VAZIO, '2026-12-19')).toBe(false);
    expect(perguntarDoBanco(USO_VAZIO, '2026-12-20')).toBe(true);
    const respondida: Uso = { ...USO_VAZIO, respostas: [{ data: '2026-12-20', resposta: 'sim' }] };
    expect(perguntarDoBanco(respondida, '2026-12-20')).toBe(false);
    expect(perguntarDoBanco(respondida, '2026-12-27')).toBe(true);
  });
});

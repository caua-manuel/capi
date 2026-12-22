import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { calcular } from './motor';
import { ana, comCartao } from './motor/teste/pessoas';
import { sincronizarFixosDoOnboarding } from './motor/fixos';
import { gravarAjuste } from './repositorio/ajustes';
import { abrirBanco, fecharBanco } from './repositorio/banco';
import { salvarCartoes } from './repositorio/cartoes';
import { lerEntradaDoMotor } from './repositorio/entradaDoMotor';
import { salvarFixos } from './repositorio/fixos';
import { salvarLancamento } from './repositorio/lancamentos';
import { gravarOnboarding } from './repositorio/onboarding';
import { gravarRegra } from './repositorio/regras';
import { listarLancamentos } from './repositorio/lancamentos';
import { listarPendentesDoAtalho, resolverRecebidosPorPush } from './repositorio/pendentes';
import { salvarPagamentosQueChegaram } from './leitor/pagamentos';
import { gravarPendentesDoAtalho } from './repositorio/pendentes';
import { textoDoRecibo, textoDoTeste } from './recibo';

const hoje = '2026-12-17';
beforeEach(async () => {
  const db = await abrirBanco();
  for (const nome of ['ajustes', 'lancamentos', 'fixos', 'faturas', 'metas', 'categorias', 'regras', 'pendentes', 'pendentesResolvidos'] as const) await db.clear(nome);
});
afterEach(fecharBanco);

async function preparar() {
  await gravarOnboarding({ ...ana, diaDoSalario: 5 });
  await salvarFixos(sincronizarFixosDoOnboarding([], ana, '2026-12'));
  await salvarCartoes(comCartao({ diaDeFechamento: 28, diaDeVencimento: 5 }));
  await gravarAjuste('limites-da-fatura', [{ aPartirDe: '2026-09-01', valor: 272000 }]);
  await salvarLancamento({ id: 'a', valor: 26200, loja: 'Mercado', categoriaId: 'mercado', data: '2026-12-15', origem: 'manual', criadoEm: '2026-12-15' });
}

it('o teste mostra o Resta calculado com os dados do aparelho', async () => {
  await preparar();
  const { resta } = calcular((await lerEntradaDoMotor(hoje))!).semana;
  expect(resta).toBe(Math.floor((272000 * 7) / 30) - 26200);
  expect((await textoDoTeste(hoje))?.replace(/\u00a0/g, ' ')).toBe('Funcionou! Restam R$ 373 até domingo.');
});

it('a semana que passou aparece em tom neutro', async () => {
  await preparar();
  await salvarLancamento({ id: 'b', valor: 40266, loja: 'Loja', categoriaId: 'compras', data: hoje, origem: 'manual', criadoEm: hoje });
  expect((await textoDoTeste(hoje))?.replace(/\u00a0/g, ' ')).toBe('Funcionou! Passou R$ 30 nesta semana.');
});

it('o modo discreto não mostra o valor', async () => {
  await preparar();
  await gravarAjuste('modo-discreto', true);
  expect(await textoDoTeste(hoje)).toBe('Funcionou! Toque para ver sua semana.');
});

it('sem Onboarding não há o que calcular', async () => {
  expect(await lerEntradaDoMotor(hoje)).toBeNull();
  expect(await textoDoTeste(hoje)).toBeNull();
});

const push = (extra: object = {}) => ({ id: 'p1', pagamento: { valor: '12,00', loja: 'Padaria Real', em: new Date(2026, 11, 17, 12, 41).getTime(), ...extra } });
const recibo = async (dados: object = push()) => (await textoDoRecibo(dados, hoje))?.replace(/\u00a0/g, ' ');

describe('Recibo depois de pagar', () => {
  beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 17, 12, 41) }); });
  afterEach(() => { vi.useRealTimers(); });

  it('grava o gasto e mostra o que resta', async () => {
    await preparar();
    await gravarRegra('padaria real', 'comida-fora');
    expect(await recibo()).toBe('Padaria Real, R$ 12. Restam R$ 361 até domingo.');
    expect(await listarLancamentos()).toContainEqual(expect.objectContaining({ valor: 1200, categoriaId: 'comida-fora', data: hoje, origem: 'applepay', cartaoId: 'principal' }));
    expect(await listarPendentesDoAtalho()).toEqual([]);
  });

  it('centavos aparecem quando existem', async () => {
    await preparar();
    expect(await recibo(push({ valor: '18,90', loja: 'UBER *TRIP' }))).toMatch(/^UBER \*TRIP, R\$ 18,90\. Restam/);
  });

  it('a mesma compra pela notificação e pela abertura do Capi entra uma vez só', async () => {
    await preparar();
    const pendente = { id: 'p1', valor: 1200, loja: 'Padaria Real' };
    await Promise.all([recibo(), gravarPendentesDoAtalho([pendente]).then(() => salvarPagamentosQueChegaram(hoje)), recibo()]);
    await gravarPendentesDoAtalho([pendente]);
    await salvarPagamentosQueChegaram(hoje);
    expect((await listarLancamentos()).filter((l) => l.loja === 'Padaria Real')).toHaveLength(1);
  });

  it('passar da semana tem tom neutro', async () => {
    await preparar();
    expect(await recibo(push({ valor: '402,66' }))).toBe('Padaria Real, R$ 402,66. Passou R$ 30 nesta semana.');
  });

  it('o modo discreto esconde todos os valores', async () => {
    await preparar();
    await gravarAjuste('modo-discreto', true);
    expect(await recibo()).toBe('Padaria Real. Toque para ver sua semana.');
  });

  it('com "Salvar pagamentos sozinho" desligado, o pagamento espera na fila', async () => {
    await preparar();
    await gravarAjuste('salvar-lojas-conhecidas', false);
    expect(await recibo()).toBeUndefined();
    expect(await listarPendentesDoAtalho()).toHaveLength(1);
  });

  it('sem Onboarding, o gasto entra e o texto pronto continua valendo', async () => {
    expect(await recibo()).toBeUndefined();
    expect(await listarLancamentos()).toHaveLength(1);
  });

  it('um aviso comum não vira recibo', async () => {
    expect(await recibo({ id: 'aviso-1', texto: 'Fatura fecha em 3 dias' })).toBeUndefined();
    expect(await recibo({ id: 'x', pagamento: { valor: 'abc', loja: '' } })).toBeUndefined();
    expect(await listarLancamentos()).toEqual([]);
  });

  it('pagamento gravado pelo recibo não conta como perdido quando expira na ponte', async () => {
    await preparar();
    await recibo();
    expect(await resolverRecebidosPorPush([])).toBe(0);
    vi.setSystemTime(new Date(2026, 11, 19, 13, 0));
    expect(await resolverRecebidosPorPush([])).toBe(1);
    expect(await resolverRecebidosPorPush([])).toBe(0);
  });

  it('pagamento que a ponte entregou depois do recibo sai da conta', async () => {
    await preparar();
    await recibo();
    await resolverRecebidosPorPush(['p1']);
    vi.setSystemTime(new Date(2026, 11, 19, 13, 0));
    expect(await resolverRecebidosPorPush([])).toBe(0);
  });
});

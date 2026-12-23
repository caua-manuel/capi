import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { PendenteDoAtalho } from '../dominio/pendente';
import { fecharBanco } from './banco';
import { listarLancamentos } from './lancamentos';
import { gravarPendentesDoAtalho, salvarPendentesSozinho } from './pendentes';

const meioDia = new Date(2026, 11, 23, 12).getTime();
let n = 0;
const pago = (loja: string, valor: number, minuto: number, fonte?: 'aviso'): PendenteDoAtalho => ({
  id: `d${n++}`, loja, valor, em: meioDia + minuto * 60_000, ...(fonte ? { fonte } : {}),
});

async function chegar(...pendentes: PendenteDoAtalho[]) {
  const repetidos: string[] = [];
  for (const p of pendentes) {
    await gravarPendentesDoAtalho([p]);
    await salvarPendentesSozinho('2026-12-23', undefined, undefined, (l) => repetidos.push(l.loja));
  }
  return { gastos: (await listarLancamentos()).map((l) => `${l.loja} ${l.valor}`).sort(), repetidos };
}

// Cada teste começa com um banco falso novo.
beforeEach(() => { vi.stubGlobal('indexedDB', new IDBFactory()); });
afterEach(async () => { await fecharBanco(); vi.unstubAllGlobals(); });

it('a mesma aproximação pela Transação e depois pelo aviso do banco vira um gasto só', async () => {
  expect(await chegar(pago('Padaria Real', 1200, 0), pago('PADARIA REAL LTDA', 1200, 1, 'aviso')))
    .toEqual({ gastos: ['Padaria Real 1200'], repetidos: ['Padaria Real'] });
});

it('também quando o aviso do banco chega antes', async () => {
  expect((await chegar(pago('PADARIA REAL LTDA', 1200, 0, 'aviso'), pago('Padaria Real', 1200, 1))).gastos).toHaveLength(1);
});

it('duas compras reais iguais, com as duas automações, continuam duas', async () => {
  const { gastos } = await chegar(pago('Bar', 1000, 0), pago('Bar', 1000, 0, 'aviso'), pago('Bar', 1000, 3), pago('Bar', 1000, 3, 'aviso'));
  expect(gastos).toEqual(['Bar 1000', 'Bar 1000']);
});

it('duas compras iguais pela mesma automação continuam duas', async () => {
  expect((await chegar(pago('Bar', 1000, 0, 'aviso'), pago('Bar', 1000, 1, 'aviso'))).gastos).toHaveLength(2);
});

it('valores diferentes ou mais de 10 minutos de distância são compras diferentes', async () => {
  expect((await chegar(pago('Bar', 1000, 0), pago('Bar', 1100, 0, 'aviso'), pago('Bar', 1000, 11, 'aviso'))).gastos).toHaveLength(3);
});

it('compra online, só com o aviso do banco, entra sozinha', async () => {
  expect((await chegar(pago('IFOOD *TESTE', 4290, 0, 'aviso'))).gastos).toEqual(['IFOOD *TESTE 4290']);
});

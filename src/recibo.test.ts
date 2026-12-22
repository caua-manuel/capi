import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it } from 'vitest';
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
import { textoDoTeste } from './recibo';

const hoje = '2026-12-17';
beforeEach(async () => {
  const db = await abrirBanco();
  for (const nome of ['ajustes', 'lancamentos', 'fixos', 'faturas', 'metas', 'categorias'] as const) await db.clear(nome);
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

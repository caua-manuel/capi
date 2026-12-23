import { afterEach, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { rotaAtual, ROTAS } from './rotas';

afterEach(() => vi.unstubAllGlobals());

const em = (pathname: string) => {
  vi.stubGlobal('window', { location: { pathname } });
  return rotaAtual();
};

it('a raiz e o index.html abrem o Início', () => {
  expect(em('/')).toBe('inicio');
  expect(em('/index.html')).toBe('inicio');
});

it('uma rota conhecida abre a sua tela, com ou sem barra no fim', () => {
  expect(em('/fatura')).toBe('fatura');
  expect(em('/ajustes/')).toBe('ajustes');
});

it('um endereço que não existe abre "Não achei essa página"', () => {
  expect(em('/faturas')).toBe('nao-encontrada');
  expect(em('/ajustes/qualquer')).toBe('nao-encontrada');
});

it('o endereço de uma tela que saiu abre o Início', () => {
  for (const antiga of ['lembretes', 'dia-do-pagamento', 'fechamento', 'ese', 'analise', 'calendario']) expect(em(`/${antiga}`)).toBe('inicio');
});

it('todas as telas mantidas têm porta em Mais ou em uma tela que está em Mais', () => {
  const porOutraTela = ['lancar', 'conferir', 'gastos', 'checkin', 'importar-fatura', 'lancamentos-da-fatura', 'assinaturas', 'ajustes', 'fatura'];
  const emMais = readFileSync('src/telas/Ajustes.tsx', 'utf8');
  for (const rota of ROTAS) if (!porOutraTela.includes(rota)) expect(emMais, rota).toContain(`'${rota}'`);
});

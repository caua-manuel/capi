import { afterEach, expect, it, vi } from 'vitest';
import { rotaAtual } from './rotas';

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

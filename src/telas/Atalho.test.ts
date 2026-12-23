import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { Atalho } from './Atalho';
import { VARIAVEIS_DA_TRANSACAO } from './guiaDoAtalho';

beforeAll(() => {
  const navegador = { userAgent: 'teste', maxTouchPoints: 0 };
  vi.stubGlobal('navigator', navegador);
  vi.stubGlobal('window', { navigator: navegador, matchMedia: () => ({ matches: false }) });
});
afterAll(() => vi.unstubAllGlobals());

const html = () => renderToStaticMarkup(createElement(Atalho));

it('o guia do Atalho pede a variável Valor e avisa que ela pode se chamar Quantia', () => {
  expect(VARIAVEIS_DA_TRANSACAO.valor).toBe('Valor');
  expect(html()).toContain('<code>valor</code> recebe a variável <strong>Valor</strong>');
  expect(html()).toContain('Se não achar Valor, use Quantia');
});

it('o guia do Atalho liga loja a Comerciante e cartao a Cartão ou Tíquete', () => {
  expect(html()).toContain('<code>loja</code> recebe a variável <strong>Comerciante</strong>');
  expect(html()).toContain('<strong>Cartão ou Tíquete</strong>');
});

it('o guia do Atalho não mostra quadro vazio no lugar do print', () => {
  expect(html()).not.toContain('Espaço para o print');
  expect(html()).toContain('guia/atalho-passo-1.jpg');
  expect(html()).toContain('guia/atalho-passo-2.jpg');
});

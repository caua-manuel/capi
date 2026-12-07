import { expect, it } from 'vitest';
import { dicaParaSalvar } from './dicaDoNovoGasto';

it('sem texto, o Novo gasto não dá dica', () => {
  expect(dicaParaSalvar({ texto: '', valor: null, temCategoria: false })).toBeNull();
});

it('com valor e sem Categoria, a dica pede para escolher uma categoria', () => {
  expect(dicaParaSalvar({ texto: 'banca 12', valor: 1200, temCategoria: false })).toBe('Escolha uma categoria');
});

it('com texto e sem valor, a dica pede o valor', () => {
  expect(dicaParaSalvar({ texto: 'banca', valor: null, temCategoria: true })).toBe('Escreva o valor, por exemplo banca 12');
  expect(dicaParaSalvar({ texto: 'banca 0', valor: 0, temCategoria: true })).toBe('Escreva o valor, por exemplo banca 12');
});

it('com valor e Categoria, não há dica', () => {
  expect(dicaParaSalvar({ texto: 'banca 12', valor: 1200, temCategoria: true })).toBeNull();
});

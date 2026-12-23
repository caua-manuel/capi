import { expect, it } from 'vitest';
import { dicaParaSalvar } from './dicaDoNovoGasto';

it('sem texto, o Novo gasto não dá dica', () => {
  expect(dicaParaSalvar({ texto: '', valor: null })).toBeNull();
});

it('com valor e sem Categoria, já dá para salvar', () => {
  expect(dicaParaSalvar({ texto: 'banca 12', valor: 1200 })).toBeNull();
});

it('com texto e sem valor, a dica pede o valor', () => {
  expect(dicaParaSalvar({ texto: 'banca', valor: null })).toBe('Escreva o valor, por exemplo banca 12');
  expect(dicaParaSalvar({ texto: 'banca 0', valor: 0 })).toBe('Escreva o valor, por exemplo banca 12');
});

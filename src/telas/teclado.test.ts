import { expect, it } from 'vitest';
import { digitar } from './teclado';

const teclar = (teclas: string) => [...teclas].reduce((texto, t) => digitar(texto, t === '<' ? 'apagar' : t), '');

it('escreve reais e centavos como a pessoa digita', () => {
  expect(teclar('42')).toBe('42');
  expect(teclar('18,90')).toBe('18,90');
  expect(teclar(',5')).toBe('0,5');
});

it('ignora zero à esquerda, segunda vírgula e terceiro centavo', () => {
  expect(teclar('007')).toBe('7');
  expect(teclar('1,2,345')).toBe('1,23');
});

it('apaga um por vez e não passa de R$ 999.999', () => {
  expect(teclar('42<')).toBe('4');
  expect(teclar('4<<')).toBe('');
  expect(teclar('1234567')).toBe('123456');
});

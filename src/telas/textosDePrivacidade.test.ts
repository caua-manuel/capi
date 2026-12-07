import { expect, it } from 'vitest';
import { PRIVACIDADE } from './textosDePrivacidade';

const todos = Object.values(PRIVACIDADE).join(' ');

it('nenhum texto de privacidade promete que não existe servidor (ADR 0002)', () => {
  expect(todos).not.toMatch(/sem servidor/i);
});

it('os textos de privacidade dizem que o Plano fica no celular e que a ponte só repassa a notificação', () => {
  expect(PRIVACIDADE.tituloEmAjustes).toMatch(/Plano.*só neste celular/);
  expect(PRIVACIDADE.ponte).toMatch(/só repassa/);
  expect(PRIVACIDADE.ponte).toMatch(/apaga/);
});

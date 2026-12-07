import { describe, expect, it } from 'vitest';
import type { Cartao } from '../dominio/cartao';
import { bancoPeloNome, casarCartao } from './cartao';

// Nomes fictícios de cartões, como aparecem na Carteira.
const cartao = (id: string, nome: string, banco: Cartao['banco']): Cartao => ({ id, nome, banco, diaDeFechamento: 5, diaDeVencimento: 15 });
const nubank = cartao('nu', 'Nubank', 'nubank');
const itau = cartao('itau', 'Itaú Click', 'itau');
const itauDaAna = cartao('itau-ana', 'Itaú da Ana 4321', 'itau');

describe('Cartão vindo do Atalho do Apple Pay', () => {
  it('casa pelo mesmo nome, sem ligar para acento e maiúsculas', () => {
    expect(casarCartao('ITAU CLICK', [nubank, itau])).toBe('itau');
  });

  it('casa quando um nome está dentro do outro', () => {
    expect(casarCartao('Nubank Ultravioleta', [nubank, itau])).toBe('nu');
  });

  it('casa pelos 4 dígitos finais', () => {
    expect(casarCartao('Visa •••• 4321', [itau, itauDaAna])).toBe('itau-ana');
  });

  it('casa pelo banco quando só um cartão é desse banco', () => {
    expect(casarCartao('Personnalité Itaú Visa Infinite', [nubank, itau])).toBe('itau');
    expect(casarCartao('Nu Mastercard', [nubank, itau])).toBe('nu');
  });

  it('não casa quando dois cartões são do mesmo banco e nada mais decide', () => {
    expect(casarCartao('Itaú Visa', [itau, itauDaAna])).toBeNull();
  });

  it('sem nome, ou com nome que não lembra nenhum cartão, não casa', () => {
    expect(casarCartao(undefined, [nubank])).toBeNull();
    expect(casarCartao('  ', [nubank])).toBeNull();
    expect(casarCartao('Cartão Refeição', [nubank, itau])).toBeNull();
  });
});

describe('Banco pelo nome do cartão', () => {
  it('reconhece o banco no nome que a pessoa digitou', () => {
    expect(bancoPeloNome('Nubank')).toBe('nubank');
    expect(bancoPeloNome('Itaú da Ana')).toBe('itau');
    expect(bancoPeloNome('Ourocard')).toBe('bb');
  });

  it('sem banco conhecido no nome, é outro banco', () => {
    expect(bancoPeloNome('Principal')).toBe('outro');
    expect(bancoPeloNome('')).toBe('outro');
  });
});

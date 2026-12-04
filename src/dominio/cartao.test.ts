import { describe, expect, it } from 'vitest';
import { cartaoDaFatura, novoCartaoDaFatura, type Cartao, type CartoesDoUsuario } from './cartao';

const nubank: Cartao = { id: 'nu', nome: 'Nubank', banco: 'nubank', diaDeFechamento: 20, diaDeVencimento: 28 };
const itau: Cartao = { id: 'it', nome: 'Itaú', banco: 'itau', diaDeFechamento: 3, diaDeVencimento: 10 };
const dois: CartoesDoUsuario = { cartoes: [nubank, itau], padrao: 'nu' };

describe('Cartão da Fatura importada', () => {
  it('sugere o cartão do mesmo banco que foi detectado', () => {
    expect(cartaoDaFatura('itau', dois)).toBe('it');
  });

  it('sem cartão do banco detectado, sugere o Cartão padrão', () => {
    expect(cartaoDaFatura('inter', dois)).toBe('nu');
    expect(cartaoDaFatura('outro', dois)).toBe('nu');
  });

  it('sem nenhum cartão, sugere criar um novo', () => {
    expect(cartaoDaFatura('picpay', { cartoes: [], padrao: null })).toBe('novo');
  });

  it('o primeiro cartão criado pela Fatura é o Principal, com o nome do banco e as datas da Fatura', () => {
    expect(novoCartaoDaFatura({ banco: 'picpay', fechamento: '2026-11-03', vencimento: '2026-11-12' }, { cartoes: [], padrao: null }, () => 'x'))
      .toEqual({ id: 'principal', nome: 'PicPay', banco: 'picpay', diaDeFechamento: 3, diaDeVencimento: 12 });
  });

  it('um cartão novo ao lado de outros ganha código próprio e um nome que não repete', () => {
    expect(novoCartaoDaFatura({ banco: 'nubank', fechamento: '2026-11-21', vencimento: '2026-11-29' }, dois, () => 'abc'))
      .toEqual({ id: 'cartao-abc', nome: 'Nubank 2', banco: 'nubank', diaDeFechamento: 21, diaDeVencimento: 29 });
  });

  it('banco desconhecido vira um cartão chamado Cartão', () => {
    expect(novoCartaoDaFatura({ banco: 'outro', fechamento: '2026-11-05', vencimento: '2026-11-15' }, dois, () => 'z').nome).toBe('Cartão');
  });
});

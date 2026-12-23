import { describe, expect, it } from 'vitest';
import { lerAvisoDoBanco, REGEX_DA_LOJA, REGEX_DO_VALOR } from './avisoDoBanco';

// Textos inventados, nos formatos mais comuns. Nenhum aviso real.
const casos: [string, string, string][] = [
  ['Compra de R$ 42,90 aprovada em IFOOD *RESTAURANTE para o cartão final 0000.', '42,90', 'IFOOD *RESTAURANTE'],
  ['Compra aprovada no valor de R$ 1.234,56 em LOJA DE TESTE.', '1.234,56', 'LOJA DE TESTE'],
  ['Você fez uma compra de R$ 18,90 no Uber às 21:04', '18,90', 'Uber'],
  ['Compra no crédito aprovada: R$42,00 em Mercado Fictício, 23/12', '42,00', 'Mercado Fictício'],
  ['Sua compra na Amazon Teste de R$ 99,99 foi aprovada', '99,99', 'Amazon Teste'],
];

describe('Aviso de compra do banco', () => {
  it.each(casos)('separa valor e Loja: %s', (texto, valor, loja) => {
    expect(lerAvisoDoBanco(texto)).toEqual({ valor, loja });
  });

  it('sem valor ou sem Loja, diz que não entendeu', () => {
    expect(lerAvisoDoBanco('Sua fatura fechou')).toBeNull();
    expect(lerAvisoDoBanco('Compra de R$ 10,00 aprovada')).toBeNull();
  });

  it('usa as mesmas expressões que a pessoa copia para o Atalhos', () => {
    const [texto, valor, loja] = casos[0]!;
    expect(new RegExp(REGEX_DO_VALOR, 'u').exec(texto)?.[0]).toBe(valor);
    expect(new RegExp(REGEX_DA_LOJA, 'u').exec(texto)?.[0]).toBe(loja);
  });
});

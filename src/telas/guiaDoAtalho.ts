// Nomes das variáveis da automação de Transação, como o Atalhos do iPhone em português mostra.
// O contrato da ponte (campos valor, loja e cartao) não muda: só o rótulo que a pessoa procura no iPhone.
export const VARIAVEIS_DA_TRANSACAO = {
  valor: 'Valor',
  loja: 'Comerciante',
  cartao: 'Cartão ou Tíquete',
} as const;

/** Prints opcionais do guia, em public/guia/. Se o arquivo não existir, o quadro não aparece. */
export const PRINTS_DO_GUIA = {
  automacao: { arquivo: 'guia/atalho-passo-1.jpg', descricao: 'Automação de Transação no Atalhos' },
  url: { arquivo: 'guia/atalho-passo-2.jpg', descricao: 'Ação Obter Conteúdo do URL configurada' },
} as const;

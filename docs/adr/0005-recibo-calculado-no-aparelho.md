# O recibo é calculado no aparelho

Quando uma notificação chega, o service worker lê os dados do IndexedDB, roda o Motor e escreve o texto. Assim, a notificação pode dizer quanto resta na semana sem que o servidor conheça renda, Limite ou Resta.

## Decisão

- A ponte continua mandando um texto pronto. O service worker troca esse texto pelo calculado.
- O cálculo tem 5 segundos. Se falhar ou demorar, aparece o texto que veio pronto. A notificação nunca deixa de aparecer, porque o iOS exige isso.
- O service worker usa o mesmo Motor do app. Não existe uma segunda conta.
- O modo discreto vale também aqui: sem valores, com "Toque para ver sua semana".

## Situação da prova

- Chromium, com o build de produção e o app fechado: 10 de 10 notificações com o valor certo, em até 0,3 s.
- iPhone: falta conferir. Em Ajustes → Lançar pelo Apple Pay, tocar em "Enviar teste" 10 vezes, fechando o Capi e bloqueando a tela. O texto esperado é "Funcionou! Restam R$ … até domingo."
- Se o iPhone não calcular, o plano B já funciona sozinho: aparece o texto pronto.

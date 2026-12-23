# Atalhos do iOS como ponte para o app

O app Atalhos recebe a Transação do Apple Pay (pagamento por aproximação, no crédito ou no débito). A URL de entrada abre o Safari no iPhone, onde o Capi usa um armazenamento separado do app instalado. A prova de Web Push verifica se tocar em uma notificação abre o Capi instalado a partir do iOS 16.4.

A automação de Transação envia o valor e a Loja à ponte do ADR 0002. O push leva ao Capi instalado, que lê os Pendentes e abre o Novo gasto para o Usuário confirmar a Categoria. Os Lembretes por automação de horário saíram do app: o endereço abria o Safari, que não tem os dados do Capi instalado.

O guia em Ajustes orienta novas automações a usar a ação Obter Conteúdo do URL com `POST /pagamento`. Os Atalhos existentes podem continuar usando a URL de entrada. Os parâmetros `valor`, `loja` e `origem` formam um contrato público e seguem compatíveis.

O Capi instalado salva o Pendente sozinho ao abrir: com a Categoria da Regra de estabelecimento, com a que o nome da Loja sugere ou, se não houver nenhuma, sem Categoria. A escolha fica para depois, porque o Valor da semana não depende dela. A opção fica em Ajustes e o aviso oferece Desfazer. Com ela desligada, os Pendentes continuam na fila para revisão.

## Campo opcional `cartao` (vários cartões, #112)

O corpo do `POST /pagamento` aceita um terceiro campo, opcional: `cartao`, com a variável **Cartão ou Tíquete** da Transação. O Worker o guarda junto do Pendente (texto de até 60 caracteres; se vier inválido, o pagamento entra sem ele, sem ser recusado). O Capi instalado casa esse nome com um dos cartões do aparelho, nesta ordem: mesmo nome, um nome contido no outro (palavras inteiras), mesmos 4 últimos dígitos e mesmo banco. Empate ou nenhum casamento leva o gasto ao **Cartão padrão**. Atalhos sem o campo continuam funcionando e também usam o padrão. A URL de entrada não muda: `valor`, `loja` e `origem` seguem como estão, e o gasto lançado por ela vai para o padrão.

## Data do pagamento e perdas (#132)

A ponte entrega, junto de cada Pendente, o momento em que recebeu o pagamento (`em`, em milissegundos). Ele é calculado pelo prazo de expiração, então nada novo é guardado. O Lançamento usa essa data, não a do dia em que o Capi abriu.

O total de Pendentes que expiraram vai no cabeçalho `X-Capi-Expirados` de `GET /pendentes/entrega`. O Capi mostra a perda uma vez e sugere a Conferência com o banco. Pendentes já lidos não contam como perdidos. A notificação do pagamento vale 48 horas, o mesmo prazo do Pendente.

Atalhos já configurados e versões antigas do app continuam funcionando: o corpo da resposta é o mesmo, com um campo a mais.

## Compra online pelo aviso do banco (#143, em teste)

A automação Notificação do Atalhos lê o aviso de compra do banco, separa valor e Loja no iPhone e chama o mesmo `POST /pagamento`. O texto do aviso não sai do aparelho. O corpo aceita um campo opcional, `fonte`, que só pode ter a palavra "aviso". `valor`, `loja` e `origem` não mudam.

Uma aproximação pode chegar pelas duas automações. Mesmo valor, até 10 minutos de distância e fontes diferentes são a mesma compra. Duas compras iguais pela mesma automação continuam duas.

A prova no iPhone é a #142. Se ela falhar, a compra online continua pelas Lojas frequentes.

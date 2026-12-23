# Capi: finanças de bolso

Assistente pessoal de finanças, individual e genérico. A pessoa responde um onboarding e recebe um Plano mensal, que acompanha com Lançamentos e Importações de Fatura.

## Pessoa e plano

**Capi**:
O nome do app e da mascote, uma capivara que fala com o Usuário em primeira pessoa e com calma.
_Evitar_: mascote, bichinho, assistente (como nome)

**Capi do dia**:
A Capi com uma frase no topo do Início. Conta um fato por vez: Fatura fechando, salário, semana que passou, gasto novo ou nada registrado. Nunca é sorteio.
_Evitar_: banner, sticker

**Usuário**:
Uma única pessoa dona dos seus dados. Não existe conta compartilhada.
_Evitar_: conta, perfil, cliente

**Onboarding**:
O conjunto de respostas iniciais que alimenta o primeiro Plano. Começa em três telas (renda, contas e guardar, cartão) e pode ser detalhado depois em Suas respostas.
_Evitar_: cadastro, questionário

**Plano**:
O conjunto de Tetos, Aporte mensal e Metas ordenadas, válido para um Mês do plano.
_Evitar_: orçamento, budget

**Diagnóstico**:
A fotografia da saúde financeira: Sobra, taxa de poupança, divisão 50-30-20, meses de fôlego e Status.
_Evitar_: análise, relatório

**Status**:
O semáforo do Diagnóstico: vermelho, amarelo, verde ou azul.
_Evitar_: nível, score

**Sobra**:
A renda menos fixos, variáveis, parcelas e 1/12 dos anuais, num mês.
_Evitar_: saldo, lucro

## Dinheiro que sai

**Lançamento**:
Um gasto registrado à mão, pelo Atalho do Apple Pay ou vindo de uma Importação, com valor, Categoria e data da compra.
_Evitar_: transação, despesa, gasto (como termo técnico)

**Categoria**:
A classe de um Lançamento, que pertence a um Grupo. Existem 17 padrão (Mercado, Delivery, Comida fora, Transporte por app, Combustível, Transporte, Compras online, Compras, Lazer, Assinaturas, Saúde, Treino, Educação, Casa e contas, Cuidados pessoais, Pix para pessoas, Outros), que podem ser escondidas mas não apagadas, e as que o Usuário cria.
_Evitar_: tag, etiqueta

**Sem Categoria**:
Um Lançamento que já conta no Valor da semana e ainda espera o Usuário escolher a Categoria. Até lá, soma em Outros e não ensina a Loja.
_Evitar_: pendente (esse é o pagamento na ponte), não categorizado

**Loja**:
O estabelecimento de um Lançamento (iFood, Uber). Nunca é uma Categoria.
_Evitar_: merchant, comerciante

**Código do aparelho**:
O segredo aleatório criado no Capi instalado para autorizar as chamadas à ponte do Atalho do Apple Pay. Só o aparelho guarda o código. A ponte identifica a inscrição de push pelo hash SHA-256.

**Pendente**:
Um pagamento que a ponte do Atalho do Apple Pay guarda por até 48 horas, até o Capi confirmar a gravação no aparelho. Ao chegar no Capi, vira Lançamento sozinho; se a Loja for nova, espera a Categoria. Com essa opção desligada ou depois de Desfazer, fica na fila até o Usuário salvar ou tocar em Descartar.

**Grupo**:
Um dos três baldes da regra 50-30-20: Essencial, Estilo de vida, Guardar/quitar.
_Evitar_: tipo, macro-categoria

**Limite da Fatura**:
Quanto a Fatura pode custar num ciclo: a renda menos os Fixos fora do cartão, as parcelas de Dívidas, os Anuais e o que o Usuário quer guardar. O Capi sugere e o Usuário confirma.
_Evitar_: orçamento, limite do cartão (o limite de crédito do banco)

**Valor da semana**:
A parte do Limite da Fatura que cabe aos dias da semana, de segunda a domingo ou até a Fatura fechar. É o número principal do Capi. O que sobra dele é o **Resta**.
_Evitar_: saldo, limite semanal

**Conferência**:
A comparação entre o total da Fatura aberta que o banco mostra e o total que o Capi tem. Pix e débito ficam de fora.
_Evitar_: Conciliação (essa junta linhas da Fatura importada), sincronização

**Ajuste**:
A diferença aceita numa Conferência. O primeiro de um cartão corrige o começo; os outros descontam da semana. Sai quando a Fatura daquele ciclo é importada.
_Evitar_: correção, lançamento de ajuste

**Folga**:
O que sobra do Limite da Fatura além do ritmo do ciclo. Aparece à parte e não aumenta as semanas seguintes.
_Evitar_: sobra (a Sobra é do Diagnóstico), saldo extra

**Teto**:
O limite de gasto de uma Categoria num Mês do plano.
_Evitar_: limite, orçamento da categoria

**Fixo**:
Um gasto mensal previsível, com nome, valor, dia, Categoria e forma de pagamento (no cartão ou fora). Entra sozinho em todo Mês do plano.
_Evitar_: conta fixa, despesa fixa

**Anual**:
Um gasto que ocorre uma vez por ano (IPVA, Natal); vira 1/12 por mês numa Caixinha.
_Evitar_: sazonal, eventual

**Caixinha**:
A reserva separada mês a mês para pagar um Anual.
_Evitar_: envelope, pote

## Cartão

**Cartão padrão**:
O cartão que recebe os gastos lançados à mão e os do Atalho que não casam com nenhum cartão pelo nome. Quem tinha só as datas do cartão ganha o cartão "Principal", que vira o padrão.
_Evitar_: cartão principal (como termo geral), cartão default

**Fatura**:
O extrato de um ciclo do cartão, entre dois fechamentos, com data de vencimento.
_Evitar_: extrato, conta do cartão

**Importação**:
O ato de trazer uma Fatura (CSV, OFX, PDF ou texto) e transformá-la em Lançamentos.
_Evitar_: upload, sincronização

**Previsão de fatura**:
O valor esperado da próxima Fatura: Lançamentos do ciclo atual, mais Parcelas e Recorrentes e Fixos no cartão que ainda vão cair, separado por Categoria.
_Evitar_: fatura parcial, projeção

**Recorrente**:
Um estabelecimento que reaparece em 2+ Faturas com valor e dia parecidos; normalmente uma assinatura.
_Evitar_: assinatura (como termo técnico), repetido

**Conciliação**:
A junção de um Lançamento manual ou do Atalho com a linha correspondente da Fatura (mesmo valor, até 3 dias de diferença, nome parecido). A Fatura prevalece e a Categoria escolhida é mantida.
_Evitar_: deduplicação, merge

**Parcela**:
Uma fração "x/y" de uma compra parcelada; gera compromisso nos meses seguintes.
_Evitar_: prestação

**Regra de estabelecimento**:
A Categoria que o Usuário escolheu uma vez para um estabelecimento e que passa a valer sempre.
_Evitar_: mapeamento, filtro

## Metas

**Meta**:
Um objetivo com valor-alvo, valor atual, data-alvo opcional e prioridade.
_Evitar_: objetivo (no código), sonho

**Degrau**:
A posição de uma Meta na escada de prioridade fixa (colchão, dívida cara, reserva, metas com data, longo prazo).
_Evitar_: nível, etapa

**Aporte**:
O valor mensal destinado a uma Meta.
_Evitar_: depósito, contribuição

**Reserva**:
A Meta de emergência, calculada em meses de custo de vida.
_Evitar_: fundo de emergência, poupança

**Dívida**:
Um saldo devedor com juros mensais, parcela e situação de atraso.
_Evitar_: empréstimo, débito

## Tempo e rotina

**Mês do plano**:
O período ao qual Tetos e Placar se referem; usa a data da compra, não a da Fatura.
_Evitar_: competência, ciclo

**Fechamento mensal**:
O ritual em que o Usuário importa a Fatura, revisa e recebe o Plano reajustado.
_Evitar_: virada do mês

**Check-in**:
O ritual de até 5 minutos entre sexta às 18h e domingo: conferir com o banco, escolher as Categorias que faltam e ver a próxima semana.
_Evitar_: revisão semanal

**Aviso**:
Uma mensagem que o Capi agenda: Check-in, Fatura, salário ou manhã. No máximo 1 por dia e 2 por semana. O recibo do pagamento não é um Aviso.
_Evitar_: notificação (como termo de domínio), alerta

**Parâmetro**:
Um valor de mercado atualizável (Selic, CDI, IOF, IR, salário mínimo) usado nos cálculos.
_Evitar_: constante, configuração

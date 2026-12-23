import { useState } from 'react';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { enderecoDoPagamento } from '../leitor/pushDoAtalho';
import { NotificacoesDoAtalho } from './NotificacoesDoAtalho';
import { navegar } from './rotas';
import { PRINTS_DO_GUIA, VARIAVEIS_DA_TRANSACAO } from './guiaDoAtalho';

/** Print de um passo; some se o arquivo ainda não existe. */
function PrintDoPasso({ print }: { print: { arquivo: string; descricao: string } }) {
  const [falhou, setFalhou] = useState(false);
  if (falhou) return null;
  return (
    <figure className="passo-print">
      <img src={`${import.meta.env.BASE_URL}${print.arquivo}`} alt={print.descricao} loading="lazy" onError={() => setFalhou(true)} />
    </figure>
  );
}

export function Atalho() {
  const endereco = enderecoDoPagamento();
  const [codigo, setCodigo] = useState<string | null>(null);
  const [mensagem, setMensagem] = useState('');

  async function copiar(conteudo: string, nome: 'Endereço' | 'Código') {
    try {
      await navigator.clipboard.writeText(conteudo);
      setMensagem(`${nome} copiado.`);
    } catch {
      setMensagem('Não consegui copiar. Selecione o texto e copie manualmente.');
    }
  }

  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Atalho do Apple Pay" linha2="passo a passo" onVoltar={() => navegar('ajustes')} />
      <Folha>
        <NotificacoesDoAtalho onCodigoDisponivel={setCodigo} />
        <ol className="passos">
          <li className="cartao passo">
            <span className="passo-numero num">1</span>
            <div className="passo-corpo">
              <h2 className="titulo">Crie a automação de Transação</h2>
              <p>Abra o Atalhos, toque em <strong>Automação</strong> e em <strong>+</strong>. Escolha <strong>Transação</strong> e marque seus cartões da Carteira.</p>
              <p>Selecione <strong>Executar Imediatamente</strong>, avance e toque em <strong>Nova Automação em Branco</strong>.</p>
              <PrintDoPasso print={PRINTS_DO_GUIA.automacao} />
            </div>
          </li>
          <li className="cartao passo">
            <span className="passo-numero num">2</span>
            <div className="passo-corpo">
              <h2 className="titulo">Adicione Obter Conteúdo do URL</h2>
              <p>Configure a ação com estes valores e salve a automação.</p>
              <dl className="campos-do-atalho">
                <div>
                  <dt>URL</dt>
                  <dd className="modelo-url">
                    {endereco ? (
                      <>
                        <code>{endereco}</code>
                        <button type="button" className="chip" onClick={() => copiar(endereco, 'Endereço')}>Copiar endereço</button>
                      </>
                    ) : 'Endereço da ponte indisponível.'}
                  </dd>
                </div>
                <div><dt>Método</dt><dd><code>POST</code></dd></div>
                <div>
                  <dt>Cabeçalho <code>Authorization</code></dt>
                  <dd>
                    Em uma coluna, digite <code>Authorization</code>. Na outra, cole o valor copiado aqui.
                    {codigo ? (
                      <div className="modelo-url">
                        <code aria-label="Código do aparelho">Bearer {codigo}</code>
                        <button type="button" className="chip" onClick={() => copiar(`Bearer ${codigo}`, 'Código')}>Copiar valor</button>
                      </div>
                    ) : <p className="rotulo">Ative as notificações acima para obter o código.</p>}
                  </dd>
                </div>
                <div>
                  <dt>Corpo da solicitação</dt>
                  <dd>
                    Escolha <strong>JSON</strong> e adicione dois campos.
                    <ul>
                      <li><code>valor</code> recebe a variável <strong>{VARIAVEIS_DA_TRANSACAO.valor}</strong>.</li>
                      <li><code>loja</code> recebe a variável <strong>{VARIAVEIS_DA_TRANSACAO.loja}</strong>.</li>
                    </ul>
                    Se você tem mais de um cartão, adicione também o campo opcional <code>cartao</code>, que recebe a variável <strong>{VARIAVEIS_DA_TRANSACAO.cartao}</strong>. O Capi põe o gasto no cartão de mesmo nome; sem esse campo, ou sem um nome parecido, o gasto vai para o cartão padrão.
                    <p className="rotulo">As variáveis aparecem ao tocar no campo, dentro de Transação. Os nomes mudam com a versão do iOS. Se não achar {VARIAVEIS_DA_TRANSACAO.valor}, use Quantia.</p>
                  </dd>
                </div>
              </dl>
              <span className="rotulo" role="status">{mensagem}</span>
              <PrintDoPasso print={PRINTS_DO_GUIA.url} />
            </div>
          </li>
        </ol>
        <p className="texto-2">O botão ▶ do Atalhos não serve de teste. Use <strong>Enviar teste</strong> aqui ou faça um pagamento pequeno.</p>
      </Folha>
    </main>
  );
}

import { useState } from 'react';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { CampoDinheiro } from '../componentes/CampoDinheiro';
import { Icone } from '../componentes/Icone';
import type { CartoesDoUsuario } from '../dominio/cartao';
import type { AjusteDaFatura } from '../dominio/limiteDaFatura';
import type { EntradaDoMotor } from '../motor';
import { diferencaDoBanco } from '../motor/conferencia';
import { faturaNoCapi } from '../motor';
import type { Centavos } from '../motor/dinheiro';
import { cicloDaFatura } from '../motor/previsao';
import { Valor } from './discreto';
import { rotuloDaData } from './formato';
import { navegar, voltar } from './rotas';

export interface Props {
  entrada: EntradaDoMotor;
  cartoes: CartoesDoUsuario;
  ajustes: readonly AjusteDaFatura[];
  onConferir: (cartaoId: string, diferenca: Centavos) => Promise<void>;
  onAceitar: (cartaoId: string, valorNoBanco: Centavos) => Promise<void>;
  onDesfazer: (id: string) => Promise<void>;
  onLancar: () => void;
}

/** O formulário da Conferência, usado na tela própria e no Check-in. `aoTerminar` é o botão depois de bater. */
export function FormDaConferencia({ entrada, cartoes, ajustes, onConferir, onAceitar, onDesfazer, onLancar, aoTerminar }: Props & { aoTerminar?: { rotulo: string; acao: () => void } }) {
  const [cartaoId, setCartaoId] = useState(cartoes.padrao);
  const [valor, setValor] = useState<Centavos | null>(null);
  const [conferido, setConferido] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState(false);
  const cartao = cartoes.cartoes.find((c) => c.id === cartaoId);

  async function fazer(acao: () => Promise<void>) {
    if (ocupado) return;
    setOcupado(true);
    setErro(false);
    try { await acao(); } catch { setErro(true); } finally { setOcupado(false); }
  }

  if (!cartao) {
    return (
      <>
        <p className="texto-2">Para comparar com o banco, preciso do dia em que a sua Fatura fecha.</p>
        <button type="button" className="botao-principal" onClick={() => navegar('fatura')}>Cadastrar meu cartão<span className="seta"><Icone nome="seta" tamanho={18} traco={2} /></span></button>
      </>
    );
  }

  const ciclo = cicloDaFatura(entrada.hoje, cartao);
  const doCiclo = ajustes.filter((a) => a.cartaoId === cartao.id && a.data >= ciclo.de && a.data <= ciclo.ate);
  const diferenca = valor === null ? null : diferencaDoBanco(entrada, cartao.id, valor);
  const noCapi = faturaNoCapi(entrada, cartao.id);

  return (
    <>
        {cartoes.cartoes.length > 1 && (
          <div className="chips" role="group" aria-label="Cartão" style={{ marginBottom: 12 }}>
            {cartoes.cartoes.map((c) => (
              <button key={c.id} type="button" className="chip" aria-pressed={c.id === cartao.id}
                onClick={() => { setCartaoId(c.id); setValor(null); setConferido(false); }}>{c.nome}</button>
            ))}
          </div>
        )}
        <section className="cartao linha-form" style={{ margin: 0 }}>
          {!conferido && noCapi > 0 && (
            <>
              <p className="texto-2" style={{ margin: 0 }}>Aqui eu tenho <b className="num"><Valor centavos={noCapi} /></b>. O app do banco mostra o mesmo?</p>
              <button type="button" className="botao-secundario" disabled={ocupado}
                onClick={() => void fazer(async () => { setValor(noCapi); await onConferir(cartao.id, 0); setConferido(true); })}>Sim, é esse valor</button>
            </>
          )}
          <CampoDinheiro key={cartao.id} id="valor-no-banco" rotulo="Quanto a Fatura aberta mostra no app do banco" valor={valor} grande
            onMudar={(v) => { setValor(v); setConferido(false); }} />
          {!conferido && (
            <button type="button" className="botao-principal" disabled={diferenca === null || ocupado}
              onClick={() => void fazer(async () => { await onConferir(cartao.id, diferenca!); setConferido(true); })}>
              Conferir
              <span className="seta"><Icone nome="check" tamanho={18} traco={2} /></span>
            </button>
          )}
        </section>

        {conferido && diferenca !== null && (
          <section className="cartao linha-form" style={{ margin: '12px 0 0' }} role="status">
            {diferenca === 0 ? (
              <>
                <h2 className="titulo">Bateu com o banco</h2>
                {aoTerminar && <button type="button" className="botao-principal" onClick={aoTerminar.acao}>{aoTerminar.rotulo}<span className="seta"><Icone nome="check" tamanho={18} traco={2} /></span></button>}
              </>
            ) : (
              <>
                <h2 className="titulo">{diferenca > 0 ? 'Faltam ' : 'Há '}<Valor centavos={Math.abs(diferenca)} />{diferenca > 0 ? ' aqui' : ' a mais aqui'}</h2>
                <p className="texto-2" style={{ margin: 0 }}>
                  {diferenca > 0 ? 'Pode ser uma compra online ou um pagamento que não chegou. Lance o que lembrar ou aceite a diferença.'
                    : 'Pode ser um gasto lançado duas vezes ou uma compra que o banco ainda não mostrou.'}
                </p>
                <button type="button" className="botao-principal" disabled={ocupado} onClick={() => void fazer(() => onAceitar(cartao.id, valor!))}>
                  Aceitar a diferença
                  <span className="seta"><Icone nome="check" tamanho={18} traco={2} /></span>
                </button>
                {diferenca > 0
                  ? <button type="button" className="link" style={{ width: '100%', textAlign: 'center' }} onClick={onLancar}>Lançar o que faltou</button>
                  : <button type="button" className="link" style={{ width: '100%', textAlign: 'center' }} onClick={() => navegar('lancamentos-da-fatura')}>Ver os lançamentos</button>}
              </>
            )}
          </section>
        )}
        {erro && <p role="alert" className="rotulo">Não consegui salvar. Tente de novo.</p>}

        {doCiclo.length > 0 && (
          <section className="cartao" style={{ margin: '12px 0 0' }} aria-label="Ajustes desta Fatura">
            <h2 className="titulo">Ajustes desta Fatura</h2>
            <ul className="lista-categorias">
              {doCiclo.map((a) => (
                <li key={a.id} className="linha-com-acao">
                  <span className="item-texto"><span className="num item-loja">{a.valor < 0 && '− '}<Valor centavos={Math.abs(a.valor)} /></span><span className="rotulo">{rotuloDaData(a.data)}</span></span>
                  <button type="button" className="link" style={{ width: 'auto' }} disabled={ocupado} onClick={() => void fazer(() => onDesfazer(a.id))}>Desfazer</button>
                </li>
              ))}
            </ul>
          </section>
        )}
        <p className="rotulo" style={{ margin: '12px 8px 0' }}>Pix e débito ficam de fora, porque não aparecem na Fatura.</p>
    </>
  );
}

/** Compara a Fatura aberta no banco com a do Capi. Tela de número: sem Capi (DESIGN.md). */
export function Conferir(props: Props) {
  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Conferir" linha2="com o banco" onVoltar={() => voltar('inicio')} />
      <Folha><FormDaConferencia {...props} aoTerminar={{ rotulo: 'Voltar ao Início', acao: () => navegar('inicio') }} /></Folha>
    </main>
  );
}

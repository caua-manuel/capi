import { useState, type ReactNode } from 'react';
import { CampoDinheiro } from '../componentes/CampoDinheiro';
import { Icone } from '../componentes/Icone';
import type { DatasDoCartao } from '../dominio/cartao';
import type { PrimeirasRespostas } from '../motor/comeco';
import type { Centavos } from '../motor/dinheiro';
import { Valor } from './discreto';
import { formatarReaisInteiros } from './formato';
import { navegar } from './rotas';
import { PRIVACIDADE } from './textosDePrivacidade';

export interface CartaoDoPrimeiroDia extends DatasDoCartao {
  valorNoBanco: Centavos | null;
  faturaFechada: Centavos;
  aCair: Centavos;
}

interface Props {
  onConcluir: (respostas: PrimeirasRespostas, cartao: CartaoDoPrimeiroDia | null) => Promise<void>;
  onSair: () => void;
}

const RENDAS = [150000, 250000, 400000, 600000, 1000000];
const DIAS = [1, 5, 10, 15, 20, 30];
const TOTAL = 3;

const lerDia = (texto: string): number | null => (texto.trim() === '' ? null : Math.min(31, Math.max(1, Math.trunc(Number(texto)) || 1)));

function CampoDia({ id, rotulo, valor, onMudar }: { id: string; rotulo: string; valor: number | null; onMudar: (d: number | null) => void }) {
  return (
    <label className="rotulo" htmlFor={id}>{rotulo}
      <input id={id} className="seletor num" type="number" inputMode="numeric" min={1} max={31} placeholder="Dia" value={valor ?? ''} onChange={(e) => onMudar(lerDia(e.target.value))} />
    </label>
  );
}

function Pergunta({ linha1, linha2, children }: { linha1: string; linha2: string; children: ReactNode }) {
  return (
    <>
      <h1 className="pergunta">{linha1}<br /><span className="texto-2">{linha2}</span></h1>
      <div className="pergunta-corpo">{children}</div>
    </>
  );
}

/** Do zero ao Valor da semana em três telas. O resto das respostas fica para depois, em Mais. */
export function PrimeiroDia({ onConcluir, onSair }: Props) {
  const [passo, setPasso] = useState(0);
  const [renda, setRenda] = useState<Centavos | null>(null);
  const [diaDoSalario, setDiaDoSalario] = useState<number | null>(null);
  const [contas, setContas] = useState<Centavos | null>(null);
  const [guardar, setGuardar] = useState<Centavos | null>(null);
  const [fecha, setFecha] = useState<number | null>(null);
  const [vence, setVence] = useState<number | null>(null);
  const [valorNoBanco, setValorNoBanco] = useState<Centavos | null>(null);
  const [faturaFechada, setFaturaFechada] = useState<Centavos | null>(null);
  const [aCair, setACair] = useState<Centavos | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState(false);
  const base = import.meta.env.BASE_URL;
  const sobra = (renda ?? 0) - (contas ?? 0) - (guardar ?? 0);
  const podeSeguir = [Boolean(renda), sobra > 0, fecha !== null && vence !== null][passo - 1] ?? true;

  async function concluir(comCartao: boolean) {
    if (!renda || ocupado) return;
    setOcupado(true);
    setErro(false);
    try {
      await onConcluir(
        { renda, diaDoSalario: diaDoSalario ?? undefined, contas: contas ?? 0, guardar: guardar ?? 0 },
        comCartao && fecha !== null && vence !== null
          ? { diaDeFechamento: fecha, diaDeVencimento: vence, valorNoBanco, faturaFechada: faturaFechada ?? 0, aCair: aCair ?? 0 } : null,
      );
    } catch {
      setErro(true);
      setOcupado(false);
    }
  }

  if (passo === 0) {
    return (
      <main className="tela boas-vindas">
        <img className="capi" src={`${base}capi/capi-acena.png`} alt="" style={{ height: 220 }} />
        <h1 className="titulo-grande" style={{ marginTop: 20 }}>Oi, eu sou a Capi.<br /><span className="texto-2">Digo quanto dá para gastar nesta semana.</span></h1>
        <p className="texto-2" style={{ margin: '12px 0 0', maxWidth: 300 }}>São três telas. {PRIVACIDADE.boasVindas}</p>
        <div className="boas-vindas-rodape">
          <button type="button" className="botao-principal" onClick={() => setPasso(1)}>Começar<span className="seta"><Icone nome="seta" tamanho={18} traco={2} /></span></button>
          <button type="button" className="link" style={{ marginTop: 8, width: 'auto' }} onClick={() => navegar('backup')}>Já tenho um backup: importar</button>
        </div>
      </main>
    );
  }

  return (
    <main className="tela onboarding">
      <header className="onboarding-topo">
        <button type="button" className="botao-redondo" aria-label="Voltar" onClick={() => (passo === 1 ? onSair() : setPasso(passo - 1))}><Icone nome="voltar" /></button>
        <span className="titulo">{['Renda', 'Contas', 'Cartão'][passo - 1]}</span>
        <span className="num texto-2 contador-passos">{passo}/{TOTAL}</span>
      </header>
      <div className="progresso-passos" role="progressbar" aria-valuemin={1} aria-valuemax={TOTAL} aria-valuenow={passo} aria-label={`Tela ${passo} de ${TOTAL}`}>
        {Array.from({ length: TOTAL }, (_, i) => <div key={i} className={i < passo ? 'feito' : ''} />)}
      </div>

      <div className="onboarding-conteudo">
        {passo === 1 && (
          <Pergunta linha1="Quanto cai na sua conta" linha2="por mês, e em que dia?">
            <div className="cartao" style={{ margin: 0 }}><CampoDinheiro id="renda" rotulo="Valor mensal, líquido" valor={renda} onMudar={setRenda} grande /></div>
            <div className="chips-livres">
              {RENDAS.map((v) => <button key={v} type="button" className="chip num" aria-pressed={renda === v} onClick={() => setRenda(v)}>{formatarReaisInteiros(v)}</button>)}
            </div>
            <div className="cartao" style={{ margin: 0 }}>
              <CampoDia id="dia-do-salario" rotulo="Dia do salário (opcional)" valor={diaDoSalario} onMudar={setDiaDoSalario} />
              <div className="chips-livres" style={{ marginTop: 10 }}>
                {DIAS.map((d) => <button key={d} type="button" className="chip num" aria-pressed={diaDoSalario === d} onClick={() => setDiaDoSalario(d)}>Dia {d}</button>)}
              </div>
            </div>
            <p className="ajuda">Se varia, use um mês fraco. Dá para detalhar depois.</p>
          </Pergunta>
        )}
        {passo === 2 && (
          <Pergunta linha1="Quanto sai fora do cartão," linha2="e quanto quer guardar?">
            <div className="cartao" style={{ margin: 0 }}><CampoDinheiro id="contas" rotulo="Aluguel, contas, academia: a soma por mês" valor={contas} onMudar={setContas} /></div>
            <div className="cartao" style={{ margin: 0 }}><CampoDinheiro id="guardar" rotulo="Guardar por mês" valor={guardar} onMudar={setGuardar} /></div>
            {renda !== null && (
              <div className="chips-livres">
                {[10, 20].map((p) => <button key={p} type="button" className="chip num" aria-pressed={guardar === Math.round((renda * p) / 100)} onClick={() => setGuardar(Math.round((renda * p) / 100))}>{p}% · {formatarReaisInteiros(Math.round((renda * p) / 100))}</button>)}
              </div>
            )}
            <p className="ajuda">{sobra > 0 ? <>Sobram <b className="num"><Valor centavos={sobra} semCentavos /></b> por mês para o dia a dia.</> : 'As contas e o que guardar passam da renda. Diminua um dos dois.'}</p>
          </Pergunta>
        )}
        {passo === 3 && (
          <Pergunta linha1="Quando a sua Fatura fecha," linha2="e quanto ela já mostra?">
            <div className="cartao linha-form" style={{ margin: 0 }}>
              <div className="linha-dupla">
                <CampoDia id="fecha" rotulo="Fecha no dia" valor={fecha} onMudar={setFecha} />
                <CampoDia id="vence" rotulo="Vence no dia" valor={vence} onMudar={setVence} />
              </div>
              <CampoDinheiro id="valor-no-banco" rotulo="Total da Fatura aberta agora, no app do banco" valor={valorNoBanco} onMudar={setValorNoBanco} />
            </div>
            <details className="cartao" style={{ margin: 0 }}>
              <summary className="titulo">Deixar mais certo</summary>
              <div className="linha-form" style={{ marginTop: 12 }}>
                <CampoDinheiro id="a-cair" rotulo="Assinaturas e parcelas que ainda vão cair nesta Fatura" valor={aCair} onMudar={setACair} />
                <CampoDinheiro id="fatura-fechada" rotulo="Fatura já fechada que você ainda vai pagar" valor={faturaFechada} onMudar={setFaturaFechada} />
              </div>
            </details>
            <p className="ajuda">Assim eu conto o que você já gastou. Nunca peço senha nem número do cartão.</p>
          </Pergunta>
        )}
        {erro && <p role="alert" className="rotulo">Não consegui salvar. Tente de novo.</p>}
      </div>

      <div className="onboarding-rodape">
        <button type="button" className="botao-principal" disabled={!podeSeguir || ocupado} onClick={() => (passo === TOTAL ? void concluir(true) : setPasso(passo + 1))}>
          {passo === TOTAL ? 'Ver quanto posso gastar' : 'Continuar'}
          <span className="seta"><Icone nome="seta" tamanho={18} traco={2} /></span>
        </button>
        {passo === TOTAL && <button type="button" className="link" style={{ marginTop: 8, width: '100%', textAlign: 'center' }} disabled={ocupado} onClick={() => void concluir(false)}>Não uso cartão de crédito</button>}
      </div>
    </main>
  );
}

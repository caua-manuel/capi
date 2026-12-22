import { useState } from 'react';
import { CampoDinheiro } from '../componentes/CampoDinheiro';
import { Icone } from '../componentes/Icone';
import type { Centavos } from '../motor/dinheiro';
import type { EstouroDaFatura, ValorDaSemana } from '../motor/semana';
import type { RespostaDoEstouro } from '../dominio/limiteDaFatura';
import { Valor } from './discreto';

const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const ehDomingo = (d: string) => new Date(`${d}T12:00:00Z`).getUTCDay() === 0;

/** "até domingo" ou "até 28/12, quando a Fatura fecha". */
export function ateQuando(s: ValorDaSemana): string {
  if (s.semana.ate === s.ciclo.ate && s.ciclo.doCartao) return `até ${ddmm(s.semana.ate)}, quando a Fatura fecha`;
  return ehDomingo(s.semana.ate) ? 'até domingo' : `até ${ddmm(s.semana.ate)}`;
}

function Linha({ nome, valor, forte }: { nome: string; valor: Centavos; forte?: boolean }) {
  return <div style={forte ? { fontWeight: 600 } : undefined}><dt>{nome}</dt><dd className="num"><Valor centavos={valor} /></dd></div>;
}

/** O número principal do Capi. A conta abre em um toque. */
export function CartaoDaSemana({ semana: s, onAcertar, onReverEstouro }: { semana: ValorDaSemana; onAcertar: () => void; onReverEstouro: () => void }) {
  const passou = s.resta < 0;
  const uso = s.valor > 0 ? Math.min(100, (s.gasto / s.valor) * 100) : s.gasto > 0 ? 100 : 0;
  return (
    <section className="cartao-destaque hero" aria-label="Valor da semana">
      <details className="hero-calculo">
        <summary>
          <span className="sub">{passou ? 'Esta semana passou em' : `Posso gastar ${ateQuando(s)}`}</span>
          <span className="num numero-hero"><Valor centavos={Math.abs(s.resta)} semCentavos /></span>
          <span className="sub">{passou ? 'do valor de' : 'de'} <span className="num"><Valor centavos={s.valor} semCentavos /></span>{passou ? '' : ' nesta semana'}</span>
          <span className="barra-da-semana" aria-hidden="true"><span className={passou ? 'passou' : undefined} style={{ width: `${uso}%` }} /></span>
          <span className="hero-chips">
            {!passou && s.resta > 0 && <span className="num">Cerca de <Valor centavos={s.porDia} semCentavos /> por dia</span>}
            {passou && <span>A próxima semana já vem ajustada</span>}
            <span>Ver a conta</span>
          </span>
        </summary>
        <dl className="conta-do-dia">
          <Linha nome={s.ciclo.doCartao ? 'Limite da Fatura' : 'Limite do ciclo'} valor={s.limite + s.levado} />
          {s.levado > 0 && <Linha nome="Menos o que passou na Fatura anterior" valor={s.levado} />}
          <Linha nome="Menos Parcelas, assinaturas e Fixos no cartão" valor={s.compromissos} />
          <Linha nome="Menos o gasto antes desta semana" valor={s.gastoAntes} />
          <Linha nome={`Cabe nestes ${s.semana.dias} dias`} valor={s.valor} forte />
          <Linha nome="Menos o gasto desta semana" valor={s.gasto} />
          <Linha nome={passou ? 'Passou' : 'Resta'} valor={Math.abs(s.resta)} forte />
          {s.folga > 0 && <Linha nome="Folga até a Fatura fechar, à parte" valor={s.folga} />}
        </dl>
        {s.estouro?.resposta && <button type="button" className="link hero-link" onClick={onReverEstouro}>Mudar de onde sai o que passou</button>}
        <button type="button" className="link hero-link" onClick={onAcertar}>Mudar o Limite ou o valor da Fatura</button>
      </details>
      {s.motivo && (
        <p className="sub" style={{ margin: '10px 0 0' }}>
          {s.motivo === 'compromissos-passam-do-limite'
            ? 'As Parcelas, assinaturas e Fixos no cartão já usam todo o Limite deste ciclo.'
            : 'O Limite deste ciclo já foi usado. Ele recomeça quando a Fatura fechar.'}
        </p>
      )}
    </section>
  );
}

/** A Fatura fechou acima do Limite: a pessoa escolhe de onde sai a diferença, vendo o efeito antes. */
export function PerguntaDoEstouro({ estouro: e, onEscolher }: { estouro: EstouroDaFatura; onEscolher: (r: RespostaDoEstouro) => Promise<void> }) {
  const [erro, setErro] = useState(false);
  const escolher = (r: RespostaDoEstouro) => { setErro(false); void onEscolher(r).catch(() => setErro(true)); };
  const opcoes: { id: RespostaDoEstouro; titulo: string }[] = [
    { id: 'semanas', titulo: 'Das próximas semanas' }, { id: 'guardar', titulo: 'Do que eu ia guardar' },
  ];
  return (
    <section className="cartao linha-form" aria-label="Fatura acima do Limite">
      <h2 className="titulo">A Fatura que fechou em {ddmm(e.fechamento)} passou <Valor centavos={e.valor} semCentavos /> do Limite</h2>
      <p className="texto-2" style={{ margin: 0 }}>De onde sai essa diferença?</p>
      {opcoes.map(({ id, titulo }) => (
        <button key={id} type="button" className="opcao-com-efeito" aria-pressed={e.resposta === id} onClick={() => escolher(id)}>
          <span className="titulo">{titulo}</span>
          <span className="texto-2">Semana de <Valor centavos={e.opcoes[id].porSemana} semCentavos />. Guarda <Valor centavos={e.opcoes[id].guardar} semCentavos /> no mês.</span>
        </button>
      ))}
      <p className="rotulo" style={{ margin: 0 }}>{e.resposta ? 'Você pode trocar até a próxima Fatura fechar.' : 'Enquanto você não escolhe, tiro das próximas semanas.'}</p>
      {erro && <p role="alert" className="rotulo">Não consegui salvar. Tente de novo.</p>}
    </section>
  );
}

/** Confirma o Limite e o quanto a Fatura já mostra no banco, para o número começar certo. */
export function AcertarSemana({ semana: s, nomeDoCartao, onSalvar, onFechar }: {
  semana: ValorDaSemana; nomeDoCartao?: string; onSalvar: (limite: Centavos, valorNoBanco: Centavos | null) => Promise<void>; onFechar?: () => void;
}) {
  // Só o que a pessoa digitou fica no estado: a sugestão pode mudar enquanto os dados carregam.
  const [digitado, setLimite] = useState<{ valor: Centavos | null } | null>(null);
  const limite = digitado ? digitado.valor : s.limite;
  const [valorNoBanco, setValorNoBanco] = useState<Centavos | null>(null);
  const [erro, setErro] = useState(false);
  const [salvando, setSalvando] = useState(false);
  async function salvar() {
    if (!limite || salvando) return;
    setSalvando(true);
    setErro(false);
    try { await onSalvar(limite, valorNoBanco); } catch { setErro(true); setSalvando(false); }
  }
  return (
    <section className="cartao linha-form" aria-label="Acertar o Valor da semana">
      <h2 className="titulo">{s.limiteConfirmado ? 'Mudar o Limite' : 'Deixe o número certo'}</h2>
      <CampoDinheiro id="limite-da-fatura" rotulo={s.ciclo.doCartao ? 'Quanto a Fatura pode custar, no máximo' : 'Quanto posso gastar por ciclo, no máximo'} valor={limite} onMudar={(valor) => setLimite({ valor })} />
      <p className="rotulo" style={{ margin: 0 }}>Minha sugestão tira da renda as contas fora do cartão, as Dívidas e o que você quer guardar.</p>
      {s.ciclo.doCartao && (
        <>
          <CampoDinheiro id="valor-no-banco" rotulo={`Quanto a Fatura aberta${nomeDoCartao ? ` do ${nomeDoCartao}` : ''} mostra agora no app do banco`} valor={valorNoBanco} onMudar={setValorNoBanco} />
          <p className="rotulo" style={{ margin: 0 }}>Assim eu conto o que você já gastou e ainda não está aqui.</p>
        </>
      )}
      {erro && <p role="alert" className="rotulo">Não consegui salvar. Tente de novo.</p>}
      <button type="button" className="botao-principal" disabled={!limite || salvando} onClick={() => void salvar()}>
        Salvar
        <span className="seta"><Icone nome="check" tamanho={18} traco={2} /></span>
      </button>
      {onFechar && <button type="button" className="link" style={{ width: '100%', textAlign: 'center' }} onClick={onFechar}>Agora não</button>}
    </section>
  );
}

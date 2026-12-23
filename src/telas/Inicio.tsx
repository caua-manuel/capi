import { useState } from 'react';
import { Icone } from '../componentes/Icone';
import { ItemDeGasto } from '../componentes/ItemDeGasto';
import type { Categoria } from '../dominio/categorias';
import type { Lancamento } from '../dominio/lancamento';
import type { RespostaDoEstouro } from '../dominio/limiteDaFatura';
import type { FatoDaCapi } from '../motor/capiDoDia';
import type { CompraEmEspera } from '../motor/compra';
import type { Centavos } from '../motor/dinheiro';
import type { LojaFrequente } from '../motor/lojas';
import type { PrevisaoDeFatura } from '../motor/previsao';
import type { ValorDaSemana } from '../motor/semana';
import type { RespostaDoBanco } from '../motor/uso';
import { AcertarSemana, CartaoDaSemana, PerguntaDoEstouro } from './CartaoDaSemana';
import { Valor, useModoDiscreto } from './discreto';
import { hoje, nomeDoMes, rotuloDaData } from './formato';
import { FraseDaCapi } from './FraseDaCapi';
import { RESPOSTAS_DO_BANCO } from './MeuUso';

interface Props {
  /** Gastos dos últimos meses; aparecem os dois mais recentes. */
  lancamentos: readonly Lancamento[];
  /** Todas as Categorias, inclusive as escondidas, para nomear Lançamentos antigos. */
  categorias: readonly Categoria[];
  onEditar: (lancamento: Lancamento) => void;
  onVerGastos: () => void;
  /** Depois do primeiro dia, oferece importar a última Fatura. */
  convidarAImportar: boolean;
  onImportar: () => void;
  onDispensarConvite: () => void;
  onLancar: () => void;
  onAlternarDiscreto: () => void;
  /** Ainda não respondeu o Onboarding. */
  semPlano: boolean;
  onMontarPlano: () => void;
  /** O número principal e o fato que a Capi conta. Nulos antes do Onboarding. */
  semana: ValorDaSemana | null;
  fato: FatoDaCapi | null;
  nomeDoCartao?: string;
  /** Grava o Limite e, quando informado, o valor da Fatura aberta no banco. */
  onAcertarSemana: (limite: Centavos, valorNoBanco: Centavos | null) => Promise<void>;
  onEscolherEstouro: (fechamento: string, resposta: RespostaDoEstouro) => Promise<void>;
  /** Pergunta do domingo, uma vez por semana (Meu uso). */
  perguntarDoBanco: boolean;
  onResponderDoBanco: (resposta: RespostaDoBanco) => Promise<void>;
  /** Até três Lojas para lançar com um toque e o valor. */
  lojas: readonly LojaFrequente[];
  onLancarLoja: (loja: LojaFrequente) => void;
  /** Pagamentos do Apple Pay que expiraram na ponte e a pessoa ainda não viu. */
  pagamentosPerdidos: number;
  onDispensarPerdidos: () => void;
  /** Dia da última conferência com o banco no Cartão padrão. */
  conferidoEm: string | null;
  onConferir: () => void;
  /** Sexta às 18h até domingo, com algum passo pendente. */
  checkinAberto: boolean;
  onCheckin: () => void;
  previsao: PrevisaoDeFatura | null;
  onFatura: () => void;
  /** Compras guardadas pela regra das 24 horas que já podem ser decididas. */
  comprasParaLembrar: readonly CompraEmEspera[];
  onResolverCompra: (id: string) => void;
}

/** Tudo o que decide uma compra, sem rolar: o fato, o número, as Lojas, os últimos gastos e a Fatura. */
export function Inicio(p: Props) {
  const { semana, fato, previsao } = p;
  const discreto = useModoDiscreto();
  const [acertando, setAcertando] = useState(false);
  const [revendoEstouro, setRevendoEstouro] = useState(false);

  if (!semana || !fato) {
    return p.semPlano ? (
      <main className="tela" style={{ textAlign: 'center' }}>
        <img className="capi" src={`${import.meta.env.BASE_URL}capi/capi-caderno.png`} alt="" style={{ height: 180, margin: '40px auto 16px' }} />
        <h1 className="titulo-grande">Quanto posso gastar<br /><span className="texto-2">nesta semana?</span></h1>
        <p className="texto-2" style={{ margin: '12px auto 20px', maxWidth: 300 }}>Responda poucas perguntas e eu mostro o número.</p>
        <div style={{ margin: '0 16px' }}>
          <button type="button" className="botao-principal" onClick={p.onMontarPlano}>Começar<span className="seta"><Icone nome="seta" tamanho={18} traco={2} /></span></button>
        </div>
      </main>
    ) : <main className="tela" />;
  }

  const ultimos = p.lancamentos.filter((l) => l.data <= hoje())
    .sort((a, b) => (b.data + b.criadoEm).localeCompare(a.data + a.criadoEm)).slice(0, 2);
  const dias = previsao?.diasAteFechamento ?? 0;
  const fecha = dias === 0 ? 'Fecha hoje' : dias === 1 ? 'Fecha amanhã' : `Fecha em ${dias} dias`;
  const perdidos = p.pagamentosPerdidos;

  return (
    <main className="tela inicio">
      <FraseDaCapi fato={fato} />

      <div className="cartao-com-olho">
        <CartaoDaSemana semana={semana} onAcertar={() => setAcertando(true)} onReverEstouro={() => setRevendoEstouro(true)} />
        <button type="button" className="olho-do-cartao" aria-pressed={discreto} onClick={p.onAlternarDiscreto}
          aria-label={discreto ? 'Mostrar valores' : 'Esconder valores (modo discreto)'}>
          <Icone nome={discreto ? 'olhoFechado' : 'olho'} />
        </button>
      </div>

      {(acertando || !semana.limiteConfirmado) && (
        <AcertarSemana semana={semana} nomeDoCartao={p.nomeDoCartao} onFechar={acertando ? () => setAcertando(false) : undefined}
          onSalvar={async (limite, valorNoBanco) => { await p.onAcertarSemana(limite, valorNoBanco); setAcertando(false); }} />
      )}
      {semana.estouro && (revendoEstouro || !semana.estouro.resposta) && (
        <PerguntaDoEstouro estouro={semana.estouro} onEscolher={async (r) => { await p.onEscolherEstouro(semana.estouro!.fechamento, r); setRevendoEstouro(false); }} />
      )}
      {perdidos > 0 && (
        <section className="aviso aviso-com-acoes" role="status" style={{ margin: '12px 16px 0' }}>
          <span className="aviso-texto"><b>{perdidos === 1 ? '1 pagamento não chegou a tempo.' : `${perdidos} pagamentos não chegaram a tempo.`}</b> A ponte guarda por 48 horas. Confira com o banco para achar o que falta.</span>
          <span className="acoes-do-aviso">
            <button type="button" className="link" onClick={p.onDispensarPerdidos}>Já vi</button>
            <button type="button" className="link" onClick={() => { p.onDispensarPerdidos(); p.onConferir(); }}>Conferir</button>
          </span>
        </section>
      )}

      {p.lojas.length > 0 && !acertando && (
        <div className="lojas-frequentes" role="group" aria-label="Lançar em uma Loja frequente">
          {p.lojas.map((l) => <button key={l.loja} type="button" onClick={() => p.onLancarLoja(l)}>{l.loja}</button>)}
        </div>
      )}

      {p.checkinAberto && !acertando ? (
        <button type="button" className="linha-conferir" onClick={p.onCheckin}>
          <Icone nome="check" tamanho={18} />
          <span className="titulo">Check-in do fim de semana</span>
          <span className="rotulo">Uns 5 minutos</span>
        </button>
      ) : semana.limiteConfirmado && semana.ciclo.doCartao && !acertando && (
        <button type="button" className="linha-conferir" onClick={p.onConferir}>
          <Icone nome="check" tamanho={18} />
          <span className="titulo">Conferir com o banco</span>
          <span className="rotulo">{p.conferidoEm ? `Última: ${rotuloDaData(p.conferidoEm)}` : 'Ainda não conferi'}</span>
        </button>
      )}

      {p.convidarAImportar && (
        <section className="cartao" aria-label="Importar a última Fatura">
          <h2 className="titulo">Quer me ensinar suas Lojas?</h2>
          <p className="texto-2" style={{ margin: '4px 0 12px' }}>Com o PDF da última Fatura eu já conheço onde você compra. Ele é lido aqui e não fica guardado.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="chip" style={{ flex: 1 }} onClick={p.onDispensarConvite}>Agora não</button>
            <button type="button" className="chip" aria-pressed="true" style={{ flex: 1 }} onClick={p.onImportar}>Importar o PDF</button>
          </div>
        </section>
      )}
      {p.perguntarDoBanco && (
        <section className="cartao" aria-label="Pergunta da semana">
          <h2 className="titulo">Nesta semana, olhou aqui antes do banco?</h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {RESPOSTAS_DO_BANCO.map(([id, nome]) => <button key={id} type="button" className="chip" onClick={() => void p.onResponderDoBanco(id)}>{nome}</button>)}
          </div>
        </section>
      )}
      {p.comprasParaLembrar.map((c) => (
        <section key={c.id} className="cartao">
          <h2 className="titulo">Já passaram 24 horas: ainda quer {c.descricao}?</h2>
          <p className="texto-2" style={{ margin: '4px 0 10px' }}><Valor centavos={c.preco} />{c.parcelas > 1 ? ` em ${c.parcelas}x` : ' à vista'}.</p>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="chip" style={{ flex: 1 }} onClick={() => p.onResolverCompra(c.id)}>Desisti</button>
            <button type="button" className="chip" aria-pressed="true" style={{ flex: 1 }} onClick={() => { p.onResolverCompra(c.id); p.onLancar(); }}>Comprei, lançar</button>
          </div>
        </section>
      ))}

      {ultimos.length > 0 ? (
        <section className="cartao lista ultimos-gastos" aria-label="Últimos gastos">
          <ul>{ultimos.map((l) => <ItemDeGasto key={l.id} lancamento={l} categorias={p.categorias} onEditar={p.onEditar} />)}</ul>
          <button type="button" className="link" onClick={p.onVerGastos}>Ver todos os gastos</button>
        </section>
      ) : <p className="texto-2" style={{ margin: '16px 24px 0' }}>Toque no + e escreva algo como "ifood 42".</p>}

      <button type="button" className="linha-da-fatura" onClick={p.onFatura}>
        {previsao ? (
          <>
            <span><span className="titulo">Fatura de {nomeDoMes(previsao.ciclo.vencimento.slice(0, 7))}</span><span className="rotulo">{fecha}</span></span>
            <span className="num"><span className="titulo"><Valor centavos={previsao.total} semCentavos /></span><span className="rotulo">de <Valor centavos={semana.limite} semCentavos /></span></span>
          </>
        ) : (
          <>
            <span><span className="titulo">Cadastrar meu cartão</span><span className="rotulo">A semana passa a seguir a sua Fatura</span></span>
            <Icone nome="seta" tamanho={18} />
          </>
        )}
      </button>
      <p className="rotulo aviso-educativo">Educativo. Não é recomendação de investimento.</p>
    </main>
  );
}

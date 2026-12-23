import { useState } from 'react';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { Icone } from '../componentes/Icone';
import type { Categoria } from '../dominio/categorias';
import type { DatasDoCartao, PrevisaoDeFatura, PrevisaoDoCartao } from '../motor/previsao';
import { rascunhoCompleto, type CartoesDoUsuario, type RascunhoDoCartao } from '../dominio/cartao';
import { CamposDoCartao } from '../componentes/CamposDoCartao';
import { Valor } from './discreto';
import { nomeDaLoja, nomeDoMes } from './formato';
import { navegar, voltar } from './rotas';
import { Evolucao } from './Evolucao';
import type { EvolucaoDaFatura } from '../motor/evolucao';

/** Valor do seletor que mostra todos os cartões somados. */
export const TODOS_OS_CARTOES = 'todos';

interface Props {
  /** A previsão somada de todos os cartões. */
  previsao: PrevisaoDeFatura | null;
  previsoes: readonly PrevisaoDoCartao[];
  cartoes: CartoesDoUsuario;
  /** O cartão escolhido no seletor, ou TODOS_OS_CARTOES. */
  selecionado: string;
  onSelecionar: (id: string) => void;
  /** Últimos 6 meses por Grupo; nulo antes do Onboarding. */
  evolucao?: EvolucaoDaFatura | null;
  categorias: readonly Categoria[];
  onSalvarCartao: (cartao: DatasDoCartao) => void;
  /** Sem cartão: cria o primeiro (Principal e padrão). */
  onCriarCartao: (rascunho: RascunhoDoCartao & DatasDoCartao) => void;
}

const dia = (v: string) => Math.min(31, Math.max(1, Number(v) || 1));

function FormCartao({ inicial, onSalvar }: { inicial?: DatasDoCartao; onSalvar: (c: DatasDoCartao) => void }) {
  const [fechamento, setFechamento] = useState(inicial?.diaDeFechamento ?? 5);
  const [vencimento, setVencimento] = useState(inicial?.diaDeVencimento ?? 15);
  return (
    <div className="linha-form">
      <div className="linha-dupla">
        <label className="rotulo">Fecha no dia
          <input className="seletor num" type="number" min={1} max={31} value={fechamento} onChange={(e) => setFechamento(dia(e.target.value))} />
        </label>
        <label className="rotulo">Vence no dia
          <input className="seletor num" type="number" min={1} max={31} value={vencimento} onChange={(e) => setVencimento(dia(e.target.value))} />
        </label>
      </div>
      <button type="button" className="chip" aria-pressed="true" onClick={() => onSalvar({ diaDeFechamento: fechamento, diaDeVencimento: vencimento })}>Salvar</button>
    </div>
  );
}

/** Tela de número: sem Capi (DESIGN.md). */
/** Sem cartão cadastrado: o passo guiado com nome, fechamento e vencimento. */
function PrimeiroCartao({ onCriar }: { onCriar: Props['onCriarCartao'] }) {
  const [r, setR] = useState<RascunhoDoCartao>({ nome: '', diaDeFechamento: null, diaDeVencimento: null });
  const pronto = rascunhoCompleto(r);
  return (
    <section className="cartao" style={{ margin: 0 }} aria-labelledby="primeiro-cartao">
      <h2 className="titulo" id="primeiro-cartao">Cadastre seu cartão de crédito</h2>
      <p className="rotulo" style={{ margin: '2px 0 14px' }}>Três respostas e eu separo o que entra nesta fatura e o que fica para a próxima.</p>
      <CamposDoCartao valor={r} onMudar={setR} />
      <button type="button" className="botao-principal" style={{ marginTop: 18 }} disabled={!pronto} onClick={() => pronto && onCriar(r)}>
        Salvar cartão
        <span className="seta"><Icone nome="check" tamanho={18} traco={2} /></span>
      </button>
    </section>
  );
}

export function Fatura({ previsao: total, previsoes, cartoes, selecionado, onSelecionar, evolucao, categorias, onSalvarCartao, onCriarCartao }: Props) {
  const [editando, setEditando] = useState(false);
  const cartao = cartoes.cartoes.find((c) => c.id === cartoes.padrao);
  const varios = cartoes.cartoes.length > 1;
  const doCartao = varios ? previsoes.find((p) => p.cartaoId === selecionado) : undefined;
  const todos = varios && !doCartao;
  const previsao = doCartao?.previsao ?? total;
  const fechaEm = (dias: number) => (dias === 0 ? 'hoje' : dias === 1 ? 'amanhã' : `em ${dias} dias`);
  const nome = (id: string) => categorias.find((c) => c.id === id)?.nome ?? 'Outros';
  const mes = previsao ? nomeDoMes(previsao.ciclo.vencimento.slice(0, 7)) : '';
  const ddmm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const verLancamentos = () => navegar('lancamentos-da-fatura');

  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1={todos ? 'Faturas' : previsao ? `Fatura de ${mes}` : 'Fatura'} linha2={todos ? 'de todos os cartões' : doCartao ? doCartao.nome : 'prevista'}
        onVoltar={() => voltar('inicio')} />
      <Folha>
        {varios && (
          <div className="chips" role="group" aria-label="Cartão" style={{ marginBottom: 12 }}>
            {[{ id: TODOS_OS_CARTOES, nome: 'Todos' }, ...cartoes.cartoes].map((c) => (
              <button key={c.id} type="button" className="chip" aria-pressed={todos ? c.id === TODOS_OS_CARTOES : c.id === selecionado}
                onClick={() => onSelecionar(c.id)}>{c.nome}</button>
            ))}
          </div>
        )}
        {!cartao ? <PrimeiroCartao onCriar={onCriarCartao} /> : editando && !varios ? (
          <section className="cartao" style={{ margin: 0 }}>
            <h2 className="titulo">Datas do seu cartão</h2>
            <p className="rotulo" style={{ margin: '2px 0 10px' }}>Com o dia de fechamento eu separo o que entra nesta fatura e o que fica para a próxima.</p>
            <FormCartao inicial={cartao} onSalvar={(c) => { onSalvarCartao(c); setEditando(false); }} />
          </section>
        ) : previsao && (
          <>
            <section className="cartao-destaque" style={{ margin: 0 }}>
              <div className="sub">{todos ? `Soma de ${previsoes.length} cartões` : `Fecha ${fechaEm(previsao.diasAteFechamento)}`}</div>
              <div className="num numero-grande"><Valor centavos={previsao.total} /></div>
              {!todos && (
                <div className="sub" style={{ marginTop: 2 }}>
                  Compras de {ddmm(previsao.ciclo.de)} a {ddmm(previsao.ciclo.ate)} · vence {ddmm(previsao.ciclo.vencimento)}
                </div>
              )}
            </section>
            {todos && (
              <section className="cartao" style={{ margin: '12px 0 0' }} aria-labelledby="por-cartao">
                <h2 className="titulo" id="por-cartao">Por cartão</h2>
                <ul className="lista-categorias">
                  {previsoes.map((p) => (
                    <li key={p.cartaoId}>
                      <button type="button" className="item-lancamento" onClick={() => onSelecionar(p.cartaoId)}>
                        <span className="item-texto">
                          <span className="item-loja">{p.nome}</span>
                          <span className="rotulo">Fecha {fechaEm(p.previsao.diasAteFechamento)} · vence {ddmm(p.previsao.ciclo.vencimento)}</span>
                        </span>
                        <span className="num item-valor"><Valor centavos={p.previsao.total} /></span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {previsao.porCategoria.length === 0 ? (
              <section className="cartao" style={{ margin: '12px 0 0' }}><p className="texto-2" style={{ margin: 0 }}>Nada no cartão neste ciclo ainda.</p></section>
            ) : (
              <section className="cartao cartao-categorias-da-fatura" aria-labelledby="por-categoria">
                <h2 className="titulo" id="por-categoria">
                  {todos ? 'Por Categoria' : (
                    <button type="button" onClick={verLancamentos} className="abrir-categorias-da-fatura">
                      Por Categoria <Icone nome="seta" tamanho={18} />
                    </button>
                  )}
                </h2>
                <ul className="lista-divisao">
                  {previsao.porCategoria.map((c) => (
                    <li key={c.categoriaId}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <span style={{ fontWeight: 600 }}>{nome(c.categoriaId)}</span>
                        <span className="num" style={{ fontWeight: 600 }}><Valor centavos={c.total} /></span>
                      </div>
                      <div className="barra-progresso" aria-hidden="true"><div style={{ width: `${previsao.total > 0 ? (c.total / previsao.total) * 100 : 0}%` }} /></div>
                      <ul className="lojas-da-categoria">
                        {c.lojas.map((l) => (
                          <li key={l.loja}><span>{nomeDaLoja(l.loja)}</span><span className="num"><Valor centavos={l.total} /></span></li>
                        ))}
                      </ul>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!todos && <button type="button" className="botao-secundario" style={{ marginTop: 12 }} onClick={verLancamentos}>Ver lançamentos</button>}
            <button type="button" className="botao-secundario" style={{ marginTop: 12 }} onClick={() => navegar('conferir')}>Conferir com o banco</button>
            <button type="button" className="botao-secundario" style={{ marginTop: 12 }} onClick={() => navegar('importar-fatura')}>Importar PDF da fatura</button>
            <button type="button" className="botao-secundario" style={{ marginTop: 12 }} onClick={() => navegar('assinaturas')}>Assinaturas</button>
            {evolucao && !doCartao && <Evolucao evolucao={evolucao} />}
            <p className="rotulo" style={{ margin: '12px 8px 0' }}>
              Soma os gastos do ciclo no cartão, as próximas parcelas, as assinaturas e os Fixos no cartão que ainda vão cair. Os números valem até o último lançamento.
            </p>
            {varios
              ? <button type="button" className="link" style={{ width: 'auto', marginLeft: 8 }} onClick={() => navegar('cartoes')}>Editar os cartões</button>
              : <button type="button" className="link" style={{ width: 'auto', marginLeft: 8 }} onClick={() => setEditando(true)}>Mudar as datas do cartão</button>}
          </>
        )}
      </Folha>
    </main>
  );
}

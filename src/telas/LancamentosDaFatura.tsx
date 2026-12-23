import { useState } from 'react';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import type { Categoria } from '../dominio/categorias';
import type { Lancamento, OrigemDoLancamento } from '../dominio/lancamento';
import { filtrarLancamentosDaFatura, type ciclosDosLancamentos, type OrdemDosLancamentos } from '../motor/previsao';
import { Valor } from './discreto';
import { nomeDoMes } from './formato';
import { voltar } from './rotas';

interface Props {
  ciclos: ReturnType<typeof ciclosDosLancamentos> | null;
  categorias: readonly Categoria[];
  mensagem: string;
  onEditar: (lancamento: Lancamento) => void;
  /** Nome do cartão, quando há mais de um. */
  cartao?: string;
}

const origens: Record<OrigemDoLancamento, string> = { manual: 'Manual', applepay: 'Apple Pay', importacao: 'Importação' };
const dataCurta = (data: string) => `${data.slice(8, 10)}/${data.slice(5, 7)}/${data.slice(0, 4)}`;

export function LancamentosDaFatura({ ciclos, categorias, mensagem, onEditar, cartao }: Props) {
  const [fechamento, setFechamento] = useState('');
  const [escolhidas, setEscolhidas] = useState<string[]>([]);
  const [ordem, setOrdem] = useState<OrdemDosLancamentos>('recente');
  const ciclo = ciclos?.find((c) => c.ate === fechamento) ?? ciclos?.[0];
  const lancamentos = ciclo?.lancamentos ?? [];
  const nomeDaCategoria = (id: string) => categorias.find((c) => c.id === id)?.nome ?? 'Outros';
  const opcoes = [...new Set([...lancamentos.map((l) => l.categoriaId), ...escolhidas])]
    .sort((a, b) => nomeDaCategoria(a).localeCompare(nomeDaCategoria(b), 'pt-BR'));
  const { lista, total } = filtrarLancamentosDaFatura(lancamentos, escolhidas, ordem);

  function alternarCategoria(id: string) {
    setEscolhidas((atuais) => atuais.includes(id) ? atuais.filter((c) => c !== id) : [...atuais, id]);
  }

  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Lançamentos" linha2={cartao ? `da fatura do ${cartao}` : 'da fatura'} onVoltar={() => voltar('fatura')} />
      <Folha>
        {ciclo ? (
          <div className="linha-form lancamentos-da-fatura">
            <section className="cartao-destaque" aria-live="polite">
              <div className="sub">Total do filtro</div>
              <div className="num numero-grande"><Valor centavos={total} /></div>
            </section>

            <section className="cartao linha-form" aria-label="Filtros dos lançamentos">
              <label className="rotulo">Mês da fatura
                <select className="seletor" value={ciclo.ate} onChange={(e) => { setFechamento(e.target.value); setEscolhidas([]); }}>
                  {ciclos?.map((c, i) => (
                    <option key={c.ate} value={c.ate}>
                      {nomeDoMes(c.vencimento)} de {c.vencimento.slice(0, 4)}{i === 0 ? ' · ciclo atual' : ''}
                    </option>
                  ))}
                </select>
              </label>
              <p className="rotulo" style={{ margin: 0 }}>Compras de {dataCurta(ciclo.de)} a {dataCurta(ciclo.ate)}</p>
              <details className="filtros-recolhidos">
                <summary className="link">Filtrar e ordenar{escolhidas.length > 0 ? ` (${escolhidas.length})` : ''}</summary>
              <div className="linha-form" role="group" aria-label="Categoria">
                <span className="rotulo">Categoria</span>
                <div className="chips">
                  <button type="button" className="chip" aria-pressed={escolhidas.length === 0} onClick={() => setEscolhidas([])}>Todas</button>
                  {opcoes.map((id) => (
                    <button key={id} type="button" className="chip" aria-pressed={escolhidas.includes(id)}
                      onClick={() => alternarCategoria(id)}>{nomeDaCategoria(id)}</button>
                  ))}
                </div>
              </div>
              <label className="rotulo">Ordenar por
                <select className="seletor" value={ordem} onChange={(e) => setOrdem(e.target.value as OrdemDosLancamentos)}>
                  <option value="recente">Data mais recente</option>
                  <option value="antiga">Data mais antiga</option>
                  <option value="maior">Maior valor</option>
                  <option value="menor">Menor valor</option>
                </select>
              </label>
              </details>
            </section>

            <section className="cartao lista" aria-label="Lançamentos filtrados">
              {lista.length === 0 ? (
                <div className="fatura-sem-lancamentos">
                  <img className="capi" src={`${import.meta.env.BASE_URL}capi/capi-caderno.png`} alt="" />
                  <p>{escolhidas.length ? 'Não encontrei lançamentos nas Categorias escolhidas.' : 'Ainda não encontrei lançamentos neste ciclo.'}</p>
                </div>
              ) : (
                <ul>
                  {lista.map((l) => {
                    const loja = l.loja.trim();
                    return (
                      <li key={l.id}>
                        <button type="button" className="item-lancamento" onClick={() => onEditar(l)}>
                          <span className="item-texto">
                            <span className="item-loja">{!loja || loja === 'Sem nome' ? 'Sem loja' : loja}</span>
                            <span className="rotulo">{l.semCategoria ? <span className="escolher-categoria">Escolher Categoria</span> : nomeDaCategoria(l.categoriaId)}</span>
                            <span className="rotulo">
                              <time dateTime={l.data}>{dataCurta(l.data)}</time> · {origens[l.origem]}
                              {l.parcela && ` · Parcela ${l.parcela.atual}/${l.parcela.total}`}
                            </span>
                          </span>
                          <span className="item-valor num"><Valor centavos={l.valor} /></span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>
        ) : <p className="cartao texto-2" role="status">{mensagem}</p>}
      </Folha>
    </main>
  );
}

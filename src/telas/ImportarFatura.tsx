import { useState } from 'react';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { Icone } from '../componentes/Icone';
import type { Categoria } from '../dominio/categorias';
import type { Fatura, LinhaDeFatura } from '../dominio/fatura';
import type { Lancamento } from '../dominio/lancamento';
import {
  confirmarImportacao, type ConfirmacaoDaImportacao, type EscolhasDaImportacao, type ItemDaImportacao, type RevisaoDaImportacao,
} from '../conciliacao/importacao';
import { lerPaginasDoArquivo } from '../importador/abrirPdf';
import { lerFaturaPicPay, type ErroDeLeitura, type LeituraDaFatura } from '../importador/picpayPdf';
import { Valor } from './discreto';
import { nomeDaLoja } from './formato';
import { navegar } from './rotas';

type Confirmada = Extract<ConfirmacaoDaImportacao, { pronto: true }>;

interface Props {
  /** Ids das Faturas já importadas, para avisar que importar de novo não duplica. */
  idsImportados: readonly string[];
  categorias: readonly Categoria[];
  /** Junta a Fatura lida com os Lançamentos e Fixos do aparelho. Não grava nada. */
  prepararRevisao: (fatura: Fatura) => Promise<RevisaoDaImportacao>;
  /** Grava o que o Usuário confirmou. */
  onConfirmar: (confirmada: Confirmada) => Promise<void>;
}

type Estado =
  | { etapa: 'escolher' }
  | { etapa: 'lendo' }
  | { etapa: 'falhou' }
  | { etapa: 'revisar'; leitura: LeituraDaFatura; revisao: RevisaoDaImportacao | null; gravando?: boolean; erroAoGravar?: boolean }
  | { etapa: 'importada'; novos: number; juntados: number };

const dataCurta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const dataLonga = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const ORIGEM: Record<Lancamento['origem'], string> = { manual: 'lançado à mão', applepay: 'Apple Pay', importacao: 'importação' };

function MensagemDeErro({ erro }: { erro: ErroDeLeitura }) {
  switch (erro.tipo) {
    case 'sem-fechamento': return <>Não achei a data de fechamento. Confira se o PDF é a fatura do PicPay.</>;
    case 'sem-lancamentos': return <>Não achei nenhum lançamento no PDF.</>;
    case 'sem-total': return <>Não achei o Total geral dos lançamentos.</>;
    case 'linha-nao-reconhecida': return <>Não entendi a linha “{erro.texto}”.</>;
    case 'subtotal': return <>{erro.secao}: somei <Valor centavos={erro.lido} />, mas o subtotal impresso é <Valor centavos={erro.impresso} />.</>;
    case 'total': return <>Somei <Valor centavos={erro.lido} />, mas o Total geral impresso é <Valor centavos={erro.impresso} />.</>;
  }
}

function detalheDaLinha(l: LinhaDeFatura): string {
  const partes = [dataCurta(l.data)];
  if (l.parcela) partes.push(`Parcela ${l.parcela.atual}/${l.parcela.total}`);
  if (l.tipo === 'iof') partes.push('IOF');
  if (l.tipo === 'estorno') partes.push('Estorno');
  if (l.tipo === 'encargo') partes.push('Encargo');
  if (l.emDolar) partes.push('Compra em dólar');
  return partes.join(' · ');
}

function Linha({ linha, extra, children }: { linha: LinhaDeFatura; extra?: string; children?: React.ReactNode }) {
  return (
    <li className="linha-form" style={{ padding: '10px 0', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
        <span className="item-texto">
          <span className="item-loja">{nomeDaLoja(linha.loja)}</span>
          <span className="rotulo">{detalheDaLinha(linha)}{extra ? ` · ${extra}` : ''}</span>
        </span>
        <span className="item-valor num" style={linha.tipo === 'estorno' ? { color: 'var(--ok)' } : undefined}>
          {linha.tipo === 'estorno' && '− '}<Valor centavos={linha.valor} />
        </span>
      </div>
      {children}
    </li>
  );
}

/** Importação do PDF da Fatura do PicPay, com Revisar e Conciliação antes de gravar. Tela de número: sem Capi. */
export function ImportarFatura({ idsImportados, categorias, prepararRevisao, onConfirmar }: Props) {
  const [estado, setEstado] = useState<Estado>({ etapa: 'escolher' });
  const [escolhas, setEscolhas] = useState<EscolhasDaImportacao>({ categorias: {}, duvidosas: {} });

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setEstado({ etapa: 'lendo' });
    setEscolhas({ categorias: {}, duvidosas: {} });
    try {
      const leitura = lerFaturaPicPay(await lerPaginasDoArquivo(arquivo));
      // Só concilia o que bateu com o PDF: com erro, nada segue adiante.
      const revisao = leitura.fatura && leitura.erros.length === 0 ? await prepararRevisao(leitura.fatura) : null;
      setEstado({ etapa: 'revisar', leitura, revisao });
    } catch {
      setEstado({ etapa: 'falhou' });
    }
  }

  const revisar = estado.etapa === 'revisar' ? estado : null;
  const leitura = revisar?.leitura ?? null;
  const revisao = revisar?.revisao ?? null;
  const confirmacao = revisao ? confirmarImportacao(revisao, escolhas) : null;

  async function confirmar() {
    if (!revisar || !confirmacao?.pronto) return;
    setEstado({ ...revisar, gravando: true, erroAoGravar: false });
    try {
      await onConfirmar(confirmacao);
      const novos = confirmacao.lancamentos.filter((l) => l.origem === 'importacao').length;
      setEstado({ etapa: 'importada', novos, juntados: confirmacao.lancamentos.length - novos });
    } catch {
      setEstado({ ...revisar, gravando: false, erroAoGravar: true });
    }
  }

  const escolherCategoria = (linhaId: string, categoriaId: string) =>
    setEscolhas((e) => ({ ...e, categorias: { ...e.categorias, [linhaId]: categoriaId } }));
  const escolherDuvidosa = (linhaId: string, resposta: 'mesmo' | 'outro') =>
    setEscolhas((e) => ({ ...e, duvidosas: { ...e.duvidosas, [linhaId]: resposta } }));

  const doTipo = <T extends ItemDaImportacao['tipo']>(tipo: T) =>
    (revisao?.itens ?? []).filter((i): i is Extract<ItemDaImportacao, { tipo: T }> => i.tipo === tipo);
  const duvidosas = doTipo('duvidosa');
  const novos = doTipo('novo');
  const jaLancados = doTipo('ja-lancado');
  const jaImportados = doTipo('ja-importado');
  const estornos = doTipo('estorno');
  const estornosSemPar = doTipo('estorno-sem-par');
  const nomeDaCategoria = (id: string | undefined) => categorias.find((c) => c.id === id)?.nome ?? 'Outros';
  const faltam = confirmacao && !confirmacao.pronto ? confirmacao.faltam.length : 0;
  const aGravar = confirmacao?.pronto ? confirmacao.lancamentos.length : 0;

  const seletorDeCategoria = (linha: LinhaDeFatura, sugerida: string | null) => (
    <label className="rotulo" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {sugerida ? 'Categoria sugerida' : 'Sem sugestão: escolha a Categoria'}
      <select className="seletor" value={escolhas.categorias[linha.id] ?? sugerida ?? 'outros'} onChange={(e) => escolherCategoria(linha.id, e.target.value)}>
        {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
      </select>
    </label>
  );

  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Importar fatura" linha2={leitura ? 'revisar' : 'PDF do PicPay'} onVoltar={() => navegar('fatura')} />
      <Folha>
        {estado.etapa === 'importada' ? (
          <section className="cartao linha-form" style={{ margin: 0 }} role="status">
            <h2 className="titulo">Fatura importada</h2>
            <p className="texto-2" style={{ margin: 0 }}>
              {estado.novos} {estado.novos === 1 ? 'Lançamento novo' : 'Lançamentos novos'} e {estado.juntados} {estado.juntados === 1 ? 'juntado' : 'juntados'} com o que você já tinha lançado. O PDF não ficou guardado.
            </p>
            <button type="button" className="botao-principal" onClick={() => navegar('fatura')}>
              Ver a Fatura
              <span className="seta"><Icone nome="seta" tamanho={18} traco={2} /></span>
            </button>
          </section>
        ) : (
          <section className="cartao linha-form" style={{ margin: 0 }} aria-label="Escolher o PDF">
            <h2 className="titulo">PDF da fatura do PicPay</h2>
            <p className="rotulo" style={{ margin: 0 }}>Eu leio o PDF aqui no aparelho. Ele não é enviado para lugar nenhum e não fica guardado: só os lançamentos.</p>
            <label className="chip" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              {leitura ? 'Escolher outro PDF' : 'Escolher PDF'}
              <input type="file" accept="application/pdf,.pdf" className="so-leitor" disabled={estado.etapa === 'lendo' || !!revisar?.gravando}
                onChange={(e) => { void escolher(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {estado.etapa === 'lendo' && <p className="rotulo" role="status" style={{ margin: 0 }}>Lendo o PDF…</p>}
            {estado.etapa === 'falhou' && (
              <p role="alert" style={{ margin: 0, color: 'var(--bad)', fontWeight: 600 }}>Não consegui abrir este arquivo. Confira se é o PDF da fatura, sem senha.</p>
            )}
          </section>
        )}

        {leitura && revisar && (
          <>
            {leitura.erros.length > 0 && (
              <section className="cartao linha-form" style={{ margin: '12px 0 0', background: 'var(--badsf)' }} role="alert" aria-label="Erros da leitura">
                <h2 className="titulo" style={{ color: 'var(--bad)' }}>Os números não batem</h2>
                <p className="rotulo" style={{ margin: 0 }}>Para não importar nada errado, esta fatura não vai entrar. Confira se o PDF é a fatura completa do PicPay.</p>
                <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {leitura.erros.map((e, i) => <li key={i} className="texto-2" style={{ overflowWrap: 'anywhere' }}><MensagemDeErro erro={e} /></li>)}
                </ul>
              </section>
            )}

            {leitura.fatura && (
              <section className="cartao linha-form" style={{ margin: '12px 0 0' }} aria-label="Conferência">
                <h2 className="titulo">Revisar</h2>
                <p className="rotulo" style={{ margin: 0 }}>
                  Fecha em {dataLonga(leitura.fatura.fechamento)} · vence {dataLonga(leitura.fatura.vencimento)}
                </p>
                <ul className="lista-compra" style={{ margin: 0 }}>
                  {leitura.subtotais.map((s, i) => (
                    <li key={i}>
                      <span>{s.secao}</span>
                      <span className="num" style={{ color: s.lido === s.impresso ? undefined : 'var(--bad)' }}><Valor centavos={s.lido} /></span>
                    </li>
                  ))}
                  <li>
                    <span style={{ fontWeight: 600, color: 'var(--tx)' }}>Total geral</span>
                    <span className="num" style={{ fontWeight: 600, color: leitura.total.lido === leitura.total.impresso ? undefined : 'var(--bad)' }}><Valor centavos={leitura.total.lido} /></span>
                  </li>
                </ul>
                {revisao && (
                  <ul className="lista-compra" style={{ margin: 0 }} aria-label="Resumo da Conciliação">
                    <li><span>Novos</span><span className="num">{novos.length}</span></li>
                    <li><span>Já lançados</span><span className="num">{jaLancados.length}</span></li>
                    {estornos.length > 0 && <li><span>Estornos</span><span className="num">{estornos.length}</span></li>}
                    {duvidosas.length + estornosSemPar.length > 0 && <li><span>Pedem sua escolha</span><span className="num">{duvidosas.length + estornosSemPar.length}</span></li>}
                    {jaImportados.length > 0 && <li><span>Já importados antes</span><span className="num">{jaImportados.length}</span></li>}
                  </ul>
                )}
                {idsImportados.includes(leitura.fatura.id) && (
                  <p className="rotulo" style={{ margin: 0, color: 'var(--warn)', fontWeight: 600 }}>Esta fatura já foi importada. O que já entrou não se repete.</p>
                )}
                {revisar.erroAoGravar && <p role="alert" style={{ margin: 0, color: 'var(--bad)', fontWeight: 600 }}>Não consegui gravar. Nada foi salvo; tente de novo.</p>}
                <button type="button" className="botao-principal" disabled={!confirmacao?.pronto || !!revisar.gravando} onClick={() => void confirmar()}>
                  {revisar.gravando ? 'Gravando…'
                    : !revisao ? 'Não dá para importar'
                    : faltam > 0 ? `Falta escolher ${faltam}`
                    : aGravar > 0 ? 'Confirmar importação' : 'Confirmar'}
                  <span className="seta"><Icone nome="seta" tamanho={18} traco={2} /></span>
                </button>
                {revisao && <p className="rotulo" style={{ margin: 0 }}>Nada é gravado antes de você confirmar.</p>}
              </section>
            )}

            {duvidosas.length + estornosSemPar.length > 0 && (
              <section className="cartao lista" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-duvidosas">
                <h2 className="titulo" id="titulo-duvidosas">Pedem sua escolha</h2>
                <p className="rotulo" style={{ margin: '2px 0 0' }}>
                  {duvidosas.length > 0 && 'Mesmo valor e data de algo que você já lançou, mas com outro nome. '}
                  {estornosSemPar.length > 0 && 'Estornos sem a compra original: diga de qual Categoria o dinheiro volta.'}
                </p>
                <ul>
                  {estornosSemPar.map((s) => (
                    <Linha key={s.linha.id} linha={s.linha}>
                      <label className="rotulo" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        Não achei a compra nos 90 dias antes. Volta para qual Categoria?
                        <select className="seletor" value={escolhas.categorias[s.linha.id] ?? ''} onChange={(e) => escolherCategoria(s.linha.id, e.target.value)}>
                          <option value="" disabled>Escolha a Categoria</option>
                          {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                        </select>
                      </label>
                    </Linha>
                  ))}
                  {duvidosas.map((d) => {
                    const resposta = escolhas.duvidosas[d.linha.id];
                    return (
                      <Linha key={d.linha.id} linha={d.linha}>
                        <p className="rotulo" style={{ margin: 0 }}>
                          Parece com “{nomeDaLoja(d.lancamento.loja)}”, {ORIGEM[d.lancamento.origem]} em {dataCurta(d.lancamento.data)}.
                        </p>
                        <div className="chips" role="group" aria-label={`O que é ${nomeDaLoja(d.linha.loja)}`}>
                          <button type="button" className="chip" aria-pressed={resposta === 'mesmo'} onClick={() => escolherDuvidosa(d.linha.id, 'mesmo')}>É o mesmo gasto</button>
                          <button type="button" className="chip" aria-pressed={resposta === 'outro'} onClick={() => escolherDuvidosa(d.linha.id, 'outro')}>É outro gasto</button>
                        </div>
                        {resposta === 'outro' && seletorDeCategoria(d.linha, d.sugerida)}
                      </Linha>
                    );
                  })}
                </ul>
              </section>
            )}

            {estornos.length > 0 && (
              <section className="cartao lista" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-estornos">
                <h2 className="titulo" id="titulo-estornos">Estornos</h2>
                <p className="rotulo" style={{ margin: '2px 0 0' }}>O dinheiro volta para a Categoria da compra original e desconta do gasto dela.</p>
                <ul>
                  {estornos.map((s) => {
                    const daOriginal = s.original.linhaId ? (escolhas.categorias[s.original.linhaId] ?? novos.find((n) => n.linha.id === s.original.linhaId)?.sugerida ?? undefined) : s.original.categoriaId;
                    return (
                      <Linha key={s.linha.id} linha={s.linha} extra={`compra de ${dataCurta(s.original.data)}`}>
                        <label className="rotulo" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                          Volta para
                          <select className="seletor" value={escolhas.categorias[s.linha.id] ?? daOriginal ?? 'outros'} onChange={(e) => escolherCategoria(s.linha.id, e.target.value)}>
                            {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                          </select>
                        </label>
                        <span className="so-leitor">Categoria da compra original: {nomeDaCategoria(daOriginal)}</span>
                      </Linha>
                    );
                  })}
                </ul>
              </section>
            )}

            {novos.length > 0 && (
              <section className="cartao lista" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-novos">
                <h2 className="titulo" id="titulo-novos">Novos</h2>
                <p className="rotulo" style={{ margin: '2px 0 0' }}>Viram Lançamentos. Trocar a Categoria ensina o Capi a usar a mesma nas próximas vezes.</p>
                <ul>
                  {novos.map((n) => (
                    <Linha key={n.linha.id} linha={n.linha}>
                      {n.linha.tipo === 'iof' ? <p className="rotulo" style={{ margin: 0 }}>Entra em Outros.</p> : seletorDeCategoria(n.linha, n.sugerida)}
                    </Linha>
                  ))}
                </ul>
              </section>
            )}

            {jaLancados.length > 0 && (
              <section className="cartao lista" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-ja-lancados">
                <h2 className="titulo" id="titulo-ja-lancados">Já lançados</h2>
                <p className="rotulo" style={{ margin: '2px 0 0' }}>Já estavam no Capi. A data e o valor passam a ser os da fatura; a Categoria continua a sua.</p>
                <ul>
                  {jaLancados.map((j) => (
                    <Linha key={j.linha.id} linha={j.linha}
                      extra={j.fixo ? `Fixo ${j.fixo}` : j.lancamento ? `já lançado, ${ORIGEM[j.lancamento.origem]}` : 'já lançado'} />
                  ))}
                </ul>
              </section>
            )}

            {revisao && revisao.semPar.length > 0 && (
              <section className="cartao lista" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-sem-par">
                <h2 className="titulo" id="titulo-sem-par">Não achei na fatura</h2>
                <p className="rotulo" style={{ margin: '2px 0 0' }}>Você lançou, mas não aparecem neste PDF. Podem cair na próxima fatura ou ter sido pagos de outro jeito. Nada muda neles.</p>
                <ul>
                  {revisao.semPar.map((l) => (
                    <li key={l.id} className="item-lancamento">
                      <span className="item-texto">
                        <span className="item-loja">{nomeDaLoja(l.loja)}</span>
                        <span className="rotulo">{dataCurta(l.data)} · {ORIGEM[l.origem]}</span>
                      </span>
                      <span className="item-valor num"><Valor centavos={l.valor} /></span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {!revisao && leitura.fatura && leitura.fatura.linhas.length > 0 && (
              <section className="cartao lista" style={{ margin: '12px 0 0' }} aria-label="Linhas lidas">
                <ul>{leitura.fatura.linhas.map((l) => <Linha key={l.id} linha={l} />)}</ul>
              </section>
            )}
          </>
        )}
      </Folha>
    </main>
  );
}

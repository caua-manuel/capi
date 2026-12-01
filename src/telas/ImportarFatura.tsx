import { useState } from 'react';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { Icone } from '../componentes/Icone';
import type { Fatura, LinhaDeFatura } from '../dominio/fatura';
import { lerPaginasDoArquivo } from '../importador/abrirPdf';
import { lerFaturaPicPay, type ErroDeLeitura, type LeituraDaFatura } from '../importador/picpayPdf';
import { Valor } from './discreto';
import { navegar } from './rotas';

interface Props {
  /** Ids das Faturas já importadas, para avisar que importar de novo substitui. */
  idsImportados: readonly string[];
  onImportar: (fatura: Fatura) => Promise<void>;
}

type Estado =
  | { etapa: 'escolher' }
  | { etapa: 'lendo' }
  | { etapa: 'falhou' }
  | { etapa: 'revisar'; leitura: LeituraDaFatura }
  | { etapa: 'importando'; leitura: LeituraDaFatura }
  | { etapa: 'importada'; quantidade: number };

const dataCurta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const dataLonga = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;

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

/** Importação do PDF da Fatura do PicPay, com Revisar antes de salvar. Tela de número: sem Capi. */
export function ImportarFatura({ idsImportados, onImportar }: Props) {
  const [estado, setEstado] = useState<Estado>({ etapa: 'escolher' });

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setEstado({ etapa: 'lendo' });
    try {
      const leitura = lerFaturaPicPay(await lerPaginasDoArquivo(arquivo));
      setEstado({ etapa: 'revisar', leitura });
    } catch {
      setEstado({ etapa: 'falhou' });
    }
  }

  async function importar(leitura: LeituraDaFatura) {
    if (!leitura.fatura || leitura.erros.length) return;
    setEstado({ etapa: 'importando', leitura });
    try {
      await onImportar(leitura.fatura);
      setEstado({ etapa: 'importada', quantidade: leitura.fatura.linhas.length });
    } catch {
      setEstado({ etapa: 'revisar', leitura });
    }
  }

  const leitura = estado.etapa === 'revisar' || estado.etapa === 'importando' ? estado.leitura : null;
  const fatura = leitura?.fatura ?? null;
  const podeImportar = !!fatura && leitura!.erros.length === 0;

  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Importar fatura" linha2={leitura ? 'revisar' : 'PDF do PicPay'} onVoltar={() => navegar('fatura')} />
      <Folha>
        {estado.etapa === 'importada' ? (
          <section className="cartao linha-form" style={{ margin: 0 }} role="status">
            <h2 className="titulo">Fatura importada</h2>
            <p className="texto-2" style={{ margin: 0 }}>{estado.quantidade} {estado.quantidade === 1 ? 'linha entrou' : 'linhas entraram'} na Fatura. O PDF não ficou guardado.</p>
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
              <input type="file" accept="application/pdf,.pdf" className="so-leitor" disabled={estado.etapa === 'lendo' || estado.etapa === 'importando'}
                onChange={(e) => { void escolher(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {estado.etapa === 'lendo' && <p className="rotulo" role="status" style={{ margin: 0 }}>Lendo o PDF…</p>}
            {estado.etapa === 'falhou' && (
              <p role="alert" style={{ margin: 0, color: 'var(--bad)', fontWeight: 600 }}>Não consegui abrir este arquivo. Confira se é o PDF da fatura, sem senha.</p>
            )}
          </section>
        )}

        {leitura && (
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

            {fatura && (
              <section className="cartao linha-form" style={{ margin: '12px 0 0' }} aria-label="Conferência">
                <h2 className="titulo">Revisar</h2>
                <p className="rotulo" style={{ margin: 0 }}>
                  Fecha em {dataLonga(fatura.fechamento)} · vence {dataLonga(fatura.vencimento)}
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
                <p className="rotulo" style={{ margin: 0 }}>
                  {fatura.linhas.length} {fatura.linhas.length === 1 ? 'linha' : 'linhas'}
                  {leitura.pagamentosIgnorados > 0 && ' · pagamento da fatura anterior fica de fora'}
                  {podeImportar && ' · tudo bate com o PDF'}
                </p>
                {idsImportados.includes(fatura.id) && (
                  <p className="rotulo" style={{ margin: 0, color: 'var(--warn)', fontWeight: 600 }}>Esta fatura já foi importada. Importar de novo substitui, sem duplicar.</p>
                )}
                <button type="button" className="botao-principal" disabled={!podeImportar || estado.etapa === 'importando'} onClick={() => void importar(leitura)}>
                  {estado.etapa === 'importando' ? 'Importando…' : podeImportar ? 'Importar fatura' : 'Não dá para importar'}
                  <span className="seta"><Icone nome="seta" tamanho={18} traco={2} /></span>
                </button>
              </section>
            )}

            {fatura && fatura.linhas.length > 0 && (
              <section className="cartao lista" style={{ margin: '12px 0 0' }} aria-label="Linhas lidas">
                <ul>
                  {fatura.linhas.map((l) => (
                    <li key={l.id}>
                      <div className="item-lancamento">
                        <span className="item-texto">
                          <span className="item-loja">{l.loja}</span>
                          <span className="rotulo">{detalheDaLinha(l)}</span>
                        </span>
                        <span className="item-valor num" style={l.tipo === 'estorno' ? { color: 'var(--ok)' } : undefined}>
                          {l.tipo === 'estorno' && '− '}<Valor centavos={l.valor} />
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </Folha>
    </main>
  );
}

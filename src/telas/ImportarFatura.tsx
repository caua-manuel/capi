import { useState } from 'react';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { Icone } from '../componentes/Icone';
import type { Categoria } from '../dominio/categorias';
import type { Fatura, LinhaDeFatura, TipoDeLinha } from '../dominio/fatura';
import type { Lancamento } from '../dominio/lancamento';
import {
  confirmarImportacao, type ConfirmacaoDaImportacao, type EscolhasDaImportacao, type ItemDaImportacao, type RevisaoDaImportacao,
} from '../conciliacao/importacao';
import { lerPaginasDoArquivo } from '../importador/abrirPdf';
import { NOMES_DOS_BANCOS, conferirTotal, dataCompleta, montarFatura, somaDasLinhas, type Banco, type LinhaLida } from '../importador/generico';
import { lerFatura, type ResultadoDaLeitura } from '../importador/lerFatura';
import { cartaoDaFatura, novoCartaoDaFatura, NOVO_CARTAO, type Cartao, type CartoesDoUsuario } from '../dominio/cartao';
import { valorEmCentavos } from '../leitor/url';
import { lojasQueMaisPesaram } from '../motor/lojas';
import { Valor, useModoDiscreto } from './discreto';
import { centavosParaTexto, hoje, nomeDaLoja } from './formato';
import { navegar, voltar } from './rotas';

type Confirmada = Extract<ConfirmacaoDaImportacao, { pronto: true }>;

interface Props {
  /** Ids das Faturas já importadas, para avisar que importar de novo não duplica. */
  idsImportados: readonly string[];
  categorias: readonly Categoria[];
  /** Junta a Fatura lida com os Lançamentos e Fixos do aparelho. Não grava nada. */
  prepararRevisao: (fatura: Fatura) => Promise<RevisaoDaImportacao>;
  /** Os cartões, para escolher o da Fatura. O cartão entra no código dela, junto do fechamento. */
  cartoes: CartoesDoUsuario;
  /** Grava o que o Usuário confirmou. */
  /** `cartaoNovo` vem quando a Fatura é de um cartão que ainda não existe: grave-o antes. */
  onConfirmar: (confirmada: Confirmada, cartaoNovo?: Cartao) => Promise<void>;
}

/** O que a pessoa confere e corrige antes da Conciliação: banco, datas, total e linhas. */
interface Conferencia {
  resultado: ResultadoDaLeitura;
  banco: Banco;
  /** AAAA-MM-DD, ou vazio quando o PDF não trouxe e a pessoa ainda não escolheu. */
  fechamento: string;
  vencimento: string;
  total: string;
  linhas: LinhaLida[];
  /** Cartão escolhido pela pessoa; nulo segue a sugestão pelo banco. */
  cartao: string | null;
  /** Linha aberta para corrigir, 'nova' para adicionar, ou nulo. */
  editando: number | 'nova' | null;
}

type Estado =
  | { etapa: 'escolher' }
  | { etapa: 'lendo' }
  | { etapa: 'falhou' }
  | { etapa: 'conferir'; conferencia: Conferencia; preparando?: boolean; erroAoPreparar?: boolean }
  | { etapa: 'revisar'; conferencia: Conferencia; fatura: Fatura; cartaoNovo?: Cartao; revisao: RevisaoDaImportacao; gravando?: boolean; erroAoGravar?: boolean }
  | { etapa: 'importada'; novos: number; juntados: number; maiores: { loja: string; total: number }[] };

const dataCurta = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
const dataLonga = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
const ORIGEM: Record<Lancamento['origem'], string> = { manual: 'lançado à mão', applepay: 'Apple Pay', importacao: 'importação' };
const TIPOS: { tipo: TipoDeLinha; nome: string }[] = [
  { tipo: 'compra', nome: 'Compra' }, { tipo: 'estorno', nome: 'Estorno ou crédito' }, { tipo: 'iof', nome: 'IOF' }, { tipo: 'encargo', nome: 'Encargo' },
];
const BANCOS = Object.keys(NOMES_DOS_BANCOS) as Banco[];

function detalhes(l: Pick<LinhaDeFatura, 'parcela' | 'tipo' | 'emDolar'>, data: string): string {
  const partes = [data];
  if (l.parcela) partes.push(`Parcela ${l.parcela.atual}/${l.parcela.total}`);
  if (l.tipo === 'iof') partes.push('IOF');
  if (l.tipo === 'estorno') partes.push('Estorno');
  if (l.tipo === 'encargo') partes.push('Encargo');
  if (l.emDolar) partes.push('Compra em dólar');
  return partes.join(' · ');
}

/** A data da linha, AAAA-MM-DD; vazia quando falta o ano e ainda não há fechamento. */
function dataDaLinhaLida(l: LinhaLida, fechamento: string): string {
  if (l.ano) return dataCompleta(l, '');
  return fechamento ? dataCompleta(l, fechamento) : '';
}

const diaEMes = (l: LinhaLida) => `${String(l.dia).padStart(2, '0')}/${String(l.mes).padStart(2, '0')}`;

function ValorDaLinha({ tipo, valor }: { tipo: TipoDeLinha; valor: number }) {
  return (
    <span className="item-valor num" style={tipo === 'estorno' ? { color: 'var(--ok)' } : undefined}>
      {tipo === 'estorno' && '− '}<Valor centavos={valor} />
    </span>
  );
}

function Linha({ linha, extra, children }: { linha: LinhaDeFatura; extra?: string; children?: React.ReactNode }) {
  return (
    <li className="linha-form" style={{ padding: '10px 0', gap: 8 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
        <span className="item-texto">
          <span className="item-loja">{nomeDaLoja(linha.loja)}</span>
          <span className="rotulo">{detalhes(linha, dataCurta(linha.data))}{extra ? ` · ${extra}` : ''}</span>
        </span>
        <ValorDaLinha tipo={linha.tipo} valor={linha.valor} />
      </div>
      {children}
    </li>
  );
}

/** Corrige uma linha lida ou adiciona uma que faltou. */
function FormDaLinha({ inicial, dataInicial, onSalvar, onCancelar }: {
  inicial: LinhaLida | null; dataInicial: string; onSalvar: (l: LinhaLida) => void; onCancelar: () => void;
}) {
  const [data, setData] = useState(dataInicial);
  const [loja, setLoja] = useState(inicial?.loja ?? '');
  const [valor, setValor] = useState(inicial ? centavosParaTexto(inicial.valor) : '');
  const [tipo, setTipo] = useState<TipoDeLinha>(inicial?.tipo ?? 'compra');
  const centavos = valorEmCentavos(valor);
  const pode = /^\d{4}-\d{2}-\d{2}$/.test(data) && loja.trim() !== '' && centavos !== null;

  function salvar() {
    if (!pode || centavos === null) return;
    const linha: LinhaLida = {
      dia: Number(data.slice(8, 10)), mes: Number(data.slice(5, 7)), ano: Number(data.slice(0, 4)),
      loja: loja.replace(/\s+/g, ' ').trim(), valor: centavos, tipo,
    };
    if (inicial?.parcela) linha.parcela = inicial.parcela;
    if (inicial?.emDolar) linha.emDolar = true;
    onSalvar(linha);
  }

  return (
    <div className="linha-form" style={{ gap: 10, padding: '4px 0 8px' }}>
      <label className="linha-form rotulo">
        Loja
        <span className="campo"><input value={loja} onChange={(e) => setLoja(e.target.value)} placeholder="Nome na fatura" autoComplete="off" /></span>
      </label>
      <label className="linha-form rotulo">
        Valor em reais
        <span className="campo"><input value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" inputMode="decimal" autoComplete="off" /></span>
      </label>
      <label className="linha-data">
        <span className="rotulo" style={{ fontSize: 13 }}>Data da compra</span>
        <input type="date" value={data} onChange={(e) => setData(e.target.value)} />
      </label>
      <label className="rotulo" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Tipo
        <select className="seletor" value={tipo} onChange={(e) => setTipo(e.target.value as TipoDeLinha)}>
          {TIPOS.map((t) => <option key={t.tipo} value={t.tipo}>{t.nome}</option>)}
        </select>
      </label>
      <div className="chips">
        <button type="button" className="chip" aria-pressed disabled={!pode} onClick={salvar}>{inicial ? 'Salvar linha' : 'Adicionar linha'}</button>
        <button type="button" className="chip" onClick={onCancelar}>Cancelar</button>
      </div>
    </div>
  );
}

function novaConferencia(resultado: ResultadoDaLeitura): Conferencia {
  const l = resultado.leitura;
  return {
    resultado, banco: l.banco, fechamento: l.fechamento ?? '', vencimento: l.vencimento ?? '',
    total: l.totalSugerido !== null ? centavosParaTexto(l.totalSugerido) : '', linhas: l.linhas, cartao: null, editando: null,
  };
}

/** Importação do PDF da Fatura de qualquer banco: Conferir, Revisar e Conciliação antes de gravar. Tela de número: sem Capi. */
export function ImportarFatura({ idsImportados, categorias, cartoes, prepararRevisao, onConfirmar }: Props) {
  const [estado, setEstado] = useState<Estado>({ etapa: 'escolher' });
  const [escolhas, setEscolhas] = useState<EscolhasDaImportacao>({ categorias: {}, duvidosas: {} });
  const [focoNoTotal, setFocoNoTotal] = useState(false);
  const discreto = useModoDiscreto();

  async function escolher(arquivo: File | undefined) {
    if (!arquivo) return;
    setEstado({ etapa: 'lendo' });
    setEscolhas({ categorias: {}, duvidosas: {} });
    try {
      setEstado({ etapa: 'conferir', conferencia: novaConferencia(lerFatura(await lerPaginasDoArquivo(arquivo))) });
    } catch {
      setEstado({ etapa: 'falhou' });
    }
  }

  const conferindo = estado.etapa === 'conferir' ? estado : null;
  const c = conferindo?.conferencia ?? null;
  const totalDigitado = c ? valorEmCentavos(c.total) : null;
  const conferencia = c && totalDigitado !== null ? conferirTotal(c.linhas, totalDigitado) : null;
  const falta = !c ? null
    : !c.fechamento ? 'Falta a data de fechamento'
    : !c.vencimento ? 'Falta a data de vencimento'
    : c.linhas.length === 0 ? 'Falta pelo menos uma linha'
    : totalDigitado === null ? 'Falta o total da fatura'
    : !conferencia?.bate ? 'A soma ainda não bate'
    : null;

  // O cartão: o escolhido, ou o do banco detectado, ou o padrão; sem cartões, um novo com as datas da Fatura.
  const cartaoEscolhido = c ? (c.cartao ?? cartaoDaFatura(c.banco, cartoes)) : null;
  const [idDoNovo] = useState(() => crypto.randomUUID());
  const cartaoNovo = c ? novoCartaoDaFatura({ banco: c.banco, fechamento: c.fechamento, vencimento: c.vencimento }, cartoes, () => idDoNovo) : null;
  const unico = cartoes.cartoes.length === 1 ? cartoes.cartoes[0] : undefined;
  // Com um cartão só, o seletor aparece apenas quando o banco detectado é outro.
  const mostrarCartao = cartoes.cartoes.length > 1 || (c?.cartao ?? null) !== null
    || (!!unico && !!c && c.banco !== 'outro' && unico.banco !== 'outro' && unico.banco !== c.banco);

  const mudar = (parcial: Partial<Conferencia>) => {
    if (conferindo) setEstado({ ...conferindo, conferencia: { ...conferindo.conferencia, ...parcial }, erroAoPreparar: false });
  };

  async function seguir() {
    if (!conferindo || falta) return;
    const { banco, fechamento, vencimento, linhas } = conferindo.conferencia;
    const novo = cartaoEscolhido === NOVO_CARTAO && cartaoNovo ? cartaoNovo : undefined;
    const cartaoId = novo?.id ?? cartaoEscolhido ?? undefined;
    const fatura = montarFatura({ banco, cartaoId, fechamento, vencimento, linhas });
    setEstado({ ...conferindo, preparando: true, erroAoPreparar: false });
    try {
      const revisao = await prepararRevisao(fatura);
      setEscolhas({ categorias: {}, duvidosas: {} });
      setEstado({ etapa: 'revisar', conferencia: conferindo.conferencia, fatura, cartaoNovo: novo, revisao });
    } catch {
      setEstado({ ...conferindo, preparando: false, erroAoPreparar: true });
    }
  }

  const revisar = estado.etapa === 'revisar' ? estado : null;
  const revisao = revisar?.revisao ?? null;
  const confirmacao = revisao ? confirmarImportacao(revisao, escolhas) : null;

  async function confirmar() {
    if (!revisar || !confirmacao?.pronto) return;
    setEstado({ ...revisar, gravando: true, erroAoGravar: false });
    try {
      await onConfirmar(confirmacao, revisar.cartaoNovo);
      const novos = confirmacao.lancamentos.filter((l) => l.origem === 'importacao').length;
      setEstado({ etapa: 'importada', novos, juntados: confirmacao.lancamentos.length - novos, maiores: lojasQueMaisPesaram(confirmacao.lancamentos) });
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
  const nomeDaCategoria = (id: string | undefined) => categorias.find((cat) => cat.id === id)?.nome ?? 'Outros';
  const faltam = confirmacao && !confirmacao.pronto ? confirmacao.faltam.length : 0;
  const aGravar = confirmacao?.pronto ? confirmacao.lancamentos.length : 0;
  const ocupado = estado.etapa === 'lendo' || !!revisar?.gravando || !!conferindo?.preparando;
  const lidas = c?.resultado.leitura.linhas.length ?? 0;
  const ignoradas = c?.resultado.leitura.ignoradas ?? 0;

  const seletorDeCategoria = (linha: LinhaDeFatura, sugerida: string | null) => (
    <label className="rotulo" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
      {sugerida ? 'Categoria sugerida' : 'Sem sugestão: escolha a Categoria'}
      <select className="seletor" value={escolhas.categorias[linha.id] ?? sugerida ?? 'outros'} onChange={(e) => escolherCategoria(linha.id, e.target.value)}>
        {categorias.map((cat) => <option key={cat.id} value={cat.id}>{cat.nome}</option>)}
      </select>
    </label>
  );

  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Importar fatura" linha2={revisar ? 'revisar' : c ? 'conferir' : 'PDF do cartão'} onVoltar={() => voltar('fatura')} />
      <Folha>
        {estado.etapa === 'importada' ? (
          <section className="cartao linha-form" style={{ margin: 0 }} role="status">
            <h2 className="titulo">Fatura importada</h2>
            <p className="texto-2" style={{ margin: 0 }}>
              {estado.novos} {estado.novos === 1 ? 'Lançamento novo' : 'Lançamentos novos'} e {estado.juntados} {estado.juntados === 1 ? 'juntado' : 'juntados'} com o que você já tinha lançado. O PDF não ficou guardado.
            </p>
            {estado.maiores.length > 0 && (
              <div>
                <h3 className="titulo" style={{ fontSize: 15 }}>O que mais pesou</h3>
                <ul className="lista-compra">{estado.maiores.map((m) => <li key={m.loja}><span>{nomeDaLoja(m.loja)}</span><span className="num"><Valor centavos={m.total} /></span></li>)}</ul>
              </div>
            )}
            <button type="button" className="botao-principal" onClick={() => navegar('fatura')}>
              Ver a Fatura
              <span className="seta"><Icone nome="seta" tamanho={18} traco={2} /></span>
            </button>
          </section>
        ) : (
          <section className="cartao linha-form" style={{ margin: 0 }} aria-label="Escolher o PDF">
            <h2 className="titulo">PDF da fatura do cartão</h2>
            <p className="rotulo" style={{ margin: 0 }}>De qualquer banco. Eu leio o PDF aqui no aparelho. Ele não é enviado para lugar nenhum e não fica guardado: só os lançamentos.</p>
            <label className="chip" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
              {c || revisar ? 'Escolher outro PDF' : 'Escolher PDF'}
              <input type="file" accept="application/pdf,.pdf" className="so-leitor" disabled={ocupado}
                onChange={(e) => { void escolher(e.target.files?.[0]); e.target.value = ''; }} />
            </label>
            {estado.etapa === 'lendo' && <p className="rotulo" role="status" style={{ margin: 0 }}>Lendo o PDF…</p>}
            {estado.etapa === 'falhou' && (
              <p role="alert" style={{ margin: 0, color: 'var(--bad)', fontWeight: 600 }}>Não consegui abrir este arquivo. Confira se é o PDF da fatura, sem senha.</p>
            )}
          </section>
        )}

        {conferindo && c && (
          <>
            <section className="cartao linha-form" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-conferir">
              <h2 className="titulo" id="titulo-conferir">
                {lidas > 0 ? `Li ${lidas} ${lidas === 1 ? 'lançamento' : 'lançamentos'}. Confira o total` : 'Não achei lançamentos neste PDF'}
              </h2>
              {c.resultado.conferida && <p className="rotulo" style={{ margin: 0 }}>Conferi cada subtotal e o total geral impresso no PDF.</p>}
              {lidas === 0 && <p className="rotulo" style={{ margin: 0 }}>Você pode adicionar as linhas à mão ou escolher outro PDF.</p>}

              <label className="rotulo" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                Banco
                <select className="seletor" value={c.banco} onChange={(e) => mudar({ banco: e.target.value as Banco })}>
                  {BANCOS.map((b) => <option key={b} value={b}>{NOMES_DOS_BANCOS[b]}</option>)}
                </select>
              </label>
              {mostrarCartao ? (
                <label className="rotulo" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  Cartão
                  <select className="seletor" value={cartaoEscolhido ?? NOVO_CARTAO} onChange={(e) => mudar({ cartao: e.target.value })}>
                    {cartoes.cartoes.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                    {cartaoNovo && <option value={NOVO_CARTAO}>Novo cartão: {cartaoNovo.nome}</option>}
                  </select>
                </label>
              ) : cartaoEscolhido === NOVO_CARTAO && cartaoNovo && c.fechamento && c.vencimento && (
                <p className="rotulo" style={{ margin: 0 }}>
                  Vou criar o cartão {cartaoNovo.nome}, que fecha no dia {cartaoNovo.diaDeFechamento} e vence no dia {cartaoNovo.diaDeVencimento}. Dá para mudar em Ajustes.
                </p>
              )}
              <label className="linha-data">
                <span className="rotulo" style={{ fontSize: 13 }}>{c.resultado.leitura.fechamento ? 'Fechamento' : 'Fechamento: não achei no PDF'}</span>
                <input type="date" value={c.fechamento} onChange={(e) => mudar({ fechamento: e.target.value })} aria-invalid={!c.fechamento} />
              </label>
              <label className="linha-data">
                <span className="rotulo" style={{ fontSize: 13 }}>{c.resultado.leitura.vencimento ? 'Vencimento' : 'Vencimento: não achei no PDF'}</span>
                <input type="date" value={c.vencimento} onChange={(e) => mudar({ vencimento: e.target.value })} aria-invalid={!c.vencimento} />
              </label>
              <label className="rotulo" htmlFor="total-da-fatura" style={{ padding: '0 4px' }}>
                {c.resultado.leitura.totalSugerido !== null ? 'Total da fatura: achei este no PDF, confira com o impresso' : 'Total da fatura, como está impresso'}
              </label>
              <div className="campo">
                <input id="total-da-fatura" value={c.total} onChange={(e) => mudar({ total: e.target.value })} placeholder="0,00" inputMode="decimal" autoComplete="off"
                  className={discreto && !focoNoTotal ? 'texto-escondido' : undefined} onFocus={() => setFocoNoTotal(true)} onBlur={() => setFocoNoTotal(false)} />
              </div>

              <ul className="lista-compra" style={{ margin: 0 }}>
                <li>
                  <span>Soma das linhas</span>
                  <span className="num" style={{ fontWeight: 600, color: conferencia && !conferencia.bate ? 'var(--bad)' : 'var(--tx)' }}>
                    <Valor centavos={somaDasLinhas(c.linhas)} />
                  </span>
                </li>
              </ul>
              {conferencia && !conferencia.bate && (
                <p role="status" style={{ margin: 0, color: 'var(--bad)', fontWeight: 600 }}>
                  {conferencia.diferenca > 0
                    ? <>Faltam <Valor centavos={conferencia.diferenca} /> para chegar ao total. Alguma linha pode não ter sido lida: corrija ou adicione.</>
                    : <>A soma passa do total em <Valor centavos={-conferencia.diferenca} />. Confira se há linha que não é da fatura e exclua.</>}
                </p>
              )}
              {conferindo.erroAoPreparar && <p role="alert" style={{ margin: 0, color: 'var(--bad)', fontWeight: 600 }}>Não consegui preparar a revisão. Tente de novo.</p>}
              <button type="button" className="botao-principal" disabled={!!falta || !!conferindo.preparando} onClick={() => void seguir()}>
                {conferindo.preparando ? 'Preparando…' : falta ?? 'Seguir para a revisão'}
                <span className="seta"><Icone nome="seta" tamanho={18} traco={2} /></span>
              </button>
              <p className="rotulo" style={{ margin: 0 }}>Só importo quando a soma bate com o total. Nada é gravado antes de você confirmar.</p>
            </section>

            <section className="cartao lista" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-linhas">
              <h2 className="titulo" id="titulo-linhas">Linhas da fatura</h2>
              {ignoradas > 0 && (
                <p className="rotulo" style={{ margin: '2px 0 0' }}>Deixei de fora {ignoradas} {ignoradas === 1 ? 'linha' : 'linhas'} de pagamento ou saldo.</p>
              )}
              <ul>
                {c.linhas.map((l, i) => {
                  const data = dataDaLinhaLida(l, c.fechamento);
                  return c.editando === i ? (
                    <li key={i}>
                      <FormDaLinha inicial={l} dataInicial={data}
                        onCancelar={() => mudar({ editando: null })}
                        onSalvar={(nova) => mudar({ linhas: c.linhas.map((x, j) => (j === i ? nova : x)), editando: null })} />
                    </li>
                  ) : (
                    <li key={i} className="linha-form" style={{ padding: '10px 0', gap: 2 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, alignItems: 'flex-start' }}>
                        <span className="item-texto">
                          <span className="item-loja">{nomeDaLoja(l.loja)}</span>
                          <span className="rotulo">{detalhes(l, diaEMes(l))}</span>
                        </span>
                        <ValorDaLinha tipo={l.tipo} valor={l.valor} />
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button type="button" className="link link-aviso" aria-label={`Corrigir ${nomeDaLoja(l.loja)}`} onClick={() => mudar({ editando: i })}>Corrigir</button>
                        <button type="button" className="link link-aviso" aria-label={`Excluir ${nomeDaLoja(l.loja)}`}
                          onClick={() => mudar({ linhas: c.linhas.filter((_, j) => j !== i), editando: null })}>Excluir</button>
                      </div>
                    </li>
                  );
                })}
              </ul>
              {c.editando === 'nova' ? (
                <FormDaLinha inicial={null} dataInicial={c.fechamento || hoje()}
                  onCancelar={() => mudar({ editando: null })}
                  onSalvar={(nova) => mudar({ linhas: [...c.linhas, nova], editando: null })} />
              ) : (
                <button type="button" className="chip chip-novo" style={{ marginTop: 8 }} onClick={() => mudar({ editando: 'nova' })}>+ Adicionar linha</button>
              )}
            </section>
          </>
        )}

        {revisar && revisao && (
          <>
            <section className="cartao linha-form" style={{ margin: '12px 0 0' }} aria-label="Conferência">
              <h2 className="titulo">Revisar</h2>
              <p className="rotulo" style={{ margin: 0 }}>
                {NOMES_DOS_BANCOS[revisar.conferencia.banco]} · fecha em {dataLonga(revisar.fatura.fechamento)} · vence {dataLonga(revisar.fatura.vencimento)}
              </p>
              <ul className="lista-compra" style={{ margin: 0 }}>
                <li>
                  <span style={{ fontWeight: 600, color: 'var(--tx)' }}>Total da fatura</span>
                  <span className="num" style={{ fontWeight: 600 }}><Valor centavos={somaDasLinhas(revisar.conferencia.linhas)} /></span>
                </li>
              </ul>
              <ul className="lista-compra" style={{ margin: 0 }} aria-label="Resumo da Conciliação">
                <li><span>Novos</span><span className="num">{novos.length}</span></li>
                <li><span>Já lançados</span><span className="num">{jaLancados.length}</span></li>
                {estornos.length > 0 && <li><span>Estornos</span><span className="num">{estornos.length}</span></li>}
                {duvidosas.length + estornosSemPar.length > 0 && <li><span>Pedem sua escolha</span><span className="num">{duvidosas.length + estornosSemPar.length}</span></li>}
                {jaImportados.length > 0 && <li><span>Já importados antes</span><span className="num">{jaImportados.length}</span></li>}
              </ul>
              {idsImportados.includes(revisar.fatura.id) && (
                <p className="rotulo" style={{ margin: 0, color: 'var(--warn)', fontWeight: 600 }}>Esta fatura já foi importada. O que já entrou não se repete.</p>
              )}
              {revisar.erroAoGravar && <p role="alert" style={{ margin: 0, color: 'var(--bad)', fontWeight: 600 }}>Não consegui gravar. Nada foi salvo; tente de novo.</p>}
              <button type="button" className="botao-principal" disabled={!confirmacao?.pronto || !!revisar.gravando} onClick={() => void confirmar()}>
                {revisar.gravando ? 'Gravando…'
                  : faltam > 0 ? `Falta escolher ${faltam}`
                  : aGravar > 0 ? 'Confirmar importação' : 'Confirmar'}
                <span className="seta"><Icone nome="seta" tamanho={18} traco={2} /></span>
              </button>
              <button type="button" className="link link-aviso" style={{ alignSelf: 'flex-start' }} disabled={!!revisar.gravando}
                onClick={() => setEstado({ etapa: 'conferir', conferencia: revisar.conferencia })}>Voltar e corrigir linhas</button>
              <p className="rotulo" style={{ margin: 0 }}>Nada é gravado antes de você confirmar.</p>
            </section>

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
                          {categorias.map((cat) => <option key={cat.id} value={cat.id}>{cat.nome}</option>)}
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
                            {categorias.map((cat) => <option key={cat.id} value={cat.id}>{cat.nome}</option>)}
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

            {revisao.semPar.length > 0 && (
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
          </>
        )}
      </Folha>
    </main>
  );
}

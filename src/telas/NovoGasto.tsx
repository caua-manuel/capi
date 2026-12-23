import { useEffect, useMemo, useRef, useState } from 'react';
import { ID_OUTROS, type Categoria, type Grupo } from '../dominio/categorias';
import { FormNovaCategoria } from '../componentes/FormNovaCategoria';
import { normalizar } from '../leitor/normalizar';
import { lojaPreenchida, type Lancamento, type OrigemDoLancamento } from '../dominio/lancamento';
import { categoriaAprendida, categoriaDeLojaParecida, lerLancamento, sugerirCategoria, type LeituraDeLancamento, type RegrasDeEstabelecimento } from '../leitor/leitor';
import { valorEmCentavos } from '../leitor/url';
import { dataDoPagamento, type PendenteDoAtalho } from '../dominio/pendente';
import { Icone } from '../componentes/Icone';
import { Valor, useModoDiscreto } from './discreto';
import { centavosParaTexto, hoje, mesDe, nomeDaLoja, rotuloDaData } from './formato';
import { tetoDepoisDoGasto, type Plano } from '../motor/plano';
import { gerarParcelas } from '../motor/parcelas';
import type { Cartao } from '../dominio/cartao';
import { dicaParaSalvar } from './dicaDoNovoGasto';

export interface PreenchimentoDoGasto {
  texto: string;
  origem: OrigemDoLancamento;
  pendente?: PendenteDoAtalho;
}

interface Props {
  /** Plano do mês, para mostrar como fica o Teto da Categoria. */
  plano?: Plano | null;
  /** Categorias que aparecem nos chips (as escondidas ficam de fora). */
  categorias: readonly Categoria[];
  todasCategorias?: readonly Categoria[];
  regras: RegrasDeEstabelecimento;
  /** Lançamento em edição; sem ele, é um Novo gasto. */
  editando?: Lancamento;
  preenchimento?: PreenchimentoDoGasto;
  outrosPendentes?: number;
  /** `demais` são as Parcelas 2 em diante, quando a compra é parcelada. */
  onSalvar: (lancamento: Lancamento, demais?: Lancamento[]) => Promise<void>;
  onApagar?: (id: string) => Promise<void>;
  onDescartar?: () => Promise<void>;
  onFechar: () => void;
  /** Cria a Categoria ali mesmo, sem sair do lançamento, e devolve o id dela. */
  onCriarCategoria: (nome: string, grupo: Grupo) => Promise<string>;
  /** Os cartões; com mais de um, dá para trocar o cartão do gasto. */
  cartoes?: readonly Cartao[];
  /** Ids das Categorias que a pessoa mais usa; só elas aparecem até tocar em "Ver todas". */
  maisUsadas?: readonly string[];
  /** O cartão que já vem escolhido: o padrão, o do Atalho ou o do gasto em edição. */
  cartaoInicial?: string | null;
}

export function NovoGasto({ plano, categorias, todasCategorias = categorias, regras, editando, preenchimento, outrosPendentes = 0, onSalvar, onApagar, onDescartar, onFechar, onCriarCategoria, cartoes = [], cartaoInicial = null, maisUsadas }: Props) {
  const [verTodas, setVerTodas] = useState(false);
  // Só a escolha da pessoa fica no estado: o cartão inicial pode chegar depois que a folha abriu.
  const [cartaoEscolhido, setCartao] = useState<string | null>(null);
  const cartao = cartaoEscolhido ?? cartaoInicial;
  const [criandoCategoria, setCriandoCategoria] = useState(false);
  const discreto = useModoDiscreto();
  const [focado, setFocado] = useState(false);
  const [texto, setTexto] = useState(
    editando ? centavosParaTexto(editando.valor) : (preenchimento?.texto ?? ''),
  );
  const [lojaEditada, setLojaEditada] = useState(() => editando ? lojaPreenchida(editando.loja) : '');
  const [categoriaEscolhida, setCategoriaEscolhida] = useState<string | null>(editando && !editando.semCategoria ? editando.categoriaId : null);
  const [data, setData] = useState(editando?.data ?? (preenchimento?.pendente && dataDoPagamento(preenchimento.pendente)) ?? hoje());
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const campo = useRef<HTMLInputElement>(null);
  const origem: OrigemDoLancamento = editando?.origem ?? preenchimento?.origem ?? 'manual';

  const leitura = useMemo<LeituraDeLancamento>(() => {
    if (editando) return { valor: valorEmCentavos(texto), loja: lojaEditada.trim(), categoriaId: editando.semCategoria ? null : editando.categoriaId };
    if (preenchimento?.pendente && texto === preenchimento.texto) {
      const { valor, loja } = preenchimento.pendente;
      return { valor, loja, categoriaId: sugerirCategoria(loja, categorias, regras) };
    }
    return lerLancamento(texto, categorias, regras);
  }, [texto, lojaEditada, editando, categorias, regras, preenchimento]);
  // À mão, a Loja digitada pode ser só parte do nome aprendido ("padaria real" e "PADARIA REAL LTDA").
  const aprendida = categoriaAprendida(leitura.loja, todasCategorias, regras)
    ?? (!editando && !preenchimento?.pendente ? categoriaDeLojaParecida(leitura.loja, todasCategorias, regras) : null);
  const categoriaAtual = categoriaEscolhida ?? aprendida ?? leitura.categoriaId;
  // Parcelar só vale para gasto novo: editar mexe numa Parcela só.
  const parcelas = !editando && leitura.parcelas ? leitura.parcelas : 1;
  const pode = leitura.valor !== null && leitura.valor > 0 && !salvando;
  const dica = salvando || editando ? null : dicaParaSalvar({ texto, valor: leitura.valor });

  const teto = useMemo(() => {
    if (!plano || categoriaAtual === null || !leitura.valor) return null;
    const mesmoTeto = editando && editando.categoriaId === categoriaAtual && mesDe(editando.data) === plano.mes;
    return tetoDepoisDoGasto(plano, categoriaAtual, leitura.valor, { valorAnterior: mesmoTeto ? editando.valor : 0, mesDaCompra: mesDe(data) });
  }, [plano, categoriaAtual, leitura.valor, editando, data]);

  useEffect(() => {
    if (!editando && !preenchimento?.pendente) campo.current?.focus();
  }, [editando, preenchimento]);

  useEffect(() => {
    if (preenchimento?.pendente || salvando) return;
    const fecharNoEsc = (e: KeyboardEvent) => e.key === 'Escape' && onFechar();
    window.addEventListener('keydown', fecharNoEsc);
    return () => window.removeEventListener('keydown', fecharNoEsc);
  }, [preenchimento?.pendente, onFechar, salvando]);

  async function salvar() {
    if (!pode && dica) {
      // O botão parece apagado, mas o toque explica o que falta.
      campo.current?.focus();
      return;
    }
    if (!pode || leitura.valor === null) return;
    const { semCategoria: _esperava, ...anterior } = editando ?? {};
    const base: Lancamento = {
      ...anterior,
      id: editando?.id ?? crypto.randomUUID(),
      valor: leitura.valor,
      loja: leitura.loja,
      categoriaId: categoriaAtual ?? ID_OUTROS,
      ...(categoriaAtual === null ? { semCategoria: true } : {}),
      data,
      origem,
      criadoEm: editando?.criadoEm ?? new Date().toISOString(),
      ...(cartao ? { cartaoId: cartao } : {}),
    };
    const [primeira, ...demais] = gerarParcelas(base, parcelas, () => crypto.randomUUID());
    await concluir(() => onSalvar(primeira!, demais), 'Não consegui salvar o gasto. Tente de novo.');
  }

  async function concluir(acao: () => Promise<void>, mensagemDeErro: string) {
    if (salvando) return;
    setErro('');
    setSalvando(true);
    try {
      await acao();
    } catch {
      setErro(mensagemDeErro);
      setSalvando(false);
    }
  }

  return (
    <div className="folha-fundo" onClick={onDescartar || salvando ? undefined : onFechar}>
      <section className="folha" role="dialog" aria-modal="true" aria-label={editando ? 'Editar gasto' : 'Novo gasto'}
        onClick={(e) => e.stopPropagation()}>
        <div className="folha-alca" />
        <div className="folha-topo">
          <button type="button" className="link" disabled={salvando}
            onClick={onDescartar ? () => void concluir(onDescartar, 'Não consegui descartar o Pendente. Tente de novo.') : onFechar}>
            {onDescartar ? 'Descartar' : 'Cancelar'}
          </button>
          <span className="titulo">{editando ? 'Editar gasto' : 'Novo gasto'}</span>
          <span style={{ width: 70 }} />
        </div>

        {origem === 'applepay' && (
          <span className="selo-applepay"><Icone nome="raio" tamanho={14} />Preenchido pelo Apple Pay</span>
        )}
        {outrosPendentes > 0 && (
          <span className="rotulo" role="status">mais {outrosPendentes} {outrosPendentes === 1 ? 'pagamento' : 'pagamentos'} para categorizar</span>
        )}

        <div style={{ textAlign: 'center' }}>
          <div className="num valor-grande" aria-live="polite">
            <Valor centavos={leitura.valor ?? 0} />
          </div>
          {parcelas > 1 && leitura.valor && (
            <div className="selo-parcelas" aria-live="polite">
              {parcelas}x de <Valor centavos={Math.floor(leitura.valor / parcelas)} />
            </div>
          )}
          <div className="texto-2" style={{ marginTop: 8 }}>
            {editando ? nomeDaLoja(leitura.loja) : leitura.loja || (leitura.valor ? 'Sem loja' : 'Escreva a loja e o valor')} · {rotuloDaData(data)}
          </div>
        </div>

        {editando && (
          <label className="linha-form rotulo">
            Loja
            <span className="campo">
              <input value={lojaEditada} onChange={(e) => setLojaEditada(e.target.value)} placeholder="Sem loja" />
            </span>
          </label>
        )}
        <label htmlFor="texto-do-gasto" className={editando ? 'rotulo' : 'so-leitor'}>
          {editando ? 'Valor em reais' : 'Escreva o gasto, por exemplo ifood 42'}
        </label>
        <div className="campo">
          <input id="texto-do-gasto" ref={campo} value={texto} onChange={(e) => setTexto(e.target.value)}
            className={discreto && !focado ? 'texto-escondido' : undefined}
            onFocus={() => setFocado(true)} onBlur={() => setFocado(false)}
            placeholder={editando ? '0,00' : 'ifood 42 ou pix joão 50'} inputMode={editando ? 'decimal' : undefined} autoComplete="off" autoCapitalize="none" enterKeyHint="done"
            onKeyDown={(e) => e.key === 'Enter' && salvar()} />
          {!editando && leitura.valor !== null && <span className="entendi">entendi</span>}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <span className="rotulo" style={{ padding: '0 4px', fontSize: 13 }}>Categoria</span>
          {categoriaAtual === null && leitura.valor !== null && <span className="rotulo">Pode salvar agora e escolher depois.</span>}
          <div className="chips">
            {(verTodas || !maisUsadas
              ? todasCategorias.filter((c) => c.id === categoriaAtual || categorias.some((visivel) => visivel.id === c.id))
              : [...maisUsadas, ...(categoriaAtual && !maisUsadas.includes(categoriaAtual) ? [categoriaAtual] : [])].flatMap((id) => todasCategorias.filter((c) => c.id === id))
            ).map((c) => (
              <button key={c.id} type="button" className="chip" aria-pressed={c.id === categoriaAtual}
                onClick={() => setCategoriaEscolhida(c.id)}>{c.nome}</button>
            ))}
            {verTodas || !maisUsadas
              ? <button type="button" className="chip chip-novo" onClick={() => setCriandoCategoria(true)}>+ Nova categoria</button>
              : <button type="button" className="chip chip-novo" onClick={() => setVerTodas(true)}>Ver todas</button>}
          </div>
          {teto && categoriaAtual !== null && (
            <p className={`linha-teto ${teto.estado}`} aria-live="polite">
              {todasCategorias.find((c) => c.id === categoriaAtual)?.nome ?? 'Categoria'} vai para <Valor centavos={teto.gastoDepois} semCentavos /> de <Valor centavos={teto.teto} semCentavos />
              {teto.estado === 'estourado' ? ' (passa do Teto)' : ''}
            </p>
          )}
          {criandoCategoria && (
            <FormNovaCategoria rotuloDoBotao="Criar e usar"
              nomeJaExiste={(nome) => categorias.some((c) => normalizar(c.nome) === normalizar(nome))}
              onCancelar={() => setCriandoCategoria(false)}
              onConfirmar={async (nome, grupo) => {
                const id = await onCriarCategoria(nome, grupo);
                setCategoriaEscolhida(id);
                setCriandoCategoria(false);
              }} />
          )}
        </div>

        {cartoes.length > 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <span className="rotulo" style={{ padding: '0 4px', fontSize: 13 }}>Cartão</span>
            <div className="chips" role="group" aria-label="Cartão">
              {cartoes.map((c) => (
                <button key={c.id} type="button" className="chip" aria-pressed={c.id === cartao} onClick={() => setCartao(c.id)}>{c.nome}</button>
              ))}
            </div>
          </div>
        )}

        <label className="linha-data">
          <span className="rotulo" style={{ fontSize: 13 }}>Data da compra</span>
          <input type="date" value={data} max={hoje()} onChange={(e) => e.target.value && setData(e.target.value)} />
        </label>

        {erro && <p className="rotulo" role="alert">{erro}</p>}
        <button type="button" className="botao-principal salvar-a-vista" disabled={salvando || (!pode && !dica)} aria-disabled={!pode} onClick={salvar} aria-describedby={dica ? 'dica-para-salvar' : undefined}>
          {editando ? 'Salvar alterações' : 'Salvar gasto'}
          <span className="seta"><Icone nome="check" tamanho={18} traco={2} /></span>
        </button>
        {dica && <p id="dica-para-salvar" className="rotulo dica-para-salvar" aria-live="polite">{dica}</p>}
        {editando && onApagar && (
          <button type="button" className="botao-apagar" onClick={() => onApagar(editando.id)}>
            <Icone nome="lixo" tamanho={18} />Apagar gasto
          </button>
        )}
      </section>
    </div>
  );
}

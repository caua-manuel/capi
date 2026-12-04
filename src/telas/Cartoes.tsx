import { useState } from 'react';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { Icone } from '../componentes/Icone';
import { NOMES_DOS_BANCOS, type Banco, type Cartao, type CartoesDoUsuario } from '../dominio/cartao';
import { navegar } from './rotas';

interface Props {
  cartoes: CartoesDoUsuario;
  onSalvar: (c: CartoesDoUsuario) => void;
  onApagar: (id: string) => void;
}

interface Rascunho {
  nome: string;
  banco: Banco;
  diaDeFechamento: number;
  diaDeVencimento: number;
  padrao: boolean;
}

const BANCOS = Object.keys(NOMES_DOS_BANCOS) as Banco[];
const dia = (v: string) => Math.min(31, Math.max(1, Number(v) || 1));

function Formulario({ inicial, podeTirarPadrao, nomeJaExiste, onConfirmar, onCancelar, onApagar }: {
  inicial: Rascunho; podeTirarPadrao: boolean; nomeJaExiste: (nome: string) => boolean;
  onConfirmar: (r: Rascunho) => void; onCancelar: () => void; onApagar?: () => void;
}) {
  const [r, setR] = useState(inicial);
  const nome = r.nome.trim();
  const repetido = nome !== '' && nomeJaExiste(nome);
  const valido = nome !== '' && !repetido;
  return (
    <div className="linha-form" style={{ padding: '8px 0' }}>
      <div className="campo">
        <input aria-label="Nome do cartão" placeholder="Nome (ex.: Nubank)" maxLength={40} value={r.nome} onChange={(e) => setR({ ...r, nome: e.target.value })} />
      </div>
      {repetido && <span className="rotulo" role="status">Já existe um cartão com esse nome.</span>}
      <label className="rotulo" style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        Banco
        <select className="seletor" value={r.banco} onChange={(e) => setR({ ...r, banco: e.target.value as Banco })}>
          {BANCOS.map((b) => <option key={b} value={b}>{NOMES_DOS_BANCOS[b]}</option>)}
        </select>
      </label>
      <div className="linha-dupla">
        <label className="rotulo">Fecha no dia
          <input className="seletor num" type="number" min={1} max={31} value={r.diaDeFechamento} onChange={(e) => setR({ ...r, diaDeFechamento: dia(e.target.value) })} />
        </label>
        <label className="rotulo">Vence no dia
          <input className="seletor num" type="number" min={1} max={31} value={r.diaDeVencimento} onChange={(e) => setR({ ...r, diaDeVencimento: dia(e.target.value) })} />
        </label>
      </div>
      <label className="linha-ajuste" style={{ padding: '4px 0' }}>
        <span className="ajuste-texto">
          <span className="ajuste-titulo">Cartão padrão</span>
          <span className="ajuste-sub">Recebe os gastos lançados à mão e os do Apple Pay sem cartão reconhecido</span>
        </span>
        <input type="checkbox" role="switch" className="interruptor" aria-label="Cartão padrão" checked={r.padrao}
          disabled={r.padrao && !podeTirarPadrao} onChange={(e) => setR({ ...r, padrao: e.target.checked })} />
      </label>
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="chip" style={{ flex: 1 }} onClick={onCancelar}>Cancelar</button>
        <button type="button" className="chip" aria-pressed="true" style={{ flex: 1 }} disabled={!valido} onClick={() => onConfirmar({ ...r, nome })}>Salvar</button>
      </div>
      {onApagar && (
        <button type="button" className="botao-apagar" onClick={onApagar}><Icone nome="lixo" tamanho={18} /> Apagar cartão</button>
      )}
    </div>
  );
}

/** Cartões de crédito: nome, banco, datas e qual é o padrão. */
export function Cartoes({ cartoes, onSalvar, onApagar }: Props) {
  const [editando, setEditando] = useState<string | null>(null);
  const lista = cartoes.cartoes;
  const nomeDoPadrao = lista.find((c) => c.id === cartoes.padrao)?.nome;
  const nomeJaExiste = (id: string | null) => (nome: string) =>
    lista.some((c) => c.id !== id && c.nome.toLowerCase() === nome.toLowerCase());

  function salvar(cartao: Cartao | null, r: Rascunho) {
    const dados = { nome: r.nome, banco: r.banco, diaDeFechamento: r.diaDeFechamento, diaDeVencimento: r.diaDeVencimento };
    const id = cartao?.id ?? `cartao-${crypto.randomUUID()}`;
    const novos = cartao ? lista.map((c) => (c.id === id ? { ...c, ...dados } : c)) : [...lista, { id, ...dados }];
    // O padrão só sai de um cartão quando outro é escolhido; sem padrão, o primeiro assume.
    const padrao = r.padrao ? id : cartoes.padrao === id ? null : cartoes.padrao;
    onSalvar({ cartoes: novos, padrao });
    setEditando(null);
  }

  function apagar(cartao: Cartao) {
    const destino = cartao.id === cartoes.padrao ? lista.find((c) => c.id !== cartao.id)?.nome : nomeDoPadrao;
    if (window.confirm(`Apagar o cartão "${cartao.nome}"? Os gastos e as faturas dele passam para ${destino ?? 'outro cartão'}.`)) {
      onApagar(cartao.id);
      setEditando(null);
    }
  }

  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Cartões" linha2="de crédito" onVoltar={() => navegar('ajustes')} />
      <Folha>
        <section className="cartao" style={{ margin: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <h2 className="titulo">{lista.length === 0 ? 'Nenhum cartão' : lista.length === 1 ? '1 cartão' : `${lista.length} cartões`}</h2>
              {nomeDoPadrao && <span className="rotulo">Padrão: {nomeDoPadrao}</span>}
            </div>
            {editando !== 'novo' && <button type="button" className="chip chip-novo" onClick={() => setEditando('novo')}>+ Novo cartão</button>}
          </div>
          {editando === 'novo' && (
            <Formulario inicial={{ nome: '', banco: 'outro', diaDeFechamento: 5, diaDeVencimento: 15, padrao: lista.length === 0 }}
              podeTirarPadrao={lista.length > 0} nomeJaExiste={nomeJaExiste(null)}
              onConfirmar={(r) => salvar(null, r)} onCancelar={() => setEditando(null)} />
          )}
          {lista.length === 0 && editando !== 'novo' && (
            <p className="texto-2" style={{ margin: '8px 0 0' }}>Cadastre o cartão com os dias de fechamento e vencimento para eu prever a Fatura.</p>
          )}
          <ul className="lista-categorias">
            {lista.map((c) => (
              <li key={c.id}>
                {editando === c.id ? (
                  <Formulario inicial={{ ...c, padrao: c.id === cartoes.padrao }}
                    podeTirarPadrao={false} nomeJaExiste={nomeJaExiste(c.id)}
                    onConfirmar={(r) => salvar(c, r)} onCancelar={() => setEditando(null)}
                    onApagar={lista.length > 1 ? () => apagar(c) : undefined} />
                ) : (
                  <button type="button" className="item-lancamento" onClick={() => setEditando(c.id)}>
                    <span className="item-texto">
                      <span className="item-loja">{c.nome}</span>
                      <span className="rotulo">{NOMES_DOS_BANCOS[c.banco]} · fecha dia {c.diaDeFechamento} · vence dia {c.diaDeVencimento}</span>
                    </span>
                    {c.id === cartoes.padrao && <span className="rotulo item-valor">Padrão</span>}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
        <p className="rotulo" style={{ textAlign: 'center', margin: '16px 8px 0', color: 'var(--tx3)' }}>
          No Atalho do Apple Pay, o campo "cartao" põe cada gasto no cartão de mesmo nome. Sem ele, o gasto vai para o padrão.
        </p>
      </Folha>
    </main>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Icone } from '../componentes/Icone';
import { ID_OUTROS } from '../dominio/categorias';
import type { Lancamento } from '../dominio/lancamento';
import { valorEmCentavos } from '../leitor/url';
import type { LojaFrequente } from '../motor/lojas';
import type { ValorDaSemana } from '../motor/semana';
import { Valor } from './discreto';
import { hoje } from './formato';
import { digitar } from './teclado';

const TECLAS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', ',', '0', 'apagar'];

/** Lançar em uma Loja frequente: Loja e Categoria prontas, só falta o valor. */
export function LancarLoja({ loja, nomeDaCategoria, semana, onSalvar, onMaisOpcoes, onFechar }: {
  loja: LojaFrequente; nomeDaCategoria: string; semana: ValorDaSemana | null;
  onSalvar: (l: Lancamento) => Promise<void>; onMaisOpcoes: () => void; onFechar: () => void;
}) {
  const [texto, setTexto] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(false);
  const folha = useRef<HTMLElement>(null);
  const valor = useMemo(() => valorEmCentavos(texto), [texto]);

  async function salvar() {
    if (!valor || salvando) return;
    setSalvando(true);
    setErro(false);
    try {
      await onSalvar({
        id: crypto.randomUUID(), valor, loja: loja.loja, categoriaId: loja.categoriaId ?? ID_OUTROS, ...(loja.categoriaId ? {} : { semCategoria: true }),
        data: hoje(), origem: 'manual', criadoEm: new Date().toISOString(),
      });
    } catch {
      setErro(true);
      setSalvando(false);
    }
  }

  const salvarAtual = useRef(salvar);
  salvarAtual.current = salvar;
  useEffect(() => { folha.current?.focus(); }, []);
  // Teclado físico: os mesmos dígitos, Enter salva e Esc fecha.
  useEffect(() => {
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onFechar();
      else if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) void salvarAtual.current();
      else if (e.key === 'Backspace') setTexto((t) => digitar(t, 'apagar'));
      else if (/^[\d.,]$/.test(e.key)) setTexto((t) => digitar(t, e.key === '.' ? ',' : e.key));
    };
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [onFechar]);

  return (
    <div className="folha-fundo" onClick={salvando ? undefined : onFechar}>
      <section ref={folha} className="folha folha-da-loja" role="dialog" aria-modal="true" aria-label={`Gasto em ${loja.loja}`} tabIndex={-1} onClick={(e) => e.stopPropagation()}>
        <div className="folha-alca" />
        <div className="folha-topo">
          <button type="button" className="link" disabled={salvando} onClick={onFechar}>Cancelar</button>
          <span className="titulo">{loja.loja}</span>
          <button type="button" className="link" style={{ textAlign: 'right' }} disabled={salvando} onClick={onMaisOpcoes}>Mais</button>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div className="num valor-grande" aria-live="polite">R$ {texto || '0'}</div>
          <div className="texto-2" style={{ marginTop: 8 }}>{nomeDaCategoria}, hoje</div>
        </div>
        {semana && (
          <p className="resta-depois">
            <span>{semana.resta - (valor ?? 0) >= 0 ? 'Restam na semana' : 'Passa da semana em'}</span>
            <span className="num"><Valor centavos={Math.abs(semana.resta - (valor ?? 0))} semCentavos /></span>
          </p>
        )}
        <div className="teclado num">
          {TECLAS.map((t) => (
            <button key={t} type="button" aria-label={t === 'apagar' ? 'Apagar' : t === ',' ? 'Vírgula' : t} onClick={() => setTexto((atual) => digitar(atual, t))}>
              {t === 'apagar' ? <Icone nome="voltar" tamanho={22} /> : t}
            </button>
          ))}
        </div>
        {erro && <p className="rotulo" role="alert">Não consegui salvar o gasto. Tente de novo.</p>}
        <button type="button" className="botao-principal" disabled={!valor || salvando} onClick={() => void salvar()}>
          Salvar gasto
          <span className="seta"><Icone nome="check" tamanho={18} traco={2} /></span>
        </button>
      </section>
    </div>
  );
}

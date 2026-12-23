import type { Categoria } from '../dominio/categorias';
import type { Lancamento } from '../dominio/lancamento';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { ItemDeGasto } from '../componentes/ItemDeGasto';
import { Valor } from './discreto';
import { mesDe, nomeDoMes } from './formato';
import { navegar } from './rotas';

/** Todos os gastos dos últimos meses, inclusive Pix e débito. Tela de número: sem Capi (DESIGN.md). */
export function Gastos({ lancamentos, categorias, onEditar }: { lancamentos: readonly Lancamento[]; categorias: readonly Categoria[]; onEditar: (l: Lancamento) => void }) {
  const ordenados = [...lancamentos].sort((a, b) => (b.data + b.criadoEm).localeCompare(a.data + a.criadoEm));
  const meses = [...new Set(ordenados.map((l) => mesDe(l.data)))];
  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Todos os gastos" linha2="dos últimos meses" onVoltar={() => navegar('inicio')} />
      <Folha>
        {meses.length === 0 && <p className="texto-2" style={{ margin: '0 8px' }}>Nenhum gasto por aqui ainda.</p>}
        {meses.map((mes) => {
          const doMes = ordenados.filter((l) => mesDe(l.data) === mes);
          const nome = nomeDoMes(mes);
          return (
            <section key={mes} className="cartao lista" style={{ margin: '0 0 12px' }} aria-label={`Gastos de ${nome}`}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, paddingBottom: 6 }}>
                <h2 className="titulo">{nome.charAt(0).toUpperCase() + nome.slice(1)}</h2>
                <span className="num texto-2"><Valor centavos={doMes.reduce((s, l) => s + l.valor, 0)} /></span>
              </div>
              <ul>{doMes.map((l) => <ItemDeGasto key={l.id} lancamento={l} categorias={categorias} onEditar={onEditar} />)}</ul>
            </section>
          );
        })}
      </Folha>
    </main>
  );
}

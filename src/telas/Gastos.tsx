import type { Categoria } from '../dominio/categorias';
import type { Lancamento } from '../dominio/lancamento';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { ItemDeGasto } from '../componentes/ItemDeGasto';
import { gastosPorMes, type MesDeGastos } from '../motor/gastosPorDia';
import { Valor } from './discreto';
import { nomeDoMes, rotuloDaData } from './formato';
import { voltar } from './rotas';

const maiuscula = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

function Mes({ mes, aberto, categorias, onEditar }: { mes: MesDeGastos; aberto: boolean; categorias: readonly Categoria[]; onEditar: (l: Lancamento) => void }) {
  const nome = maiuscula(nomeDoMes(mes.mes));
  return (
    <details className="cartao lista mes-de-gastos" open={aberto} aria-label={`Gastos de ${nome}`}>
      <summary>
        <span className="titulo">{nome}</span>
        <span className="num texto-2"><Valor centavos={mes.total} /></span>
      </summary>
      {mes.dias.map((d) => (
        <section key={d.data}>
          <h3 className="dia-de-gastos"><span>{maiuscula(rotuloDaData(d.data))}</span><span className="num"><Valor centavos={d.total} /></span></h3>
          <ul>{d.lancamentos.map((l) => <ItemDeGasto key={l.id} lancamento={l} categorias={categorias} onEditar={onEditar} semData />)}</ul>
        </section>
      ))}
    </details>
  );
}

/** Todos os gastos dos últimos meses, inclusive Pix e débito. Tela de número: sem Capi (DESIGN.md). */
export function Gastos({ lancamentos, categorias, onEditar }: { lancamentos: readonly Lancamento[]; categorias: readonly Categoria[]; onEditar: (l: Lancamento) => void }) {
  const meses = gastosPorMes(lancamentos);
  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Todos os gastos" linha2="dos últimos meses" onVoltar={() => voltar('inicio')} />
      <Folha>
        {meses.length === 0 && <p className="texto-2" style={{ margin: '0 8px' }}>Nenhum gasto por aqui ainda.</p>}
        {meses.map((m, i) => <Mes key={m.mes} mes={m} aberto={i === 0} categorias={categorias} onEditar={onEditar} />)}
      </Folha>
    </main>
  );
}

import type { Categoria } from '../dominio/categorias';
import type { Plano } from '../motor/plano';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { Valor } from './discreto';
import { nomeDoMes } from './formato';
import { navegar } from './rotas';

/** O gasto do mês em cada Categoria contra o Teto. Tela de número: sem Capi (DESIGN.md). */
export function Tetos({ plano, categorias }: { plano: Plano; categorias: readonly Categoria[] }) {
  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Tetos" linha2={`de ${nomeDoMes(plano.mes)}`} onVoltar={() => navegar('ajustes')} />
      <Folha>
        <section className="cartao" style={{ margin: 0 }} aria-label="Tetos do mês">
          {plano.tetos.length === 0 ? <p className="texto-2" style={{ margin: 0 }}>Os Tetos por Categoria saem dos seus gastos reais, depois do primeiro mês.</p> : (
            <ul className="lista-divisao">
              {[...plano.tetos].sort((a, b) => b.uso - a.uso).map((t) => (
                <li key={t.categoriaId}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                    <span>{categorias.find((c) => c.id === t.categoriaId)?.nome ?? 'Outros'}</span>
                    <span className="num texto-2"><Valor centavos={t.gasto} semCentavos /> de <Valor centavos={t.teto} semCentavos /></span>
                  </div>
                  <div className="barra-progresso" aria-hidden="true">
                    <div className={t.estado === 'estourado' ? 'ruim' : t.estado === 'atencao' ? 'atencao' : ''} style={{ width: `${Math.min(100, t.uso * 100)}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
        <p className="rotulo" style={{ margin: '12px 8px 0' }}>Os Tetos ajudam a entender o mês. Quem decide quanto dá para gastar é o Valor da semana.</p>
      </Folha>
    </main>
  );
}

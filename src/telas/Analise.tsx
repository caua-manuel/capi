import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { Icone } from '../componentes/Icone';
import { NOMES_DOS_GRUPOS, type Categoria } from '../dominio/categorias';
import type { Achado, AnaliseDeGastos } from '../motor/analise';
import { Valor } from './discreto';
import { nomeDaLoja, nomeDoMes } from './formato';
import { navegar } from './rotas';

interface Props {
  analise: AnaliseDeGastos;
  categorias: readonly Categoria[];
}

const minusculo = (mes: string) => nomeDoMes(mes).toLowerCase();

function TextoDoAchado({ achado, nome, ultimoMes }: { achado: Achado; nome: (id: string) => string; ultimoMes: string }) {
  switch (achado.tipo) {
    case 'categoria-pesa':
      return <><b>{nome(achado.categoriaId)}</b> é {achado.percentual}% do que você gasta: <span className="num"><Valor centavos={achado.porMes} /></span> por mês.</>;
    case 'alta':
      return <><b>{nome(achado.categoriaId)}</b> subiu <span className="num"><Valor centavos={achado.diferenca} /></span> em {minusculo(ultimoMes)}, comparado com a média dos dois meses antes.</>;
    case 'pequenos':
      return <><b>{achado.quantidade} compras abaixo de R$ 50</b> somam <span className="num"><Valor centavos={achado.porMes} /></span> por mês ({achado.percentual}% do total).</>;
    case 'recorrentes':
      return <><b>{achado.quantidade} {achado.quantidade === 1 ? 'cobrança se repete' : 'cobranças se repetem'}</b> todo mês: <span className="num"><Valor centavos={achado.porMes} /></span> por mês.</>;
    case 'loja-pesa':
      return <><b>{nomeDaLoja(achado.loja)}</b> sozinha é {achado.percentual}% do gasto: <span className="num"><Valor centavos={achado.porMes} /></span> por mês.</>;
  }
}

/** Análise de gastos dos últimos 3 meses fechados. Tela de número: sem Capi. */
export function Analise({ analise: a, categorias }: Props) {
  const nome = (id: string) => categorias.find((c) => c.id === id)?.nome ?? 'Outros';
  const primeiro = a.meses[0] ?? '';
  const ultimo = a.meses[a.meses.length - 1] ?? '';
  const periodo = `${minusculo(primeiro)} a ${minusculo(ultimo)}`;

  return (
    <main className="tela tela-detalhe tela-analise">
      <Cabecalho linha1="Análise de gastos" linha2={periodo} onVoltar={() => navegar('ajustes')} />
      <Folha>
        {!a.suficiente ? (
          <section className="cartao linha-form" style={{ margin: 0 }}>
            <h2 className="titulo">Ainda não dá para analisar</h2>
            <p className="texto-2" style={{ margin: 0 }}>
              A análise usa os meses que já fecharam, de {periodo}, e ainda não há gastos neles. Lance seus gastos ou importe o PDF da fatura: a análise aparece quando um mês fechar.
            </p>
            <button type="button" className="botao-secundario" onClick={() => navegar('importar-fatura')}>Importar PDF da fatura</button>
          </section>
        ) : (
          <>
            <section className="cartao-destaque" style={{ margin: 0 }}>
              <div className="sub">Média por mês</div>
              <div className="num numero-grande"><Valor centavos={a.mediaMensal} /></div>
              <div className="sub" style={{ marginTop: 2 }}>
                <span className="num"><Valor centavos={a.total} /></span> em {a.mesesComGasto} {a.mesesComGasto === 1 ? 'mês' : 'meses'}, de {periodo}
              </div>
            </section>

            {a.achados.length > 0 && (
              <section className="cartao" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-achados">
                <h2 className="titulo" id="titulo-achados">Por que o gasto está assim</h2>
                <ul className="lista-divisao">
                  {a.achados.map((achado, i) => (
                    <li key={i} className="texto-2" style={{ overflowWrap: 'anywhere' }}>
                      <TextoDoAchado achado={achado} nome={nome} ultimoMes={ultimo} />
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="cartao" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-grupos">
              <h2 className="titulo" id="titulo-grupos">Por Grupo</h2>
              <ul className="lista-divisao">
                {a.porGrupo.map((g) => (
                  <li key={g.grupo}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontWeight: 600 }}>{NOMES_DOS_GRUPOS[g.grupo]}</span>
                      <span className="num" style={{ fontWeight: 600 }}>{g.percentual}%</span>
                    </div>
                    <div className="barra-progresso" aria-hidden="true"><div style={{ width: `${g.percentual}%` }} /></div>
                  </li>
                ))}
              </ul>
            </section>

            <section className="cartao" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-categorias">
              <h2 className="titulo" id="titulo-categorias">Por Categoria</h2>
              <ul className="lista-divisao">
                {a.porCategoria.map((c) => (
                  <li key={c.categoriaId}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <span style={{ fontWeight: 600 }}>{nome(c.categoriaId)}</span>
                      <span className="num" style={{ fontWeight: 600 }}><Valor centavos={c.mediaMensal} /><span className="rotulo"> /mês</span></span>
                    </div>
                    <div className="barra-progresso" aria-hidden="true"><div style={{ width: `${c.percentual}%` }} /></div>
                    <div className="rotulo" style={{ marginTop: 4 }}>{c.percentual}% do total</div>
                  </li>
                ))}
              </ul>
            </section>

            {a.lojas.length > 0 && (
              <section className="cartao" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-lojas">
                <h2 className="titulo" id="titulo-lojas">Lojas que mais pesam</h2>
                <ul className="lista-compra">
                  {a.lojas.map((l) => (
                    <li key={l.loja}>
                      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{nomeDaLoja(l.loja)} · {l.quantidade} {l.quantidade === 1 ? 'compra' : 'compras'}</span>
                      <span className="num" style={{ flex: 'none' }}><Valor centavos={l.total} /></span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {a.pequenos.quantidade > 0 && (
              <section className="cartao" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-pequenos">
                <h2 className="titulo" id="titulo-pequenos">Pequenos que somam</h2>
                <p className="rotulo" style={{ margin: '2px 0 0' }}>
                  {a.pequenos.quantidade} compras abaixo de <Valor centavos={a.pequenos.limite} semCentavos />, somando <span className="num"><Valor centavos={a.pequenos.total} /></span> ({a.pequenos.percentual}% do total).
                </p>
                {a.pequenos.lojas.length > 0 && (
                  <ul className="lista-compra">
                    {a.pequenos.lojas.map((l) => (
                      <li key={l.loja}>
                        <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{nomeDaLoja(l.loja)} · {l.quantidade} vezes</span>
                        <span className="num" style={{ flex: 'none' }}><Valor centavos={l.total} /></span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            )}

            <section className="cartao" style={{ margin: '12px 0 0' }} aria-labelledby="titulo-semana">
              <h2 className="titulo" id="titulo-semana">Fim de semana</h2>
              <p className="texto-2" style={{ margin: '4px 0 0' }}>
                {a.fimDeSemana.percentual}% do gasto cai no sábado e no domingo: <span className="num"><Valor centavos={a.fimDeSemana.total} /></span> {a.mesesComGasto === 1 ? 'no último mês' : `nos últimos ${a.mesesComGasto} meses`}.
              </p>
            </section>

            {a.recorrentes.quantidade > 0 && (
              <button type="button" className="botao-secundario" style={{ marginTop: 12, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }} onClick={() => navegar('assinaturas')}>
                Assinaturas: <span className="num"><Valor centavos={a.recorrentes.porAno} /></span> por ano <Icone nome="seta" tamanho={16} />
              </button>
            )}

            <p className="rotulo" style={{ margin: '12px 8px 0' }}>
              Conta os Lançamentos pela data da compra, nos meses que já fecharam. Sem IA: são regras fixas, calculadas aqui no aparelho.
            </p>
          </>
        )}
      </Folha>
    </main>
  );
}

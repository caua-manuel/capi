import { useState } from 'react';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { Icone } from '../componentes/Icone';
import type { Categoria } from '../dominio/categorias';
import type { RegrasDeEstabelecimento } from '../leitor/leitor';
import { navegar } from './rotas';

interface Props {
  regras: RegrasDeEstabelecimento;
  categorias: readonly Categoria[];
  onMudar: (loja: string, categoriaId: string | null) => Promise<void>;
}

export function LojasAprendidas({ regras, categorias, onMudar }: Props) {
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState(false);
  const lojas = Object.entries(regras).sort(([a], [b]) => a.localeCompare(b, 'pt-BR'));

  async function mudar(loja: string, categoriaId: string | null) {
    setSalvando(true);
    setErro(false);
    try { await onMudar(loja, categoriaId); }
    catch { setErro(true); }
    finally { setSalvando(false); }
  }

  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Lojas" linha2="aprendidas" onVoltar={() => navegar('ajustes')} />
      <Folha>
        <section className="cartao" aria-label="Lojas aprendidas" style={{ margin: 0 }}>
          {lojas.length === 0 ? <p className="texto-2" style={{ margin: 0 }}>Vou lembrar da Categoria quando você salvar um Lançamento com Loja.</p> : (
            <ul className="lista-categorias" style={{ margin: 0 }}>
              {lojas.map(([loja, categoriaId]) => (
                <li className="linha-categoria" key={loja}>
                  <label className="rotulo" style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>{loja}
                    <select className="seletor" value={categoriaId} disabled={salvando} aria-label={`Categoria de ${loja}`}
                      onChange={(e) => void mudar(loja, e.target.value)}>
                      {!categorias.some((c) => c.id === categoriaId) && <option value={categoriaId} disabled>Categoria removida</option>}
                      {categorias.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                    </select>
                  </label>
                  <button type="button" className="botao-icone" aria-label={`Apagar regra de ${loja}`} disabled={salvando}
                    onClick={() => void mudar(loja, null)}><Icone nome="lixo" /></button>
                </li>
              ))}
            </ul>
          )}
          {erro && <p role="alert" className="rotulo">Não consegui salvar a alteração. Tente de novo.</p>}
        </section>
      </Folha>
    </main>
  );
}

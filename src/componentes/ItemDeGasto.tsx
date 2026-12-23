import type { Categoria } from '../dominio/categorias';
import type { Lancamento } from '../dominio/lancamento';
import { Valor } from '../telas/discreto';
import { nomeDaLoja, rotuloDaData } from '../telas/formato';

export function ItemDeGasto({ lancamento: l, categorias, onEditar, semData }: { lancamento: Lancamento; categorias: readonly Categoria[]; onEditar: (l: Lancamento) => void; semData?: boolean }) {
  return (
    <li>
      <button type="button" className="item-lancamento" onClick={() => onEditar(l)}>
        <span className="item-texto">
          <span className="item-loja">{nomeDaLoja(l.loja)}</span>
          <span className="rotulo">
            {l.semCategoria ? <span className="escolher-categoria">Escolher Categoria</span> : categorias.find((c) => c.id === l.categoriaId)?.nome ?? 'Outros'}{!semData && ` · ${rotuloDaData(l.data)}`}
          </span>
        </span>
        <span className="num item-valor"><Valor centavos={l.valor} /></span>
      </button>
    </li>
  );
}

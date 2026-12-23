import { useState, type ReactNode } from 'react';
import type { Categoria } from '../dominio/categorias';
import type { Lancamento } from '../dominio/lancamento';
import type { Checkin } from '../motor/checkin';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { Icone } from '../componentes/Icone';
import { FormDaConferencia, type Props as PropsDaConferencia } from './Conferir';
import { Valor } from './discreto';
import { nomeDaLoja, rotuloDaData } from './formato';
import { navegar, voltar } from './rotas';
import { ddmm } from './semanaEmTexto';

interface Props {
  checkin: Checkin;
  conferencia: PropsDaConferencia;
  /** Categorias visíveis, para escolher ali mesmo. */
  categorias: readonly Categoria[];
  onEscolherCategoria: (lancamento: Lancamento, categoriaId: string) => Promise<void>;
  onFechar: () => void;
}

function Passo({ titulo, children, onPular }: { titulo: string; children: ReactNode; onPular?: () => void }) {
  return (
    <section style={{ marginBottom: 22 }} aria-label={titulo}>
      <div className="topo-do-passo">
        <h2 className="titulo">{titulo}</h2>
        {onPular && <button type="button" className="link" style={{ width: 'auto' }} onClick={onPular}>Pular</button>}
      </div>
      {children}
    </section>
  );
}

/** Os cinco minutos do fim de semana: conferir, escolher Categorias e ver a próxima semana. */
export function CheckIn({ checkin: c, conferencia, categorias, onEscolherCategoria, onFechar }: Props) {
  // O passo de conferir continua na tela depois de feito, para mostrar o resultado.
  const [conferir, setConferir] = useState(c.faltaConferir);
  const [pularCategorias, setPularCategorias] = useState(false);
  const [pularBackup, setPularBackup] = useState(false);
  const [salvando, setSalvando] = useState<string | null>(null);
  const [erro, setErro] = useState(false);

  async function escolher(l: Lancamento, categoriaId: string) {
    setSalvando(l.id);
    setErro(false);
    try { await onEscolherCategoria(l, categoriaId); } catch { setErro(true); } finally { setSalvando(null); }
  }

  const f = c.faturaFechada;
  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Check-in" linha2="do fim de semana" onVoltar={() => voltar('inicio')} capi="capi-cha.png" />
      <Folha>
        {c.tudoCerto && (
          <section className="cartao" style={{ margin: '0 0 22px' }} role="status">
            <h2 className="titulo">Está tudo certo</h2>
            <p className="texto-2" style={{ margin: '4px 0 0' }}>Nada para conferir nem escolher agora.</p>
          </section>
        )}
        {f && (
          <Passo titulo="A Fatura fechou">
            <div className="cartao" style={{ margin: 0 }}>
              <div className="num titulo" style={{ fontSize: 26 }}><Valor centavos={f.total} semCentavos /></div>
              <p className="texto-2" style={{ margin: '2px 0 0' }}>
                Fechou em {ddmm(f.fechamento)}. {f.total <= f.limite ? <>Ficou <Valor centavos={f.limite - f.total} semCentavos /> abaixo do Limite.</> : <>Passou <Valor centavos={f.total - f.limite} semCentavos /> do Limite.</>}
              </p>
              <button type="button" className="chip" style={{ marginTop: 12 }} onClick={() => navegar('importar-fatura')}>Importar o PDF desta Fatura</button>
            </div>
          </Passo>
        )}
        {conferir && (
          <Passo titulo="Conferir com o banco" onPular={() => setConferir(false)}><FormDaConferencia {...conferencia} /></Passo>
        )}
        {c.semCategoria.length > 0 && !pularCategorias && (
          <Passo titulo={c.semCategoria.length === 1 ? 'Escolher 1 Categoria' : `Escolher ${c.semCategoria.length} Categorias`} onPular={() => setPularCategorias(true)}>
            <ul className="cartao lista-de-escolhas" style={{ margin: 0 }}>
              {c.semCategoria.map((l) => (
                <li key={l.id}>
                  <span className="item-texto"><span className="item-loja">{nomeDaLoja(l.loja)}</span><span className="rotulo"><span className="num"><Valor centavos={l.valor} /></span> · {rotuloDaData(l.data)}</span></span>
                  <select className="seletor" value="" disabled={salvando === l.id} aria-label={`Categoria de ${nomeDaLoja(l.loja)}`} onChange={(e) => void escolher(l, e.target.value)}>
                    <option value="" disabled>Escolher</option>
                    {categorias.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}
                  </select>
                </li>
              ))}
            </ul>
            {erro && <p role="alert" className="rotulo">Não consegui salvar. Tente de novo.</p>}
          </Passo>
        )}
        <Passo titulo="Próxima semana">
          <div className="cartao-destaque" style={{ margin: 0 }}>
            <div className="sub">De {ddmm(c.proxima.de)} a {ddmm(c.proxima.ate)}</div>
            <div className="num numero-grande"><Valor centavos={c.proxima.valor} semCentavos /></div>
            <div className="sub">Já com o que aconteceu até agora</div>
          </div>
        </Passo>
        {c.lembrarBackup && !pularBackup && (
          <Passo titulo="Guardar um backup" onPular={() => setPularBackup(true)}>
            <div className="cartao" style={{ margin: 0 }}>
              <p className="texto-2" style={{ margin: '0 0 12px' }}>Seus dados ficam só neste celular. Um arquivo por mês evita perder tudo.</p>
              <button type="button" className="chip" onClick={() => navegar('backup')}>Exportar backup</button>
            </div>
          </Passo>
        )}
        <button type="button" className="botao-principal" onClick={onFechar}>
          Fechar o Check-in
          <span className="seta"><Icone nome="check" tamanho={18} traco={2} /></span>
        </button>
      </Folha>
    </main>
  );
}

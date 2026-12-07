import { Icone } from '../componentes/Icone';
import { navegar } from './rotas';

/** Endereço que não existe: diz isso com calma e leva de volta ao Início. */
export function NaoEncontrada() {
  return (
    <main className="tela boas-vindas">
      <img className="capi" src={`${import.meta.env.BASE_URL}capi/capi-lupa.png`} alt="" style={{ height: 180 }} />
      <h1 className="titulo-grande" style={{ marginTop: 20 }}>Não achei essa página.</h1>
      <p className="texto-2" style={{ margin: '12px 0 0', maxWidth: 300 }}>
        Procurei por aqui e esse endereço não existe no Capi. Seus dados continuam todos no lugar.
      </p>
      <div className="boas-vindas-rodape">
        <button type="button" className="botao-principal" onClick={() => navegar('inicio', true)}>
          Ir para o Início
          <span className="seta"><Icone nome="seta" tamanho={18} traco={2} /></span>
        </button>
      </div>
    </main>
  );
}

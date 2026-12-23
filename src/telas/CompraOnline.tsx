import { useState } from 'react';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { lerAvisoDoBanco, REGEX_DA_LOJA, REGEX_DO_VALOR } from '../leitor/avisoDoBanco';
import { navegar } from './rotas';

const PASSOS: { titulo: string; texto: string; copiar?: string }[] = [
  { titulo: 'Crie a automação', texto: 'No Atalhos: Automação, + e Notificação. Escolha o app do banco, filtre pela palavra "compra" e marque Executar Imediatamente.' },
  { titulo: 'Separe o valor', texto: 'Adicione Corresponder Texto, use o corpo da notificação e cole esta expressão.', copiar: REGEX_DO_VALOR },
  { titulo: 'Separe a Loja', texto: 'Adicione outra Corresponder Texto, também com o corpo da notificação.', copiar: REGEX_DA_LOJA },
  { titulo: 'Envie ao Capi', texto: 'Repita a ação Obter Conteúdo do URL do Apple Pay, com valor e loja vindos dos dois passos acima. Adicione o campo fonte com a palavra aviso.' },
];

/** Guia da compra online automática, em teste. */
export function CompraOnline() {
  const [texto, setTexto] = useState('');
  const [copiado, setCopiado] = useState('');
  const lido = lerAvisoDoBanco(texto);
  async function copiar(titulo: string, conteudo: string) {
    try { await navigator.clipboard.writeText(conteudo); setCopiado(titulo); } catch { setCopiado(''); }
  }
  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Compra online" linha2="em teste" onVoltar={() => navegar('ajustes')} />
      <Folha>
        <p className="texto-2" style={{ margin: '0 8px 12px' }}>Usa o aviso de compra do seu banco. Precisa do Apple Pay já ligado. Se a automação Notificação não aparecer no Atalhos, seu iOS ainda não tem: continue pelas Lojas frequentes.</p>
        <section className="cartao linha-form" style={{ margin: 0 }}>
          <label className="rotulo" htmlFor="aviso-do-banco">Confira antes: cole aqui um aviso de compra</label>
          <span className="campo"><input id="aviso-do-banco" value={texto} autoComplete="off" placeholder="Compra de R$ 10,00 em…" onChange={(e) => setTexto(e.target.value)} /></span>
          <p className="rotulo" role="status" style={{ margin: 0 }}>
            {!texto.trim() ? 'O texto não é guardado nem enviado.' : lido ? `Entendi: ${lido.loja}, R$ ${lido.valor}.` : 'Não achei o valor ou a Loja. Com este formato, a automação não vai funcionar.'}
          </p>
        </section>
        <ol className="passos" style={{ marginTop: 12 }}>
          {PASSOS.map((p, i) => (
            <li key={p.titulo} className="cartao passo">
              <span className="passo-numero num">{i + 1}</span>
              <div className="passo-corpo">
                <h2 className="titulo">{p.titulo}</h2>
                <p>{p.texto}</p>
                {p.copiar && <button type="button" className="chip" onClick={() => void copiar(p.titulo, p.copiar!)}>{copiado === p.titulo ? 'Copiado' : 'Copiar expressão'}</button>}
              </div>
            </li>
          ))}
        </ol>
        <p className="rotulo" style={{ margin: '12px 8px 0' }}>Só o valor e a Loja saem do iPhone. Uma aproximação que chegar pelas duas automações conta uma vez.</p>
      </Folha>
    </main>
  );
}

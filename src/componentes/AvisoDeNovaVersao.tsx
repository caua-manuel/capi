import type { AtualizacaoDoCapi } from '../atualizacaoDoCapi';
import { Icone } from './Icone';

interface Props {
  atualizacao: AtualizacaoDoCapi;
  onDispensar: () => void;
}

/** "Nova versão do Capi · Atualizar", no estilo do "Gasto apagado · Desfazer", em qualquer tela. Atualizar não mexe nos dados. */
export function AvisoDeNovaVersao({ atualizacao, onDispensar }: Props) {
  return (
    <div className="aviso-desfazer" role="status" aria-live="polite">
      <span>{atualizacao.aplicando ? 'Atualizando o Capi…' : 'Nova versão do Capi'}</span>
      {!atualizacao.aplicando && (
        <span className="aviso-acoes">
          <button type="button" className="link" onClick={atualizacao.aplicar}>Atualizar</button>
          <button type="button" className="link link-discreto" aria-label="Agora não" onClick={onDispensar}>
            <Icone nome="fechar" tamanho={18} />
          </button>
        </span>
      )}
    </div>
  );
}

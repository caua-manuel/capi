import type { RascunhoDoCartao } from '../dominio/cartao';

interface Props {
  valor: RascunhoDoCartao;
  onMudar: (r: RascunhoDoCartao) => void;
}

const lerDia = (texto: string): number | null => (texto.trim() === '' ? null : Number(texto));

/** Nome, dia de fechamento e dia de vencimento: o passo guiado do cartão (Fatura vazia e Onboarding). */
export function CamposDoCartao({ valor, onMudar }: Props) {
  const mudar = (parcial: Partial<RascunhoDoCartao>) => onMudar({ ...valor, ...parcial });
  return (
    <ol className="passos-do-cartao">
      <li>
        <label className="rotulo" htmlFor="nome-do-cartao">1. Como você chama esse cartão?</label>
        <span className="campo">
          <input id="nome-do-cartao" value={valor.nome} placeholder="Principal" autoComplete="off" maxLength={40}
            onChange={(e) => mudar({ nome: e.target.value })} />
        </span>
        <span className="ajuda">Por exemplo Nubank ou Itaú. Sem nome, fica Principal. Nunca peço o número do cartão.</span>
      </li>
      <li>
        <label className="rotulo" htmlFor="fechamento-do-cartao">2. Em que dia a fatura fecha?</label>
        <span className="campo">
          <input id="fechamento-do-cartao" className="num" type="number" inputMode="numeric" min={1} max={31} placeholder="Ex.: 5"
            value={valor.diaDeFechamento ?? ''} onChange={(e) => mudar({ diaDeFechamento: lerDia(e.target.value) })} />
        </span>
        <span className="ajuda">Está no app do banco, na fatura. Compras depois desse dia vão para a próxima.</span>
      </li>
      <li>
        <label className="rotulo" htmlFor="vencimento-do-cartao">3. Em que dia ela vence?</label>
        <span className="campo">
          <input id="vencimento-do-cartao" className="num" type="number" inputMode="numeric" min={1} max={31} placeholder="Ex.: 15"
            value={valor.diaDeVencimento ?? ''} onChange={(e) => mudar({ diaDeVencimento: lerDia(e.target.value) })} />
        </span>
        <span className="ajuda">É o dia de pagar.</span>
      </li>
    </ol>
  );
}

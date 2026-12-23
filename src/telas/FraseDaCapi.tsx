import type { FatoDaCapi } from '../motor/capiDoDia';
import { Valor } from './discreto';
import { nomeDaLoja } from './formato';

const POSE: Record<FatoDaCapi['tipo'], string> = {
  'fatura-fechando': 'capi-lupa', salario: 'capi-acena', 'semana-passou': 'capi-recomeco', 'gasto-novo': 'capi-cha', 'nada-registrado': 'capi-dorme',
};

function Frase({ fato: f }: { fato: FatoDaCapi }) {
  switch (f.tipo) {
    case 'fatura-fechando': return <>A Fatura fecha {f.dias === 0 ? 'hoje' : f.dias === 1 ? 'amanhã' : `em ${f.dias} dias`}.</>;
    case 'salario': return <>Hoje é dia de salário.</>;
    case 'semana-passou': return <>Passou <Valor centavos={f.valor} semCentavos />.<br />A próxima já vem ajustada.</>;
    case 'gasto-novo': return <>{f.loja ? `${nomeDaLoja(f.loja)} entrou.` : 'O gasto entrou.'}<br />{f.noRitmo ? 'A semana segue tranquila.' : 'A semana vai rápido.'}</>;
    case 'nada-registrado': return <>Nada registrado hoje.</>;
  }
}

/** A Capi e o fato do momento, no topo do Início. */
export function FraseDaCapi({ fato }: { fato: FatoDaCapi }) {
  return (
    <div className="fato-da-capi">
      <h1><Frase fato={fato} /></h1>
      <img className="capi" src={`${import.meta.env.BASE_URL}capi/${POSE[fato.tipo]}.png`} alt="" />
    </div>
  );
}

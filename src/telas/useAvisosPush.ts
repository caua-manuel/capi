import { useEffect, useRef, useState } from 'react';
import { enviarAgendaDeAvisos, lerCodigoDoAparelho, ouvirMudancasDoCodigo } from '../leitor/pushDoAtalho';
import { avisosParaAgendar, manhasIgnoradas, type AvisoParaPush, type PreferenciasDeAvisosPush } from '../motor/avisosPush';
import type { PrevisaoDoCartao } from '../motor/previsao';
import { formatarReais, hoje } from './formato';
import { VALOR_ESCONDIDO } from './discreto';

export const CHAVE_AVISOS_PUSH = 'avisos-push';
const HISTORICO_LOCAL = 'capi:avisos-push-encomendados';
const ULTIMA_ABERTURA = 'capi:avisos-push-ultima-abertura';
const DIA = 86_400_000;
const diaDe = (em: number) => new Date(em).toLocaleDateString('sv-SE');

interface Entrada {
  ativo: boolean;
  preferencias: PreferenciasDeAvisosPush | null;
  discreto: boolean | null;
  previsoes: readonly PrevisaoDoCartao[];
  diaDoSalario?: number;
  /** Última Conferência com o banco. */
  conferidoEm: string | null;
  pausadoAte?: string;
  /** Duas manhãs ignoradas: o aviso da manhã se desliga. */
  onPausarManha: () => void;
}

function historicoLocal(): Map<string, number> {
  try { return new Map(JSON.parse(localStorage.getItem(HISTORICO_LOCAL) ?? '[]')); }
  catch { return new Map(); }
}

function textoDoAviso(aviso: AvisoParaPush, valor: (centavos: number) => string): string {
  switch (aviso.tipo) {
    case 'fatura': return `Fatura${aviso.cartao ? ` do cartão ${aviso.cartao.slice(0, 40)}` : ''} fecha em 3 dias: ${valor(aviso.total)}`;
    case 'salario': return 'Hoje é dia de salário. Veja quanto cabe nesta semana.';
    case 'fim-de-semana': return 'Check-in: uns 5 minutos para conferir com o banco.';
    case 'manha': return 'Comprou algo online ontem? Lance em segundos.';
  }
}

export function useAvisosPush({ ativo, preferencias, discreto, previsoes, diaDoSalario, conferidoEm, pausadoAte, onPausarManha }: Entrada) {
  const [erro, setErro] = useState(false);
  const confirmada = useRef<{ codigo: string; pedido: string } | null>(null);
  const fila = useRef<Promise<void>>(Promise.resolve());
  const pausarManha = useRef(onPausarManha);
  pausarManha.current = onPausarManha;

  useEffect(() => {
    if (!ativo || !preferencias || discreto === null) return;
    const escolhas = preferencias;
    let vigente = true;
    async function sincronizar() {
      if (!vigente || !navigator.onLine || document.visibilityState === 'hidden') return;
      const codigo = lerCodigoDoAparelho();
      if (!codigo) {
        confirmada.current = null;
        return;
      }
      const data = new Date();
      const agora = data.getTime();
      const prefixo = (n: number) => String(n).padStart(2, '0');
      const hora = `${prefixo(data.getHours())}:${prefixo(data.getMinutes())}`;
      const historico = historicoLocal();
      const enviados = new Map([...historico].filter(([, horario]) => horario <= agora && horario > agora - 35 * DIA));
      const ultimaAbertura = Number(localStorage.getItem(ULTIMA_ABERTURA) ?? agora);
      localStorage.setItem(ULTIMA_ABERTURA, String(agora));
      if (escolhas.manha && manhasIgnoradas(historico, ultimaAbertura, agora) >= 2) {
        pausarManha.current();
        return;
      }
      if (!Object.values(escolhas).some(Boolean) && historico.size === 0 && !confirmada.current) return;

      const valor = (centavos: number) => discreto ? VALOR_ESCONDIDO : formatarReais(centavos);
      const candidatos = avisosParaAgendar({
        hoje: hoje(), hora, preferencias: escolhas, previsoes, diaDoSalario, conferidoEm, pausadoAte, enviados: [...enviados.values()].map(diaDe),
      });
      const agenda = candidatos.filter(({ id }) => !enviados.has(id)).map((aviso) => {
        const horario = new Date(`${aviso.data}T${aviso.hora}:00`).getTime();
        const texto = textoDoAviso(aviso, valor);
        return { id: aviso.id, horario, texto };
      }).filter(({ horario }) => horario >= agora && horario < agora + 7 * DIA)
        .sort((a, b) => a.horario - b.horario).slice(0, 64);

      const corpo = agenda.map(({ horario, texto }) => ({ horario, texto }));
      const pedido = JSON.stringify(corpo);
      if (confirmada.current?.codigo === codigo && confirmada.current.pedido === pedido) return;
      try {
        await enviarAgendaDeAvisos(codigo, corpo);
        confirmada.current = { codigo, pedido };
        for (const { id, horario } of agenda) enviados.set(id, horario);
        try { localStorage.setItem(HISTORICO_LOCAL, JSON.stringify([...enviados])); } catch { /* A agenda segue no Worker. */ }
        if (vigente) setErro(false);
      } catch {
        if (vigente) setErro(true);
      }
    }

    const atualizar = () => { fila.current = fila.current.then(sincronizar, sincronizar); };
    const parar = ouvirMudancasDoCodigo(atualizar);
    window.addEventListener('focus', atualizar);
    window.addEventListener('online', atualizar);
    document.addEventListener('visibilitychange', atualizar);
    atualizar();
    return () => {
      vigente = false;
      parar();
      window.removeEventListener('focus', atualizar);
      window.removeEventListener('online', atualizar);
      document.removeEventListener('visibilitychange', atualizar);
    };
  }, [ativo, preferencias, discreto, previsoes, diaDoSalario, conferidoEm, pausadoAte]);

  return erro;
}

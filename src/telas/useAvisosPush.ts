import { useEffect, useRef, useState } from 'react';
import type { Categoria } from '../dominio/categorias';
import type { Lancamento } from '../dominio/lancamento';
import { enviarAgendaDeAvisos, lerCodigoDoAparelho, ouvirMudancasDoCodigo } from '../leitor/pushDoAtalho';
import { avisosParaAgendar, type PreferenciasDeAvisosPush } from '../motor/avisosPush';
import type { TetoDaCategoria } from '../motor/plano';
import type { PrevisaoDoCartao } from '../motor/previsao';
import { formatarReais, hoje } from './formato';
import { VALOR_ESCONDIDO } from './discreto';

export const CHAVE_AVISOS_PUSH = 'avisos-push';
const HISTORICO_LOCAL = 'capi:avisos-push-encomendados';
const DIA = 86_400_000;

interface Entrada {
  ativo: boolean;
  preferencias: PreferenciasDeAvisosPush | null;
  discreto: boolean | null;
  tetos?: readonly TetoDaCategoria[];
  previsoes: readonly PrevisaoDoCartao[];
  lancamentos: readonly Lancamento[];
  categorias: readonly Categoria[];
}

function historicoLocal(): Map<string, number> {
  try { return new Map(JSON.parse(localStorage.getItem(HISTORICO_LOCAL) ?? '[]')); }
  catch { return new Map(); }
}

export function useAvisosPush({ ativo, preferencias, discreto, tetos, previsoes, lancamentos, categorias }: Entrada) {
  const [erro, setErro] = useState(false);
  const confirmada = useRef<{ codigo: string; pedido: string } | null>(null);
  const fila = useRef<Promise<void>>(Promise.resolve());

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
      if (!Object.values(escolhas).some(Boolean) && historico.size === 0 && !confirmada.current) return;

      const nome = (id: string) => (categorias.find((c) => c.id === id)?.nome ?? 'Outros').slice(0, 80);
      const valor = (centavos: number) => discreto ? VALOR_ESCONDIDO : formatarReais(centavos);
      const candidatos = avisosParaAgendar({ hoje: hoje(), hora, preferencias: escolhas, tetos: tetos ?? [], previsoes, lancamentos });
      const agenda = candidatos.filter(({ id }) => !enviados.has(id)).map((aviso) => {
        const previsto = new Date(`${aviso.data}T${aviso.hora}:00`).getTime();
        const horario = historico.get(aviso.id) ?? Math.max(previsto, agora + 20_000);
        const texto = aviso.tipo === 'teto' ? `${nome(aviso.categoriaId)} em ${aviso.percentual}% do Teto.`
          : aviso.tipo === 'fatura' ? `Fatura${aviso.cartao ? ` do cartão ${aviso.cartao.slice(0, 40)}` : ''} fecha em 3 dias: ${valor(aviso.total)}`
          : `Semana: ${valor(aviso.total)}${aviso.maiorCategoriaId ? `, maior gasto: ${nome(aviso.maiorCategoriaId)}` : ''}`;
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
  }, [ativo, preferencias, discreto, tetos, previsoes, lancamentos, categorias]);

  return erro;
}

import { objeto } from './entrada';

export const SETE_DIAS = 7 * 24 * 60 * 60 * 1000;
export const MAXIMO_DE_AVISOS = 64;

export interface AvisoAgendado {
  texto: string;
  horario: number;
}

export function lerAgenda(dados: unknown): AvisoAgendado[] | null {
  if (!Array.isArray(dados) || dados.length > MAXIMO_DE_AVISOS) return null;
  const avisos: AvisoAgendado[] = [];
  const unicos = new Set<string>();
  for (const dado of dados) {
    if (!objeto(dado) || typeof dado.texto !== 'string' || typeof dado.horario !== 'number' || !Number.isSafeInteger(dado.horario)) return null;
    const texto = dado.texto.trim();
    if (!texto || texto.length > 180) return null;
    const chave = `${dado.horario}:${texto}`;
    if (unicos.has(chave)) continue;
    unicos.add(chave);
    avisos.push({ texto, horario: dado.horario });
  }
  return avisos.sort((a, b) => a.horario - b.horario);
}

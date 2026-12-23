import type { Lancamento } from '../dominio/lancamento';
import { somarDias } from './datas';

const DIAS = 60;

/** As Categorias mais usadas nos últimos 60 dias, completadas pela ordem padrão. */
export function categoriasMaisUsadas(lancamentos: readonly Lancamento[], ids: readonly string[], hoje: string, quantas: number): string[] {
  const desde = somarDias(hoje, -DIAS);
  const usos = new Map<string, number>();
  for (const l of lancamentos) {
    if (l.semCategoria || l.data < desde || l.data > hoje || !ids.includes(l.categoriaId)) continue;
    usos.set(l.categoriaId, (usos.get(l.categoriaId) ?? 0) + 1);
  }
  const usadas = [...usos].sort((a, b) => b[1] - a[1] || ids.indexOf(a[0]) - ids.indexOf(b[0])).map(([id]) => id);
  return [...usadas, ...ids.filter((id) => !usos.has(id))].slice(0, quantas);
}

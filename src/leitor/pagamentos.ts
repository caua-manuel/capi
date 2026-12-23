import { cartaoDe, type CartoesDoUsuario } from '../dominio/cartao';
import { CATEGORIAS_PADRAO } from '../dominio/categorias';
import type { Lancamento } from '../dominio/lancamento';
import type { PendenteDoAtalho } from '../dominio/pendente';
import { lerCartoes } from '../repositorio/cartoes';
import { salvarPendentesSozinho, type SalvamentoAutomatico } from '../repositorio/pendentes';
import { casarCartao } from './cartao';
import { sugerirCategoria } from './leitor';

/** O cartão de um gasto do Atalho: o que casar com o nome mandado, ou o padrão. */
export function cartaoDoPendente(p: PendenteDoAtalho, c: CartoesDoUsuario): string | null {
  return casarCartao(p.cartao, c.cartoes) ?? cartaoDe(undefined, c);
}

/** Salva os Pendentes que já estão no aparelho. Usado pelo app aberto e pelo service worker. */
export async function salvarPagamentosQueChegaram(hoje: string, aoRepetir?: (jaGravado: Lancamento) => void): Promise<SalvamentoAutomatico[]> {
  const cartoes = await lerCartoes();
  return salvarPendentesSozinho(hoje, (p) => cartaoDoPendente(p, cartoes), (loja) => sugerirCategoria(loja, CATEGORIAS_PADRAO, {}), aoRepetir);
}

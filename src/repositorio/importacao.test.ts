import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { Fatura } from '../dominio/fatura';
import type { Lancamento } from '../dominio/lancamento';
import { fecharBanco } from './banco';
import { listarFaturas } from './faturas';
import { gravarImportacao, listarLancamentosEntre } from './importacao';
import { salvarLancamento } from './lancamentos';
import { lerRegras } from './regras';

// Dados fictícios.
const lancamento = (id: string, data: string): Lancamento => ({
  id, valor: 1000, loja: 'LOJA EXEMPLO', categoriaId: 'casa', data, origem: 'importacao', criadoEm: `${data}T12:00:00Z`, idDaLinha: `linha-${id}`,
});
const fatura: Fatura = { id: 'picpay-2026-11-05', fechamento: '2026-11-05', vencimento: '2026-11-12', linhas: [] };

describe('Repositório da Importação', () => {
  afterEach(fecharBanco);

  it('grava a Fatura, os Lançamentos e as Regras de estabelecimento juntos', async () => {
    await gravarImportacao(fatura, [lancamento('a', '2026-10-10')], [{ loja: 'LOJA EXEMPLO', categoriaId: 'casa' }]);

    expect((await listarFaturas()).map((f) => f.id)).toEqual(['picpay-2026-11-05']);
    expect((await listarLancamentosEntre('2026-10-01', '2026-10-31')).map((l) => l.id)).toEqual(['a']);
    expect(Object.values(await lerRegras())).toContain('casa');
  });

  it('lista só os Lançamentos entre as duas datas, inclusive', async () => {
    await salvarLancamento(lancamento('antes', '2025-10-02'));
    await salvarLancamento(lancamento('dentro', '2025-10-03'));
    await salvarLancamento(lancamento('fim', '2025-11-08'));
    await salvarLancamento(lancamento('depois', '2025-11-09'));

    expect((await listarLancamentosEntre('2025-10-03', '2025-11-08')).map((l) => l.id).sort()).toEqual(['dentro', 'fim']);
  });
});

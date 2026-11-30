import assert from 'node:assert/strict';
import { devices, webkit } from 'playwright';
import { createServer } from 'vite';

const servidor = await createServer({ base: '/', server: { host: '127.0.0.1', port: 0 } });
await servidor.listen();
const url = servidor.resolvedUrls.local[0];
let navegador;

try {
  navegador = await webkit.launch();
  const falhas = [];
  for (const width of [375, 390, 430]) {
    const contexto = await navegador.newContext({
      ...devices['iPhone 13'],
      viewport: { width, height: 844 },
    });
    const pagina = await contexto.newPage();
    await pagina.clock.setFixedTime(new Date('2026-11-30T15:00:00Z'));

    async function conferir(rota, seletor = 'main h1') {
      await pagina.goto(new URL(rota, url).href);
      await pagina.locator(seletor).first().waitFor();
      const medida = await pagina.evaluate(() => {
        const raiz = document.documentElement;
        return {
          largura: raiz.clientWidth,
          conteudo: raiz.scrollWidth,
          tela: document.querySelector('main')?.getBoundingClientRect().width,
          escala: window.visualViewport?.scale,
          elementos: [...document.querySelectorAll('body *')]
            .filter((el) => el.getBoundingClientRect().right > raiz.clientWidth + 1)
            .slice(0, 8).map((el) => el.className || el.tagName),
        };
      });
      if (medida.largura !== width || medida.conteudo > width || medida.tela !== width || Math.abs(medida.escala - 1) > 0.01) {
        falhas.push(`${rota || 'início'} a ${width}px: ${JSON.stringify(medida)}`);
      }
    }

    await conferir('instalar');
    await contexto.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true }));
    await conferir('onboarding');
    await pagina.evaluate(async () => {
      const { ana, bruno } = await import('/src/motor/teste/pessoas.ts');
      const { gravarOnboarding } = await import('/src/repositorio/onboarding.ts');
      const { gravarAjuste } = await import('/src/repositorio/ajustes.ts');
      const { salvarLancamento } = await import('/src/repositorio/lancamentos.ts');
      const { salvarMeta } = await import('/src/repositorio/metas.ts');
      await gravarOnboarding({ ...ana, dividas: bruno.dividas, diaDoSalario: 5 });
      await gravarAjuste('cartao', { diaDeFechamento: 5, diaDeVencimento: 10 });
      await salvarMeta({ id: 'viagem', nome: 'Viagem', objetivo: 'viagem', valorAlvo: 300000, valorAtual: 20000, prioridade: 1, podeMexer: false });
      for (const [id, categoriaId, valor] of [['a', 'mercado', 52450], ['b', 'comida-fora', 16439], ['c', 'outros', 23500000]]) {
        await salvarLancamento({
          id, categoriaId, valor, data: '2026-11-29', origem: 'manual', criadoEm: '2026-11-29T15:00:00Z',
          loja: id === 'c' ? 'EstabelecimentoComNomeExtremamenteLongoSemEspacos'.repeat(3) : 'Loja de teste',
        });
      }
    });
    await conferir('fatura', '.evolucao-barras');
    await conferir('lancar', '[role="dialog"]');
    const rotas = await pagina.evaluate(async () => (await import('/src/telas/rotas.ts')).ROTAS);
    for (const rota of ['', ...rotas.filter((r) => !['fatura', 'lancar', 'instalar'].includes(r))]) {
      await conferir(rota, rota === 'lancamentos-da-fatura' ? '.lancamentos-da-fatura .item-lancamento' : undefined);
    }
    await contexto.close();
  }
  assert.equal(falhas.length, 0, falhas.join('\n'));
  console.log('Telas sem overflow horizontal a 375, 390 e 430 px no WebKit.');
} finally {
  await navegador?.close();
  await servidor.close();
}


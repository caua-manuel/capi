import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { navegar, rolagemSalva, voltar } from './rotas';

let pilha: { url: string; state: unknown }[];
let pos: number;
let y: number;

beforeEach(() => {
  pilha = [{ url: '/', state: null }];
  pos = 0;
  y = 0;
  const historico = {
    get state() { return pilha[pos]!.state; },
    pushState(state: unknown, _t: string, url: string) { pilha = [...pilha.slice(0, pos + 1), { url, state }]; pos++; },
    replaceState(state: unknown, _t: string, url?: string) { pilha[pos] = { url: url ?? pilha[pos]!.url, state }; },
    back() { pos--; },
  };
  vi.stubGlobal('PopStateEvent', class { constructor(public type: string) {} });
  vi.stubGlobal('window', { history: historico, get scrollY() { return y; }, dispatchEvent: () => true, location: { get pathname() { return pilha[pos]!.url; }, origin: 'https://x' } });
});
afterEach(() => vi.unstubAllGlobals());

it('tela nova começa no topo e voltar devolve a rolagem de antes', () => {
  navegar('ajustes');
  y = 700;
  navegar('tetos');
  expect(rolagemSalva()).toBe(0);
  y = 30;
  voltar('ajustes');
  expect(pilha[pos]!.url).toBe('/ajustes');
  expect(rolagemSalva()).toBe(700);
});

it('quem abriu a tela direto pelo endereço vai para o destino padrão', () => {
  voltar('ajustes');
  expect(pilha[pos]!.url).toBe('/ajustes');
});

it('substituir não cria um passo a mais', () => {
  navegar('ajustes');
  navegar('tetos', true);
  voltar('inicio');
  expect(pilha[pos]!.url).toBe('/');
});

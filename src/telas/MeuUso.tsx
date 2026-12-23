import { useState } from 'react';
import { Cabecalho, Folha } from '../componentes/Cabecalho';
import { resumirUso, type RespostaDoBanco, type Uso } from '../motor/uso';
import { Valor } from './discreto';
import { rotuloDaData } from './formato';
import { navegar } from './rotas';

export const RESPOSTAS_DO_BANCO: [RespostaDoBanco, string][] = [['sim', 'Sim'], ['nao', 'Não'], ['nao-precisei', 'Não precisei']];

function duracao(minutos: number): string {
  if (minutos < 1) return 'Menos de 1 minuto';
  if (minutos < 60) return minutos === 1 ? '1 minuto' : `${minutos} minutos`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return horas === 1 ? '1 hora' : `${horas} horas`;
  const dias = Math.round(horas / 24);
  return dias === 1 ? '1 dia' : `${dias} dias`;
}

/** Medidas que só existem neste aparelho. Tela de número: sem Capi (DESIGN.md). */
export function MeuUso({ uso, primeiroGasto, onApagar }: { uso: Uso; primeiroGasto?: number; onApagar: () => Promise<void> }) {
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState(false);
  const r = resumirUso(uso, Date.now(), primeiroGasto);
  const linha = (nome: string, valor: string | number) => <li><span>{nome}</span><span className="num">{valor}</span></li>;
  return (
    <main className="tela tela-detalhe">
      <Cabecalho linha1="Meu uso" linha2="só neste aparelho" onVoltar={() => navegar('ajustes')} />
      <Folha>
        <section className="cartao-destaque" style={{ margin: 0 }}>
          <div className="sub">Nos últimos 7 dias, abri por conta própria em</div>
          <div className="num numero-grande">{r.diasPorContaPropria} {r.diasPorContaPropria === 1 ? 'dia' : 'dias'}</div>
          <div className="sub">Pelo ícone, sem notificação na última hora</div>
        </section>
        <section className="cartao" style={{ margin: '12px 0 0' }} aria-label="Últimos 7 dias">
          <h2 className="titulo">Últimos 7 dias</h2>
          <ul className="lista-compra">
            {linha('Dias em que abri', r.diasDeUso)}
            {linha('Aberturas pelo ícone', r.peloIcone)}
            {linha('Aberturas pela notificação', r.pelaNotificacao)}
            {r.minutosAteOPrimeiroGasto !== null && linha('Da primeira abertura ao primeiro gasto', duracao(r.minutosAteOPrimeiroGasto))}
          </ul>
        </section>
        {uso.conferencias.length > 0 && (
          <section className="cartao" style={{ margin: '12px 0 0' }} aria-label="Conferências com o banco">
            <h2 className="titulo">Diferença em cada conferência</h2>
            <ul className="lista-compra">
              {uso.conferencias.slice(-5).reverse().map((c, i) => (
                <li key={`${c.data}-${i}`}><span>{rotuloDaData(c.data)}</span><span className="num">{c.diferenca === 0 ? 'Bateu' : <Valor centavos={Math.abs(c.diferenca)} />}</span></li>
              ))}
            </ul>
          </section>
        )}
        {uso.respostas.length > 0 && (
          <section className="cartao" style={{ margin: '12px 0 0' }} aria-label="Olhou aqui antes do banco">
            <h2 className="titulo">Olhei aqui antes do banco</h2>
            <ul className="lista-compra">
              {uso.respostas.slice(-4).reverse().map((x) => <li key={x.data}><span>Semana até {rotuloDaData(x.data)}</span><span>{RESPOSTAS_DO_BANCO.find(([id]) => id === x.resposta)?.[1]}</span></li>)}
            </ul>
          </section>
        )}
        <p className="rotulo" style={{ margin: '12px 8px' }}>Nada disso sai do aparelho, nem no backup.</p>
        {confirmando ? (
          <div className="linha-form">
            <p style={{ margin: '0 8px', fontWeight: 600 }}>Apagar todas as medidas? Seus gastos continuam aqui.</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="chip" style={{ flex: 1, background: 'var(--sf)' }} onClick={() => setConfirmando(false)}>Cancelar</button>
              <button type="button" className="chip" aria-pressed="true" style={{ flex: 1 }} onClick={() => void onApagar().then(() => setConfirmando(false), () => setErro(true))}>Apagar</button>
            </div>
          </div>
        ) : <button type="button" className="botao-secundario" onClick={() => setConfirmando(true)}>Apagar medidas</button>}
        {erro && <p role="alert" className="rotulo">Não consegui apagar. Tente de novo.</p>}
      </Folha>
    </main>
  );
}

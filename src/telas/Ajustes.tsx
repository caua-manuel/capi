import { useState, type ReactNode } from 'react';
import { Icone, type NomeDoIcone } from '../componentes/Icone';
import { navegar, type Rota } from './rotas';
import { PRIVACIDADE } from './textosDePrivacidade';
import type { Aparencia } from './aparencia';
import type { PreferenciasDeAvisosPush } from '../motor/avisosPush';
import type { AtualizacaoDoCapi, ResultadoDaProcura } from '../atualizacaoDoCapi';

interface Props {
  discreto: boolean;
  /** Está no Safari do iPhone, fora da Tela de Início: mostra o atalho para a tela de instalação. */
  podeInstalar: boolean;
  /** Versão nova já baixada, à espera de ativar. */
  atualizacao: AtualizacaoDoCapi | null;
  onProcurarAtualizacao: () => Promise<ResultadoDaProcura>;
  aparencia: Aparencia;
  onMudarAparencia: (a: Aparencia) => void;
  onAlternarDiscreto: () => void;
  salvarConhecidas: boolean;
  onMudarSalvarConhecidas: (ligado: boolean) => void;
  avisosPush: PreferenciasDeAvisosPush | null;
  onMudarAvisoPush: (tipo: keyof PreferenciasDeAvisosPush, ligado: boolean) => void;
  /** Primeiro dia em que os avisos voltam, durante uma pausa. */
  pausadoAte?: string;
  onPausar: (pausar: boolean) => void;
  /** O aviso da manhã se desligou depois de duas vezes ignorado. */
  manhaSeDesligou: boolean;
  erroDosAvisos: boolean;
  quantidadeDeFixos: number;
  categoriasPadrao: number;
  categoriasProprias: number;
  resumoDosParametros: string;
  resumoDoBackup: string;
  resumoDosCartoes: string;
}

interface Item {
  rota: Rota;
  icone: NomeDoIcone;
  titulo: string;
  descricao: string;
}

function Linha({ icone, titulo, descricao, verde, fim, onClick }: {
  icone: NomeDoIcone; titulo: string; descricao: string; verde?: boolean; fim?: ReactNode; onClick?: () => void;
}) {
  const miolo = (
    <>
      <span className={verde ? 'ajuste-icone verde' : 'ajuste-icone'}><Icone nome={icone} tamanho={19} traco={1.7} /></span>
      <span className="ajuste-texto">
        <span className="ajuste-titulo">{titulo}</span>
        <span className="ajuste-sub">{descricao}</span>
      </span>
      {fim}
    </>
  );
  return onClick ? <button type="button" className="linha-ajuste" onClick={onClick}>{miolo}</button> : <div className="linha-ajuste">{miolo}</div>;
}

const seta = <span className="ajuste-seta"><Icone nome="seta" tamanho={16} /></span>;

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="grupo" aria-label={titulo}>
      <h2 className="grupo-titulo">{titulo}</h2>
      <div className="grupo-cartao">{children}</div>
    </section>
  );
}

export function Ajustes({ discreto, podeInstalar, atualizacao, onProcurarAtualizacao, aparencia, onMudarAparencia, onAlternarDiscreto, salvarConhecidas, onMudarSalvarConhecidas,
  avisosPush, onMudarAvisoPush, pausadoAte, onPausar, manhaSeDesligou, erroDosAvisos, quantidadeDeFixos, categoriasPadrao, categoriasProprias, resumoDosParametros, resumoDoBackup, resumoDosCartoes }: Props) {
  const acompanhar: Item[] = [
    { rota: 'metas', icone: 'alvo', titulo: 'Metas', descricao: 'Quanto falta e quando chega' },
    { rota: 'posso-comprar', icone: 'sacola', titulo: 'Posso comprar?', descricao: 'Para uma compra maior, antes de pagar' },
    { rota: 'tetos', icone: 'grafico', titulo: 'Tetos', descricao: 'O gasto do mês em cada Categoria' },
    { rota: 'diagnostico', icone: 'grafico', titulo: 'Diagnóstico', descricao: 'Sobra, 50-30-20, fôlego e Status' },
    { rota: 'dividas', icone: 'recibo', titulo: 'Dívidas', descricao: 'Avalanche x bola de neve e texto para renegociar' },
  ];
  const cadastros: Item[] = [
    { rota: 'onboarding', icone: 'lapis', titulo: 'Suas respostas', descricao: 'Renda, moradia, fixos, dívidas e objetivos' },
    { rota: 'fixos', icone: 'calendario', titulo: 'Fixos', descricao: quantidadeDeFixos === 0 ? 'Nenhum cadastrado ainda' : quantidadeDeFixos === 1 ? '1 item, entra sozinho todo mês' : `${quantidadeDeFixos} itens, entram sozinhos todo mês` },
    { rota: 'cartoes', icone: 'cartao', titulo: 'Cartões', descricao: resumoDosCartoes },
    { rota: 'categorias', icone: 'etiqueta', titulo: 'Categorias', descricao: `${categoriasPadrao} padrão · ${categoriasProprias} ${categoriasProprias === 1 ? 'sua' : 'suas'}` },
    { rota: 'lojas-aprendidas', icone: 'etiqueta', titulo: 'Lojas aprendidas', descricao: 'Corrija ou apague a Categoria lembrada' },
    { rota: 'parametros', icone: 'percentual', titulo: 'Parâmetros', descricao: resumoDosParametros },
  ];
  const lista = (itens: Item[]) => itens.map((item) => (
    <Linha key={item.rota} icone={item.icone} titulo={item.titulo} descricao={item.descricao} fim={seta} onClick={() => navegar(item.rota)} />
  ));

  const [procura, setProcura] = useState<ResultadoDaProcura | 'procurando' | null>(null);
  async function atualizarCapi() {
    if (atualizacao) {
      atualizacao.aplicar();
      return;
    }
    if (procura === 'procurando') return;
    setProcura('procurando');
    setProcura(await onProcurarAtualizacao().catch((): ResultadoDaProcura => 'sem-conexao'));
  }
  const descricaoDaVersao = atualizacao?.aplicando ? 'Atualizando…'
    : atualizacao ? 'Nova versão pronta. Toque para atualizar'
    : procura === 'procurando' ? 'Procurando versão nova…'
    : procura === 'em-dia' ? 'Você já está na versão mais nova'
    : procura === 'sem-conexao' ? 'Sem internet agora. Tente de novo depois'
    : procura === 'indisponivel' ? 'Este navegador não atualiza sozinho. Recarregue a página'
    : 'Procurar versão nova. Seus dados não mudam';

  return (
    <main className="tela">
      <h1 className="titulo-ajustes">Mais</h1>
      <div className="cartao-capi-gelo">
        <img className="capi" src={`${import.meta.env.BASE_URL}capi/capi-cofre.png`} alt="" style={{ height: 96 }} />
        <div>
          <div style={{ fontWeight: 600 }}>Seus dados ficam comigo</div>
          <div className="texto-2" style={{ fontSize: 13 }}>Seu Plano fica neste celular. Faça backup todo mês.</div>
        </div>
      </div>

      <Grupo titulo="Acompanhar">{lista(acompanhar)}</Grupo>

      <Grupo titulo="Apple Pay">
        <Linha icone="raio" titulo="Lançar pelo Apple Pay" descricao="O gasto entra sozinho e a notificação mostra o que resta" fim={seta} onClick={() => navegar('atalho')} />
        <Linha icone="sacola" titulo="Compra online (em teste)" descricao="Pelo aviso de compra do seu banco" fim={seta} onClick={() => navegar('compra-online')} />
        <Linha icone="check" titulo="Salvar pagamentos sozinho" descricao="Loja nova entra e espera você escolher a Categoria"
          fim={<input type="checkbox" role="switch" className="interruptor" aria-label="Salvar pagamentos sozinho"
            checked={salvarConhecidas} onChange={(e) => onMudarSalvarConhecidas(e.target.checked)} />} />
        {podeInstalar && (
          <Linha icone="casa" titulo="Instalar na Tela de Início" descricao="Os dados ficam no app instalado, não no navegador" fim={seta} onClick={() => navegar('instalar')} />
        )}
      </Grupo>

      <Grupo titulo="Avisos por notificação">
        {([
          ['fimDeSemana', 'Check-in do fim de semana', 'Sexta às 19h, se faltar conferir'],
          ['fatura', 'Fechamento da Fatura', 'Três dias antes de fechar, às 9h'],
          ['salario', 'Dia do salário', 'No dia, às 9h'],
          ['manha', 'Manhã', manhaSeDesligou ? 'Desliguei sozinho depois de duas manhãs sem resposta' : 'Às 9h, só depois de um dia inteiro sem abrir'],
        ] as const).map(([id, titulo, descricao]) => (
          <Linha key={id} icone="sino" titulo={titulo} descricao={descricao} fim={
            <input type="checkbox" role="switch" className="interruptor" aria-label={titulo}
              disabled={!avisosPush} checked={avisosPush?.[id] ?? false} onChange={(e) => onMudarAvisoPush(id, e.target.checked)} />
          } />
        ))}
        <Linha icone="sino" titulo="Pausar por 7 dias" descricao={pausadoAte ? `Voltam em ${pausadoAte.slice(8, 10)}/${pausadoAte.slice(5, 7)}` : 'O recibo do Apple Pay continua'}
          fim={<input type="checkbox" role="switch" className="interruptor" aria-label="Pausar avisos por 7 dias" checked={Boolean(pausadoAte)} onChange={(e) => onPausar(e.target.checked)} />} />
        <p className="ajuste-sub" style={{ margin: '4px 0 12px' }}>No máximo 1 por dia e 2 por semana. Precisa do Apple Pay ligado neste aparelho.</p>
        {erroDosAvisos && <p role="status" className="rotulo">Vou tentar atualizar a agenda quando você abrir o Capi de novo.</p>}
      </Grupo>

      <Grupo titulo="Cadastros">{lista(cadastros)}</Grupo>

      <Grupo titulo="Privacidade e backup">
        <Linha icone="olhoFechado" titulo="Modo discreto" descricao="Esconde os valores"
          fim={<input type="checkbox" role="switch" className="interruptor" aria-label="Modo discreto" checked={discreto} onChange={onAlternarDiscreto} />} />
        <Linha icone="escudo" verde titulo={PRIVACIDADE.tituloEmAjustes} descricao={PRIVACIDADE.ponte} />
        <Linha icone="baixar" titulo="Backup" descricao={`${resumoDoBackup} · senha opcional`} fim={seta} onClick={() => navegar('backup')} />
      </Grupo>

      <Grupo titulo="Aparência">
        <div className="linha-ajuste" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
          <span className="ajuste-sub">Claro é o padrão. O escuro é para quem prefere usar à noite.</span>
          <div className="segmentado" role="radiogroup" aria-label="Aparência">
            {([['automatica', 'Automática'], ['clara', 'Clara'], ['escura', 'Escura']] as const).map(([id, nome]) => (
              <button key={id} type="button" role="radio" aria-checked={aparencia === id} onClick={() => onMudarAparencia(id)}>{nome}</button>
            ))}
          </div>
        </div>
      </Grupo>

      <Grupo titulo="Sobre o Capi">
        <Linha icone="grafico" titulo="Meu uso" descricao="Quantos dias você abriu o Capi, só neste aparelho" fim={seta} onClick={() => navegar('meu-uso')} />
        <Linha icone="repetir" titulo="Atualizar Capi" descricao={descricaoDaVersao} fim={seta} onClick={() => void atualizarCapi()} />
      </Grupo>

      <p className="rotulo" style={{ margin: '16px 28px 0', textAlign: 'center', color: 'var(--tx3)' }}>
        Este plano é educativo e não é recomendação de investimento. O Capi nunca pede senha de banco nem número de cartão.
      </p>
    </main>
  );
}

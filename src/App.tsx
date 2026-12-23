import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { acompanharAtualizacao, mostraAvisoDeNovaVersao, procurarAtualizacao, type AtualizacaoDoCapi } from './atualizacaoDoCapi';
import { criarCategoriaPropria, montarCategorias, type Categoria, type Grupo } from './dominio/categorias';
import { apagarCategoriaPropria, gravarEscondidas, lerEscondidas, listarCategoriasProprias, salvarCategoriaPropria } from './repositorio/categorias';
import { Categorias } from './telas/Categorias';
import { ProvedorDiscreto } from './telas/discreto';
import { CHAVE_MODO_DISCRETO, gravarAjuste, lerAjuste } from './repositorio/ajustes';
import { useAvisosPush, CHAVE_AVISOS_PUSH } from './telas/useAvisosPush';
import { AVISOS_PUSH_DESLIGADOS, type PreferenciasDeAvisosPush } from './motor/avisosPush';
import { comCategoria, type Lancamento } from './dominio/lancamento';
import { sugerirCategoria, type RegrasDeEstabelecimento } from './leitor/leitor';
import { DIAS_DO_ESTORNO, periodoDaFatura, prepararImportacao } from './conciliacao/importacao';
import { gravarImportacao, listarLancamentosEntre } from './repositorio/importacao';
import { lerUrlDeEntrada } from './leitor/url';
import { buscarPendentesDoAtalho, dispensarPerdidos, lerCodigoDoAparelho, ouvirMudancasDoCodigo, pagamentosPerdidos } from './leitor/pushDoAtalho';
import type { PendenteDoAtalho } from './dominio/pendente';
import { CHAVE_SALVAR_SOZINHO, descartarPendenteDoAtalho, desfazerSalvamentosAutomaticos, listarPendentesDoAtalho, salvarPendenteComoLancamento, type SalvamentoAutomatico } from './repositorio/pendentes';
import { apagarComSeguintes, desfazerGastoSalvo, type GastoSalvo, listarLancamentos, listarLancamentosDesde, listarLancamentosDoMes, restaurarLancamentos, salvarLancamentoERegra } from './repositorio/lancamentos';
import { chaveDaLoja } from './leitor/normalizar';
import { AvisoDeDesfazer } from './componentes/AvisoDeDesfazer';
import { AvisoDeNovaVersao } from './componentes/AvisoDeNovaVersao';
import { NaoEncontrada } from './telas/NaoEncontrada';
import type { RespostasDoOnboarding } from './dominio/onboarding';
import { calcular, informarFatura, type EntradaDoMotor } from './motor';
import type { AjusteDaFatura, Conferencia, LimiteDaFatura, RespostaDoEstouro, RespostasDoEstouro } from './dominio/limiteDaFatura';
import { informarLimite } from './motor/semana';
import { aceitarAjuste, diferencaDoBanco, semAjustesDaFatura, ultimaConferencia } from './motor/conferencia';
import { Conferir } from './telas/Conferir';
import { comprasParaLembrar, type Compra, type CompraEmEspera } from './motor/compra';
import { PossoComprar } from './telas/PossoComprar';
import { somarDias, somarMeses } from './motor/datas';
import { sincronizarFixosDoOnboarding } from './motor/fixos';
import type { Fixo } from './dominio/fixo';
import { listarFixos, salvarFixo, salvarFixos } from './repositorio/fixos';
import { Fixos } from './telas/Fixos';
import type { Meta } from './dominio/meta';
import { apagarMeta, listarMetas, salvarMeta } from './repositorio/metas';
import { Metas } from './telas/Metas';
import { EseSim } from './telas/EseSim';
import { aplicarCenario } from './motor/simulador';
import type { AjustesDoPlano } from './motor/plano';
import { Dividas } from './telas/Dividas';
import type { Fatura } from './dominio/fatura';
import { listarFaturas } from './repositorio/faturas';
import { Assinaturas } from './telas/Assinaturas';
import { Analise } from './telas/Analise';
import { analisarGastos } from './motor/analise';
import { Fatura as TelaFatura, TODOS_OS_CARTOES } from './telas/Fatura';
import { Cartoes } from './telas/Cartoes';
import { ImportarFatura } from './telas/ImportarFatura';
import { LancamentosDaFatura } from './telas/LancamentosDaFatura';
import { ciclosDosLancamentos } from './motor/previsao';
import { cartaoDe, cartaoPrincipal, ID_DO_CARTAO_PRINCIPAL, incluirCartao, type CartoesDoUsuario, type DatasDoCartao, type RascunhoDoCartao } from './dominio/cartao';
import { apagarCartao, lerCartoes, salvarCartoes } from './repositorio/cartoes';
import { bancoPeloNome } from './leitor/cartao';
import { cartaoDoPendente, salvarPagamentosQueChegaram } from './leitor/pagamentos';
import type { AvisoMostrado } from './motor/avisos';
import { Cabecalho, Folha } from './componentes/Cabecalho';
import { BarraDeBaixo, ehAba } from './componentes/BarraDeBaixo';
import { mesCurto } from './telas/formato';
import { gravarParametros, lerParametros, parametrosPadraoSalvos, type ParametrosSalvos } from './repositorio/parametros';
import { Parametros, resumoDosParametros } from './telas/Parametros';
import { montarCalendario } from './motor/calendario';
import { Calendario } from './telas/Calendario';
import { fecharMes, mesParaFechar } from './motor/fechamento';
import { Fechamento } from './telas/Fechamento';
import { fazerCheckin, horaDoCheckin, jaFezCheckin } from './motor/checkin';
import { lojasFrequentes, type LojaFrequente } from './motor/lojas';
import { LancarLoja } from './telas/LancarLoja';
import { perguntarDoBanco, USO_VAZIO, type Uso } from './motor/uso';
import { anotarAbertura, anotarConferencia, anotarRespostaDoBanco, apagarUso } from './repositorio/uso';
import { MeuUso } from './telas/MeuUso';
import { CheckIn } from './telas/CheckIn';
import { DiaDoPagamento } from './telas/DiaDoPagamento';
import { Lembretes } from './telas/Lembretes';
import { Backup } from './telas/Backup';
import { capiDoDia, type CapiDoDia } from './motor/capiDoDia';
import { registrarBackupFeito } from './repositorio/backup';
import { gravarOnboarding, lerOnboarding } from './repositorio/onboarding';
import { Diagnostico } from './telas/Diagnostico';
import { Onboarding } from './telas/Onboarding';
import { apagarRegra, gravarRegra, lerRegras } from './repositorio/regras';
import { Ajustes } from './telas/Ajustes';
import { LojasAprendidas } from './telas/LojasAprendidas';
import { Instalar } from './telas/Instalar';
import { lerAmbiente, precisaInstalar } from './telas/instalacao';
import { aparenciaSalva, aplicarAparencia, CHAVE_APARENCIA, guardarAparencia, ouvirTemaDoAparelho, type Aparencia } from './telas/aparencia';
import { Atalho } from './telas/Atalho';
import { Inicio, type MetaNaHome } from './telas/Inicio';
import { NovoGasto, type PreenchimentoDoGasto } from './telas/NovoGasto';
import { centavosParaTexto, hoje, mesDe } from './telas/formato';
import { navegar, rotaAtual, type Rota } from './telas/rotas';

type Folha = { tipo: 'loja'; loja: LojaFrequente } | { tipo: 'novo'; preenchimento?: PreenchimentoDoGasto } | { tipo: 'editar'; lancamento: Lancamento } | null;

/** Se o app abriu pela URL de entrada (ADR 0003), devolve o Novo gasto preenchido. */
function folhaDaUrl(): Folha {
  if (rotaAtual() !== 'lancar') return null;
  const entrada = lerUrlDeEntrada(window.location.search);
  if (!entrada) return { tipo: 'novo' };
  // O valor vai na frente para o Leitor não confundir números do nome da Loja ("99 Food") com o valor.
  const texto = [entrada.valor !== null ? centavosParaTexto(entrada.valor) : '', entrada.loja].filter(Boolean).join(' ');
  return { tipo: 'novo', preenchimento: { texto, origem: entrada.origem } };
}

export function App() {
  const [dataDeHoje, setDataDeHoje] = useState(hoje);
  const mes = mesDe(dataDeHoje);
  useEffect(() => {
    const conferirData = () => setDataDeHoje(hoje());
    const intervalo = window.setInterval(conferirData, 60_000);
    window.addEventListener('focus', conferirData);
    document.addEventListener('visibilitychange', conferirData);
    return () => {
      window.clearInterval(intervalo);
      window.removeEventListener('focus', conferirData);
      document.removeEventListener('visibilitychange', conferirData);
    };
  }, []);
  const [atualizacao, setAtualizacao] = useState<AtualizacaoDoCapi | null>(null);
  const [avisoDeVersaoDispensado, setAvisoDeVersaoDispensado] = useState(false);
  const podeRecarregar = useRef(false);
  useEffect(() => acompanharAtualizacao(setAtualizacao, () => podeRecarregar.current), []);
  const [rota, setRota] = useState<Rota>(() => (rotaAtual() === 'lancar' ? 'inicio' : rotaAtual()));
  const [lancamentos, setLancamentos] = useState<Lancamento[]>([]);
  const [regras, setRegras] = useState<RegrasDeEstabelecimento>({});
  const [salvarConhecidas, setSalvarConhecidas] = useState(true);
  const [folha, setFolha] = useState<Folha>(folhaDaUrl);
  const [perdidos, setPerdidos] = useState(pagamentosPerdidos);
  const [pendentesDoAtalho, setPendentesDoAtalho] = useState<PendenteDoAtalho[]>([]);
  const pendenteAberto = folha ? undefined : pendentesDoAtalho[0];
  const folhaAberta: Folha = folha ?? (pendenteAberto ? {
    tipo: 'novo', preenchimento: {
      origem: 'applepay', pendente: pendenteAberto,
      texto: `${centavosParaTexto(pendenteAberto.valor)} ${pendenteAberto.loja}`,
    },
  } : null);
  const temFolhaAberta = Boolean(folhaAberta);
  useLayoutEffect(() => {
    podeRecarregar.current = !temFolhaAberta;
  }, [temFolhaAberta]);
  const [proprias, setProprias] = useState<Categoria[]>([]);
  const [escondidas, setEscondidas] = useState<string[]>([]);
  const { todas, visiveis } = useMemo(() => montarCategorias(proprias, escondidas), [proprias, escondidas]);
  // Nulo enquanto lê a escolha salva: os valores ficam escondidos até lá, para não piscar em público.
  const [discreto, setDiscreto] = useState<boolean | null>(null);

  useEffect(() => {
    void lerAjuste<boolean>(CHAVE_MODO_DISCRETO).then((salvo) => setDiscreto(salvo ?? false));
  }, []);

  const [ambiente] = useState(lerAmbiente);
  const precisaDeInstalacao = precisaInstalar(ambiente);
  // Nulo enquanto lê a escolha salva de continuar no navegador.
  const [instalacaoDispensada, setInstalacaoDispensada] = useState<boolean | null>(precisaDeInstalacao ? null : true);
  useEffect(() => {
    if (precisaDeInstalacao) void lerAjuste<boolean>('instalacao-dispensada').then((v) => setInstalacaoDispensada(v === true));
  }, [precisaDeInstalacao]);

  const [aparencia, setAparencia] = useState<Aparencia>(aparenciaSalva);
  useEffect(() => {
    // O backup traz a escolha junto com os outros ajustes: ela vale sobre a cópia do aparelho.
    void lerAjuste<Aparencia>(CHAVE_APARENCIA).then((salva) => { if (salva) { guardarAparencia(salva); setAparencia(salva); } });
  }, []);
  useEffect(() => {
    aplicarAparencia(aparencia);
    return aparencia === 'automatica' ? ouvirTemaDoAparelho(() => aplicarAparencia(aparencia)) : undefined;
  }, [aparencia]);
  function mudarAparencia(nova: Aparencia) {
    setAparencia(nova);
    guardarAparencia(nova);
    void gravarAjuste(CHAVE_APARENCIA, nova);
  }

  async function alternarDiscreto() {
    const novo = !discreto;
    setDiscreto(novo);
    await gravarAjuste(CHAVE_MODO_DISCRETO, novo);
  }

  useEffect(() => {
    // Depois de ler a URL de entrada, o endereço volta para a Início.
    if (rotaAtual() === 'lancar') navegar('inicio', true);
    const aoNavegar = () => setRota(rotaAtual());
    window.addEventListener('popstate', aoNavegar);
    return () => window.removeEventListener('popstate', aoNavegar);
  }, []);

  // Nulo enquanto carrega; indefinido quando ainda não respondeu.
  const [onboarding, setOnboarding] = useState<RespostasDoOnboarding | undefined | null>(null);
  const [recentes, setRecentes] = useState<Lancamento[]>([]);
  const [fixos, setFixos] = useState<Fixo[]>([]);
  const [metas, setMetas] = useState<Meta[]>([]);
  const [faturas, setFaturas] = useState<Fatura[]>([]);
  const [cartoes, setCartoes] = useState<CartoesDoUsuario>({ cartoes: [], padrao: null });
  const cartao = cartoes.cartoes.find((c) => c.id === cartoes.padrao);
  // O cartão escolhido na Fatura; os Lançamentos da fatura são os dele (em Todos, os do padrão).
  const [cartaoNaFatura, setCartaoNaFatura] = useState(TODOS_OS_CARTOES);
  const cartaoDosLancamentos = cartoes.cartoes.find((c) => c.id === cartaoNaFatura) ?? cartao;
  const [parametros, setParametros] = useState<ParametrosSalvos>(parametrosPadraoSalvos);
  const [preferenciasPush, setPreferenciasPush] = useState<PreferenciasDeAvisosPush | null>(null);
  function mudarPreferenciasPush(tipo: keyof PreferenciasDeAvisosPush, ligado: boolean) {
    const anteriores = preferenciasPush ?? AVISOS_PUSH_DESLIGADOS;
    const novas = { ...anteriores, [tipo]: ligado };
    setPreferenciasPush(novas);
    void gravarAjuste(CHAVE_AVISOS_PUSH, novas).catch(() => setPreferenciasPush((atuais) => atuais === novas ? anteriores : atuais));
  }
  useEffect(() => { void lerParametros().then(setParametros); }, []);
  function salvarParametros(novos: ParametrosSalvos) {
    setParametros(novos);
    void gravarParametros(novos);
  }
  const [ajustesDoPlano, setAjustesDoPlano] = useState<AjustesDoPlano>({ cortes: {} });
  useEffect(() => { void lerAjuste<AjustesDoPlano>('ajustes-do-plano').then((s) => s && setAjustesDoPlano(s)); }, []);
  // O Limite da Fatura confirmado e as diferenças informadas entre o banco e o Capi.
  const [limitesDaFatura, setLimitesDaFatura] = useState<LimiteDaFatura[]>([]);
  const [conferencias, setConferencias] = useState<Conferencia[]>([]);
  const [respostasDoEstouro, setRespostasDoEstouro] = useState<RespostasDoEstouro>({});
  const [ajustesDaFatura, setAjustesDaFatura] = useState<AjusteDaFatura[]>([]);
  const [avisosMostrados, setAvisosMostrados] = useState<AvisoMostrado[]>([]);
  // Última abertura antes de hoje, lida uma vez, para o Aviso "sumiu".
  const [ultimaAbertura, setUltimaAbertura] = useState<string | undefined>();

  useEffect(() => {
    void (async () => {
      const anterior = await lerAjuste<string>('ultima-abertura');
      setUltimaAbertura(anterior && anterior < hoje() ? anterior : undefined);
      await gravarAjuste('ultima-abertura', hoje());
      setAvisosMostrados((await lerAjuste<AvisoMostrado[]>('avisos-mostrados')) ?? []);
    })();
  }, []);

  const recarregar = useCallback(async () => {
    const [lista, r, p, e, o, rec, fx, mt, ft, ct, automatico, push, limites, ajustes, estouros, conferidas] = await Promise.all([
      listarLancamentosDoMes(mes), lerRegras(), listarCategoriasProprias(), lerEscondidas(), lerOnboarding(), listarLancamentosDesde(somarMeses(mes, -5)), listarFixos(), listarMetas(), listarFaturas(), lerCartoes(),
      lerAjuste<boolean>(CHAVE_SALVAR_SOZINHO),
      lerAjuste<PreferenciasDeAvisosPush>(CHAVE_AVISOS_PUSH),
      lerAjuste<LimiteDaFatura[]>('limites-da-fatura'), lerAjuste<AjusteDaFatura[]>('ajustes-da-fatura'), lerAjuste<RespostasDoEstouro>('respostas-do-estouro'), lerAjuste<Conferencia[]>('conferencias'),
    ]);
    setLimitesDaFatura(limites ?? []);
    setAjustesDaFatura(ajustes ?? []);
    setRespostasDoEstouro(estouros ?? {});
    setConferencias(conferidas ?? []);
    setLancamentos(lista);
    setRegras(r);
    setSalvarConhecidas(automatico !== false);
    setPreferenciasPush(push ?? AVISOS_PUSH_DESLIGADOS);
    setProprias(p);
    setEscondidas(e);
    setOnboarding(o);
    setRecentes(rec);
    setMetas(mt);
    setFaturas(ft);
    setCartoes(ct);
    // Quem respondeu o Onboarding antes dos Fixos existirem ganha os Fixos dele cadastrados.
    if (o && fx.length === 0) {
      const criados = sincronizarFixosDoOnboarding([], o, mesDe(o.respondidoEm));
      await salvarFixos(criados);
      setFixos(criados);
    } else {
      setFixos(fx);
    }
    // Primeira vez no app: começa pelo Onboarding.
    if (!o && lista.length === 0 && rotaAtual() === 'inicio') navegar('onboarding', true);
  }, [mes]);


  const [salvamentos, setSalvamentos] = useState<{ itens: SalvamentoAutomatico[]; chave: number } | null>(null);
  const expirarSalvamentos = useCallback(() => setSalvamentos(null), []);
  const leituraDaFila = useRef(0);
  const relerPendentes = useCallback(async (salvarAutomaticamente = false) => {
    const leitura = ++leituraDaFila.current;
    const salvos = salvarAutomaticamente
      ? await salvarPagamentosQueChegaram(hoje()).catch(() => [])
      : [];
    const fila = await listarPendentesDoAtalho();
    if (leitura === leituraDaFila.current) setPendentesDoAtalho(fila);
    if (salvos.length) {
      setSalvamentos((anterior) => ({ itens: [...(anterior?.itens ?? []), ...salvos], chave: (anterior?.chave ?? 0) + 1 }));
      await recarregar();
    }
  }, [recarregar]);

  async function desfazerSalvamentos() {
    if (!salvamentos) return;
    await desfazerSalvamentosAutomaticos(salvamentos.itens);
    setSalvamentos((atual) => {
      if (!atual || atual === salvamentos) return null;
      const itens = atual.itens.filter((item) => !salvamentos.itens.includes(item));
      return itens.length ? { ...atual, itens } : null;
    });
    await Promise.all([relerPendentes(), recarregar()]);
  }

  useEffect(() => {
    const { standaloneDoIOS, modoDeExibicaoStandalone } = lerAmbiente();
    if (!standaloneDoIOS && !modoDeExibicaoStandalone) return;

    let ultimaBusca: Promise<void> | undefined;
    const reler = () => { void relerPendentes(true).catch(() => {}); };
    let ativo = true;
    const buscar = () => {
      if (document.visibilityState === 'hidden') return;
      // O recibo pode ter gravado um gasto enquanto o Capi estava em segundo plano.
      void recarregar();
      reler();
      const codigo = lerCodigoDoAparelho();
      if (!codigo || !navigator.onLine) return;
      const busca = buscarPendentesDoAtalho(codigo);
      if (busca === ultimaBusca) return;
      ultimaBusca = busca;
      void busca.then(() => { if (ativo) { reler(); setPerdidos(pagamentosPerdidos()); } })
        .catch(() => { /* A próxima abertura ou volta da rede tenta de novo. */ });
    };
    const aoTocarNaNotificacao = (evento: MessageEvent) => {
      if (evento.data?.tipo === 'buscar-pendentes-do-atalho') buscar();
      if (evento.data?.tipo === 'gasto-salvo') void recarregar();
    };
    const pararDeOuvir = ouvirMudancasDoCodigo(buscar);
    window.addEventListener('focus', buscar);
    window.addEventListener('online', buscar);
    document.addEventListener('visibilitychange', buscar);
    navigator.serviceWorker?.addEventListener('message', aoTocarNaNotificacao);
    buscar();
    return () => {
      ativo = false;
      leituraDaFila.current++;
      pararDeOuvir();
      window.removeEventListener('focus', buscar);
      window.removeEventListener('online', buscar);
      document.removeEventListener('visibilitychange', buscar);
      navigator.serviceWorker?.removeEventListener('message', aoTocarNaNotificacao);
    };
  }, [relerPendentes, recarregar]);

  const [historicoDaFatura, setHistoricoDaFatura] = useState<Lancamento[] | 'erro' | null>(null);
  useEffect(() => {
    if (rota !== 'lancamentos-da-fatura') {
      setHistoricoDaFatura(null);
      return;
    }
    if (!cartao) return;
    let ativo = true;
    void listarLancamentos().then(
      (lista) => { if (ativo) setHistoricoDaFatura(lista); },
      () => { if (ativo) setHistoricoDaFatura('erro'); },
    );
    return () => { ativo = false; };
    // A atualização de recentes também sinaliza gravações em ciclos antigos.
  }, [rota, cartao, recentes]);

  const ciclosDaFatura = useMemo(() => (
    cartaoDosLancamentos && Array.isArray(historicoDaFatura)
      ? ciclosDosLancamentos(hoje(), cartaoDosLancamentos, historicoDaFatura.filter((l) => cartaoDe(l.cartaoId, cartoes) === cartaoDosLancamentos.id))
      : null
  ), [cartaoDosLancamentos, cartoes, historicoDaFatura]);

  const entradaDoMotor = useMemo<EntradaDoMotor | null>(() => {
    if (!onboarding) return null;
    return {
      hoje: dataDeHoje, onboarding, fixos,
      categorias: todas, lancamentos: recentes, parametros: parametros.valores, metas, faturas, cartoes, avisosMostrados, ultimaAbertura, ajustesDoPlano,
      limitesDaFatura, ajustesDaFatura, respostasDoEstouro,
    };
  }, [dataDeHoje, onboarding, fixos, todas, recentes, metas, faturas, cartoes, avisosMostrados, ultimaAbertura, parametros, ajustesDoPlano, limitesDaFatura, ajustesDaFatura, respostasDoEstouro]);
  const saida = useMemo(() => (entradaDoMotor ? calcular(entradaDoMotor) : null), [entradaDoMotor]);
  const erroDosAvisos = useAvisosPush({
    ativo: ambiente.standaloneDoIOS || ambiente.modoDeExibicaoStandalone,
    preferencias: preferenciasPush, discreto, tetos: saida?.plano.tetos, previsoes: saida?.previsoes ?? [],
    lancamentos: recentes, categorias: todas,
  });

  const calendario = useMemo(() => {
    if (!onboarding || !saida) return null;
    return montarCalendario({
      hoje: hoje(), fixos, recorrentes: saida.recorrentes, lancamentos: recentes, faturas, cartoes, anuais: onboarding.anuais, respondidoEm: onboarding.respondidoEm,
      salario: onboarding.diaDoSalario ? { dia: onboarding.diaDoSalario, valor: onboarding.renda.valor } : undefined,
    });
  }, [onboarding, saida, fixos, faturas, cartoes, recentes]);

  // Meu uso: cada volta ao Capi é anotada só no aparelho.
  const [uso, setUso] = useState<Uso>(USO_VAZIO);
  const [primeiroGasto, setPrimeiroGasto] = useState<number | undefined>();
  useEffect(() => {
    const anotar = () => {
      if (document.visibilityState === 'hidden') return;
      void (async () => {
        const criados = (await listarLancamentos()).map((l) => Date.parse(l.criadoEm)).filter(Number.isFinite);
        setPrimeiroGasto(criados.length ? Math.min(...criados) : undefined);
        setUso(await anotarAbertura(criados.length > 0));
      })().catch(() => { /* A medida é opcional: o Capi segue sem ela. */ });
    };
    anotar();
    document.addEventListener('visibilitychange', anotar);
    return () => document.removeEventListener('visibilitychange', anotar);
  }, []);

  const frequentes = useMemo(() => lojasFrequentes(recentes, dataDeHoje), [recentes, dataDeHoje]);

  // Capi do dia: o Motor escolhe e a escolha fica fixa até o dia seguinte (no máximo uma mudança por dia).
  const [capiSalva, setCapiSalva] = useState<{ data: string; capi: CapiDoDia } | null | undefined>(undefined);
  useEffect(() => { void lerAjuste<{ data: string; capi: CapiDoDia }>('capi-do-dia').then((s) => setCapiSalva(s ?? null)); }, []);
  const capiCalculada = useMemo(
    () => (saida ? capiDoDia({ hoje: hoje(), avisos: saida.avisos, restaNaSemana: saida.semana.resta }) : null),
    [saida],
  );
  useEffect(() => {
    if (capiSalva === undefined || !capiCalculada || capiSalva?.data === hoje()) return;
    const nova = { data: hoje(), capi: capiCalculada };
    setCapiSalva(nova);
    void gravarAjuste('capi-do-dia', nova);
  }, [capiSalva, capiCalculada]);
  const capiDeHoje: CapiDoDia = (capiSalva?.data === hoje() ? capiSalva.capi : capiCalculada) ?? capiDoDia({ hoje: hoje(), avisos: [] });
  function abrirCapi() {
    if (capiDeHoje.destino === 'novo-gasto') setFolha({ tipo: 'novo' });
    else navegar(capiDeHoje.destino);
  }

  // Fechamento mensal: o placar do mês passado. Só calcula quando a tela está aberta.
  const mesFechado = mesParaFechar(hoje());
  const placar = useMemo(
    () => (rota === 'fechamento' && entradaDoMotor ? fecharMes(entradaDoMotor, mesFechado) : null),
    [rota, entradaDoMotor, mesFechado],
  );
  const analise = useMemo(
    () => (rota === 'analise' ? analisarGastos({ hoje: dataDeHoje, lancamentos: recentes, categorias: todas, recorrentes: saida?.recorrentes ?? [] }) : null),
    [rota, dataDeHoje, recentes, todas, saida],
  );
  const [ultimoBackup, setUltimoBackup] = useState<string | undefined>();
  const [checkinFechadoEm, setCheckinFechadoEm] = useState<string | undefined>();
  useEffect(() => { void lerAjuste<string>('checkin-fechado-em').then(setCheckinFechadoEm); }, []);
  const naHoraDoCheckin = horaDoCheckin(dataDeHoje, new Date().getHours());
  const checkin = useMemo(
    () => ((rota === 'checkin' || naHoraDoCheckin) && entradaDoMotor ? fazerCheckin(entradaDoMotor, { conferencias, ultimoBackup }) : null),
    [rota, naHoraDoCheckin, entradaDoMotor, conferencias, ultimoBackup],
  );
  const [pagamentosSeparados, setPagamentosSeparados] = useState<string[]>([]);
  useEffect(() => { void lerAjuste<string[]>('pagamentos-separados').then((l) => setPagamentosSeparados(l ?? [])); }, []);
  function separeiOPagamento() {
    const lista = [...pagamentosSeparados, mes];
    setPagamentosSeparados(lista);
    void gravarAjuste('pagamentos-separados', lista);
  }
  const [fechamentosComAporte, setFechamentosComAporte] = useState<string[]>([]);
  useEffect(() => {
    void lerAjuste<string[]>('fechamentos-com-aporte').then((l) => setFechamentosComAporte(l ?? []));
    void lerAjuste<string>('ultimo-backup').then(setUltimoBackup);
  }, []);
  function virarAporte() {
    if (!placar?.aporteExtra) return;
    const { metaId, valor } = placar.aporteExtra;
    const meta = metas.find((m) => m.id === metaId);
    if (!meta) return;
    const atualizada = { ...meta, valorAtual: meta.valorAtual + valor };
    setMetas((atuais) => atuais.map((m) => (m.id === metaId ? atualizada : m)));
    void salvarMeta(atualizada);
    const lista = [...fechamentosComAporte, placar.mes];
    setFechamentosComAporte(lista);
    void gravarAjuste('fechamentos-com-aporte', lista);
  }

  // Regra das 24 horas: compras guardadas e as que já passaram de 24 h.
  const [emEspera, setEmEspera] = useState<CompraEmEspera[]>([]);
  useEffect(() => { void lerAjuste<CompraEmEspera[]>('compras-24h').then((l) => setEmEspera(l ?? [])); }, []);
  const paraLembrar = useMemo(() => comprasParaLembrar(emEspera, new Date().toISOString()), [emEspera]);
  function guardarCompra(descricao: string, compra: Compra) {
    const lista = [...emEspera, { ...compra, id: crypto.randomUUID(), descricao, guardadaEm: new Date().toISOString() }];
    setEmEspera(lista);
    void gravarAjuste('compras-24h', lista);
  }
  function resolverCompra(id: string) {
    const lista = emEspera.filter((c) => c.id !== id);
    setEmEspera(lista);
    void gravarAjuste('compras-24h', lista);
  }

  // Guarda os Avisos que apareceram pela primeira vez, para o limite de 3 por semana.
  useEffect(() => {
    if (!saida) return;
    const novos = saida.avisos.filter((a) => !avisosMostrados.some((m) => m.chave === a.chave));
    if (novos.length === 0) return;
    const corte = somarDias(hoje(), -30);
    const lista = [...avisosMostrados.filter((m) => m.data >= corte), ...novos.map((a) => ({ chave: a.chave, data: hoje() }))];
    setAvisosMostrados(lista);
    void gravarAjuste('avisos-mostrados', lista);
  }, [saida, avisosMostrados]);

  // Na home: as Metas que ainda não foram feitas, na ordem da escada.
  const metasNaHome: MetaNaHome[] = (saida?.metas.escada ?? []).filter((m) => !m.feita).slice(0, 3).map((m) => ({
    nome: m.nome, atual: m.atual, progresso: m.progresso, data: m.dataNoRitmo ? mesCurto(m.dataNoRitmo) : undefined,
  }));

  async function concluirOnboarding(respostas: RespostasDoOnboarding, cartaoNovo?: RascunhoDoCartao & DatasDoCartao) {
    await gravarOnboarding(respostas);
    if (cartaoNovo && cartoes.cartoes.length === 0) await criarCartao(cartaoNovo);
    const sincronizados = sincronizarFixosDoOnboarding(fixos, respostas, onboarding ? mes : mesDe(respostas.respondidoEm));
    await salvarFixos(sincronizados);
    setFixos(sincronizados);
    setOnboarding(respostas);
    navegar('diagnostico', true);
  }

  async function guardarAjustesDaFatura(novos: AjusteDaFatura[]) {
    await gravarAjuste('ajustes-da-fatura', novos);
    setAjustesDaFatura(novos);
  }

  async function registrarConferencia(cartaoId: string, diferenca: number) {
    const novas = [...conferencias, { cartaoId, data: hoje() }].slice(-100);
    await gravarAjuste('conferencias', novas);
    setConferencias(novas);
    setUso(await anotarConferencia(hoje(), diferenca));
  }

  async function acertarSemana(limite: number, valorNoBanco: number | null) {
    if (entradaDoMotor && cartao && valorNoBanco !== null) {
      const novos = informarFatura(entradaDoMotor, cartao.id, valorNoBanco, crypto.randomUUID());
      await registrarConferencia(cartao.id, diferencaDoBanco(entradaDoMotor, cartao.id, valorNoBanco));
      await guardarAjustesDaFatura(novos);
    }
    const limites = informarLimite(limitesDaFatura, limite, hoje());
    await gravarAjuste('limites-da-fatura', limites);
    setLimitesDaFatura(limites);
  }

  const propsDaConferencia = entradaDoMotor && {
    entrada: entradaDoMotor, cartoes, ajustes: ajustesDaFatura, onConferir: registrarConferencia, onLancar: () => setFolha({ tipo: 'novo' }),
    onAceitar: (cartaoId: string, valor: number) => guardarAjustesDaFatura(aceitarAjuste(entradaDoMotor, cartaoId, valor, crypto.randomUUID())),
    onDesfazer: (id: string) => guardarAjustesDaFatura(ajustesDaFatura.filter((x) => x.id !== id)),
  };

  async function escolherEstouro(fechamento: string, resposta: RespostaDoEstouro) {
    const novas = { ...respostasDoEstouro, [fechamento]: resposta };
    await gravarAjuste('respostas-do-estouro', novas);
    setRespostasDoEstouro(novas);
  }

  async function criarCategoria(nome: string, grupo: Grupo): Promise<string> {
    const categoria = criarCategoriaPropria(`propria-${crypto.randomUUID()}`, nome, grupo);
    await salvarCategoriaPropria(categoria);
    setProprias((atuais) => [...atuais, categoria]);
    return categoria.id;
  }

  /** Muda as datas do cartão padrão; sem cartão, cria o Principal. */
  async function salvarDatasDoPadrao(datas: DatasDoCartao) {
    const novos: CartoesDoUsuario = cartao
      ? { ...cartoes, cartoes: cartoes.cartoes.map((c) => (c.id === cartao.id ? { ...c, ...datas } : c)) }
      : { cartoes: [...cartoes.cartoes, cartaoPrincipal(datas)], padrao: ID_DO_CARTAO_PRINCIPAL };
    setCartoes(novos);
    await salvarCartoes(novos);
  }

  /** Cartão cadastrado no passo guiado (Fatura vazia ou Onboarding). O primeiro vira o padrão. */
  async function criarCartao(rascunho: RascunhoDoCartao & DatasDoCartao) {
    const novos = incluirCartao(rascunho, bancoPeloNome(rascunho.nome), cartoes, () => crypto.randomUUID());
    setCartoes(novos);
    await salvarCartoes(novos);
  }

  async function renomearCategoria(categoria: Categoria, nome: string, grupo: Grupo) {
    await salvarCategoriaPropria({ ...categoria, nome, grupo });
    await recarregar();
  }

  async function apagarCategoria(categoria: Categoria) {
    await apagarCategoriaPropria(categoria.id);
    await recarregar();
  }

  async function alternarEscondida(id: string) {
    const novas = escondidas.includes(id) ? escondidas.filter((e) => e !== id) : [...escondidas, id];
    setEscondidas(novas);
    await gravarEscondidas(novas);
  }

  useEffect(() => { void recarregar(); }, [recarregar]);

  async function salvar(gasto: Lancamento, outrasParcelas: Lancamento[] = []) {
    // Sem cartão escolhido: o do Atalho, se casar, ou o padrão.
    const cartaoId = gasto.cartaoId ?? (pendenteAberto ? cartaoDoPendente(pendenteAberto, cartoes) : cartoes.padrao);
    const noCartao = (l: Lancamento): Lancamento => (cartaoId && !l.cartaoId ? { ...l, cartaoId } : l);
    const lancamento = noCartao(gasto);
    const demais = outrasParcelas.map(noCartao);
    const loja = chaveDaLoja(lancamento.loja);
    const novo = !folha || folha.tipo !== 'editar';
    const salvo: GastoSalvo = {
      lancamentos: [lancamento, ...demais],
      regraAnterior: loja && Object.hasOwn(regras, loja) ? regras[loja] : undefined,
      ...(pendenteAberto ? { pendente: pendenteAberto } : {}),
    };
    if (pendenteAberto) {
      await salvarPendenteComoLancamento(pendenteAberto.id, lancamento, demais);
      await relerPendentes();
    } else {
      await salvarLancamentoERegra(lancamento, demais);
    }
    // Fica na tela de onde veio; o aviso confirma e deixa desfazer.
    if (novo) setGastoSalvo((atual) => ({ salvo, chave: (atual?.chave ?? 0) + 1 }));
    setFolha(null);
    await recarregar();
  }

  const [gastoSalvo, setGastoSalvo] = useState<{ salvo: GastoSalvo; chave: number } | null>(null);
  async function desfazerGasto() {
    if (!gastoSalvo) return;
    setGastoSalvo(null);
    await desfazerGastoSalvo(gastoSalvo.salvo);
    if (gastoSalvo.salvo.pendente) await relerPendentes();
    await recarregar();
  }
  const expirarGastoSalvo = useCallback(() => setGastoSalvo(null), []);

  // Desfazer: guarda o que acabou de apagar por 5 segundos.
  const [apagados, setApagados] = useState<{ lista: Lancamento[]; chave: number } | null>(null);
  async function apagar(id: string) {
    const lista = await apagarComSeguintes(id);
    if (lista.length > 0) {
      setGastoSalvo(null);
      setApagados((atual) => ({ lista, chave: (atual?.chave ?? 0) + 1 }));
    }
    setFolha(null);
    await recarregar();
  }
  async function desfazerApagar() {
    if (!apagados) return;
    await restaurarLancamentos(apagados.lista);
    setApagados(null);
    await recarregar();
  }
  const expirarDesfazer = useCallback(() => setApagados(null), []);

  const idDoPendenteAberto = pendenteAberto?.id;
  const fechar = useCallback(() => setFolha(null), []);

  // Instalar antes de começar (ADR 0002): no Safari do iPhone os dados não passam para o app instalado.
  const mostraInstalacao = rota === 'instalar' || (instalacaoDispensada === false && rota !== 'backup');
  if (precisaDeInstalacao && instalacaoDispensada === null && rota !== 'backup' && rota !== 'instalar') return null;
  if (precisaDeInstalacao && mostraInstalacao) {
    return (
      <ProvedorDiscreto ligado={discreto !== false}>
        <Instalar temDados={onboarding != null || recentes.length > 0} onExportar={() => navegar('backup')}
          onContinuar={() => {
            setInstalacaoDispensada(true);
            void gravarAjuste('instalacao-dispensada', true);
            navegar(rota === 'instalar' ? 'ajustes' : rota, true);
          }} />
      </ProvedorDiscreto>
    );
  }

  return (
    <ProvedorDiscreto ligado={discreto !== false}>
      {rota === 'ajustes' && (
        <Ajustes discreto={discreto === true} onAlternarDiscreto={alternarDiscreto} aparencia={aparencia} onMudarAparencia={mudarAparencia} podeInstalar={precisaDeInstalacao} atualizacao={atualizacao} onProcurarAtualizacao={procurarAtualizacao} quantidadeDeFixos={fixos.length}
          salvarConhecidas={salvarConhecidas} onMudarSalvarConhecidas={(ligado) => {
            setSalvarConhecidas(ligado);
            void gravarAjuste(CHAVE_SALVAR_SOZINHO, ligado).catch(() => {
              setSalvarConhecidas((atual) => atual === ligado ? !ligado : atual);
            });
          }}
          avisosPush={preferenciasPush} onMudarAvisoPush={mudarPreferenciasPush} erroDosAvisos={erroDosAvisos}
          categoriasPadrao={todas.length - proprias.length} categoriasProprias={proprias.length}
          resumoDosParametros={resumoDosParametros(parametros.valores)}
          resumoDosCartoes={cartoes.cartoes.length === 0 ? 'Nenhum cadastrado ainda'
            : cartoes.cartoes.length === 1 ? `${cartoes.cartoes[0]!.nome} · fecha dia ${cartoes.cartoes[0]!.diaDeFechamento}`
            : `${cartoes.cartoes.length} cartões · padrão: ${cartao?.nome ?? ''}`}
          resumoDoBackup={ultimoBackup ? `Último há ${Math.max(0, Math.round((Date.parse(hoje()) - Date.parse(ultimoBackup)) / 86400000))} dias` : 'Você ainda não exportou'} />
      )}
      {rota === 'lojas-aprendidas' && <LojasAprendidas regras={regras} categorias={todas} onMudar={async (loja, categoriaId) => {
        await (categoriaId ? gravarRegra(loja, categoriaId) : apagarRegra(loja));
        setRegras(await lerRegras());
      }} />}
      {rota === 'fechamento' && placar && (
        <Fechamento placar={placar} temDados={recentes.some((l) => mesDe(l.data) === mesFechado)}
          nomeDaCategoria={(id) => todas.find((c) => c.id === id)?.nome ?? 'Outros'}
          assinaturasParecidas={(() => {
            const parecidas = (saida?.recorrentes ?? []).filter((r) => r.duplicada);
            return parecidas.length > 1 ? { quantidade: parecidas.length, custoAnual: parecidas.reduce((s, r) => s + r.custoAnual, 0) } : null;
          })()}
          diasDesdeOBackup={ultimoBackup ? Math.max(0, Math.round((Date.parse(hoje()) - Date.parse(ultimoBackup)) / 86400000)) : null}
          aporteFeito={fechamentosComAporte.includes(placar.mes)} onVirarAporte={virarAporte} />
      )}
      {rota === 'checkin' && checkin && (
        <CheckIn checkin={checkin} conferencia={propsDaConferencia!} categorias={visiveis}
          onEscolherCategoria={async (l, categoriaId) => { await salvarLancamentoERegra(comCategoria(l, categoriaId), []); await recarregar(); }}
          onFechar={() => { setCheckinFechadoEm(dataDeHoje); void gravarAjuste('checkin-fechado-em', dataDeHoje); navegar('inicio'); }} />
      )}
      {rota === 'dia-do-pagamento' && saida && (
        <DiaDoPagamento mes={mes} hoje={hoje()} diaDoSalario={onboarding?.diaDoSalario} guardarPorMes={saida.plano.guardarPorMes} aportes={saida.metas.escada}
          jaSeparou={pagamentosSeparados.includes(mes)} onSeparei={separeiOPagamento} />
      )}
      {rota === 'lembretes' && <Lembretes diaDoSalario={onboarding?.diaDoSalario} />}
      {rota === 'backup' && (
        <Backup hoje={hoje()} ultimoBackup={ultimoBackup} onExportou={() => { void registrarBackupFeito(hoje()); setUltimoBackup(hoje()); }} />
      )}
      {rota === 'calendario' && calendario && <Calendario calendario={calendario} hoje={hoje()} />}
      {rota === 'parametros' &&<Parametros salvos={parametros} hoje={hoje()} onSalvar={salvarParametros} />}
      {rota === 'metas' && saida && (
        <Metas plano={saida.metas} metas={metas} renda={saida.diagnostico.renda} temDividas={saida.dividas !== null} dicas={saida.dicas} investimento={saida.investimento}
          onSalvar={(m) => { setMetas((atuais) => [...atuais.filter((x) => x.id !== m.id), m]); void salvarMeta(m); }}
          onApagar={(id) => { setMetas((atuais) => atuais.filter((x) => x.id !== id)); void apagarMeta(id); }} />
      )}
      {rota === 'ese' && entradaDoMotor && (
        <EseSim entrada={entradaDoMotor} metas={metas} categorias={todas} onAplicar={(cenario) => {
          const { ajustes, metas: novas } = aplicarCenario(entradaDoMotor, cenario);
          setAjustesDoPlano(ajustes);
          void gravarAjuste('ajustes-do-plano', ajustes);
          setMetas(novas);
          for (const n of novas) if (n !== metas.find((m) => m.id === n.id)) void salvarMeta(n);
          navegar('metas');
        }} />
      )}
      {rota === 'dividas' && saida?.dividas && onboarding && <Dividas analise={saida.dividas} dividas={onboarding.dividas} />}
      {rota === 'dividas' && saida && !saida.dividas && (
        <main className="tela tela-detalhe">
          <Cabecalho linha1="Suas dívidas" linha2="nenhuma por aqui" onVoltar={() => navegar('ajustes')} />
          <Folha><p className="texto-2">Você não informou dívidas. Se tiver alguma, inclua em Ajustes → Suas respostas.</p></Folha>
        </main>
      )}
      {rota === 'posso-comprar' && entradaDoMotor && (
        <PossoComprar entrada={entradaDoMotor} categorias={visiveis} onEsperar24h={guardarCompra} />
      )}
      {rota === 'fatura' && (
        <TelaFatura previsao={saida?.previsao ?? null} previsoes={saida?.previsoes ?? []} cartoes={cartoes} selecionado={cartaoNaFatura} onSelecionar={setCartaoNaFatura}
          evolucao={saida?.evolucao ?? null} categorias={todas}
          onSalvarCartao={(datas) => void salvarDatasDoPadrao(datas)} onCriarCartao={(r) => void criarCartao(r)} />
      )}
      {rota === 'importar-fatura' && (
        <ImportarFatura idsImportados={faturas.map((f) => f.id)} categorias={visiveis} cartoes={cartoes}
          prepararRevisao={async (fatura) => {
            // Folga: 3 dias depois (a Conciliação aceita até 3 dias) e 90 antes (a compra original de um estorno).
            const { de, ate } = periodoDaFatura(fatura.fechamento);
            const [lancamentosDoCiclo, regrasAtuais] = await Promise.all([listarLancamentosEntre(somarDias(de, -DIAS_DO_ESTORNO), somarDias(ate, 3)), lerRegras()]);
            return prepararImportacao({
              fatura, lancamentos: lancamentosDoCiclo, fixos, agora: new Date().toISOString(),
              // Sem cartões, o primeiro criado pela Fatura é o Principal, que já tem os gastos de antes.
              cartaoPadrao: cartoes.padrao ?? ID_DO_CARTAO_PRINCIPAL,
              sugerirCategoria: (loja) => sugerirCategoria(loja, visiveis, regrasAtuais),
            });
          }}
          onConfirmar={async ({ fatura, lancamentos: aGravar, regras: novasRegras }, cartaoNovo) => {
            if (cartaoNovo) await salvarCartoes({ cartoes: [...cartoes.cartoes, cartaoNovo], padrao: cartoes.padrao ?? cartaoNovo.id });
            await gravarImportacao(fatura, aGravar, novasRegras);
            if (fatura.cartaoId) await gravarAjuste('ajustes-da-fatura', semAjustesDaFatura(ajustesDaFatura, fatura.cartaoId, periodoDaFatura(fatura.fechamento)));
            await recarregar();
          }} />
      )}
      {rota === 'lancamentos-da-fatura' && (
        <LancamentosDaFatura ciclos={ciclosDaFatura} categorias={todas} cartao={cartoes.cartoes.length > 1 ? cartaoDosLancamentos?.nome : undefined}
          mensagem={historicoDaFatura === 'erro' ? 'Não consegui abrir os lançamentos. Volte à Fatura e tente de novo.'
            : !cartao && onboarding !== null ? 'Configure as datas do cartão na Fatura.' : 'Carregando lançamentos…'}
          onEditar={(l) => setFolha({ tipo: 'editar', lancamento: l })} />
      )}
      {rota === 'conferir' && entradaDoMotor && (
        <Conferir {...propsDaConferencia!} />
      )}
      {rota === 'meu-uso' && <MeuUso uso={uso} primeiroGasto={primeiroGasto} onApagar={async () => { await apagarUso(); setUso(USO_VAZIO); }} />}
      {rota === 'cartoes' && (
        <Cartoes cartoes={cartoes}
          onSalvar={(c) => { setCartoes(c); void salvarCartoes(c).then(recarregar); }}
          onApagar={(id) => { void apagarCartao(id).then(recarregar); }} />
      )}
      {rota === 'assinaturas' && <Assinaturas recorrentes={saida?.recorrentes ?? []} />}
      {rota === 'analise' && analise && <Analise analise={analise} categorias={todas} />}
      {rota === 'fixos' && (
        <Fixos fixos={fixos} mes={mes} categorias={visiveis}
          onSalvar={(f) => { setFixos((atuais) => [...atuais.filter((x) => x.id !== f.id), f]); void salvarFixo(f); }} />
      )}
      {rota === 'onboarding' && onboarding !== null && (
        <Onboarding inicial={onboarding} categorias={visiveis} salarioMinimo={parametros.valores.salarioMinimo}
          perguntarCartao={cartoes.cartoes.length === 0} onConcluir={(r, c) => void concluirOnboarding(r, c)} onSair={() => navegar(onboarding ? 'ajustes' : 'inicio')} />
      )}
      {rota === 'diagnostico' && saida && (
        <Diagnostico diagnostico={saida.diagnostico} onVoltar={() => navegar('inicio')} onContinuar={() => navegar('inicio')} />
      )}
      {rota === 'diagnostico' && onboarding === undefined && (
        <Onboarding categorias={visiveis} salarioMinimo={parametros.valores.salarioMinimo}
          perguntarCartao={cartoes.cartoes.length === 0} onConcluir={(r, c) => void concluirOnboarding(r, c)} onSair={() => navegar('inicio')} />
      )}
      {rota === 'atalho' && <Atalho />}
      {rota === 'nao-encontrada' && <NaoEncontrada />}
      {rota === 'categorias' && (
        <Categorias todas={todas} escondidas={escondidas} onAlternarEscondida={alternarEscondida}
          onCriar={(nome, grupo) => void criarCategoria(nome, grupo)} onRenomear={renomearCategoria} onApagar={apagarCategoria} />
      )}
      {(rota === 'inicio' || rota === 'lancar') && (
        <Inicio mes={mes} lancamentos={lancamentos} categorias={todas} onAlternarDiscreto={alternarDiscreto}
          semPlano={onboarding === undefined} onMontarPlano={() => navegar('onboarding')}
          plano={saida?.plano ?? null} metas={metasNaHome} onMetas={() => navegar('metas')}
          semana={saida?.semana ?? null} nomeDoCartao={cartoes.cartoes.length > 1 ? cartao?.nome : undefined} onAcertarSemana={acertarSemana} onEscolherEstouro={escolherEstouro} perguntarDoBanco={perguntarDoBanco(uso, dataDeHoje)} onResponderDoBanco={async (r) => setUso(await anotarRespostaDoBanco(dataDeHoje, r))} lojas={frequentes} onLancarLoja={(loja) => setFolha({ tipo: 'loja', loja })} pagamentosPerdidos={perdidos} onDispensarPerdidos={() => { dispensarPerdidos(); setPerdidos(0); }}
          conferidoEm={cartao ? ultimaConferencia(conferencias, cartao.id) : null} onConferir={() => navegar('conferir')} checkinAberto={naHoraDoCheckin && !jaFezCheckin(checkinFechadoEm, dataDeHoje) && checkin !== null && !checkin.tudoCerto} previsao={saida?.previsao ?? null} onFatura={() => navegar('fatura')} avisos={saida?.avisos ?? []}
          comprasParaLembrar={paraLembrar} onResolverCompra={resolverCompra} onPossoComprar={() => navegar('posso-comprar')} onCalendario={() => navegar('calendario')} onFecharMes={() => navegar('fechamento')} onCheckin={() => navegar('checkin')} capi={capiDeHoje} onCapi={abrirCapi}
          onLancar={() => setFolha({ tipo: 'novo' })} onEditar={(l) => setFolha({ tipo: 'editar', lancamento: l })} />
      )}
      {ehAba(rota) && <BarraDeBaixo ativa={rota} onLancar={() => setFolha({ tipo: 'novo' })} />}
      {salvamentos && !folhaAberta && <AvisoDeDesfazer chave={salvamentos.chave}
        mensagem={salvamentos.itens.length === 1
          ? salvamentos.itens[0]?.lancamento.semCategoria ? 'Gasto salvo, sem Categoria' : `Salvo em ${todas.find((c) => c.id === salvamentos.itens[0]?.lancamento.categoriaId)?.nome ?? 'Outros'}`
          : `${salvamentos.itens.length} lançamentos salvos`}
        onDesfazer={() => void desfazerSalvamentos()} onExpirar={expirarSalvamentos} />}
      {gastoSalvo && !salvamentos && !folhaAberta && <AvisoDeDesfazer chave={gastoSalvo.chave} mensagem="Gasto salvo"
        onDesfazer={() => void desfazerGasto()} onExpirar={expirarGastoSalvo} />}
      {apagados && !salvamentos && !gastoSalvo && !folhaAberta && <AvisoDeDesfazer chave={apagados.chave} onDesfazer={() => void desfazerApagar()} onExpirar={expirarDesfazer} />}
      {atualizacao && mostraAvisoDeNovaVersao({ atualizacao, folhaAberta: Boolean(folhaAberta), outroAvisoNaTela: Boolean(salvamentos || gastoSalvo || apagados), dispensado: avisoDeVersaoDispensado }) && (
        <AvisoDeNovaVersao atualizacao={atualizacao} onDispensar={() => setAvisoDeVersaoDispensado(true)} />
      )}
      {folhaAberta?.tipo === 'loja' && (
        <LancarLoja loja={folhaAberta.loja} semana={saida?.semana ?? null} onSalvar={(l) => salvar(l)} onFechar={fechar}
          nomeDaCategoria={folhaAberta.loja.categoriaId ? todas.find((c) => c.id === folhaAberta.loja.categoriaId)?.nome ?? 'Outros' : 'Categoria depois'}
          onMaisOpcoes={() => setFolha({ tipo: 'novo', preenchimento: { texto: `${folhaAberta.loja.loja} `, origem: 'manual' } })} />
      )}
      {folhaAberta && folhaAberta.tipo !== 'loja' && (
        <NovoGasto plano={saida?.plano ?? null} key={folhaAberta.tipo === 'editar' ? folhaAberta.lancamento.id : (idDoPendenteAberto ?? 'novo')} categorias={visiveis} todasCategorias={todas} regras={regras}
          onCriarCategoria={criarCategoria} cartoes={cartoes.cartoes}
          cartaoInicial={folhaAberta.tipo === 'editar' ? cartaoDe(folhaAberta.lancamento.cartaoId, cartoes)
            : pendenteAberto ? cartaoDoPendente(pendenteAberto, cartoes) : cartoes.padrao}
          editando={folhaAberta.tipo === 'editar' ? folhaAberta.lancamento : undefined}
          preenchimento={folhaAberta.tipo === 'novo' ? folhaAberta.preenchimento : undefined}
          outrosPendentes={pendenteAberto ? pendentesDoAtalho.length - 1 : 0}
          onDescartar={pendenteAberto ? async () => {
            await descartarPendenteDoAtalho(pendenteAberto.id);
            await relerPendentes();
          } : undefined}
          onSalvar={salvar} onApagar={apagar} onFechar={fechar} />
      )}
    </ProvedorDiscreto>
  );
}

import { DurableObject } from 'cloudflare:workers';
import { centavosParaTexto, hashDoCodigo, lerInscricao, type Inscricao, type Pagamento, type Pendente } from './entrada';
import { SETE_DIAS, type AvisoAgendado } from './agenda';
import { enviarPush } from './envio-push';

export interface Ambiente {
  INSCRICOES: KVNamespace;
  PENDENTES: KVNamespace;
  COORDENACAO: DurableObjectNamespace<CoordenacaoDoAtalho>;
  LIMITE_POR_ROTA: RateLimit;
  VAPID: string;
}

interface Referencia {
  chave: string;
  id: string;
  expira: number;
  /** Já foi lido pelo Capi: se expirar sem confirmação, não conta como perdido. */
  entregue?: true;
}

interface Estado {
  /** Quantos pagamentos expiraram sem chegar ao Capi. Só a contagem, sem valor nem Loja. */
  expirados?: number;
  fila: Referencia[];
  aExcluir: Referencia[];
  limite?: { janela: number; total: number };
  revogacao?: true | { hash: string; excluirInscricao?: boolean };
  agenda?: { hash: string; itens: AvisoAgendado[]; expira: number; tentarEm?: number };
}

export type Acao = { tipo: 'inscrever'; inscricao: Inscricao } | { tipo: 'pagamento'; pagamento: Pagamento }
  | { tipo: 'pendentes'; apagarNaLeitura: boolean } | { tipo: 'confirmar'; ids: string[] }
  | { tipo: 'agendar-avisos'; avisos: AvisoAgendado[] }
  | { tipo: 'teste' | 'desligar' };

type Resultado = { status: 200; pendentes: Pendente[]; expirados: number }
  | { status: 202; id: string; inscricao: Inscricao }
  | { status: 204; inscricao?: Inscricao }
  | { status: 400 | 401 | 404 | 409 | 503 }
  | { status: 429; tentarEm?: number };

const UMA_HORA = 60 * 60 * 1000;
const TTL_EM_SEGUNDOS = 48 * 60 * 60;
const MAXIMO_NA_FILA = 200;

export class CoordenacaoDoAtalho extends DurableObject<Ambiente> {
  async operar(hash: string, acao: Acao): Promise<Resultado> {
    // Workers KV é eventualmente consistente. Uma instância por hash ordena as operações da fila.
    return this.ctx.blockConcurrencyWhile(async () => {
      const agora = Date.now();
      const estado = await this.lerEstado(agora);
      if (acao.tipo === 'desligar') return this.desligar(hash, estado, agora);
      if (estado.revogacao) {
        return { status: acao.tipo === 'inscrever' ? 409 : acao.tipo === 'teste' ? 404 : 401 };
      }

      const inscricao = acao.tipo === 'inscrever' ? acao.inscricao : lerInscricao(await this.env.INSCRICOES.get(hash, 'json'));
      if (!inscricao) return { status: acao.tipo === 'teste' ? 404 : 401 };
      if (estado.limite && estado.limite.total >= 60) {
        return { status: 429, tentarEm: Math.ceil(((estado.limite.janela + 1) * UMA_HORA - agora) / 1000) };
      }
      estado.limite = { janela: Math.floor(agora / UMA_HORA), total: (estado.limite?.total ?? 0) + 1 };
      await this.gravar(estado, agora);

      switch (acao.tipo) {
        case 'agendar-avisos': {
          const expira = agora + SETE_DIAS;
          if (acao.avisos.some(({ horario }) => horario < agora - 60_000 || horario >= expira)) return { status: 400 };
          if (acao.avisos.length) estado.agenda = { hash, itens: acao.avisos, expira };
          else delete estado.agenda;
          await this.gravar(estado, agora);
          return { status: 204 };
        }
        case 'inscrever':
          await this.env.INSCRICOES.put(hash, JSON.stringify(inscricao));
          return { status: 204 };
        case 'teste':
          return { status: 204, inscricao };
        case 'pagamento':
          return this.guardar(hash, acao.pagamento, inscricao, estado, agora);
        case 'pendentes':
          const pendentes = await this.lerPendentes(estado, !acao.apagarNaLeitura);
          if (acao.apagarNaLeitura) await this.confirmarEntrega(estado, pendentes.map(({ id }) => id), agora);
          else if (pendentes.length) {
            const lidos = new Set(pendentes.map(({ id }) => id));
            for (const referencia of estado.fila) if (lidos.has(referencia.id)) referencia.entregue = true;
            await this.gravar(estado, agora);
          }
          return { status: 200, pendentes, expirados: estado.expirados ?? 0 };
        case 'confirmar':
          await this.confirmarEntrega(estado, acao.ids, agora);
          return { status: 204 };
      }
    });
  }

  async alarm(): Promise<void> {
    await this.ctx.blockConcurrencyWhile(async () => {
      const agora = Date.now();
      const estado = await this.lerEstado(agora);
      await this.excluirDoKv(estado);
      await this.entregarAvisos(estado, agora);
      await this.gravar(estado, agora);
    });
  }

  private async lerEstado(agora: number): Promise<Estado> {
    const salvo = await this.ctx.storage.get<Estado | true>('estado');
    if (salvo === true) return { fila: [], aExcluir: [], revogacao: true };
    const estado = salvo ?? { fila: [], aExcluir: [] };
    const perdidos = estado.fila.filter(({ expira, entregue }) => expira <= agora && !entregue).length;
    if (perdidos) estado.expirados = (estado.expirados ?? 0) + perdidos;
    estado.fila = estado.fila.filter(({ expira }) => expira > agora);
    estado.aExcluir = estado.aExcluir.filter(({ expira }) => expira > agora);
    if (estado.limite?.janela !== Math.floor(agora / UMA_HORA)) delete estado.limite;
    if (estado.agenda && (estado.agenda.expira <= agora || estado.revogacao)) delete estado.agenda;
    // Atualiza a marca gravada na primeira versão do Worker de pagamentos.
    if (typeof estado.revogacao === 'object' && estado.revogacao.excluirInscricao === false) estado.revogacao = true;
    return estado;
  }

  private async gravar(estado: Estado, agora: number): Promise<void> {
    const prazos = estado.fila.map(({ expira }) => expira);
    if (estado.limite) prazos.push((estado.limite.janela + 1) * UMA_HORA);
    if (estado.aExcluir.length > 0 || typeof estado.revogacao === 'object') prazos.push(agora + 60_000);
    if (estado.agenda) {
      const { itens, expira, tentarEm } = estado.agenda;
      prazos.push(Math.min(expira, Math.max(itens[0]?.horario ?? expira, tentarEm ?? 0)));
    }

    await this.ctx.storage.transaction(async (transacao) => {
      if (prazos.length === 0) {
        // Depois da limpeza, só este bit fica associado ao identificador derivado do hash.
        if (estado.revogacao === true) await transacao.put('estado', true);
        else if (estado.expirados) await transacao.put('estado', { fila: [], aExcluir: [], expirados: estado.expirados });
        else await transacao.delete('estado');
        await transacao.deleteAlarm();
      } else {
        await transacao.put('estado', estado);
        await transacao.setAlarm(Math.min(...prazos));
      }
    });
  }

  private async entregarAvisos(estado: Estado, agora: number): Promise<void> {
    const agenda = estado.agenda;
    if (!agenda || (agenda.tentarEm ?? 0) > agora) return;
    const vencidos = agenda.itens.filter(({ horario }) => horario <= agora).slice(0, 6);
    if (vencidos.length === 0) return;
    const inscricao = lerInscricao(await this.env.INSCRICOES.get(agenda.hash, 'json'));
    if (!inscricao) {
      delete estado.agenda;
      return;
    }
    const respostas = await Promise.all(vencidos.map(async ({ horario, texto }) => {
      const tag = `aviso-${await hashDoCodigo(`${horario}:${texto}`)}`;
      return enviarPush(this.env, inscricao, { id: tag, texto }).catch(() => 502);
    }));
    if (respostas.includes(410)) {
      delete estado.agenda;
      return;
    }
    const enviados = new Set(vencidos.filter((_, i) => respostas[i] === 204));
    agenda.itens = agenda.itens.filter((aviso) => !enviados.has(aviso));
    if (agenda.itens.length === 0) delete estado.agenda;
    else if (enviados.size < vencidos.length) agenda.tentarEm = Date.now() + 5 * 60_000;
    else delete agenda.tentarEm;
  }

  private async guardar(hash: string, pagamento: Pagamento, inscricao: Inscricao, estado: Estado, agora: number): Promise<Resultado> {
    if (estado.fila.length + estado.aExcluir.length >= MAXIMO_NA_FILA) return { status: 429 };
    const id = crypto.randomUUID();
    const chave = `${hash}:${id}`;
    const referencia = { chave, id, expira: agora + TTL_EM_SEGUNDOS * 1000 };
    estado.fila.push(referencia);
    await this.gravar(estado, agora);
    try {
      await this.env.PENDENTES.put(chave, JSON.stringify(pagamento), { expirationTtl: TTL_EM_SEGUNDOS });
    } catch (erro) {
      // Uma escrita que perdeu a resposta pode ter chegado ao KV. Não a entregue na próxima leitura.
      estado.fila.pop();
      estado.aExcluir.push(referencia);
      await this.gravar(estado, agora);
      throw erro;
    }
    return { status: 202, id, inscricao };
  }

  private async lerPendentes(estado: Estado, comMomento: boolean): Promise<Pendente[]> {
    const pendentes: Pendente[] = [];
    for (let i = 0; i < estado.fila.length; i += 100) {
      const grupo = estado.fila.slice(i, i + 100);
      const dados = await this.env.PENDENTES.get<Pagamento>(grupo.map(({ chave }) => chave), 'json');
      for (const referencia of grupo) {
        const pagamento = dados.get(referencia.chave);
        // Em caso de atraso do KV, preserve a referência para a próxima leitura.
        if (!pagamento || referencia.expira <= Date.now()) continue;
        pendentes.push({
          id: referencia.id, valor: centavosParaTexto(pagamento.valor), loja: pagamento.loja,
          ...(pagamento.cartao ? { cartao: pagamento.cartao } : {}), ...(pagamento.fonte ? { fonte: pagamento.fonte } : {}),
          // O momento sai do prazo da referência: o KV continua só com o valor, a Loja e o cartão.
          ...(comMomento ? { em: referencia.expira - TTL_EM_SEGUNDOS * 1000 } : {}),
        });
      }
    }

    return pendentes;
  }

  private async confirmarEntrega(estado: Estado, ids: string[], agora: number): Promise<void> {
    const confirmados = new Set(ids);
    const entregues = estado.fila.filter(({ id }) => confirmados.has(id));
    if (entregues.length === 0) return;
    estado.fila = estado.fila.filter(({ id }) => !confirmados.has(id));
    estado.aExcluir.push(...entregues);
    // Confirma a retirada de uma vez. O alarme retoma exclusões do KV em caso de falha transitória.
    await this.gravar(estado, agora);
    await this.excluirDoKv(estado);
    await this.gravar(estado, agora);
  }

  private async desligar(hash: string, estado: Estado, agora: number): Promise<Resultado> {
    if (estado.revogacao === true && estado.aExcluir.length === 0) return { status: 204 };
    if (!estado.revogacao) {
      if (!estado.limite && !estado.agenda && !estado.expirados && estado.fila.length === 0 && estado.aExcluir.length === 0 && !await this.env.INSCRICOES.get(hash)) {
        return { status: 204 };
      }
      estado.revogacao = { hash };
      estado.aExcluir.push(...estado.fila);
      estado.fila = [];
      delete estado.agenda;
      delete estado.limite;
      delete estado.expirados;
      await this.gravar(estado, agora);
    }
    await this.excluirDoKv(estado);
    await this.gravar(estado, agora);
    return { status: estado.revogacao !== true || estado.aExcluir.length > 0 ? 503 : 204 };
  }

  private async excluirDoKv(estado: Estado): Promise<void> {
    if (typeof estado.revogacao === 'object') {
      try {
        await this.env.INSCRICOES.delete(estado.revogacao.hash);
        estado.revogacao = true;
      } catch { /* O alarme retenta a exclusão. */ }
    }
    const restantes: Referencia[] = [];
    for (let i = 0; i < estado.aExcluir.length; i += 6) {
      const grupo = estado.aExcluir.slice(i, i + 6);
      const resultados = await Promise.allSettled(grupo.map(({ chave }) => this.env.PENDENTES.delete(chave)));
      resultados.forEach((resultado, j) => { if (resultado.status === 'rejected') restantes.push(grupo[j]); });
    }
    estado.aExcluir = restantes;
  }
}

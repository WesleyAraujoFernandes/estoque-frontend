import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, Subject, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Pagina } from '../models/comum.models';
import { UnidadeMedida } from '../produtos/produtos.service';

export type StatusComanda = 'ABERTA' | 'FECHADA' | 'CANCELADA';
/** MESA: fica aberta enquanto o cliente consome. BALCAO: paga na hora (já nasce fechada). */
export type TipoComanda = 'MESA' | 'BALCAO';
export type FormaPagamento = 'DINHEIRO' | 'PIX' | 'DEBITO' | 'CREDITO';

export const FORMAS_PAGAMENTO: FormaPagamento[] = ['DINHEIRO', 'PIX', 'DEBITO', 'CREDITO'];

export const ROTULO_FORMA: Record<FormaPagamento, string> = {
  DINHEIRO: 'Dinheiro',
  PIX: 'Pix',
  DEBITO: 'Débito',
  CREDITO: 'Crédito',
};

export const ROTULO_STATUS: Record<StatusComanda, string> = {
  ABERTA: 'Aberta',
  FECHADA: 'Fechada',
  CANCELADA: 'Cancelada',
};

/** Taxa de serviço opcional (o backend calcula: 10% do subtotal). */
export const PERCENTUAL_TAXA_SERVICO = 0.1;

/** "Comanda 12" ou "Balcão nº 7". */
export function rotuloComanda(c: { tipo: TipoComanda; numero: number }): string {
  return c.tipo === 'BALCAO' ? `Balcão nº ${c.numero}` : `Comanda ${c.numero}`;
}

export interface ComandaItem {
  id: number;
  produtoId: number;
  produtoSku: string;
  produtoNome: string;
  unidade: UnidadeMedida;
  quantidade: number;
  /** Preço de venda no momento do lançamento. */
  precoUnitario: number;
  total: number;
  observacao: string | null;
  cancelado: boolean;
  lancadoEm: string;
  lancadoPor: string | null;
  canceladoEm: string | null;
  canceladoPor: string | null;
  /** Mudanças de quantidade depois do primeiro lançamento (mais antiga primeiro). */
  alteracoes: AlteracaoItem[];
}

export interface AlteracaoItem {
  quantidadeAnterior: number;
  quantidadeNova: number;
  usuario: string | null;
  alteradoEm: string;
}

export interface Pagamento {
  forma: FormaPagamento;
  valor: number;
}

/** Quem pode atender: só id e nome. */
export interface GarcomRef {
  id: number;
  nome: string;
}

export interface Comanda {
  id: number;
  tipo: TipoComanda;
  numero: number;
  mesa: string | null;
  cliente: string | null;
  observacao: string | null;
  /** Null em venda de balcão e em comandas antigas. */
  garcom: GarcomRef | null;
  status: StatusComanda;
  /** Aberta: soma atual dos itens. Encerrada: valor gravado. */
  subtotal: number;
  taxaServico: number | null;
  desconto: number | null;
  total: number | null;
  troco: number | null;
  pessoas: number | null;
  motivoCancelamento: string | null;
  abertaEm: string;
  abertaPor: string | null;
  /** Abertura, pedido ou visita registrada, o que for mais recente. */
  ultimoAtendimentoEm: string;
  /** Quando e quem pediu o fechamento da conta. */
  fechamentoSolicitadoEm: string | null;
  fechamentoSolicitadoPor: string | null;
  /** Aberta cancelada: igual ao cancelamento. Fechada: momento do fechamento. */
  encerradaEm: string | null;
  encerradaPor: string | null;
  canceladaEm: string | null;
  canceladaPor: string | null;
  /** Foi fechada e depois cancelada: os itens voltaram ao estoque. */
  estornada: boolean;
  itens: ComandaItem[];
  pagamentos: Pagamento[];
}

/** Linha do painel de abertas e do histórico. */
export interface ComandaResumo {
  id: number;
  tipo: TipoComanda;
  numero: number;
  mesa: string | null;
  cliente: string | null;
  /** Nome do garçom. */
  garcom: string | null;
  garcomId: number | null;
  status: StatusComanda;
  /** Só nas abertas. */
  quantidadeItens: number | null;
  subtotal: number | null;
  total: number | null;
  abertaEm: string;
  /** Abertura, pedido ou visita registrada, o que for mais recente. */
  ultimoAtendimentoEm: string;
  /** Quando pediram o fechamento da conta. */
  fechamentoSolicitadoEm: string | null;
  encerradaEm: string | null;
  /** Foi fechada e depois cancelada (itens devolvidos ao estoque). */
  estornada: boolean;
}

/** Conta que o garçom pediu para fechar. */
export interface SolicitacaoFechamento {
  comandaId: number;
  numero: number;
  mesa: string | null;
  cliente: string | null;
  solicitadoEm: string;
  solicitadoPor: string | null;
}

/** Minutos sem atendimento a partir dos quais a mesa fica amarela e vermelha no painel. */
export const MINUTOS_ATENCAO = 30;
export const MINUTOS_URGENTE = 60;

/** Minutos completos desde um horário (zero se o relógio deste aparelho estiver atrasado). */
export function minutosDesde(horario: string, agora: number): number {
  return Math.max(0, Math.floor((agora - new Date(horario).getTime()) / 60_000));
}

/** "agora", "há 12 min" ou "há 1h05". */
export function haQuantoTempo(horario: string, agora: number): string {
  const min = minutosDesde(horario, agora);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  return `há ${Math.floor(min / 60)}h${String(min % 60).padStart(2, '0')}`;
}

export interface IdentificacaoComanda {
  numero: number;
  mesa: string | null;
  cliente: string | null;
  observacao: string | null;
  /** Ignorado para quem não pode fechar a conta: vale o garçom ligado ao login. */
  garcomId: number | null;
}

export interface FechamentoComanda {
  taxaServico: boolean;
  desconto: number | null;
  pessoas: number | null;
  pagamentos: Pagamento[];
}

export interface VendaBalcao {
  itens: { produtoId: number; quantidade: number }[];
  /** Opcional: nome para chamar o cliente. */
  cliente: string | null;
  desconto: number | null;
  pagamentos: Pagamento[];
}

export interface FiltroEncerradas {
  status?: 'FECHADA' | 'CANCELADA' | null;
  tipo?: TipoComanda | null;
  numero?: number | null;
  dataInicio?: string | null;
  dataFim?: string | null;
  page?: number;
  size?: number;
}

/** /api/comandas. O estoque só é baixado no fechamento. */
@Injectable({ providedIn: 'root' })
export class ComandasService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/comandas`;

  private readonly _solicitacoes = signal<SolicitacaoFechamento[]>([]);
  /** Contas à espera do fechamento, a mais antiga primeiro. Mantida em dia por SolicitacoesFechamento. */
  readonly solicitacoes = this._solicitacoes.asReadonly();

  private readonly _encerrada = new Subject<number>();
  /** Id da comanda que acabou de ser fechada ou cancelada aqui, em qualquer tela ou no pop-up dos pedidos. */
  readonly encerrada$ = this._encerrada.asObservable();

  /** Exige COMANDAS_FECHAR. Uma falha mantém a última lista; a próxima consulta acerta. */
  atualizarSolicitacoes(): void {
    this.http
      .get<SolicitacaoFechamento[]>(`${this.url}/solicitacoes-fechamento`)
      .subscribe({ next: (lista) => this._solicitacoes.set(lista), error: () => {} });
  }

  private tirarSolicitacao(id: number): void {
    this._solicitacoes.update((lista) => lista.filter((s) => s.comandaId !== id));
  }

  private aoEncerrar(id: number): void {
    this.tirarSolicitacao(id);
    this._encerrada.next(id);
  }

  /** O garçom pede a quem pode que feche a conta. */
  solicitarFechamento(id: number): Observable<Comanda> {
    return this.http.post<Comanda>(`${this.url}/${id}/solicitacao-fechamento`, null);
  }

  desfazerSolicitacao(id: number): Observable<Comanda> {
    return this.http
      .delete<Comanda>(`${this.url}/${id}/solicitacao-fechamento`)
      .pipe(tap(() => this.tirarSolicitacao(id)));
  }

  /** Garçons ativos, por nome. */
  garcons(): Observable<GarcomRef[]> {
    return this.http.get<GarcomRef[]>(`${this.url}/garcons`);
  }

  abertas(): Observable<ComandaResumo[]> {
    return this.http.get<ComandaResumo[]>(`${this.url}/abertas`);
  }

  /** Fechadas e canceladas, mais recentes primeiro. */
  encerradas(f: FiltroEncerradas): Observable<Pagina<ComandaResumo>> {
    let params = new HttpParams()
      .set('page', f.page ?? 0)
      .set('size', f.size ?? 20)
      .set('sort', 'encerradaEm,desc');
    if (f.status) params = params.set('status', f.status);
    if (f.tipo) params = params.set('tipo', f.tipo);
    if (f.numero) params = params.set('numero', f.numero);
    if (f.dataInicio) params = params.set('dataInicio', f.dataInicio);
    if (f.dataFim) params = params.set('dataFim', f.dataFim);
    return this.http.get<Pagina<ComandaResumo>>(this.url, { params });
  }

  buscar(id: number): Observable<Comanda> {
    return this.http.get<Comanda>(`${this.url}/${id}`);
  }

  /** 409 se já houver uma comanda aberta com o mesmo número. */
  abrir(dados: IdentificacaoComanda): Observable<Comanda> {
    return this.http.post<Comanda>(this.url, dados);
  }

  atualizar(id: number, dados: IdentificacaoComanda): Observable<Comanda> {
    return this.http.put<Comanda>(`${this.url}/${id}`, dados);
  }

  /** O garçom foi à mesa, mesmo sem pedido novo: zera o tempo sem atendimento. */
  registrarAtendimento(id: number): Observable<Comanda> {
    return this.http.post<Comanda>(`${this.url}/${id}/atendimento`, null);
  }

  lancarItem(id: number, produtoId: number, quantidade: number, observacao: string | null): Observable<Comanda> {
    return this.http.post<Comanda>(`${this.url}/${id}/itens`, { produtoId, quantidade, observacao });
  }

  /** Botões + e −: soma delta (negativo diminui). Chegando a zero, o item é cancelado. */
  alterarQuantidade(id: number, itemId: number, delta: number): Observable<Comanda> {
    return this.http.post<Comanda>(`${this.url}/${id}/itens/${itemId}/quantidade`, { delta });
  }

  cancelarItem(id: number, itemId: number): Observable<Comanda> {
    return this.http.delete<Comanda>(`${this.url}/${id}/itens/${itemId}`);
  }

  /** 422 com a lista de produtos se faltar estoque. */
  fechar(id: number, dados: FechamentoComanda): Observable<Comanda> {
    return this.http.post<Comanda>(`${this.url}/${id}/fechar`, dados).pipe(tap(() => this.aoEncerrar(id)));
  }

  /** Aberta: descarta. Fechada (só ADMIN/GERENTE, senão 403): desfaz a venda e devolve os itens ao estoque. */
  cancelar(id: number, motivo: string): Observable<Comanda> {
    return this.http.post<Comanda>(`${this.url}/${id}/cancelar`, { motivo }).pipe(tap(() => this.aoEncerrar(id)));
  }

  /** Venda de balcão: itens e pagamento de uma vez; já volta fechada e com o estoque baixado. */
  venderBalcao(venda: VendaBalcao): Observable<Comanda> {
    return this.http.post<Comanda>(`${this.url}/balcao`, venda);
  }
}

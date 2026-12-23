import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Pagina } from '../models/comum.models';

export type TipoMovimentacao = 'ENTRADA' | 'SAIDA' | 'AJUSTE';

export const TIPOS_MOVIMENTACAO: TipoMovimentacao[] = ['ENTRADA', 'SAIDA', 'AJUSTE'];

export const ROTULO_TIPO: Record<TipoMovimentacao, string> = {
  ENTRADA: 'Entrada',
  SAIDA: 'Saída',
  AJUSTE: 'Ajuste',
};

export interface Movimentacao {
  id: number;
  produtoId: number;
  produtoSku: string;
  produtoNome: string;
  tipo: TipoMovimentacao;
  /** ENTRADA/SAIDA: quantidade movimentada. AJUSTE: saldo contado. */
  quantidade: number;
  saldoAnterior: number;
  saldoPosterior: number;
  custoUnitario: number | null;
  /** Dados da compra; null quando a entrada não é compra. */
  fornecedorId: number | null;
  fornecedorNome: string | null;
  precoEmbalagem: number | null;
  unidadesPorEmbalagem: number | null;
  documento: string | null;
  observacao: string | null;
  dataMovimentacao: string;
  /** Só em compras canceladas. */
  canceladaEm: string | null;
  canceladaPor: string | null;
  motivoCancelamento: string | null;
}

export interface CancelamentoCompra {
  compra: Movimentacao;
  saldoAnterior: number;
  saldoPosterior: number;
  /** Custo a que o produto voltou; null se não mudou. */
  custoRestaurado: number | null;
  /** O preço do fornecedor no cadastro voltou ao de antes da compra. */
  precoFornecedorRestaurado: boolean;
  /** Não se sabe o que havia antes: os valores da compra continuam no cadastro. */
  conferirPrecos: boolean;
}

/** Movimentações do mesmo dia, produto e tipo somadas numa linha. */
export interface MovimentacaoAgrupada {
  /** AAAA-MM-DD */
  data: string;
  produtoId: number;
  produtoSku: string;
  produtoNome: string;
  tipo: TipoMovimentacao;
  /** Quantas movimentações foram somadas. */
  movimentacoes: number;
  /** Mudança total no saldo (nos ajustes, a líquida). */
  variacao: number;
  primeira: string;
  ultima: string;
  /** Só quando o grupo tem uma movimentação; nos demais, saldo e documento variam. */
  unica: Movimentacao | null;
}

/** De quem se comprou e quanto se pagou. Atualiza o preço do fornecedor no cadastro do produto. */
export interface Compra {
  fornecedorId: number;
  precoEmbalagem: number;
  unidadesPorEmbalagem: number;
}

export interface NovaMovimentacao {
  produtoId: number;
  tipo: TipoMovimentacao;
  /** Sempre em unidades; na compra, embalagens × unidades por embalagem. */
  quantidade: number;
  /** Só em ENTRADA sem compra (opcional): atualiza o preço de custo do produto. */
  custoUnitario: number | null;
  /** Só em ENTRADA (opcional): o custo unitário sai do preço da embalagem. */
  compra: Compra | null;
  documento: string | null;
  /** Obrigatória no AJUSTE (motivo). */
  observacao: string | null;
}

export interface FiltroMovimentacoes {
  produtoId?: number | null;
  tipo?: TipoMovimentacao | null;
  /** AAAA-MM-DD */
  dataInicio?: string | null;
  /** AAAA-MM-DD */
  dataFim?: string | null;
  page?: number;
  size?: number;
}

/** /api/movimentacoes. Consultar e registrar: qualquer perfil. Cancelar compra: ADMIN e GERENTE. */
@Injectable({ providedIn: 'root' })
export class MovimentacoesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/movimentacoes`;

  /** Mais recentes primeiro. */
  listar(f: FiltroMovimentacoes): Observable<Pagina<Movimentacao>> {
    return this.http.get<Pagina<Movimentacao>>(this.url, {
      params: this.parametros(f).set('sort', 'dataMovimentacao,desc'),
    });
  }

  /** Somadas por dia, produto e tipo; dias mais recentes primeiro. */
  listarAgrupadas(f: FiltroMovimentacoes): Observable<Pagina<MovimentacaoAgrupada>> {
    return this.http.get<Pagina<MovimentacaoAgrupada>>(`${this.url}/agrupadas`, { params: this.parametros(f) });
  }

  private parametros(f: FiltroMovimentacoes): HttpParams {
    let params = new HttpParams().set('page', f.page ?? 0).set('size', f.size ?? 20);
    if (f.produtoId) params = params.set('produtoId', f.produtoId);
    if (f.tipo) params = params.set('tipo', f.tipo);
    if (f.dataInicio) params = params.set('dataInicio', f.dataInicio);
    if (f.dataFim) params = params.set('dataFim', f.dataFim);
    return params;
  }

  registrar(dados: NovaMovimentacao): Observable<Movimentacao> {
    return this.http.post<Movimentacao>(this.url, dados);
  }

  /** Só ADMIN e GERENTE. Tira os itens do estoque e desfaz o custo e o preço do fornecedor. */
  cancelarCompra(id: number, motivo: string): Observable<CancelamentoCompra> {
    return this.http.post<CancelamentoCompra>(`${this.url}/${id}/cancelar`, { motivo });
  }
}

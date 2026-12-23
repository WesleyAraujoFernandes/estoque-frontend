import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { FormaPagamento, TipoComanda } from '../comandas/comandas.service';
import { UnidadeMedida } from '../produtos/produtos.service';

export interface Periodo {
  /** yyyy-MM-dd */
  dataInicio: string;
  /** yyyy-MM-dd, inclusivo */
  dataFim: string;
}

export interface VendasRelatorio {
  dataInicio: string;
  dataFim: string;
  comandas: number;
  /** Valor dos itens, antes de taxa e desconto. */
  subtotal: number;
  taxaServico: number;
  descontos: number;
  /** O que foi cobrado: subtotal + taxa − desconto. */
  faturamento: number;
  ticketMedio: number;
  /** Valor recebido por forma; o troco já sai do dinheiro. */
  porForma: { forma: FormaPagamento; valor: number }[];
  /** Mesa x balcão (só os tipos com venda no período). */
  porTipo: { tipo: TipoComanda; comandas: number; faturamento: number }[];
  /** Todos os dias do período, inclusive sem venda. */
  porDia: { data: string; comandas: number; faturamento: number }[];
  /** 24 registros (0 a 23h, hora do fechamento), somando todos os dias do período. */
  porHora: { hora: number; comandas: number; faturamento: number }[];
}

export interface ProdutoVendido {
  produtoId: number;
  sku: string;
  nome: string;
  categoria: string;
  unidade: UnidadeMedida;
  quantidade: number;
  faturamento: number;
  custoEstimado: number;
  margem: number;
  margemPercentual: number | null;
}

export interface ProdutosVendidosRelatorio {
  dataInicio: string;
  dataFim: string;
  quantidadeTotal: number;
  faturamentoTotal: number;
  custoTotal: number;
  margemTotal: number;
  produtos: ProdutoVendido[];
}

export interface PosicaoEstoque {
  produtoId: number;
  sku: string;
  nome: string;
  categoriaId: number;
  categoria: string;
  unidade: UnidadeMedida;
  quantidade: number;
  estoqueMinimo: number;
  estoqueIdeal: number | null;
  /** Quanto comprar para chegar ao estoque ideal (só quando no mínimo ou abaixo). */
  sugestaoReposicao: number | null;
  precoCusto: number;
  precoVenda: number;
  valorCusto: number;
  valorVenda: number;
  abaixoDoMinimo: boolean;
}

export interface EstoqueRelatorio {
  produtos: number;
  unidades: number;
  abaixoDoMinimo: number;
  valorCusto: number;
  valorVenda: number;
  itens: PosicaoEstoque[];
}

export interface ComandaCancelada {
  id: number;
  tipo: TipoComanda;
  numero: number;
  mesa: string | null;
  cliente: string | null;
  /** Foi fechada e depois cancelada (itens voltaram ao estoque). */
  estornada: boolean;
  valor: number;
  motivo: string | null;
  canceladaPor: string | null;
  canceladaEm: string;
}

/** Item cancelado (quantidadeNova 0) ou diminuído numa comanda. */
export interface ItemRetirado {
  comandaId: number;
  numeroComanda: number;
  produto: string;
  quantidadeAnterior: number;
  quantidadeNova: number;
  valorRetirado: number;
  usuario: string | null;
  quando: string;
}

export interface AjusteEstoque {
  id: number;
  sku: string;
  produto: string;
  saldoAnterior: number;
  saldoPosterior: number;
  diferenca: number;
  valorCusto: number;
  observacao: string | null;
  data: string;
}

export interface CompraCancelada {
  id: number;
  data: string;
  fornecedor: string;
  produto: string;
  quantidade: number;
  total: number;
  motivo: string;
  canceladaPor: string;
  canceladaEm: string;
}

export interface CancelamentosRelatorio {
  dataInicio: string;
  dataFim: string;
  comandas: ComandaCancelada[];
  itensRetirados: ItemRetirado[];
  ajustes: AjusteEstoque[];
  compras: CompraCancelada[];
  /** Valor de custo das diferenças negativas dos ajustes. */
  valorPerdasAjuste: number;
}

/** Preços por unidade, com até 4 casas. */
export interface CompraPorProduto {
  produtoId: number;
  sku: string;
  nome: string;
  unidade: UnidadeMedida;
  compras: number;
  quantidade: number;
  total: number;
  precoMedio: number;
  /** Última compra antes do período ou, se não houve, a primeira dele. Null se só há uma compra. */
  precoAnterior: number | null;
  precoAtual: number;
  variacaoPercentual: number | null;
}

export interface CompraItem {
  id: number;
  data: string;
  fornecedorId: number;
  fornecedor: string;
  produtoId: number;
  sku: string;
  produto: string;
  unidade: UnidadeMedida;
  quantidade: number;
  precoEmbalagem: number;
  unidadesPorEmbalagem: number;
  precoUnitario: number;
  total: number;
  documento: string | null;
}

/** Entradas registradas como compra e não canceladas, pelo preço pago na época. */
export interface ComprasRelatorio {
  dataInicio: string;
  dataFim: string;
  total: number;
  /** Do maior gasto para o menor. */
  porFornecedor: { fornecedorId: number; nome: string; compras: number; total: number }[];
  porProduto: CompraPorProduto[];
  /** Todos os dias do período, inclusive sem compra. */
  porDia: { data: string; compras: number; total: number }[];
  /** Mais recentes primeiro. */
  itens: CompraItem[];
}

/** /api/relatorios (só ADMIN e GERENTE). */
@Injectable({ providedIn: 'root' })
export class RelatoriosService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/relatorios`;

  vendas(p: Periodo): Observable<VendasRelatorio> {
    return this.http.get<VendasRelatorio>(`${this.url}/vendas`, { params: { ...p } });
  }

  produtosVendidos(p: Periodo): Observable<ProdutosVendidosRelatorio> {
    return this.http.get<ProdutosVendidosRelatorio>(`${this.url}/produtos-vendidos`, { params: { ...p } });
  }

  estoque(categoriaId: number | null, somenteAbaixoDoMinimo: boolean): Observable<EstoqueRelatorio> {
    let params = new HttpParams().set('somenteAbaixoDoMinimo', somenteAbaixoDoMinimo);
    if (categoriaId) params = params.set('categoriaId', categoriaId);
    return this.http.get<EstoqueRelatorio>(`${this.url}/estoque`, { params });
  }

  compras(p: Periodo, fornecedorId: number | null): Observable<ComprasRelatorio> {
    return this.http.get<ComprasRelatorio>(`${this.url}/compras`, {
      params: { ...p, ...(fornecedorId && { fornecedorId }) },
    });
  }

  cancelamentos(p: Periodo): Observable<CancelamentosRelatorio> {
    return this.http.get<CancelamentosRelatorio>(`${this.url}/cancelamentos`, { params: { ...p } });
  }
}

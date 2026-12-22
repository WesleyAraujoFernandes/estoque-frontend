import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Pagina, Ref } from '../models/comum.models';

export type UnidadeMedida = 'UN' | 'CX' | 'PC' | 'KG' | 'LT' | 'MT' | 'PCT';

export const UNIDADES: UnidadeMedida[] = ['UN', 'CX', 'PC', 'KG', 'LT', 'MT', 'PCT'];

export const ROTULO_UNIDADE: Record<UnidadeMedida, string> = {
  UN: 'Unidade',
  CX: 'Caixa',
  PC: 'Peça',
  KG: 'Quilograma',
  LT: 'Litro',
  MT: 'Metro',
  PCT: 'Pacote',
};

/** Quanto um fornecedor cobra pelo produto. */
export interface FornecedorPreco {
  fornecedorId: number;
  nome: string;
  ativo: boolean;
  /** Preço da embalagem inteira; null se ainda não se sabe. */
  precoEmbalagem: number | null;
  /** 1 avulso, 12 num pack, 24 num engradado... */
  unidadesPorEmbalagem: number;
  /** Preço de uma unidade, usado na comparação. */
  precoUnitario: number | null;
  precoAtualizadoEm: string | null;
}

/** Fornecedor mais barato por unidade, entre os ativos com preço (a lista já vem ordenada). */
export function maisBarato(p: Produto): FornecedorPreco | null {
  const f = p.fornecedores[0];
  return f && f.ativo && f.precoUnitario !== null ? f : null;
}

export interface Produto {
  id: number;
  sku: string;
  nome: string;
  descricao: string | null;
  unidade: UnidadeMedida;
  precoCusto: number;
  precoVenda: number;
  quantidade: number;
  estoqueMinimo: number;
  /** Até quanto repor; opcional, maior que o mínimo. */
  estoqueIdeal: number | null;
  /** Precisa de reposição: saldo no mínimo ou abaixo. */
  abaixoDoMinimo: boolean;
  /** Quanto comprar para chegar ao estoque ideal (null se não precisa repor ou sem ideal). */
  sugestaoReposicao: number | null;
  ativo: boolean;
  /** Tipo de produto (no backend: categoria). */
  categoria: Ref;
  /** O mais barato por unidade primeiro; sem preço e inativos no fim. */
  fornecedores: FornecedorPreco[];
  versao: number;
  criadoEm: string;
  atualizadoEm: string;
}

export interface ProdutoDados {
  sku: string;
  nome: string;
  descricao: string | null;
  unidade: UnidadeMedida;
  precoCusto: number;
  precoVenda: number;
  estoqueMinimo: number;
  estoqueIdeal: number | null;
  categoriaId: number;
  fornecedores: { fornecedorId: number; precoEmbalagem: number | null; unidadesPorEmbalagem: number }[];
  /** Só na criação: gera uma entrada de estoque automática. Ignorado na edição. */
  estoqueInicial?: number | null;
}

export interface FiltroProdutos {
  busca?: string;
  categoriaId?: number | null;
  ativo?: boolean | null;
  abaixoDoMinimo?: boolean;
  page?: number;
  size?: number;
}

/**
 * /api/produtos. Leitura: qualquer usuário logado.
 * Cadastrar, alterar, ativar e inativar: ADMIN e GERENTE.
 */
@Injectable({ providedIn: 'root' })
export class ProdutosService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/produtos`;

  listar(f: FiltroProdutos): Observable<Pagina<Produto>> {
    let params = new HttpParams()
      .set('page', f.page ?? 0)
      .set('size', f.size ?? 20)
      .set('sort', 'nome,asc');
    if (f.busca?.trim()) params = params.set('busca', f.busca.trim());
    if (f.categoriaId) params = params.set('categoriaId', f.categoriaId);
    if (f.ativo !== null && f.ativo !== undefined) params = params.set('ativo', f.ativo);
    if (f.abaixoDoMinimo) params = params.set('abaixoDoMinimo', true);
    return this.http.get<Pagina<Produto>>(this.url, { params });
  }

  /** Ativos no mínimo ou abaixo, do mais crítico (zerados) para o menos. */
  reposicao(): Observable<Produto[]> {
    return this.http.get<Produto[]>(`${this.url}/reposicao`);
  }

  buscar(id: number): Observable<Produto> {
    return this.http.get<Produto>(`${this.url}/${id}`);
  }

  criar(dados: ProdutoDados): Observable<Produto> {
    return this.http.post<Produto>(this.url, dados);
  }

  atualizar(id: number, dados: ProdutoDados): Observable<Produto> {
    return this.http.put<Produto>(`${this.url}/${id}`, dados);
  }

  alterarStatus(id: number, ativo: boolean): Observable<Produto> {
    return this.http.patch<Produto>(`${this.url}/${id}/${ativo ? 'ativar' : 'inativar'}`, null);
  }
}

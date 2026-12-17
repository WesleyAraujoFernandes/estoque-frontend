import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';

/** Tipo de produto. No backend é a "categoria" (/api/categorias). */
export interface TipoProduto {
  id: number;
  nome: string;
  descricao: string | null;
  criadoEm: string;
}

export interface TipoProdutoDados {
  nome: string;
  descricao: string | null;
}

/**
 * /api/categorias. Leitura: qualquer usuário logado.
 * Criar, alterar e excluir: ADMIN e GERENTE.
 */
@Injectable({ providedIn: 'root' })
export class TiposProdutoService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/categorias`;

  listar(): Observable<TipoProduto[]> {
    return this.http.get<TipoProduto[]>(this.url);
  }

  buscar(id: number): Observable<TipoProduto> {
    return this.http.get<TipoProduto>(`${this.url}/${id}`);
  }

  criar(dados: TipoProdutoDados): Observable<TipoProduto> {
    return this.http.post<TipoProduto>(this.url, dados);
  }

  atualizar(id: number, dados: TipoProdutoDados): Observable<TipoProduto> {
    return this.http.put<TipoProduto>(`${this.url}/${id}`, dados);
  }

  /** 409 se houver produtos vinculados. */
  excluir(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}

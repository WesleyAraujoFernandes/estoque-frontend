import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Pagina } from '../models/comum.models';

export interface Fornecedor {
  id: number;
  nome: string;
  /** Só dígitos (14), ou null. */
  cnpj: string | null;
  email: string | null;
  /** Só dígitos, ou null. */
  telefone: string | null;
  /** Pessoa com quem falar no fornecedor. */
  nomeContato: string | null;
  ativo: boolean;
  criadoEm: string;
}

export interface FornecedorDados {
  nome: string;
  cnpj: string | null;
  email: string | null;
  telefone: string | null;
  /** Pessoa com quem falar no fornecedor. */
  nomeContato: string | null;
}

/**
 * /api/fornecedores. Leitura: qualquer usuário logado.
 * Cadastrar, alterar, ativar, inativar e excluir: ADMIN e GERENTE.
 */
@Injectable({ providedIn: 'root' })
export class FornecedoresService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/fornecedores`;

  /** Todos os fornecedores, por nome (listas e campos de seleção). */
  listarTodos(): Observable<Fornecedor[]> {
    return this.http
      .get<Pagina<Fornecedor>>(this.url, { params: { size: 1000, sort: 'nome,asc' } })
      .pipe(map((p) => p.content));
  }

  buscar(id: number): Observable<Fornecedor> {
    return this.http.get<Fornecedor>(`${this.url}/${id}`);
  }

  criar(dados: FornecedorDados): Observable<Fornecedor> {
    return this.http.post<Fornecedor>(this.url, dados);
  }

  atualizar(id: number, dados: FornecedorDados): Observable<Fornecedor> {
    return this.http.put<Fornecedor>(`${this.url}/${id}`, dados);
  }

  alterarStatus(id: number, ativo: boolean): Observable<Fornecedor> {
    return this.http.patch<Fornecedor>(`${this.url}/${id}/${ativo ? 'ativar' : 'inativar'}`, null);
  }

  /**
   * O backend exclui o fornecedor, ou só o inativa se houver produtos vinculados
   * (responde 204 nos dois casos). Use buscar() depois para saber qual aconteceu.
   */
  excluir(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}

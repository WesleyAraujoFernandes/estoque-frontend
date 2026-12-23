import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Acao, Modulo } from '../models/auth.models';

/** Ações liberadas por módulo; módulo ausente fica sem acesso. */
export type PermissoesPorModulo = Partial<Record<Modulo, Acao[]>>;

export interface Perfil {
  id: number;
  nome: string;
  descricao: string | null;
  /** Acesso total; não pode ser alterado. */
  admin: boolean;
  /** Quantos usuários têm este perfil. */
  usuarios: number;
  permissoes: PermissoesPorModulo;
}

export interface PerfilDados {
  nome: string;
  descricao: string | null;
  permissoes: PermissoesPorModulo;
}

/** Módulo que pode ser liberado, com as ações que existem nele. */
export interface ModuloAcesso {
  codigo: Modulo;
  nome: string;
  secao: string;
  observacao: string | null;
  acoes: Acao[];
}

/** /api/perfis (somente o administrador). */
@Injectable({ providedIn: 'root' })
export class PerfisService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/perfis`;

  listar(): Observable<Perfil[]> {
    return this.http.get<Perfil[]>(this.url);
  }

  modulos(): Observable<ModuloAcesso[]> {
    return this.http.get<ModuloAcesso[]>(`${this.url}/modulos`);
  }

  buscar(id: number): Observable<Perfil> {
    return this.http.get<Perfil>(`${this.url}/${id}`);
  }

  criar(dados: PerfilDados): Observable<Perfil> {
    return this.http.post<Perfil>(this.url, dados);
  }

  atualizar(id: number, dados: PerfilDados): Observable<Perfil> {
    return this.http.put<Perfil>(`${this.url}/${id}`, dados);
  }

  excluir(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}`);
  }
}

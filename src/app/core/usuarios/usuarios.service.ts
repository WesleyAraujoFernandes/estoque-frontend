import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Usuario } from '../models/auth.models';

export interface UsuarioCriacao {
  nome: string;
  email: string;
  senha: string;
  perfilId: number;
  garcomId: number | null;
}

export interface UsuarioAtualizacao {
  nome: string;
  email: string;
  perfilId: number;
  garcomId: number | null;
  ativo: boolean;
}

/** Verificação em duas etapas do usuário logado. */
export interface Verificacao {
  ativa: boolean;
  /** Identificador usado para desativar. */
  autenticadorId: string | null;
}

/** /api/usuarios (somente ADMIN) e a verificação em duas etapas de quem está logado. */
@Injectable({ providedIn: 'root' })
export class UsuariosService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/usuarios`;

  listar(): Observable<Usuario[]> {
    return this.http.get<Usuario[]>(this.url);
  }

  buscar(id: number): Observable<Usuario> {
    return this.http.get<Usuario>(`${this.url}/${id}`);
  }

  criar(dados: UsuarioCriacao): Observable<Usuario> {
    return this.http.post<Usuario>(this.url, dados);
  }

  atualizar(id: number, dados: UsuarioAtualizacao): Observable<Usuario> {
    return this.http.put<Usuario>(`${this.url}/${id}`, dados);
  }

  redefinirSenha(id: number, novaSenha: string): Observable<void> {
    return this.http.patch<void>(`${this.url}/${id}/senha`, { novaSenha });
  }

  /** Ids dos usuários com a verificação em duas etapas ativada. */
  comVerificacao(): Observable<number[]> {
    return this.http.get<number[]>(`${this.url}/verificacao`);
  }

  removerVerificacao(id: number): Observable<void> {
    return this.http.delete<void>(`${this.url}/${id}/verificacao`);
  }

  /** Disponível para qualquer usuário logado. */
  minhaVerificacao(): Observable<Verificacao> {
    return this.http.get<Verificacao>(`${environment.apiUrl}/auth/verificacao`);
  }
}

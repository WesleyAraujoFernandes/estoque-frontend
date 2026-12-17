import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { environment } from '../../../environments/environment';
import { Perfil, Usuario } from '../models/auth.models';

export interface UsuarioCriacao {
  nome: string;
  email: string;
  senha: string;
  perfil: Perfil;
}

export interface UsuarioAtualizacao {
  nome: string;
  email: string;
  perfil: Perfil;
  ativo: boolean;
}

/** /api/usuarios (somente ADMIN). */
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
}

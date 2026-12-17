import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { LoginRequest, Perfil, TokenResponse, Usuario } from '../models/auth.models';

const STORAGE_KEY = 'stockonyou.sessao';

interface Sessao {
  token: string;
  expiraEm: string;
  usuario: Usuario;
}

/**
 * Guarda a sessão (token + usuário) em localStorage e em signals.
 * Faz logout automático quando o token expira, mesmo sem nenhuma requisição.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);

  private readonly sessao = signal<Sessao | null>(this.lerSessao());
  private timerExpiracao?: ReturnType<typeof setTimeout>;

  readonly usuario = computed(() => this.sessao()?.usuario ?? null);
  readonly logado = computed(() => this.sessao() !== null);

  constructor() {
    this.agendarExpiracao();
  }

  get token(): string | null {
    const s = this.sessao();
    if (!s) return null;
    if (this.expirado(s)) {
      this.encerrarSessao();
      return null;
    }
    return s.token;
  }

  /** true se ainda existe um token válido (não expirado). */
  autenticado(): boolean {
    return this.token !== null;
  }

  temPerfil(...perfis: Perfil[]): boolean {
    const p = this.usuario()?.perfil;
    return !!p && perfis.includes(p);
  }

  login(dados: LoginRequest): Observable<TokenResponse> {
    return this.http.post<TokenResponse>(`${environment.apiUrl}/auth/login`, dados).pipe(
      tap((resp) => {
        const sessao: Sessao = { token: resp.token, expiraEm: resp.expiraEm, usuario: resp.usuario };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(sessao));
        this.sessao.set(sessao);
        this.agendarExpiracao();
      }),
    );
  }

  /** Atualiza o usuário guardado na sessão (ex.: depois de editar o próprio cadastro). */
  atualizarUsuarioLocal(usuario: Usuario): void {
    const s = this.sessao();
    if (!s || s.usuario.id !== usuario.id) return;
    const nova = { ...s, usuario };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(nova));
    this.sessao.set(nova);
  }

  /** PATCH /api/auth/senha: troca a senha do usuário logado (204 sem corpo). */
  alterarSenha(senhaAtual: string, novaSenha: string): Observable<void> {
    return this.http.patch<void>(`${environment.apiUrl}/auth/senha`, { senhaAtual, novaSenha });
  }

  /** "Esqueci minha senha": o backend responde 202 exista ou não o e-mail. */
  esqueciSenha(email: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}/auth/esqueci-senha`, { email });
  }

  validarTokenRedefinicao(token: string): Observable<{ valido: boolean }> {
    return this.http.get<{ valido: boolean }>(`${environment.apiUrl}/auth/redefinir-senha/validar`, {
      params: { token },
    });
  }

  redefinirSenhaComToken(token: string, novaSenha: string): Observable<void> {
    return this.http.post<void>(`${environment.apiUrl}/auth/redefinir-senha`, { token, novaSenha });
  }

  /** Logout pelo usuário. */
  logout(): void {
    this.encerrarSessao();
    this.router.navigate(['/login']);
  }

  /** Sessão expirou ou o backend recusou o token (401): volta ao login avisando. */
  sessaoExpirada(returnUrl?: string): void {
    this.encerrarSessao();
    this.router.navigate(['/login'], {
      queryParams: { expirou: 1, ...(returnUrl && returnUrl !== '/login' ? { returnUrl } : {}) },
    });
  }

  /** Encerra a sessão deste navegador sem navegar (ex.: depois de redefinir a senha pelo link). */
  encerrarSessaoLocal(): void {
    this.encerrarSessao();
  }

  private encerrarSessao(): void {
    clearTimeout(this.timerExpiracao);
    localStorage.removeItem(STORAGE_KEY);
    this.sessao.set(null);
  }

  private agendarExpiracao(): void {
    clearTimeout(this.timerExpiracao);
    const s = this.sessao();
    if (!s) return;
    const restante = new Date(s.expiraEm).getTime() - Date.now();
    if (restante <= 0) {
      this.encerrarSessao();
      return;
    }
    // setTimeout aceita no máximo ~24,8 dias; o token dura horas, mas limitamos por segurança.
    this.timerExpiracao = setTimeout(
      () => this.sessaoExpirada(this.router.url),
      Math.min(restante, 2_147_483_647),
    );
  }

  private expirado(s: Sessao): boolean {
    return new Date(s.expiraEm).getTime() <= Date.now();
  }

  private lerSessao(): Sessao | null {
    try {
      const bruto = localStorage.getItem(STORAGE_KEY);
      if (!bruto) return null;
      const s = JSON.parse(bruto) as Sessao;
      if (!s?.token || !s.expiraEm || this.expirado(s)) {
        localStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return s;
    } catch {
      localStorage.removeItem(STORAGE_KEY);
      return null;
    }
  }
}

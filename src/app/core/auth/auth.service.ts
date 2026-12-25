import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import Keycloak from 'keycloak-js';
import { firstValueFrom } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AlertasService } from '../alertas/alertas.service';
import { Permissao, Usuario, UsuarioLogado } from '../models/auth.models';
import { aplicarModo, modoEscuro } from '../../shared/tema';

/** Sessão do Keycloak em que o usuário já foi recebido (para saber quando houve um novo login). */
const CHAVE_SESSAO = 'stockonyou.sid';
/** Onde o login antigo guardava o token. */
const CHAVE_ANTIGA = 'stockonyou.sessao';
const URL_EU = `${environment.apiUrl}/auth/me`;
/** Intervalo mínimo entre duas consultas das permissões. */
const RECONSULTAR_MS = 5_000;

/**
 * - ENTRANDO: aguardando o Keycloak ou os dados do usuário.
 * - SEM_ACESSO: entrou no Keycloak, mas o sistema recusou (inativo ou sem cadastro).
 * - INDISPONIVEL: o Keycloak ou a API não respondeu.
 */
export type EstadoSessao = 'ENTRANDO' | 'PRONTO' | 'SEM_ACESSO' | 'INDISPONIVEL';

export interface AcaoKeycloak {
  nome: string;
  resultado: 'success' | 'cancelled' | 'error';
}

/**
 * Login no Keycloak (OAuth2, Authorization Code com PKCE). O sistema não vê a senha, e o token
 * fica só na memória da página: ao recarregar, o Keycloak devolve outro sem pedir a senha,
 * enquanto a sessão dele durar. Nome, perfil e permissões vêm da API (/auth/me).
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly alertas = inject(AlertasService);
  private readonly keycloak = new Keycloak(environment.keycloak);

  private readonly _usuario = signal<UsuarioLogado | null>(null);
  private readonly _estado = signal<EstadoSessao>('ENTRANDO');
  private readonly _acao = signal<AcaoKeycloak | null>(null);

  readonly usuario = this._usuario.asReadonly();
  readonly estado = this._estado.asReadonly();
  /** Ação da página do Keycloak de que o usuário acabou de voltar. */
  readonly acao = this._acao.asReadonly();
  readonly logado = computed(() => this._usuario() !== null && this._estado() === 'PRONTO');

  /** Chamado uma vez, antes da primeira tela. Sem sessão, leva à página de login do Keycloak. */
  async iniciar(): Promise<void> {
    localStorage.removeItem(CHAVE_ANTIGA);
    try {
      this.keycloak.onActionUpdate = (resultado, nome) => this._acao.set({ nome: nome ?? '', resultado });
      if (!this.voltandoDoLogin()) await this.conferirKeycloak();
      const entrou = await this.keycloak.init({
        onLoad: 'login-required',
        pkceMethod: 'S256',
        checkLoginIframe: false,
      });
      if (!entrou) return; // a página está indo para o login
      const usuario = await firstValueFrom(this.http.get<UsuarioLogado>(URL_EU));
      this._usuario.set(usuario);
      aplicarModo(usuario.modoEscuro);
      this.registrarSeForNovoLogin();
      this._estado.set('PRONTO');
    } catch (erro) {
      // No 401, o interceptor já marcou SEM_ACESSO
      if (!(erro instanceof HttpErrorResponse && erro.status === 401)) this._estado.set('INDISPONIVEL');
    }
  }

  /** Acesso total: só ele gerencia usuários e perfis. */
  readonly admin = computed(() => this._usuario()?.admin ?? false);
  private readonly permissoes = computed(() => new Set(this._usuario()?.permissoes));
  private ultimaConsulta = 0;

  /** Se o perfil do usuário tem ao menos uma das permissões. */
  pode(...permissoes: Permissao[]): boolean {
    return permissoes.some((p) => this.permissoes().has(p));
  }

  /** Busca de novo as permissões: o perfil pode ter mudado com a pessoa dentro do sistema. */
  atualizarPermissoes(): void {
    const agora = Date.now();
    if (!this.logado() || agora - this.ultimaConsulta < RECONSULTAR_MS) return;
    this.ultimaConsulta = agora;
    this.http.get<UsuarioLogado>(URL_EU).subscribe({
      next: (u) => {
        // Sem mudança, não redesenha a tela
        if (JSON.stringify(u) !== JSON.stringify(this._usuario())) this._usuario.set(u);
      },
      error: () => {},
    });
  }

  /** Token para a API, renovado se estiver para vencer. Com a sessão encerrada, volta ao login. */
  async token(): Promise<string> {
    try {
      await this.keycloak.updateToken(30);
    } catch (erro) {
      if (!this.keycloak.authenticated) {
        await this.keycloak.login();
        return new Promise<string>(() => {}); // a página está indo para o login
      }
      // O Keycloak não respondeu: o token atual ainda serve até vencer
      if (this.keycloak.isTokenExpired()) throw erro;
    }
    return this.keycloak.token!;
  }

  /** Atualiza o usuário mostrado (ex.: depois de editar o próprio cadastro). */
  atualizarUsuarioLocal(usuario: Usuario): void {
    const { nome, email, garcom } = usuario;
    this._usuario.update((u) => (u?.id === usuario.id ? { ...u, nome, email, garcom } : u));
  }

  /** Muda na hora e grava no usuário; se não gravar, volta ao que era. */
  alternarModo(): void {
    const novo = !modoEscuro();
    aplicarModo(novo);
    this.http.put<void>(`${environment.apiUrl}/auth/modo-escuro`, { modoEscuro: novo }).subscribe({
      error: () => aplicarModo(!novo),
    });
  }

  /** A troca é feita na página do Keycloak, que volta para o início. */
  alterarSenha(): void {
    void this.keycloak.login({
      action: 'UPDATE_PASSWORD',
      redirectUri: `${location.origin}/inicio`,
    });
  }

  /** Mostra o QR Code na página do Keycloak, que volta para a tela da verificação. */
  ativarVerificacao(): void {
    this.acaoDaVerificacao('CONFIGURE_TOTP');
  }

  /** O Keycloak pede uma confirmação e, se o login não for recente, a senha e o código. */
  desativarVerificacao(autenticadorId: string): void {
    this.acaoDaVerificacao(`delete_credential:${autenticadorId}`);
  }

  private acaoDaVerificacao(action: string): void {
    void this.keycloak.login({ action, redirectUri: `${location.origin}/conta/verificacao` });
  }

  /** Sai do sistema e do Keycloak. */
  logout(): void {
    void this.keycloak.logout({ redirectUri: `${location.origin}/` });
  }

  /** A API recusou um token válido: usuário inativado ou sem cadastro no sistema. */
  acessoRecusado(): void {
    this._estado.set('SEM_ACESSO');
  }

  tentarNovamente(): void {
    location.assign(location.pathname + location.search);
  }

  private voltandoDoLogin(): boolean {
    return /[#&](code|error)=/.test(location.hash);
  }

  /** Evita mandar o navegador para um endereço fora do ar; só importa se houve resposta. */
  private async conferirKeycloak(): Promise<void> {
    const { url, realm } = environment.keycloak;
    await fetch(`${url}/realms/${realm}`, { mode: 'no-cors', signal: AbortSignal.timeout(8000) });
  }

  /** Recarregar a página ou abrir outra aba mantém a sessão, e não conta como login. */
  private registrarSeForNovoLogin(): void {
    const sid = this.keycloak.idTokenParsed?.['sid'] as string | undefined;
    if (!sid || localStorage.getItem(CHAVE_SESSAO) === sid) return;
    localStorage.setItem(CHAVE_SESSAO, sid);
    this.alertas.registrarLogin();
  }
}

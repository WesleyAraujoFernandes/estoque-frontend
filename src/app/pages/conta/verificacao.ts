import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';
import { UsuariosService, Verificacao as Situacao } from '../../core/usuarios/usuarios.service';

/** Verificação em duas etapas do usuário logado (/conta/verificacao). O QR Code e os códigos ficam no Keycloak. */
@Component({
  selector: 'app-verificacao',
  imports: [RouterLink],
  templateUrl: './verificacao.html',
})
export class Verificacao {
  private readonly auth = inject(AuthService);

  protected readonly situacao = signal<Situacao | null>(null);
  protected readonly erro = signal<string | null>(null);

  /** Resultado de quem acabou de voltar da página do Keycloak. */
  protected readonly aviso = computed(() => {
    const acao = this.auth.acao();
    const s = this.situacao();
    if (!acao || !s || !/^(CONFIGURE_TOTP|delete_credential)/.test(acao.nome)) return null;
    if (acao.resultado === 'success') {
      return { ok: true, texto: s.ativa ? 'Verificação ativada. No próximo login, o código será pedido depois da senha.' : 'Verificação desativada.' };
    }
    if (acao.resultado === 'cancelled') return { ok: false, texto: 'Nada foi alterado.' };
    return { ok: false, texto: 'Não foi possível concluir. Tente de novo ou fale com um administrador.' };
  });

  constructor() {
    inject(UsuariosService)
      .minhaVerificacao()
      .subscribe({
        next: (s) => this.situacao.set(s),
        error: (e) => this.erro.set(mensagemDeErro(e, 'Não foi possível consultar a verificação.')),
      });
  }

  protected ativar(): void {
    this.auth.ativarVerificacao();
  }

  protected desativar(): void {
    const id = this.situacao()?.autenticadorId;
    if (id) this.auth.desativarVerificacao(id);
  }
}

import { Component, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './login.html',
})
export class Login {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Query params (?returnUrl=...&expirou=1), via withComponentInputBinding. */
  readonly returnUrl = input<string>();
  readonly expirou = input<string>();
  /** Vem de /redefinir-senha depois de criar a nova senha. */
  readonly senhaRedefinida = input<string>();

  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly mostrarSenha = signal(false);

  protected readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    senha: ['', [Validators.required]],
  });

  protected invalido(campo: 'email' | 'senha'): boolean {
    const c = this.form.controls[campo];
    return c.invalid && (c.touched || c.dirty);
  }

  protected entrar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.erro.set(null);

    const { email, senha } = this.form.getRawValue();
    this.auth.login({ email: email.trim(), senha }).subscribe({
      next: () => {
        const destino = this.returnUrl();
        // Só aceita caminhos internos, para evitar redirecionamento aberto.
        const seguro = destino && destino.startsWith('/') && !destino.startsWith('//');
        this.router.navigateByUrl(seguro ? destino : '/inicio');
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível entrar. Tente novamente.'));
        this.enviando.set(false);
      },
    });
  }
}

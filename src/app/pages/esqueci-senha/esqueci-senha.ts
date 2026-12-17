import { Component, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';
import { TelaPublica } from '../../layout/tela-publica';

@Component({
  selector: 'app-esqueci-senha',
  imports: [ReactiveFormsModule, RouterLink, TelaPublica],
  templateUrl: './esqueci-senha.html',
})
export class EsqueciSenha {
  private readonly auth = inject(AuthService);

  protected readonly enviando = signal(false);
  protected readonly enviadoPara = signal<string | null>(null);
  protected readonly erro = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.email]],
  });

  protected get invalido(): boolean {
    const c = this.form.controls.email;
    return c.invalid && (c.touched || c.dirty);
  }

  protected enviar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const email = this.form.getRawValue().email.trim();
    this.enviando.set(true);
    this.erro.set(null);
    this.auth.esqueciSenha(email).subscribe({
      next: () => {
        this.enviando.set(false);
        this.enviadoPara.set(email);
      },
      error: (e) => {
        this.enviando.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível enviar o pedido. Tente novamente.'));
      },
    });
  }
}

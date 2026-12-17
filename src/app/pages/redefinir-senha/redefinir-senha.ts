import { Component, effect, inject, input, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';
import { TelaPublica } from '../../layout/tela-publica';

function senhasIguais(g: AbstractControl): ValidationErrors | null {
  const a = g.get('novaSenha')?.value;
  const b = g.get('confirmacao')?.value;
  return a && b && a !== b ? { confirmacaoDiferente: true } : null;
}

/** Aberta pelo link do e-mail: /redefinir-senha?token=... */
@Component({
  selector: 'app-redefinir-senha',
  imports: [ReactiveFormsModule, RouterLink, TelaPublica],
  templateUrl: './redefinir-senha.html',
})
export class RedefinirSenha {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  readonly token = input<string>();

  /** carregando → valido | invalido */
  protected readonly estado = signal<'carregando' | 'valido' | 'invalido'>('carregando');
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly mostrar = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group(
    {
      novaSenha: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirmacao: ['', [Validators.required]],
    },
    { validators: senhasIguais },
  );

  constructor() {
    effect(() => {
      const token = this.token();
      if (!token) {
        this.estado.set('invalido');
        return;
      }
      this.auth.validarTokenRedefinicao(token).subscribe({
        next: (r) => this.estado.set(r.valido ? 'valido' : 'invalido'),
        error: (e) => {
          this.estado.set('valido'); // deixa tentar; o erro real aparece ao salvar
          this.erro.set(mensagemDeErro(e));
        },
      });
    });
  }

  protected msg(campo: 'novaSenha' | 'confirmacao'): string | null {
    const c = this.form.controls[campo];
    if (!(c.touched || c.dirty)) return null;
    if (c.hasError('required')) return campo === 'novaSenha' ? 'Informe a nova senha.' : 'Repita a nova senha.';
    if (c.hasError('minlength') || c.hasError('maxlength')) return 'A senha deve ter entre 8 e 72 caracteres.';
    if (campo === 'confirmacao' && this.form.hasError('confirmacaoDiferente')) return 'As senhas não conferem.';
    return null;
  }

  protected salvar(): void {
    const token = this.token();
    if (!token) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    this.auth.redefinirSenhaComToken(token, this.form.getRawValue().novaSenha).subscribe({
      next: () => {
        // Se havia alguém logado neste navegador, encerra para entrar com a senha nova.
        this.auth.encerrarSessaoLocal();
        this.router.navigate(['/login'], { queryParams: { senhaRedefinida: 1 }, replaceUrl: true });
      },
      error: (e) => {
        this.salvando.set(false);
        if ((e as { status?: number })?.status === 422) {
          this.estado.set('invalido');
        } else {
          this.erro.set(mensagemDeErro(e, 'Não foi possível salvar a nova senha.'));
        }
      },
    });
  }
}

import { Component, inject, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
  Validators,
} from '@angular/forms';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';

/** Confirmação igual à nova senha, e nova senha diferente da atual. */
const senhasValidator: ValidatorFn = (g: AbstractControl): ValidationErrors | null => {
  const atual = g.get('senhaAtual')?.value;
  const nova = g.get('novaSenha')?.value;
  const confirmacao = g.get('confirmacao')?.value;
  const erros: ValidationErrors = {};
  if (nova && confirmacao && nova !== confirmacao) erros['confirmacaoDiferente'] = true;
  if (atual && nova && atual === nova) erros['novaIgualAtual'] = true;
  return Object.keys(erros).length ? erros : null;
};

type Campo = 'senhaAtual' | 'novaSenha' | 'confirmacao';

@Component({
  selector: 'app-alterar-senha',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './alterar-senha.html',
})
export class AlterarSenha {
  private readonly auth = inject(AuthService);
  private readonly fb = inject(NonNullableFormBuilder);

  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly sucesso = signal(false);
  protected readonly mostrar = signal(false);

  protected readonly form = this.fb.group(
    {
      senhaAtual: ['', [Validators.required]],
      novaSenha: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirmacao: ['', [Validators.required]],
    },
    { validators: senhasValidator },
  );

  protected tocado(campo: Campo): boolean {
    const c = this.form.controls[campo];
    return c.touched || c.dirty;
  }

  protected mensagem(campo: Campo): string | null {
    if (!this.tocado(campo)) return null;
    const c = this.form.controls[campo];
    if (c.hasError('required')) {
      return { senhaAtual: 'Informe a senha atual.', novaSenha: 'Informe a nova senha.', confirmacao: 'Repita a nova senha.' }[campo];
    }
    if (c.hasError('minlength') || c.hasError('maxlength')) return 'A nova senha deve ter entre 8 e 72 caracteres.';
    if (campo === 'novaSenha' && this.form.hasError('novaIgualAtual')) return 'A nova senha deve ser diferente da atual.';
    if (campo === 'confirmacao' && this.form.hasError('confirmacaoDiferente')) return 'As senhas não conferem.';
    return null;
  }

  protected salvar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.enviando.set(true);
    this.erro.set(null);
    this.sucesso.set(false);

    const { senhaAtual, novaSenha } = this.form.getRawValue();
    this.auth.alterarSenha(senhaAtual, novaSenha).subscribe({
      next: () => {
        this.enviando.set(false);
        this.sucesso.set(true);
        this.form.reset();
      },
      error: (e) => {
        this.enviando.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível alterar a senha.'));
      },
    });
  }
}

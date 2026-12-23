import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { Fornecedor, FornecedorDados, FornecedoresService } from '../../core/fornecedores/fornecedores.service';
import { cnpjValido, formatarCnpj, formatarTelefone, somenteDigitos } from '../../core/formatos';
import { mensagemDeErro } from '../../core/http-erro';
import { AuthService } from '../../core/auth/auth.service';
import { Pode } from '../../core/auth/pode.directive';

const LISTA = '/cadastros/fornecedores';

function validarCnpj(c: AbstractControl): ValidationErrors | null {
  const d = somenteDigitos(c.value);
  if (!d) return null; // opcional
  return cnpjValido(d) ? null : { cnpj: true };
}

function validarTelefone(c: AbstractControl): ValidationErrors | null {
  const d = somenteDigitos(c.value);
  if (!d) return null; // opcional
  return d.length === 10 || d.length === 11 ? null : { telefone: true };
}

/** Novo fornecedor (/cadastros/fornecedores/novo) e edição (/cadastros/fornecedores/:id). */
@Component({
  selector: 'app-fornecedor-form',
  imports: [ReactiveFormsModule, RouterLink, Pode],
  templateUrl: './fornecedor-form.html',
})
export class FornecedorForm {
  private readonly service = inject(FornecedoresService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Parâmetro de rota :id (ausente em /novo). */
  readonly id = input<string>();

  protected readonly edicao = computed(() => !!this.id());
  private readonly auth = inject(AuthService);
  /** Quem não pode alterar ainda vê os dados. */
  protected readonly somenteLeitura = computed(() => this.edicao() && !this.auth.pode('FORNECEDORES_ALTERAR'));
  protected readonly fornecedor = signal<Fornecedor | null>(null);

  protected readonly carregando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly alterandoStatus = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly aviso = signal<string | null>(null);
  protected readonly errosCampos = signal<Record<string, string>>({});

  protected readonly confirmandoExclusao = signal(false);
  protected readonly excluindo = signal(false);

  protected readonly form = this.fb.group({
    nome: ['', [Validators.required, Validators.maxLength(150)]],
    cnpj: ['', [validarCnpj]],
    email: ['', [Validators.email, Validators.maxLength(150)]],
    telefone: ['', [validarTelefone]],
    nomeContato: ['', [Validators.maxLength(100)]],
  });

  constructor() {
    effect(() => {
      const id = this.id();
      if (id) this.carregar(Number(id));
    });
  }

  private carregar(id: number): void {
    this.carregando.set(true);
    this.service.buscar(id).subscribe({
      next: (f) => {
        this.fornecedor.set(f);
        this.form.patchValue({
          nome: f.nome,
          cnpj: formatarCnpj(f.cnpj),
          email: f.email ?? '',
          telefone: formatarTelefone(f.telefone),
          nomeContato: f.nomeContato ?? '',
        });
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Fornecedor não encontrado.'));
        this.carregando.set(false);
      },
    });
  }

  /** Aplica a máscara enquanto se digita. */
  protected mascarar(campo: 'cnpj' | 'telefone'): void {
    const c = this.form.controls[campo];
    const formatado = campo === 'cnpj' ? formatarCnpj(c.value) : formatarTelefone(c.value);
    if (formatado !== c.value) c.setValue(formatado);
  }

  protected msg(campo: 'nome' | 'cnpj' | 'email' | 'telefone' | 'nomeContato'): string | null {
    const servidor = this.errosCampos()[campo];
    const c = this.form.controls[campo];
    if (servidor && !c.dirty) return servidor;
    if (!(c.touched || c.dirty)) return null;
    // Erros de formato só depois de sair do campo, para não incomodar durante a digitação.
    if (c.hasError('required')) return 'Informe o nome.';
    if (c.hasError('maxlength')) return `Máximo de ${c.getError('maxlength').requiredLength} caracteres.`;
    if (!c.touched) return null;
    if (c.hasError('cnpj')) return 'CNPJ inválido. Confira os 14 dígitos.';
    if (c.hasError('email')) return 'E-mail inválido.';
    if (c.hasError('telefone')) return 'Telefone com DDD: 10 ou 11 dígitos.';
    return null;
  }

  protected salvar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    this.aviso.set(null);
    this.errosCampos.set({});

    const v = this.form.getRawValue();
    const dados: FornecedorDados = {
      nome: v.nome.trim(),
      cnpj: somenteDigitos(v.cnpj) || null,
      email: v.email.trim() || null,
      telefone: somenteDigitos(v.telefone) || null,
      nomeContato: v.nomeContato.trim() || null,
    };
    const f = this.fornecedor();
    const req = f ? this.service.atualizar(f.id, dados) : this.service.criar(dados);

    req.subscribe({
      next: (salvo) => {
        const mensagem = f ? `Fornecedor ${salvo.nome} atualizado.` : `Fornecedor ${salvo.nome} criado.`;
        this.router.navigate([LISTA], { state: { mensagem } });
      },
      error: (e) => {
        this.salvando.set(false);
        if (e instanceof HttpErrorResponse && e.status === 409) {
          this.errosCampos.set({ cnpj: 'Já existe um fornecedor com este CNPJ.' });
        } else {
          this.errosCampos.set(e?.error?.campos ?? {});
          this.erro.set(mensagemDeErro(e, 'Não foi possível salvar o fornecedor.'));
        }
        this.form.markAsPristine();
      },
    });
  }

  /** Ativa ou inativa na hora (não depende do botão Salvar). */
  protected alternarStatus(): void {
    const f = this.fornecedor();
    if (!f) return;
    this.alterandoStatus.set(true);
    this.erro.set(null);
    this.aviso.set(null);
    this.service.alterarStatus(f.id, !f.ativo).subscribe({
      next: (atualizado) => {
        this.fornecedor.set(atualizado);
        this.alterandoStatus.set(false);
      },
      error: (e) => {
        this.alterandoStatus.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível alterar o status do fornecedor.'));
      },
    });
  }

  /**
   * O backend exclui, ou apenas inativa se houver produtos vinculados.
   * Consulta o fornecedor em seguida para saber qual dos dois aconteceu.
   */
  protected excluir(): void {
    const f = this.fornecedor();
    if (!f) return;
    this.excluindo.set(true);
    this.erro.set(null);
    this.aviso.set(null);
    this.service.excluir(f.id).subscribe({
      next: () =>
        this.service.buscar(f.id).subscribe({
          next: (ainda) => {
            // Continua existindo: tinha produtos vinculados e foi só inativado.
            this.fornecedor.set(ainda);
            this.excluindo.set(false);
            this.confirmandoExclusao.set(false);
            this.aviso.set(`${f.nome} tem produtos vinculados, por isso não foi excluído: foi inativado.`);
          },
          error: () => this.router.navigate([LISTA], { state: { mensagem: `Fornecedor ${f.nome} excluído.` } }),
        }),
      error: (e) => {
        this.excluindo.set(false);
        this.confirmandoExclusao.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível excluir o fornecedor.'));
      },
    });
  }
}

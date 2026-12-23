import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { mensagemDeErro } from '../../core/http-erro';
import { TipoProduto, TiposProdutoService } from '../../core/tipos-produto/tipos-produto.service';
import { AuthService } from '../../core/auth/auth.service';
import { Pode } from '../../core/auth/pode.directive';

const LISTA = '/cadastros/tipos-produto';

/** Novo tipo (/cadastros/tipos-produto/novo) e edição (/cadastros/tipos-produto/:id). */
@Component({
  selector: 'app-tipo-produto-form',
  imports: [ReactiveFormsModule, RouterLink, Pode],
  templateUrl: './tipo-produto-form.html',
})
export class TipoProdutoForm {
  private readonly service = inject(TiposProdutoService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Parâmetro de rota :id (ausente em /novo). */
  readonly id = input<string>();

  protected readonly edicao = computed(() => !!this.id());
  private readonly auth = inject(AuthService);
  /** Quem não pode alterar ainda vê os dados. */
  protected readonly somenteLeitura = computed(() => this.edicao() && !this.auth.pode('CATEGORIAS_ALTERAR'));
  protected readonly tipo = signal<TipoProduto | null>(null);

  protected readonly carregando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly errosCampos = signal<Record<string, string>>({});

  // Exclusão com confirmação na própria tela
  protected readonly confirmandoExclusao = signal(false);
  protected readonly excluindo = signal(false);

  protected readonly form = this.fb.group({
    nome: ['', [Validators.required, Validators.maxLength(100)]],
    descricao: ['', [Validators.maxLength(500)]],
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
      next: (t) => {
        this.tipo.set(t);
        this.form.patchValue({ nome: t.nome, descricao: t.descricao ?? '' });
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Tipo de produto não encontrado.'));
        this.carregando.set(false);
      },
    });
  }

  protected msg(campo: 'nome' | 'descricao'): string | null {
    const servidor = this.errosCampos()[campo];
    const c = this.form.controls[campo];
    if (servidor && !c.dirty) return servidor;
    if (!(c.touched || c.dirty)) return null;
    if (c.hasError('required')) return 'Informe o nome.';
    if (c.hasError('maxlength')) return `Máximo de ${c.getError('maxlength').requiredLength} caracteres.`;
    return null;
  }

  protected salvar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    this.errosCampos.set({});

    const v = this.form.getRawValue();
    const dados = { nome: v.nome.trim(), descricao: v.descricao.trim() || null };
    const t = this.tipo();
    const req = t ? this.service.atualizar(t.id, dados) : this.service.criar(dados);

    req.subscribe({
      next: (salvo) => {
        const mensagem = t ? `Tipo de produto ${salvo.nome} atualizado.` : `Tipo de produto ${salvo.nome} criado.`;
        this.router.navigate([LISTA], { state: { mensagem } });
      },
      error: (e) => {
        this.salvando.set(false);
        if (e instanceof HttpErrorResponse && e.status === 409) {
          // Nome repetido: mostra no próprio campo.
          this.errosCampos.set({ nome: `Já existe um tipo de produto com o nome "${dados.nome}".` });
        } else {
          this.errosCampos.set(e?.error?.campos ?? {});
          this.erro.set(mensagemDeErro(e, 'Não foi possível salvar o tipo de produto.'));
        }
        this.form.markAsPristine();
      },
    });
  }

  protected excluir(): void {
    const t = this.tipo();
    if (!t) return;
    this.excluindo.set(true);
    this.erro.set(null);
    this.service.excluir(t.id).subscribe({
      next: () => this.router.navigate([LISTA], { state: { mensagem: `Tipo de produto ${t.nome} excluído.` } }),
      error: (e) => {
        this.excluindo.set(false);
        this.confirmandoExclusao.set(false);
        this.erro.set(
          e instanceof HttpErrorResponse && e.status === 409
            ? 'Este tipo de produto tem produtos vinculados e não pode ser excluído.'
            : mensagemDeErro(e, 'Não foi possível excluir o tipo de produto.'),
        );
      },
    });
  }
}

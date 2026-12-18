import { DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { Fornecedor, FornecedoresService } from '../../core/fornecedores/fornecedores.service';
import { mensagemDeErro } from '../../core/http-erro';
import {
  Produto,
  ProdutoDados,
  ProdutosService,
  ROTULO_UNIDADE,
  UNIDADES,
  UnidadeMedida,
} from '../../core/produtos/produtos.service';
import { TipoProduto, TiposProdutoService } from '../../core/tipos-produto/tipos-produto.service';

const LISTA = '/cadastros/produtos';
const PRECO_MAXIMO = 9_999_999_999.99; // NUMERIC(12, 2)

function inteiro(c: AbstractControl): ValidationErrors | null {
  const v = c.value;
  return v === null || v === '' || Number.isInteger(Number(v)) ? null : { inteiro: true };
}

function centavos(c: AbstractControl): ValidationErrors | null {
  const v = c.value;
  return v === null || v === '' || Math.round(Number(v) * 100) === Number(v) * 100 ? null : { centavos: true };
}

const MSG_OBRIGATORIO: Record<string, string> = {
  sku: 'Informe o SKU.',
  nome: 'Informe o nome.',
  unidade: 'Escolha a unidade.',
  categoriaId: 'Escolha o tipo de produto.',
  precoCusto: 'Informe o preço de custo.',
  precoVenda: 'Informe o preço de venda.',
  estoqueMinimo: 'Informe o estoque mínimo (pode ser 0).',
};

/** Estoque ideal (opcional) maior que o mínimo. Revalidado quando o mínimo muda. */
function idealMaiorQueMinimo(c: AbstractControl): ValidationErrors | null {
  const ideal = c.value;
  const minimo = c.parent?.get('estoqueMinimo')?.value;
  if (ideal === null || ideal === '' || minimo === null || minimo === '') return null;
  return Number(ideal) > Number(minimo) ? null : { idealMaiorQueMinimo: true };
}

/** Novo produto (/cadastros/produtos/novo) e edição (/cadastros/produtos/:id). */
@Component({
  selector: 'app-produto-form',
  imports: [ReactiveFormsModule, RouterLink, DecimalPipe],
  templateUrl: './produto-form.html',
})
export class ProdutoForm {
  private readonly service = inject(ProdutosService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Parâmetro de rota :id (ausente em /novo). */
  readonly id = input<string>();

  protected readonly unidades = UNIDADES;
  protected readonly rotuloUnidade = ROTULO_UNIDADE;

  protected readonly edicao = computed(() => !!this.id());
  protected readonly produto = signal<Produto | null>(null);
  protected readonly tipos = signal<TipoProduto[]>([]);
  private readonly fornecedores = signal<Fornecedor[]>([]);

  protected readonly carregando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly alterandoStatus = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly errosCampos = signal<Record<string, string>>({});

  protected readonly form = this.fb.group({
    sku: ['', [Validators.required, Validators.maxLength(50)]],
    nome: ['', [Validators.required, Validators.maxLength(150)]],
    descricao: ['', [Validators.maxLength(1000)]],
    unidade: ['UN' as UnidadeMedida, [Validators.required]],
    categoriaId: this.fb.control<number | null>(null, [Validators.required]),
    fornecedorId: this.fb.control<number | null>(null),
    precoCusto: this.fb.control<number | null>(null, [Validators.required, Validators.min(0), Validators.max(PRECO_MAXIMO), centavos]),
    precoVenda: this.fb.control<number | null>(null, [Validators.required, Validators.min(0), Validators.max(PRECO_MAXIMO), centavos]),
    estoqueMinimo: this.fb.control<number | null>(0, [Validators.required, Validators.min(0), inteiro]),
    estoqueIdeal: this.fb.control<number | null>(null, [Validators.min(0), inteiro, idealMaiorQueMinimo]),
    estoqueInicial: this.fb.control<number | null>(null, [Validators.min(0), inteiro]),
  });

  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  /** Margem sobre o preço de venda, quando os dois preços estão preenchidos. */
  protected readonly margem = computed(() => {
    const { precoCusto: custo, precoVenda: venda } = this.valores();
    if (custo == null || venda == null || Number(venda) <= 0) return null;
    return ((Number(venda) - Number(custo)) / Number(venda)) * 100;
  });

  /**
   * Fornecedores ativos e, na edição, também o fornecedor atual se estiver inativo
   * (o backend só proíbe vincular um fornecedor inativo novo).
   */
  protected readonly opcoesFornecedor = computed(() => {
    const atual = this.produto()?.fornecedor?.id;
    return this.fornecedores().filter((f) => f.ativo || f.id === atual);
  });

  constructor() {
    // O estoque ideal é validado contra o mínimo: revalida quando o mínimo muda.
    this.form.controls.estoqueMinimo.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe(() => this.form.controls.estoqueIdeal.updateValueAndValidity({ emitEvent: false }));
    inject(TiposProdutoService).listar().subscribe({
      next: (t) => this.tipos.set(t),
      error: (e) => this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os tipos de produto.')),
    });
    inject(FornecedoresService).listarTodos().subscribe({
      next: (f) => this.fornecedores.set(f),
      error: (e) => this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os fornecedores.')),
    });

    effect(() => {
      const id = this.id();
      if (id) this.carregar(Number(id));
    });
  }

  private carregar(id: number): void {
    this.carregando.set(true);
    this.service.buscar(id).subscribe({
      next: (p) => {
        this.produto.set(p);
        this.form.patchValue({
          sku: p.sku,
          nome: p.nome,
          descricao: p.descricao ?? '',
          unidade: p.unidade,
          categoriaId: p.categoria.id,
          fornecedorId: p.fornecedor?.id ?? null,
          precoCusto: p.precoCusto,
          precoVenda: p.precoVenda,
          estoqueMinimo: p.estoqueMinimo,
          estoqueIdeal: p.estoqueIdeal,
        });
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Produto não encontrado.'));
        this.carregando.set(false);
      },
    });
  }

  protected msg(campo: keyof typeof this.form.controls): string | null {
    const servidor = this.errosCampos()[campo];
    const c = this.form.controls[campo];
    if (servidor && !c.dirty) return servidor;
    if (!(c.touched || c.dirty)) return null;
    if (c.hasError('required')) return MSG_OBRIGATORIO[campo] ?? 'Campo obrigatório.';
    if (c.hasError('min')) return 'Não pode ser negativo.';
    if (c.hasError('inteiro')) return 'Use um número inteiro.';
    if (c.hasError('idealMaiorQueMinimo')) return 'Deve ser maior que o estoque mínimo.';
    if (c.hasError('centavos')) return 'Use no máximo 2 casas decimais.';
    if (c.hasError('max')) return 'Valor muito alto.';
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
    const p = this.produto();
    const dados: ProdutoDados = {
      sku: v.sku.trim(),
      nome: v.nome.trim(),
      descricao: v.descricao.trim() || null,
      unidade: v.unidade,
      precoCusto: Number(v.precoCusto),
      precoVenda: Number(v.precoVenda),
      estoqueMinimo: Number(v.estoqueMinimo),
      estoqueIdeal: v.estoqueIdeal === null || (v.estoqueIdeal as unknown) === '' ? null : Number(v.estoqueIdeal),
      categoriaId: Number(v.categoriaId),
      fornecedorId: v.fornecedorId ? Number(v.fornecedorId) : null,
      ...(p ? {} : { estoqueInicial: v.estoqueInicial ? Number(v.estoqueInicial) : null }),
    };
    const req = p ? this.service.atualizar(p.id, dados) : this.service.criar(dados);

    req.subscribe({
      next: (salvo) => {
        const mensagem = p ? `Produto ${salvo.nome} atualizado.` : `Produto ${salvo.nome} criado.`;
        this.router.navigate([LISTA], { state: { mensagem } });
      },
      error: (e) => {
        this.salvando.set(false);
        if (e instanceof HttpErrorResponse && e.status === 409) {
          // SKU repetido: mostra no próprio campo.
          this.errosCampos.set({ sku: `Já existe um produto com o SKU ${dados.sku.toUpperCase()}.` });
        } else {
          this.errosCampos.set(e?.error?.campos ?? {});
          this.erro.set(mensagemDeErro(e, 'Não foi possível salvar o produto.'));
        }
        this.form.markAsPristine();
      },
    });
  }

  /** Ativa ou inativa na hora (não depende do botão Salvar). */
  protected alternarStatus(): void {
    const p = this.produto();
    if (!p) return;
    this.alterandoStatus.set(true);
    this.erro.set(null);
    this.service.alterarStatus(p.id, !p.ativo).subscribe({
      next: (atualizado) => {
        this.produto.set(atualizado);
        this.alterandoStatus.set(false);
      },
      error: (e) => {
        this.alterandoStatus.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível alterar o status do produto.'));
      },
    });
  }
}

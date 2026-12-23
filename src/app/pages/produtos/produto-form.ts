import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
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
import { AuthService } from '../../core/auth/auth.service';
import { Pode } from '../../core/auth/pode.directive';

const LISTA = '/cadastros/produtos';
const PRECO_MAXIMO = 9_999_999_999.99; // NUMERIC(12, 2)

function inteiro(c: AbstractControl): ValidationErrors | null {
  const v = c.value;
  return v === null || v === '' || Number.isInteger(Number(v)) ? null : { inteiro: true };
}

function centavos(c: AbstractControl): ValidationErrors | null {
  const v = c.value;
  return v === null || v === '' || Number(Number(v).toFixed(2)) === Number(v) ? null : { centavos: true };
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

/** Uma linha da lista de fornecedores do produto. */
interface LinhaFornecedor {
  fornecedorId: number | null;
  precoEmbalagem: number | null;
  unidadesPorEmbalagem: number | null;
}

/** O mesmo fornecedor não pode aparecer em duas linhas. */
function semRepetidos(c: AbstractControl): ValidationErrors | null {
  const ids = (c.value as LinhaFornecedor[]).map((l) => l.fornecedorId).filter((id) => id !== null);
  return new Set(ids).size === ids.length ? null : { repetido: true };
}

/** Novo produto (/cadastros/produtos/novo) e edição (/cadastros/produtos/:id). */
@Component({
  selector: 'app-produto-form',
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe, DatePipe, DecimalPipe, Pode],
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
  protected readonly auth = inject(AuthService);
  /** Quem não pode alterar ainda vê os dados. */
  protected readonly somenteLeitura = computed(() => this.edicao() && !this.auth.pode('PRODUTOS_ALTERAR'));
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
    fornecedores: this.fb.array<ReturnType<ProdutoForm['novaLinha']>>([], [semRepetidos]),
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
   * Fornecedores ativos e, na edição, também os já vinculados que estiverem inativos
   * (o backend só proíbe vincular um fornecedor inativo novo).
   */
  protected readonly opcoesFornecedor = computed(() => {
    const atuais = new Set(this.produto()?.fornecedores.map((f) => f.fornecedorId));
    return this.fornecedores().filter((f) => f.ativo || atuais.has(f.id));
  });

  /** Preço de uma unidade em cada linha; null se falta algum dado. */
  protected readonly precosUnitarios = computed(() =>
    (this.valores().fornecedores ?? []).map((l) => {
      const preco = Number(l?.precoEmbalagem);
      const unidades = Number(l?.unidadesPorEmbalagem);
      return preco > 0 && unidades > 0 ? preco / unidades : null;
    }),
  );

  /** Menor preço por unidade entre os fornecedores ativos; null se há menos de dois para comparar. */
  protected readonly menorPreco = computed(() => {
    const inativos = new Set(this.fornecedores().filter((f) => !f.ativo).map((f) => f.id));
    const linhas = this.valores().fornecedores ?? [];
    const precos = this.precosUnitarios().filter(
      (p, i): p is number => p !== null && !!linhas[i]?.fornecedorId && !inativos.has(linhas[i]!.fornecedorId!),
    );
    return precos.length > 1 ? Math.min(...precos) : null;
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

  private novaLinha(l: LinhaFornecedor) {
    return this.fb.group({
      fornecedorId: this.fb.control<number | null>(l.fornecedorId, [Validators.required]),
      precoEmbalagem: this.fb.control<number | null>(l.precoEmbalagem, [Validators.min(0.01), Validators.max(PRECO_MAXIMO), centavos]),
      unidadesPorEmbalagem: this.fb.control<number | null>(l.unidadesPorEmbalagem, [
        Validators.required, Validators.min(1), Validators.max(99_999), inteiro,
      ]),
    });
  }

  protected adicionarFornecedor(): void {
    this.form.controls.fornecedores.push(this.novaLinha({ fornecedorId: null, precoEmbalagem: null, unidadesPorEmbalagem: 1 }));
  }

  protected removerFornecedor(indice: number): void {
    this.form.controls.fornecedores.removeAt(indice);
  }

  /** Erro a mostrar numa linha de fornecedor. */
  protected msgLinha(indice: number): string | null {
    const { fornecedorId, precoEmbalagem, unidadesPorEmbalagem } = this.form.controls.fornecedores.at(indice).controls;
    const visivel = (c: AbstractControl) => c.invalid && (c.touched || c.dirty);
    if (visivel(fornecedorId)) return 'Escolha o fornecedor.';
    if (visivel(precoEmbalagem)) return 'Preço maior que zero, com no máximo 2 casas decimais.';
    if (visivel(unidadesPorEmbalagem)) return 'Unidades: número inteiro a partir de 1.';
    return null;
  }

  /** Quando o preço gravado desse fornecedor foi atualizado. */
  protected precoDe(indice: number): string | null {
    const id = this.valores().fornecedores?.[indice]?.fornecedorId;
    return this.produto()?.fornecedores.find((f) => f.fornecedorId === id)?.precoAtualizadoEm ?? null;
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
          precoCusto: p.precoCusto,
          precoVenda: p.precoVenda,
          estoqueMinimo: p.estoqueMinimo,
          estoqueIdeal: p.estoqueIdeal,
        });
        this.form.controls.fornecedores.clear();
        p.fornecedores.forEach((f) => this.form.controls.fornecedores.push(this.novaLinha(f)));
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Produto não encontrado.'));
        this.carregando.set(false);
      },
    });
  }

  protected msg(campo: Exclude<keyof typeof this.form.controls, 'fornecedores'>): string | null {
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
      fornecedores: v.fornecedores.map((l) => ({
        fornecedorId: Number(l.fornecedorId),
        precoEmbalagem: l.precoEmbalagem === null || (l.precoEmbalagem as unknown) === '' ? null : Number(l.precoEmbalagem),
        unidadesPorEmbalagem: Number(l.unidadesPorEmbalagem),
      })),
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

import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { Fornecedor, FornecedoresService } from '../../core/fornecedores/fornecedores.service';
import { mensagemDeErro } from '../../core/http-erro';
import {
  MovimentacoesService,
  NovaMovimentacao,
  ROTULO_TIPO,
  TIPOS_MOVIMENTACAO,
  TipoMovimentacao,
} from '../../core/movimentacoes/movimentacoes.service';
import { Produto, ProdutosService, maisBarato } from '../../core/produtos/produtos.service';
import { SeletorProduto } from '../../shared/seletor-produto';

const LISTA = '/estoque/movimentacoes';
const PRECO_MAXIMO = 9_999_999_999.99;

const DESCRICAO_TIPO: Record<TipoMovimentacao, string> = {
  ENTRADA: 'Compra, devolução de cliente ou outra chegada de itens. Soma ao saldo.',
  SAIDA: 'Venda, consumo, perda ou outra retirada de itens. Subtrai do saldo.',
  AJUSTE: 'Inventário: informe a quantidade contada, que passa a ser o saldo.',
};

function inteiro(c: AbstractControl): ValidationErrors | null {
  const v = c.value;
  return v === null || v === '' || Number.isInteger(Number(v)) ? null : { inteiro: true };
}

function centavos(c: AbstractControl): ValidationErrors | null {
  const v = c.value;
  return v === null || v === '' || Number(Number(v).toFixed(2)) === Number(v) ? null : { centavos: true };
}

/** Nova movimentação (/estoque/movimentacoes/nova?produtoId=...). */
@Component({
  selector: 'app-movimentacao-form',
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe, DecimalPipe, SeletorProduto],
  templateUrl: './movimentacao-form.html',
})
export class MovimentacaoForm {
  private readonly service = inject(MovimentacoesService);
  private readonly produtos = inject(ProdutosService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Query param opcional para já abrir com o produto escolhido. */
  readonly produtoId = input<string>();
  /** Query param opcional para já abrir no tipo (ex.: ?tipo=AJUSTE para redefinir o saldo). */
  readonly tipoInicial = input<string>(undefined, { alias: 'tipo' });

  protected readonly tipos = TIPOS_MOVIMENTACAO;
  protected readonly rotuloTipo = ROTULO_TIPO;
  protected readonly descricaoTipo = DESCRICAO_TIPO;

  protected readonly produto = signal<Produto | null>(null);
  protected readonly produtoTocado = signal(false);

  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly errosCampos = signal<Record<string, string>>({});

  protected readonly form = this.fb.group({
    tipo: ['ENTRADA' as TipoMovimentacao, [Validators.required]],
    quantidade: this.fb.control<number | null>(null, [Validators.required, Validators.min(0), inteiro]),
    custoUnitario: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(PRECO_MAXIMO), centavos]),
    // Compra: com fornecedor, a quantidade é em embalagens e o custo sai do preço da embalagem.
    fornecedorId: this.fb.control<number | null>(null),
    unidadesPorEmbalagem: this.fb.control<number | null>(null),
    precoEmbalagem: this.fb.control<number | null>(null),
    documento: ['', [Validators.maxLength(60)]],
    observacao: ['', [Validators.maxLength(500)]],
  });

  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly tipo = computed(() => this.valores().tipo ?? 'ENTRADA');

  private readonly fornecedores = signal<Fornecedor[]>([]);
  /** Do produto escolhido, do mais barato por unidade para o mais caro. */
  protected readonly doProduto = computed(() => this.produto()?.fornecedores.filter((f) => f.ativo) ?? []);
  protected readonly outros = computed(() => {
    const ids = new Set(this.produto()?.fornecedores.map((f) => f.fornecedorId));
    return this.fornecedores().filter((f) => f.ativo && !ids.has(f.id));
  });
  protected readonly barato = computed(() => (this.produto() ? maisBarato(this.produto()!) : null));
  protected readonly comCompra = computed(() => this.tipo() === 'ENTRADA' && !!this.valores().fornecedorId);
  protected readonly nomeFornecedor = computed(() => {
    const id = this.valores().fornecedorId;
    return this.doProduto().find((f) => f.fornecedorId === id)?.nome ?? this.outros().find((f) => f.id === id)?.nome ?? '';
  });

  /** Unidades movimentadas: na compra, embalagens × unidades por embalagem. Null enquanto não dá para calcular. */
  protected readonly unidades = computed(() => {
    const { quantidade: q, unidadesPorEmbalagem: u } = this.valores();
    if (q === null || q === undefined || !Number.isInteger(Number(q)) || Number(q) < 0) return null;
    if (!this.comCompra()) return Number(q);
    return u && Number.isInteger(Number(u)) && Number(u) > 0 ? Number(q) * Number(u) : null;
  });

  /** Quanto sai cada unidade na compra digitada. */
  protected readonly precoUnitario = computed(() => {
    const preco = Number(this.valores().precoEmbalagem);
    const u = Number(this.valores().unidadesPorEmbalagem);
    return this.comCompra() && preco > 0 && u > 0 ? preco / u : null;
  });

  /** O que a compra muda no cadastro do produto; null se nada muda. */
  protected readonly mudancaNoCadastro = computed(() => {
    if (this.precoUnitario() === null) return null;
    const v = this.valores();
    const atual = this.doProduto().find((f) => f.fornecedorId === v.fornecedorId);
    if (!atual || atual.precoEmbalagem === null) return { de: null };
    const igual = atual.precoEmbalagem === Number(v.precoEmbalagem) && atual.unidadesPorEmbalagem === Number(v.unidadesPorEmbalagem);
    return igual ? null : { de: atual };
  });

  /** Outro fornecedor que cobra menos por unidade do que o preço digitado. */
  protected readonly opcaoMelhor = computed(() => {
    const preco = this.precoUnitario();
    const f = this.doProduto().find((x) => x.precoUnitario !== null && x.fornecedorId !== this.valores().fornecedorId);
    // O preço do cadastro vem com 4 casas: compara na mesma precisão.
    return preco !== null && f && f.precoUnitario! < Number(preco.toFixed(4)) ? f : null;
  });

  /** Saldo depois da movimentação, para mostrar antes de confirmar. */
  protected readonly saldoPrevisto = computed(() => {
    const p = this.produto();
    const qtd = this.unidades();
    if (!p || qtd === null) return null;
    switch (this.tipo()) {
      case 'ENTRADA':
        return p.quantidade + qtd;
      case 'SAIDA':
        return p.quantidade - qtd;
      case 'AJUSTE':
        return qtd;
    }
  });

  constructor() {
    inject(FornecedoresService).listarTodos().subscribe({
      next: (f) => this.fornecedores.set(f),
      error: (e) => this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os fornecedores.')),
    });

    // Regras que mudam conforme o tipo e a compra.
    effect(() => {
      const tipo = this.tipo();
      const comCompra = this.comCompra();
      untracked(() => {
        const { quantidade, observacao, custoUnitario, precoEmbalagem, unidadesPorEmbalagem } = this.form.controls;
        // Entrada e saída: quantidade > 0. Ajuste: saldo contado, pode ser 0.
        quantidade.setValidators([Validators.required, Validators.min(tipo === 'AJUSTE' ? 0 : 1), inteiro]);
        // Ajuste exige o motivo.
        observacao.setValidators(
          tipo === 'AJUSTE' ? [Validators.required, Validators.maxLength(500)] : [Validators.maxLength(500)],
        );
        // Custo unitário só existe na entrada sem compra.
        if (tipo !== 'ENTRADA' || comCompra) custoUnitario.setValue(null);
        precoEmbalagem.setValidators(
          comCompra ? [Validators.required, Validators.min(0.01), Validators.max(PRECO_MAXIMO), centavos] : null,
        );
        unidadesPorEmbalagem.setValidators(comCompra ? [Validators.required, Validators.min(1), inteiro] : null);
        precoEmbalagem.updateValueAndValidity();
        unidadesPorEmbalagem.updateValueAndValidity();
        quantidade.updateValueAndValidity();
        observacao.updateValueAndValidity();
      });
    });

    // Abre no tipo do link (?tipo=ENTRADA|SAIDA|AJUSTE).
    effect(() => {
      const tipo = this.tipoInicial()?.toUpperCase() as TipoMovimentacao | undefined;
      if (tipo && TIPOS_MOVIMENTACAO.includes(tipo)) untracked(() => this.form.controls.tipo.setValue(tipo));
    });

    // Abre com o produto do link (?produtoId=...).
    effect(() => {
      const id = Number(this.produtoId());
      if (!id) return;
      untracked(() =>
        this.produtos.buscar(id).subscribe({
          next: (p) => this.definirProduto(p),
          error: (e) => this.erro.set(mensagemDeErro(e, 'Produto não encontrado.')),
        }),
      );
    });
  }

  protected escolherProduto(p: Produto | null): void {
    this.definirProduto(p);
    this.produtoTocado.set(true);
  }

  /** Troca o produto e sugere comprar do fornecedor mais barato. */
  private definirProduto(p: Produto | null): void {
    this.produto.set(p);
    this.form.controls.fornecedorId.setValue(this.barato()?.fornecedorId ?? null);
    this.preencherCompra();
  }

  /** Traz do cadastro a embalagem e o preço do fornecedor escolhido. */
  protected preencherCompra(): void {
    const { fornecedorId, precoEmbalagem, unidadesPorEmbalagem } = this.form.controls;
    const f = this.doProduto().find((x) => x.fornecedorId === fornecedorId.value);
    precoEmbalagem.reset(f?.precoEmbalagem ?? null);
    unidadesPorEmbalagem.reset(f?.unidadesPorEmbalagem ?? (fornecedorId.value ? 1 : null));
  }

  protected msgProduto(): string | null {
    const p = this.produto();
    if (!p) return this.produtoTocado() ? 'Escolha o produto.' : null;
    if (!p.ativo) return 'Produto inativo não pode ser movimentado. Ative-o no cadastro de produtos.';
    return null;
  }

  protected msg(campo: 'quantidade' | 'custoUnitario' | 'precoEmbalagem' | 'unidadesPorEmbalagem' | 'documento' | 'observacao'): string | null {
    const servidor = this.errosCampos()[campo] ?? this.errosCampos()[`compra.${campo}`];
    const c = this.form.controls[campo];
    if (servidor && !c.dirty) return servidor;
    if (!(c.touched || c.dirty)) return null;
    if (c.hasError('required')) {
      if (campo === 'observacao') return 'Informe o motivo do ajuste.';
      if (campo === 'precoEmbalagem') return 'Informe o preço pago.';
      if (campo === 'unidadesPorEmbalagem') return 'Informe as unidades.';
      return this.tipo() === 'AJUSTE' ? 'Informe a quantidade contada.' : 'Informe a quantidade.';
    }
    if (c.hasError('min') && (campo === 'precoEmbalagem' || campo === 'unidadesPorEmbalagem')) return 'Deve ser maior que zero.';
    if (c.hasError('min')) return campo === 'quantidade' && this.tipo() !== 'AJUSTE' ? 'A quantidade deve ser maior que zero.' : 'Não pode ser negativo.';
    if (c.hasError('inteiro')) return 'Use um número inteiro.';
    if (c.hasError('centavos')) return 'Use no máximo 2 casas decimais.';
    if (c.hasError('max')) return 'Valor muito alto.';
    if (c.hasError('maxlength')) return `Máximo de ${c.getError('maxlength').requiredLength} caracteres.`;
    if (campo === 'quantidade' && this.estoqueInsuficiente()) {
      return `Estoque insuficiente: o saldo é ${this.produto()!.quantidade}.`;
    }
    return null;
  }

  protected estoqueInsuficiente(): boolean {
    const previsto = this.saldoPrevisto();
    return this.tipo() === 'SAIDA' && previsto !== null && previsto < 0;
  }

  protected salvar(): void {
    this.produtoTocado.set(true);
    const p = this.produto();
    if (this.form.invalid || !p || !p.ativo || this.estoqueInsuficiente()) {
      this.form.markAllAsTouched();
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    this.errosCampos.set({});

    const v = this.form.getRawValue();
    const comCompra = this.comCompra();
    const dados: NovaMovimentacao = {
      produtoId: p.id,
      tipo: v.tipo,
      quantidade: this.unidades()!,
      custoUnitario: v.tipo === 'ENTRADA' && !comCompra && v.custoUnitario !== null && (v.custoUnitario as unknown) !== '' ? Number(v.custoUnitario) : null,
      compra: comCompra
        ? {
            fornecedorId: v.fornecedorId!,
            precoEmbalagem: Number(v.precoEmbalagem),
            unidadesPorEmbalagem: Number(v.unidadesPorEmbalagem),
          }
        : null,
      documento: v.documento.trim() || null,
      observacao: v.observacao.trim() || null,
    };

    const mudouPreco = this.mudancaNoCadastro() !== null;
    this.service.registrar(dados).subscribe({
      next: (m) => {
        const compra = m.fornecedorNome
          ? ` Compra de ${m.fornecedorNome}${mudouPreco ? ', com o preço atualizado no cadastro' : ''}.`
          : '';
        const mensagem = `${ROTULO_TIPO[m.tipo]} registrada: ${m.produtoNome} passou de ${m.saldoAnterior} para ${m.saldoPosterior} ${p.unidade}.${compra}`;
        this.router.navigate([LISTA], { state: { mensagem } });
      },
      error: (e) => {
        this.salvando.set(false);
        this.errosCampos.set(e?.error?.campos ?? {});
        this.erro.set(mensagemDeErro(e, 'Não foi possível registrar a movimentação.'));
        this.form.markAsPristine();
        // O saldo pode ter mudado por outra movimentação: recarrega o produto.
        this.produtos.buscar(p.id).subscribe({ next: (atual) => this.produto.set(atual) });
      },
    });
  }
}

import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { mensagemDeErro } from '../../core/http-erro';
import {
  MovimentacoesService,
  NovaMovimentacao,
  ROTULO_TIPO,
  TIPOS_MOVIMENTACAO,
  TipoMovimentacao,
} from '../../core/movimentacoes/movimentacoes.service';
import { Produto, ProdutosService } from '../../core/produtos/produtos.service';
import { SeletorProduto } from '../../shared/seletor-produto';

const LISTA = '/estoque/movimentacoes';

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
  return v === null || v === '' || Math.round(Number(v) * 100) === Number(v) * 100 ? null : { centavos: true };
}

/** Nova movimentação (/estoque/movimentacoes/nova?produtoId=...). */
@Component({
  selector: 'app-movimentacao-form',
  imports: [ReactiveFormsModule, RouterLink, DecimalPipe, SeletorProduto],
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
    custoUnitario: this.fb.control<number | null>(null, [Validators.min(0), Validators.max(9_999_999_999.99), centavos]),
    documento: ['', [Validators.maxLength(60)]],
    observacao: ['', [Validators.maxLength(500)]],
  });

  private readonly valores = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly tipo = computed(() => this.valores().tipo ?? 'ENTRADA');

  /** Saldo depois da movimentação, para mostrar antes de confirmar. */
  protected readonly saldoPrevisto = computed(() => {
    const p = this.produto();
    const q = this.valores().quantidade;
    if (!p || q === null || q === undefined || !Number.isInteger(Number(q)) || Number(q) < 0) return null;
    const qtd = Number(q);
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
    // Regras que mudam conforme o tipo.
    effect(() => {
      const tipo = this.tipo();
      untracked(() => {
        const { quantidade, observacao, custoUnitario } = this.form.controls;
        // Entrada e saída: quantidade > 0. Ajuste: saldo contado, pode ser 0.
        quantidade.setValidators([Validators.required, Validators.min(tipo === 'AJUSTE' ? 0 : 1), inteiro]);
        // Ajuste exige o motivo.
        observacao.setValidators(
          tipo === 'AJUSTE' ? [Validators.required, Validators.maxLength(500)] : [Validators.maxLength(500)],
        );
        // Custo unitário só existe na entrada.
        if (tipo !== 'ENTRADA') custoUnitario.setValue(null);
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
          next: (p) => this.produto.set(p),
          error: (e) => this.erro.set(mensagemDeErro(e, 'Produto não encontrado.')),
        }),
      );
    });
  }

  protected escolherProduto(p: Produto | null): void {
    this.produto.set(p);
    this.produtoTocado.set(true);
  }

  protected msgProduto(): string | null {
    const p = this.produto();
    if (!p) return this.produtoTocado() ? 'Escolha o produto.' : null;
    if (!p.ativo) return 'Produto inativo não pode ser movimentado. Ative-o no cadastro de produtos.';
    return null;
  }

  protected msg(campo: 'quantidade' | 'custoUnitario' | 'documento' | 'observacao'): string | null {
    const servidor = this.errosCampos()[campo];
    const c = this.form.controls[campo];
    if (servidor && !c.dirty) return servidor;
    if (!(c.touched || c.dirty)) return null;
    if (c.hasError('required')) {
      if (campo === 'observacao') return 'Informe o motivo do ajuste.';
      return this.tipo() === 'AJUSTE' ? 'Informe a quantidade contada.' : 'Informe a quantidade.';
    }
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
    const dados: NovaMovimentacao = {
      produtoId: p.id,
      tipo: v.tipo,
      quantidade: Number(v.quantidade),
      custoUnitario: v.tipo === 'ENTRADA' && v.custoUnitario !== null && (v.custoUnitario as unknown) !== '' ? Number(v.custoUnitario) : null,
      documento: v.documento.trim() || null,
      observacao: v.observacao.trim() || null,
    };

    this.service.registrar(dados).subscribe({
      next: (m) => {
        const mensagem = `${ROTULO_TIPO[m.tipo]} registrada: ${m.produtoNome} passou de ${m.saldoAnterior} para ${m.saldoPosterior} ${p.unidade}.`;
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

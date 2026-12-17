import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import {
  Comanda,
  ComandaItem,
  ComandasService,
  FORMAS_PAGAMENTO,
  FormaPagamento,
  ROTULO_FORMA,
  ROTULO_STATUS,
} from '../../core/comandas/comandas.service';
import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';
import { Produto } from '../../core/produtos/produtos.service';
import { SeletorProduto } from '../../shared/seletor-produto';

const PAINEL = '/comandas';
const PREFERENCIA_TAXA = 'stockonyou.comandas.taxaServico';

/** Valores em centavos (inteiros) para não errar arredondamento com ponto flutuante. */
const emCentavos = (v: number | null | undefined): number => Math.round((Number(v) || 0) * 100);
const emReais = (c: number): number => c / 100;

interface LinhaPagamento {
  forma: FormaPagamento;
  /** Texto digitado (vazio enquanto não preenchido). */
  valor: number | null;
}

/** Atendimento de uma comanda (/comandas/:id): lançar itens, fechar ou cancelar. */
@Component({
  selector: 'app-comanda-detalhe',
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe, DatePipe, SeletorProduto],
  templateUrl: './comanda-detalhe.html',
})
export class ComandaDetalhe {
  private readonly service = inject(ComandasService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Parâmetro de rota :id. */
  readonly id = input.required<string>();

  private readonly seletor = viewChild(SeletorProduto);
  private readonly campoQuantidade = viewChild<ElementRef<HTMLInputElement>>('campoQuantidade');

  protected readonly formas = FORMAS_PAGAMENTO;
  protected readonly rotuloForma = ROTULO_FORMA;
  protected readonly rotuloStatus = ROTULO_STATUS;

  protected readonly comanda = signal<Comanda | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);

  protected readonly itensAtivos = computed(() => (this.comanda()?.itens ?? []).filter((i) => !i.cancelado));
  protected readonly itensCancelados = computed(() => (this.comanda()?.itens ?? []).filter((i) => i.cancelado));
  protected readonly quantidadeItens = computed(() => this.itensAtivos().reduce((s, i) => s + i.quantidade, 0));

  // ---------- Identificação ----------
  protected readonly editando = signal(false);
  protected readonly salvandoIdentificacao = signal(false);
  protected readonly erroIdentificacao = signal<string | null>(null);
  protected readonly formIdentificacao = this.fb.group({
    numero: this.fb.control<number | null>(null, [Validators.required, Validators.min(1), Validators.max(99999)]),
    mesa: ['', [Validators.maxLength(20)]],
    cliente: ['', [Validators.maxLength(100)]],
    observacao: ['', [Validators.maxLength(500)]],
  });

  // ---------- Lançar item ----------
  protected readonly produto = signal<Produto | null>(null);
  protected readonly lancando = signal(false);
  protected readonly erroItem = signal<string | null>(null);
  protected readonly formItem = this.fb.group({
    quantidade: this.fb.control<number | null>(1, [Validators.required, Validators.min(1), Validators.max(9999)]),
    observacao: ['', [Validators.maxLength(200)]],
  });
  private readonly quantidadeDigitada = signal(1);

  /** Aviso (não bloqueia): o saldo atual pode não cobrir o que já está na comanda + este lançamento. */
  protected readonly avisoEstoque = computed(() => {
    const p = this.produto();
    if (!p) return null;
    const jaNaComanda = this.itensAtivos()
      .filter((i) => i.produtoId === p.id)
      .reduce((s, i) => s + i.quantidade, 0);
    const pedido = jaNaComanda + (this.quantidadeDigitada() || 0);
    if (pedido <= p.quantidade) return null;
    return `Saldo de ${p.nome}: ${p.quantidade} ${p.unidade}${jaNaComanda ? `, já há ${jaNaComanda} nesta comanda` : ''}. ` +
      'Sem entrada no estoque, a comanda não vai fechar.';
  });

  protected readonly confirmandoCancelarItem = signal<number | null>(null);
  protected readonly cancelandoItem = signal(false);
  /** Item com + ou − em andamento (evita cliques duplicados enquanto o servidor responde). */
  protected readonly alterandoItem = signal<number | null>(null);

  // ---------- Fechamento ----------
  protected readonly painel = signal<'resumo' | 'fechar' | 'cancelar'>('resumo');
  protected readonly taxaServico = signal(localStorage.getItem(PREFERENCIA_TAXA) === '1');
  protected readonly desconto = signal<number | null>(null);
  protected readonly pessoas = signal(1);
  protected readonly pagamentos = signal<LinhaPagamento[]>([]);
  protected readonly fechando = signal(false);
  protected readonly erroFechar = signal<string | null>(null);
  /** O erro de fechamento foi por falta de estoque: mostra atalho para registrar entrada. */
  protected readonly erroDeEstoque = signal(false);

  private readonly subtotalCentavos = computed(() => emCentavos(this.comanda()?.subtotal));
  /** 10% do subtotal, arredondado como o backend (meio centavo para cima). */
  private readonly taxaCentavos = computed(() =>
    this.taxaServico() ? Math.floor((this.subtotalCentavos() + 5) / 10) : 0,
  );
  private readonly descontoCentavos = computed(() => emCentavos(this.desconto()));
  private readonly totalCentavos = computed(() =>
    Math.max(0, this.subtotalCentavos() + this.taxaCentavos() - this.descontoCentavos()),
  );
  private readonly pagoCentavos = computed(() => this.pagamentos().reduce((s, p) => s + emCentavos(p.valor), 0));
  private readonly dinheiroCentavos = computed(() =>
    this.pagamentos().filter((p) => p.forma === 'DINHEIRO').reduce((s, p) => s + emCentavos(p.valor), 0),
  );

  protected readonly subtotal = computed(() => emReais(this.subtotalCentavos()));
  protected readonly taxa = computed(() => emReais(this.taxaCentavos()));
  protected readonly total = computed(() => emReais(this.totalCentavos()));
  protected readonly restante = computed(() => emReais(Math.max(0, this.totalCentavos() - this.pagoCentavos())));
  protected readonly troco = computed(() => emReais(Math.max(0, this.pagoCentavos() - this.totalCentavos())));
  protected readonly porPessoa = computed(() =>
    this.pessoas() > 1 ? emReais(Math.ceil(this.totalCentavos() / this.pessoas())) : null,
  );

  protected readonly problemaFechamento = computed<string | null>(() => {
    if (this.descontoCentavos() < 0) return 'Desconto não pode ser negativo.';
    if (this.descontoCentavos() > this.subtotalCentavos() + this.taxaCentavos()) {
      return 'Desconto maior que o valor da comanda.';
    }
    if (this.pagamentos().some((p) => emCentavos(p.valor) <= 0)) return 'Preencha o valor de cada pagamento.';
    if (this.pagoCentavos() < this.totalCentavos()) return null; // mostrado como "Falta"
    const trocoCentavos = this.pagoCentavos() - this.totalCentavos();
    if (trocoCentavos > 0 && trocoCentavos > this.dinheiroCentavos()) {
      return 'Valor acima do total só é aceito em dinheiro (troco).';
    }
    return null;
  });

  protected readonly podeFechar = computed(
    () =>
      this.itensAtivos().length > 0 &&
      !this.problemaFechamento() &&
      this.pagoCentavos() >= this.totalCentavos() &&
      !this.fechando(),
  );

  // ---------- Cancelamento ----------
  protected readonly motivoCancelamento = signal('');
  protected readonly cancelando = signal(false);
  protected readonly erroCancelar = signal<string | null>(null);
  protected readonly avisoCancelamento = signal<string | null>(null);
  /** Cancelar uma comanda já fechada (devolvendo ao estoque) é só para ADMIN e GERENTE. */
  protected readonly podeEstornar = inject(AuthService).temPerfil('ADMIN', 'GERENTE');

  constructor() {
    effect(() => {
      const id = Number(this.id());
      untracked(() => this.carregar(id));
    });
    this.formItem.controls.quantidade.valueChanges.subscribe((q) => this.quantidadeDigitada.set(Number(q) || 0));
  }

  private carregar(id: number): void {
    this.carregando.set(true);
    this.service.buscar(id).subscribe({
      next: (c) => {
        this.comanda.set(c);
        this.carregando.set(false);
        if (c.status === 'ABERTA') this.seletor()?.focar();
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Comanda não encontrada.'));
        this.carregando.set(false);
      },
    });
  }

  // ---------- Identificação ----------

  protected editarIdentificacao(): void {
    const c = this.comanda();
    if (!c) return;
    this.erroIdentificacao.set(null);
    this.formIdentificacao.reset({
      numero: c.numero,
      mesa: c.mesa ?? '',
      cliente: c.cliente ?? '',
      observacao: c.observacao ?? '',
    });
    this.editando.set(true);
  }

  protected salvarIdentificacao(): void {
    const c = this.comanda();
    if (!c) return;
    if (this.formIdentificacao.invalid) {
      this.formIdentificacao.markAllAsTouched();
      return;
    }
    const v = this.formIdentificacao.getRawValue();
    this.salvandoIdentificacao.set(true);
    this.erroIdentificacao.set(null);
    this.service
      .atualizar(c.id, {
        numero: Number(v.numero),
        mesa: v.mesa.trim() || null,
        cliente: v.cliente.trim() || null,
        observacao: v.observacao.trim() || null,
      })
      .subscribe({
        next: (atualizada) => {
          this.comanda.set(atualizada);
          this.salvandoIdentificacao.set(false);
          this.editando.set(false);
        },
        error: (e) => {
          this.salvandoIdentificacao.set(false);
          this.erroIdentificacao.set(mensagemDeErro(e, 'Não foi possível salvar.'));
        },
      });
  }

  // ---------- Itens ----------

  protected escolherProduto(p: Produto | null): void {
    this.produto.set(p);
    this.erroItem.set(null);
    if (p) {
      // Produto escolhido: vai direto para a quantidade (Enter lança).
      setTimeout(() => {
        const campo = this.campoQuantidade()?.nativeElement;
        campo?.focus();
        campo?.select();
      });
    }
  }

  protected lancar(): void {
    const c = this.comanda();
    const p = this.produto();
    if (!c || !p) {
      this.erroItem.set('Escolha o produto.');
      return;
    }
    if (this.formItem.invalid) {
      this.formItem.markAllAsTouched();
      return;
    }
    const v = this.formItem.getRawValue();
    this.lancando.set(true);
    this.erroItem.set(null);
    this.service.lancarItem(c.id, p.id, Number(v.quantidade), v.observacao.trim() || null).subscribe({
      next: (atualizada) => {
        this.comanda.set(atualizada);
        this.lancando.set(false);
        // Pronto para o próximo item.
        this.produto.set(null);
        this.formItem.reset({ quantidade: 1, observacao: '' });
        this.seletor()?.focar();
      },
      error: (e) => {
        this.lancando.set(false);
        this.erroItem.set(mensagemDeErro(e, 'Não foi possível lançar o item.'));
      },
    });
  }

  protected alterarQuantidade(delta: number): void {
    const atual = Number(this.formItem.controls.quantidade.value) || 0;
    this.formItem.controls.quantidade.setValue(Math.min(9999, Math.max(1, atual + delta)));
  }

  /** Botões + e − da linha. No − com quantidade 1, pede confirmação para cancelar o item. */
  protected alterarQuantidadeItem(item: ComandaItem, delta: number): void {
    const c = this.comanda();
    if (!c || this.alterandoItem() !== null) return;
    if (item.quantidade + delta <= 0) {
      this.confirmandoCancelarItem.set(item.id);
      return;
    }
    this.alterandoItem.set(item.id);
    this.erroItem.set(null);
    this.service.alterarQuantidade(c.id, item.id, delta).subscribe({
      next: (atualizada) => {
        this.comanda.set(atualizada);
        this.alterandoItem.set(null);
      },
      error: (e) => {
        this.alterandoItem.set(null);
        this.erroItem.set(mensagemDeErro(e, 'Não foi possível alterar a quantidade.'));
        if (e instanceof HttpErrorResponse && e.status === 409) this.carregar(c.id);
      },
    });
  }

  /** Última mudança de quantidade, para mostrar na linha (ex.: "2 → 3 · Ana 15:42"). */
  protected ultimaAlteracao(item: ComandaItem) {
    return item.alteracoes.length ? item.alteracoes[item.alteracoes.length - 1] : null;
  }

  protected cancelarItem(item: ComandaItem): void {
    const c = this.comanda();
    if (!c) return;
    this.cancelandoItem.set(true);
    this.service.cancelarItem(c.id, item.id).subscribe({
      next: (atualizada) => {
        this.comanda.set(atualizada);
        this.cancelandoItem.set(false);
        this.confirmandoCancelarItem.set(null);
      },
      error: (e) => {
        this.cancelandoItem.set(false);
        this.confirmandoCancelarItem.set(null);
        this.erroItem.set(mensagemDeErro(e, 'Não foi possível cancelar o item.'));
      },
    });
  }

  // ---------- Fechamento ----------

  protected abrirFechamento(): void {
    this.erroFechar.set(null);
    this.erroDeEstoque.set(false);
    this.desconto.set(null);
    this.pessoas.set(1);
    this.pagamentos.set([]);
    this.painel.set('fechar');
  }

  protected alternarTaxa(evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.taxaServico.set(marcado);
    localStorage.setItem(PREFERENCIA_TAXA, marcado ? '1' : '0');
  }

  protected numero(evento: Event): number | null {
    const v = (evento.target as HTMLInputElement).value;
    return v === '' ? null : Number(v);
  }

  protected definirPessoas(evento: Event): void {
    const n = Math.trunc(this.numero(evento) ?? 1);
    this.pessoas.set(Math.min(99, Math.max(1, n || 1)));
  }

  /** Botão de forma de pagamento: adiciona uma linha já com o valor que falta. */
  protected adicionarPagamento(forma: FormaPagamento): void {
    const falta = this.restante();
    this.pagamentos.update((ps) => [...ps, { forma, valor: falta > 0 ? falta : null }]);
  }

  protected alterarPagamento(indice: number, mudanca: Partial<LinhaPagamento>): void {
    this.pagamentos.update((ps) => ps.map((p, i) => (i === indice ? { ...p, ...mudanca } : p)));
  }

  protected removerPagamento(indice: number): void {
    this.pagamentos.update((ps) => ps.filter((_, i) => i !== indice));
  }

  protected fechar(): void {
    const c = this.comanda();
    if (!c || !this.podeFechar()) return;
    this.fechando.set(true);
    this.erroFechar.set(null);
    this.erroDeEstoque.set(false);
    this.service
      .fechar(c.id, {
        taxaServico: this.taxaServico(),
        desconto: this.descontoCentavos() > 0 ? emReais(this.descontoCentavos()) : null,
        pessoas: this.pessoas() > 1 ? this.pessoas() : null,
        pagamentos: this.pagamentos().map((p) => ({ forma: p.forma, valor: emReais(emCentavos(p.valor)) })),
      })
      .subscribe({
        next: (fechada) => {
          const reais = (v: number | null) =>
            (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
          const troco = fechada.troco && fechada.troco > 0 ? ` · troco ${reais(fechada.troco)}` : '';
          this.router.navigate([PAINEL], {
            state: { mensagem: `Comanda ${fechada.numero} fechada: ${reais(fechada.total)}${troco}.` },
          });
        },
        error: (e) => {
          this.fechando.set(false);
          const msg = mensagemDeErro(e, 'Não foi possível fechar a comanda.');
          this.erroFechar.set(msg);
          this.erroDeEstoque.set(e instanceof HttpErrorResponse && e.status === 422 && msg.includes('Estoque insuficiente'));
          // Pode ter sido alterada por outra pessoa (409): recarrega para mostrar o estado atual.
          if (e instanceof HttpErrorResponse && e.status === 409) this.carregar(c.id);
        },
      });
  }

  // ---------- Cancelamento ----------

  /**
   * Aberta: descarta e volta ao painel. Fechada (ADMIN/GERENTE): desfaz a venda, devolve os itens
   * ao estoque e fica na tela mostrando o resultado.
   */
  protected cancelar(): void {
    const c = this.comanda();
    const motivo = this.motivoCancelamento().trim();
    if (!c) return;
    if (!motivo) {
      this.erroCancelar.set('Informe o motivo do cancelamento.');
      return;
    }
    this.cancelando.set(true);
    this.erroCancelar.set(null);
    this.service.cancelar(c.id, motivo).subscribe({
      next: (cancelada) => {
        if (cancelada.estornada) {
          this.comanda.set(cancelada);
          this.cancelando.set(false);
          this.painel.set('resumo');
          this.avisoCancelamento.set(`Venda da comanda ${cancelada.numero} cancelada. Os itens voltaram ao estoque.`);
        } else {
          this.router.navigate([PAINEL], { state: { mensagem: `Comanda ${cancelada.numero} cancelada.` } });
        }
      },
      error: (e) => {
        this.cancelando.set(false);
        this.erroCancelar.set(mensagemDeErro(e, 'Não foi possível cancelar a comanda.'));
      },
    });
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLTextAreaElement).value;
  }
}

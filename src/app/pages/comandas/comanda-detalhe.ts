import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Observable, filter } from 'rxjs';

import {
  Comanda,
  ComandaItem,
  FechamentoComanda,
  ComandasService,
  GarcomRef,
  ROTULO_FORMA,
  ROTULO_STATUS,
  rotuloComanda,
} from '../../core/comandas/comandas.service';
import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';
import { Produto } from '../../core/produtos/produtos.service';
import { SeletorProduto } from '../../shared/seletor-produto';
import { irParaTopo, telaPequena } from '../../shared/tela';
import { FechamentoComanda as PainelPagamento, mensagemComandaFechada } from './fechamento-comanda';

const PAINEL = '/comandas';

/** Atendimento de uma comanda (/comandas/:id): lançar itens, fechar ou cancelar. */
@Component({
  selector: 'app-comanda-detalhe',
  imports: [ReactiveFormsModule, RouterLink, CurrencyPipe, DatePipe, SeletorProduto, PainelPagamento],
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

  protected readonly rotuloForma = ROTULO_FORMA;
  protected readonly rotuloStatus = ROTULO_STATUS;
  protected readonly rotulo = rotuloComanda;
  protected readonly telaPequena = telaPequena;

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
    garcomId: this.fb.control<number | null>(null, [Validators.required]),
  });
  /** Ativos, mais o da comanda (que pode ter sido inativado durante o atendimento). */
  protected readonly garcons = signal<GarcomRef[]>([]);

  /** Botão "Atendi a mesa" em andamento. */
  protected readonly registrando = signal(false);
  /** Pedido de fechamento sendo enviado ou desfeito. */
  protected readonly solicitando = signal(false);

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
  /** Fechando ou cancelando uma comanda aberta: no celular, só essa parte aparece. */
  protected readonly encerrando = computed(() => this.comanda()?.status === 'ABERTA' && this.painel() !== 'resumo');

  // ---------- Cancelamento ----------
  protected readonly motivoCancelamento = signal('');
  protected readonly cancelando = signal(false);
  protected readonly erroCancelar = signal<string | null>(null);
  protected readonly avisoCancelamento = signal<string | null>(null);
  private readonly auth = inject(AuthService);
  /** Lançar itens, editar e fechar. */
  protected readonly podeAlterar = computed(() => this.auth.pode('COMANDAS_ALTERAR'));
  /** Receber a conta e trocar o garçom. */
  protected readonly podeFechar = computed(() => this.auth.pode('COMANDAS_FECHAR'));
  protected readonly podeCancelar = computed(() => this.auth.pode('COMANDAS_FECHAR', 'COMANDAS_EXCLUIR'));
  /** Cancelar uma comanda já fechada, devolvendo ao estoque. */
  protected readonly podeEstornar = computed(() => this.auth.pode('COMANDAS_EXCLUIR'));

  constructor() {
    effect(() => {
      const id = Number(this.id());
      untracked(() => {
        // De uma comanda para outra (pelo aviso de fechamento) a tela é a mesma: nada da anterior pode ficar
        this.comanda.set(null);
        this.erro.set(null);
        this.painel.set('resumo');
        this.editando.set(false);
        this.produto.set(null);
        this.erroItem.set(null);
        this.confirmandoCancelarItem.set(null);
        this.motivoCancelamento.set('');
        this.erroCancelar.set(null);
        this.avisoCancelamento.set(null);
        this.formItem.reset();
        this.carregar(id);
      });
    });
    // Fechada pelo pop-up dos pedidos com esta tela aberta
    this.service.encerrada$
      .pipe(
        filter((id) => id === Number(this.id())),
        takeUntilDestroyed(),
      )
      .subscribe((id) => this.carregar(id));
    this.formItem.controls.quantidade.valueChanges.subscribe((q) => this.quantidadeDigitada.set(Number(q) || 0));
  }

  protected carregar(id: number): void {
    this.carregando.set(true);
    this.service.buscar(id).subscribe({
      next: (c) => {
        if (c.id !== Number(this.id())) return; // já foi para outra comanda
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
      garcomId: c.garcom?.id ?? null,
    });
    // Quem não troca o garçom não vê o campo: ele não pode travar o formulário (comandas antigas não têm garçom)
    if (this.podeFechar()) this.formIdentificacao.controls.garcomId.enable();
    else this.formIdentificacao.controls.garcomId.disable();
    this.editando.set(true);
    if (!this.podeFechar()) return;
    const atual = c.garcom;
    this.garcons.set(atual ? [atual] : []);
    this.service.garcons().subscribe({
      next: (lista) => this.garcons.set(!atual || lista.some((g) => g.id === atual.id) ? lista : [atual, ...lista]),
      error: (e) => this.erroIdentificacao.set(mensagemDeErro(e, 'Não foi possível carregar os garçons.')),
    });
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
        garcomId: v.garcomId,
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

  /** Visita sem pedido novo: zera o tempo sem atendimento no painel. */
  protected registrarAtendimento(): void {
    const c = this.comanda();
    if (!c) return;
    this.registrando.set(true);
    this.erroItem.set(null);
    this.service.registrarAtendimento(c.id).subscribe({
      next: (atualizada) => {
        this.comanda.set(atualizada);
        this.registrando.set(false);
      },
      error: (e) => {
        this.registrando.set(false);
        this.erroItem.set(mensagemDeErro(e, 'Não foi possível registrar o atendimento.'));
      },
    });
  }

  // ---------- Solicitação de fechamento ----------

  /** Quem não fecha a conta pede a quem pode. */
  protected solicitarFechamento(): void {
    this.enviarSolicitacao((id) => this.service.solicitarFechamento(id), 'Não foi possível solicitar o fechamento.');
  }

  protected desfazerSolicitacao(): void {
    this.enviarSolicitacao((id) => this.service.desfazerSolicitacao(id), 'Não foi possível desfazer a solicitação.');
  }

  private enviarSolicitacao(acao: (id: number) => Observable<Comanda>, falha: string): void {
    const c = this.comanda();
    if (!c) return;
    this.solicitando.set(true);
    this.erroItem.set(null);
    acao(c.id).subscribe({
      next: (atualizada) => {
        this.comanda.set(atualizada);
        this.solicitando.set(false);
      },
      error: (e) => {
        this.solicitando.set(false);
        this.erroItem.set(mensagemDeErro(e, falha));
      },
    });
  }

  // ---------- Itens ----------

  protected escolherProduto(p: Produto | null): void {
    this.produto.set(p);
    this.erroItem.set(null);
    if (p && !telaPequena()) {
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
    this.painel.set('fechar');
    irParaTopo();
  }

  protected abrirCancelamento(): void {
    this.erroCancelar.set(null);
    this.painel.set('cancelar');
    irParaTopo();
  }

  /** Usado pelo painel de pagamento. */
  protected readonly enviarFechamento = (dados: FechamentoComanda) => this.service.fechar(this.comanda()!.id, dados);

  protected aoFechar(fechada: Comanda): void {
    this.router.navigate([PAINEL], { state: { mensagem: mensagemComandaFechada(fechada) } });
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

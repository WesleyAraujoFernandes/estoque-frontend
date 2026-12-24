import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Observable } from 'rxjs';

import {
  Comanda,
  FechamentoComanda as DadosFechamento,
  FORMAS_PAGAMENTO,
  FormaPagamento,
  ROTULO_FORMA,
} from '../../core/comandas/comandas.service';
import { mensagemDeErro } from '../../core/http-erro';
import { Pode } from '../../core/auth/pode.directive';

const PREFERENCIA_TAXA = 'stockonyou.comandas.taxaServico';

/** Valores em centavos (inteiros) para não errar arredondamento com ponto flutuante. */
const emCentavos = (v: number | null | undefined): number => Math.round((Number(v) || 0) * 100);
const emReais = (c: number): number => c / 100;

interface LinhaPagamento {
  forma: FormaPagamento;
  /** Vazio enquanto não preenchido. */
  valor: number | null;
}

/**
 * Painel de pagamento: taxa de serviço, desconto, divisão e formas de pagamento.
 * Usado para fechar comanda (tela da comanda e pop-up do início) e na venda de balcão
 * (sem taxa e sem divisão). Quem usa passa em [enviar] a chamada ao servidor.
 * Cada vez que aparece começa do zero.
 */
@Component({
  selector: 'app-fechamento-comanda',
  imports: [CurrencyPipe, RouterLink, Pode],
  template: `
    <div class="flex items-center justify-between">
      <h2 class="text-base font-semibold text-slate-900">{{ titulo() }}</h2>
      @if (mostrarVoltar()) {
        <button type="button" (click)="voltar.emit()" class="text-sm text-slate-500 hover:text-slate-800 max-lg:-my-2 max-lg:-mr-2 max-lg:h-11 max-lg:px-3 max-lg:font-medium">Voltar</button>
      }
    </div>

    <dl class="mt-4 space-y-2 text-sm">
      <div class="flex justify-between"><dt class="text-slate-500">Subtotal</dt><dd>{{ subtotal() | currency: 'BRL' }}</dd></div>
      @if (permitirTaxa()) {
      <div class="flex items-center justify-between">
        <dt>
          <label class="inline-flex cursor-pointer items-center gap-2 text-slate-700">
            <input type="checkbox" [checked]="taxaServico()" (change)="alternarTaxa($event)" class="h-4 w-4 accent-emerald-600 max-lg:h-6 max-lg:w-6" />
            Taxa de serviço (10%)
          </label>
        </dt>
        <dd [class.text-slate-400]="!taxaServico()">{{ taxa() | currency: 'BRL' }}</dd>
      </div>
      }
      <div class="flex items-center justify-between gap-3">
        <dt><label [for]="'desconto-' + idCampos()" class="text-slate-700">Desconto (R$)</label></dt>
        <dd>
          <input [id]="'desconto-' + idCampos()" type="number" inputmode="decimal" min="0" step="0.01" [value]="desconto() ?? ''"
            (input)="desconto.set(numero($event))"
            class="w-28 rounded-md border border-slate-300 px-2 py-1 text-right text-base outline-none max-lg:h-11 lg:text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200" />
        </dd>
      </div>
      <div class="flex justify-between border-t border-slate-100 pt-2 text-lg font-bold"><dt>Total</dt><dd>{{ total() | currency: 'BRL' }}</dd></div>
      @if (permitirDividir()) {
      <div class="flex items-center justify-between gap-3 text-slate-600">
        <dt><label [for]="'pessoas-' + idCampos()">Dividir por</label></dt>
        <dd class="flex items-center gap-2">
          <input [id]="'pessoas-' + idCampos()" type="number" inputmode="numeric" min="1" max="99" [value]="pessoas()"
            (input)="definirPessoas($event)"
            class="w-16 rounded-md border border-slate-300 px-2 py-1 text-right text-base outline-none max-lg:h-11 lg:text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200" />
          <span class="text-xs">pessoa(s)</span>
        </dd>
      </div>
      @if (porPessoa(); as pp) {
        <p class="rounded-md bg-slate-50 px-3 py-2 text-center text-sm">
          <strong>{{ pp | currency: 'BRL' }}</strong> por pessoa
        </p>
      }
      }
    </dl>

    <!-- Pagamentos -->
    <h3 class="mt-5 text-xs font-semibold uppercase tracking-wide text-slate-500">Pagamento</h3>
    <div class="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-1.5">
      @for (f of formas; track f) {
        <button type="button" (click)="adicionarPagamento(f)" class="rounded-md border border-slate-300 px-1 py-1.5 text-xs font-medium max-lg:h-11 max-lg:text-sm text-slate-700 hover:border-emerald-500 hover:bg-emerald-50">
          + {{ rotuloForma[f] }}
        </button>
      }
    </div>
    <ul class="mt-3 space-y-2">
      @for (p of pagamentos(); track $index; let i = $index) {
        <li class="flex items-center gap-2">
          <select (change)="alterarPagamento(i, { forma: $any(texto($event)) })" aria-label="Forma de pagamento"
            class="rounded-md border border-slate-300 px-2 py-1.5 text-base outline-none focus:border-emerald-500 max-lg:h-11 lg:text-sm">
            @for (f of formas; track f) { <option [value]="f" [selected]="f === p.forma">{{ rotuloForma[f] }}</option> }
          </select>
          <input type="number" inputmode="decimal" min="0.01" step="0.01" [value]="p.valor ?? ''"
            (input)="alterarPagamento(i, { valor: numero($event) })" aria-label="Valor"
            class="w-full min-w-0 rounded-md border border-slate-300 px-2 py-1.5 text-right text-base outline-none max-lg:h-11 lg:text-sm focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200" />
          <button type="button" (click)="removerPagamento(i)" class="px-1 text-slate-400 hover:text-red-700 max-lg:h-11 max-lg:px-3" aria-label="Remover pagamento">✕</button>
        </li>
      }
    </ul>
    @if (restante() > 0) {
      <p class="mt-3 flex justify-between text-sm font-medium text-amber-700"><span>Falta</span><span>{{ restante() | currency: 'BRL' }}</span></p>
    }
    @if (troco() > 0) {
      <p class="mt-3 flex justify-between text-base font-semibold text-emerald-700"><span>Troco</span><span>{{ troco() | currency: 'BRL' }}</span></p>
    }
    @if (problema(); as m) {
      <p class="mt-3 text-xs text-red-600">{{ m }}</p>
    }
    @if (erro(); as m) {
      <div class="mt-3 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700" role="alert">
        {{ m }}
        @if (erroDeEstoque()) {
          <a *pode="'MOVIMENTACOES_INCLUIR'" routerLink="/estoque/movimentacoes/nova" class="mt-1 block font-medium text-red-800 underline">Registrar entrada no estoque</a>
        }
      </div>
    }
    <button
      type="button"
      (click)="fechar()"
      [disabled]="!podeFechar()"
      class="mt-4 w-full rounded-md bg-emerald-600 px-4 py-2.5 max-lg:h-12 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-50"
    >
      {{ fechando() ? 'Enviando...' : rotuloBotao() + ' · ' + (total() | currency: 'BRL') }}
    </button>
    <p class="mt-2 text-center text-xs text-slate-400">Ao fechar, os itens saem do estoque.</p>
  `,
})
export class FechamentoComanda {
  /** Valor dos itens (antes de taxa e desconto). */
  readonly subtotalItens = input.required<number>({ alias: 'subtotal' });
  /** Há itens para cobrar. */
  readonly temItens = input(true);
  /** Envia ao servidor (fechar comanda, venda de balcão...) e devolve a venda gravada. */
  readonly enviar = input.required<(dados: DadosFechamento) => Observable<Comanda>>();
  readonly titulo = input('Fechar conta');
  readonly rotuloBotao = input('Confirmar fechamento');
  readonly permitirTaxa = input(true);
  readonly permitirDividir = input(true);
  readonly mostrarVoltar = input(true);
  /** Sufixo dos ids dos campos (para não repetir ids na mesma página). */
  readonly idCampos = input<string | number>('fechamento');
  /** Fechou com sucesso: a comanda já fechada (com total e troco). */
  readonly fechada = output<Comanda>();
  readonly voltar = output<void>();
  /** Outra pessoa alterou a comanda (409): quem usa deve recarregá-la. */
  readonly desatualizada = output<void>();

  protected readonly formas = FORMAS_PAGAMENTO;
  protected readonly rotuloForma = ROTULO_FORMA;

  protected readonly taxaServico = signal(localStorage.getItem(PREFERENCIA_TAXA) === '1');
  protected readonly desconto = signal<number | null>(null);
  protected readonly pessoas = signal(1);
  protected readonly pagamentos = signal<LinhaPagamento[]>([]);
  protected readonly fechando = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** O erro foi por falta de estoque: mostra atalho para registrar entrada. */
  protected readonly erroDeEstoque = signal(false);

  private readonly subtotalCentavos = computed(() => emCentavos(this.subtotalItens()));
  /** A taxa só vale onde é permitida (venda de balcão não tem). */
  private readonly cobrarTaxa = computed(() => this.permitirTaxa() && this.taxaServico());
  /** 10% do subtotal, arredondado como o backend (meio centavo para cima). */
  private readonly taxaCentavos = computed(() =>
    this.cobrarTaxa() ? Math.floor((this.subtotalCentavos() + 5) / 10) : 0,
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

  protected readonly problema = computed<string | null>(() => {
    if (!this.temItens()) return 'Não há itens para cobrar.';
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
    () => !this.problema() && this.pagoCentavos() >= this.totalCentavos() && !this.fechando(),
  );

  protected alternarTaxa(evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.taxaServico.set(marcado);
    localStorage.setItem(PREFERENCIA_TAXA, marcado ? '1' : '0');
  }

  protected numero(evento: Event): number | null {
    const v = (evento.target as HTMLInputElement).value;
    return v === '' ? null : Number(v);
  }

  protected texto(evento: Event): string {
    return (evento.target as HTMLSelectElement).value;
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
    if (!this.podeFechar()) return;
    this.fechando.set(true);
    this.erro.set(null);
    this.erroDeEstoque.set(false);
    this.enviar()({
        taxaServico: this.cobrarTaxa(),
        desconto: this.descontoCentavos() > 0 ? emReais(this.descontoCentavos()) : null,
        pessoas: this.pessoas() > 1 ? this.pessoas() : null,
        pagamentos: this.pagamentos().map((p) => ({ forma: p.forma, valor: emReais(emCentavos(p.valor)) })),
      }).subscribe({
        next: (fechada) => {
          this.fechando.set(false);
          this.fechada.emit(fechada);
        },
        error: (e) => {
          this.fechando.set(false);
          const msg = mensagemDeErro(e, 'Não foi possível concluir o pagamento.');
          this.erro.set(msg);
          this.erroDeEstoque.set(e instanceof HttpErrorResponse && e.status === 422 && msg.includes('Estoque insuficiente'));
          if (e instanceof HttpErrorResponse && e.status === 409) this.desatualizada.emit();
        },
      });
  }
}

/** Mensagem curta de sucesso: "Comanda 12 fechada: R$ 45,00 · troco R$ 5,00." */
export function mensagemComandaFechada(c: Comanda): string {
  const reais = (v: number | null) => (v ?? 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
  const troco = c.troco && c.troco > 0 ? ` · troco ${reais(c.troco)}` : '';
  const qual = c.tipo === 'BALCAO' ? `Venda de balcão nº ${c.numero} concluída` : `Comanda ${c.numero} fechada`;
  return `${qual}: ${reais(c.total)}${troco}.`;
}

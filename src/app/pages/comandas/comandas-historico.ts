import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { ComandaResumo, ComandasService, FiltroEncerradas, ROTULO_STATUS, TipoComanda } from '../../core/comandas/comandas.service';
import { mensagemDeErro } from '../../core/http-erro';
import { Pagina } from '../../core/models/comum.models';
import { Cartoes } from '../../shared/cartoes';

/** Data de hoje (AAAA-MM-DD) no fuso do navegador. */
function hoje(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Histórico de comandas fechadas e canceladas (aba do painel). Começa mostrando as de hoje. */
@Component({
  selector: 'app-comandas-historico',
  imports: [Cartoes, RouterLink, DatePipe, CurrencyPipe],
  template: `
    <div class="filtros mt-6 flex flex-wrap items-center gap-3">
      <input
        type="number"
        inputmode="numeric"
        min="1"
        placeholder="Nº"
        [value]="numero() ?? ''"
        (change)="escolherNumero($event)"
        class="filtro-inteiro w-24 rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
        aria-label="Número da comanda"
      />
      <div class="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-sm shadow-sm" role="group" aria-label="Filtrar por tipo">
        @for (op of opcoesTipo; track op.r) {
          <button
            type="button"
            (click)="escolherTipo(op.v)"
            class="rounded px-3 py-1.5 font-medium"
            [class]="tipo() === op.v ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'"
          >
            {{ op.r }}
          </button>
        }
      </div>
      <div class="inline-flex rounded-md border border-slate-300 bg-white p-0.5 text-sm shadow-sm" role="group" aria-label="Filtrar por status">
        @for (op of opcoesStatus; track op.r) {
          <button
            type="button"
            (click)="escolherStatus(op.v)"
            class="rounded px-3 py-1.5 font-medium"
            [class]="status() === op.v ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'"
          >
            {{ op.r }}
          </button>
        }
      </div>
      <div class="filtro-inteiro flex items-center gap-2 text-sm text-slate-600">
        <input type="date" [value]="dataInicio()" (change)="escolherData('inicio', $event)" aria-label="De"
          class="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
          [class.border-red-400]="periodoInvalido()" />
        <span>até</span>
        <input type="date" [value]="dataFim()" (change)="escolherData('fim', $event)" aria-label="Até"
          class="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm shadow-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
          [class.border-red-400]="periodoInvalido()" />
      </div>
    </div>
    @if (periodoInvalido()) {
      <p class="mt-2 text-xs text-red-600">A data final não pode ser anterior à inicial.</p>
    }
    @if (erro(); as m) {
      <div class="mt-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{{ m }}</div>
    }

    <div class="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
      <div class="overflow-x-auto" [class.opacity-60]="carregando() && comandas().length > 0">
        <table appCartoes class="min-w-full divide-y divide-slate-200 text-sm">
          <thead class="bg-slate-50 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
            <tr>
              <th class="px-4 py-3">Comanda</th>
              <th class="px-4 py-3">Encerrada em</th>
              <th class="px-4 py-3">Status</th>
              <th class="px-4 py-3 text-right">Total</th>
              <th class="px-4 py-3"><span class="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody class="divide-y divide-slate-100">
            @if (carregando() && !pagina()) {
              @for (i of [1, 2, 3]; track i) {
                <tr><td colspan="5" class="px-4 py-4"><div class="h-5 animate-pulse rounded bg-slate-100"></div></td></tr>
              }
            } @else {
              @for (c of comandas(); track c.id) {
                <tr class="hover:bg-slate-50">
                  <td class="px-4 py-3">
                    <p class="font-semibold text-slate-900">
                      {{ c.numero }}
                      @if (c.tipo === 'BALCAO') {
                        <span class="ml-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-medium text-sky-800">Balcão</span>
                      }
                    </p>
                    <p class="text-xs text-slate-500">
                      @if (c.mesa) { Mesa {{ c.mesa }} }
                      @if (c.mesa && c.cliente) { · }
                      {{ c.cliente }}
                    </p>
                  </td>
                  <td class="px-4 py-3 whitespace-nowrap text-slate-600">{{ c.encerradaEm | date: 'dd/MM/yyyy HH:mm' }}</td>
                  <td class="px-4 py-3">
                    <span class="inline-flex rounded-full px-2 py-0.5 text-xs font-medium"
                      [class]="c.status === 'FECHADA' ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-600'">
                      {{ rotuloStatus[c.status] }}{{ c.estornada ? ' · estornada' : '' }}
                    </span>
                  </td>
                  <td class="px-4 py-3 text-right whitespace-nowrap font-medium text-slate-900">
                    @if (c.status === 'FECHADA') { {{ c.total | currency: 'BRL' }} } @else { <span class="text-slate-400 line-through">{{ (c.total ?? c.subtotal) | currency: 'BRL' }}</span> }
                  </td>
                  <td class="px-4 py-3 text-right">
                    <a [routerLink]="['/comandas', c.id]" class="font-medium text-emerald-700 hover:text-emerald-900">Ver</a>
                  </td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="px-4 py-10 text-center text-slate-500">Nenhuma comanda encerrada nesse período.</td></tr>
              }
            }
          </tbody>
        </table>
      </div>
      @if (pagina(); as pg) {
        @if (pg.totalElements > 0) {
          <div class="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 text-xs text-slate-500">
            <span>{{ pg.totalElements }} {{ pg.totalElements === 1 ? 'comanda' : 'comandas' }}
              @if (totalFechadasPagina() > 0) { · fechadas nesta página: <strong class="text-slate-700">{{ totalFechadasPagina() | currency: 'BRL' }}</strong> }
            </span>
            @if (pg.totalPages > 1) {
              <div class="flex items-center gap-2">
                <button type="button" (click)="numeroPagina.set(pg.page - 1)" [disabled]="pg.page === 0 || carregando()"
                  class="rounded-md border border-slate-300 px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Anterior</button>
                <span>Página {{ pg.page + 1 }} de {{ pg.totalPages }}</span>
                <button type="button" (click)="numeroPagina.set(pg.page + 1)" [disabled]="pg.page + 1 >= pg.totalPages || carregando()"
                  class="rounded-md border border-slate-300 px-3 py-1 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Próxima</button>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class ComandasHistorico {
  private readonly service = inject(ComandasService);

  protected readonly rotuloStatus = ROTULO_STATUS;
  protected readonly opcoesStatus: { v: 'FECHADA' | 'CANCELADA' | null; r: string }[] = [
    { v: null, r: 'Todas' },
    { v: 'FECHADA', r: 'Fechadas' },
    { v: 'CANCELADA', r: 'Canceladas' },
  ];

  protected readonly pagina = signal<Pagina<ComandaResumo> | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);

  protected readonly numero = signal<number | null>(null);
  protected readonly status = signal<'FECHADA' | 'CANCELADA' | null>(null);
  protected readonly tipo = signal<TipoComanda | null>(null);
  protected readonly opcoesTipo: { v: TipoComanda | null; r: string }[] = [
    { v: null, r: 'Todas' },
    { v: 'MESA', r: 'Mesa' },
    { v: 'BALCAO', r: 'Balcão' },
  ];
  protected readonly dataInicio = signal(hoje());
  protected readonly dataFim = signal(hoje());
  protected readonly numeroPagina = signal(0);

  protected readonly comandas = computed(() => this.pagina()?.content ?? []);
  protected readonly periodoInvalido = computed(
    () => !!this.dataInicio() && !!this.dataFim() && this.dataFim() < this.dataInicio(),
  );
  protected readonly totalFechadasPagina = computed(() =>
    this.comandas().reduce((s, c) => s + (c.status === 'FECHADA' ? (c.total ?? 0) : 0), 0),
  );

  private requisicao?: Subscription;

  constructor() {
    effect(() => {
      if (this.periodoInvalido()) return;
      const filtro: FiltroEncerradas = {
        status: this.status(),
        tipo: this.tipo(),
        numero: this.numero(),
        dataInicio: this.dataInicio() || null,
        dataFim: this.dataFim() || null,
        page: this.numeroPagina(),
      };
      untracked(() => this.carregar(filtro));
    });
    inject(DestroyRef).onDestroy(() => this.requisicao?.unsubscribe());
  }

  private carregar(filtro: FiltroEncerradas): void {
    this.requisicao?.unsubscribe();
    this.carregando.set(true);
    this.erro.set(null);
    this.requisicao = this.service.encerradas(filtro).subscribe({
      next: (p) => {
        this.pagina.set(p);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar o histórico.'));
        this.carregando.set(false);
      },
    });
  }

  protected escolherTipo(tipo: TipoComanda | null): void {
    this.aplicar(() => this.tipo.set(tipo));
  }

  protected escolherStatus(status: 'FECHADA' | 'CANCELADA' | null): void {
    this.aplicar(() => this.status.set(status));
  }

  protected escolherNumero(evento: Event): void {
    const v = Number((evento.target as HTMLInputElement).value);
    this.aplicar(() => this.numero.set(v > 0 ? v : null));
  }

  protected escolherData(campo: 'inicio' | 'fim', evento: Event): void {
    const v = (evento.target as HTMLInputElement).value;
    this.aplicar(() => (campo === 'inicio' ? this.dataInicio : this.dataFim).set(v));
  }

  /** Muda um filtro e volta para a primeira página. */
  protected aplicar(mudanca: () => void): void {
    mudanca();
    this.numeroPagina.set(0);
  }
}

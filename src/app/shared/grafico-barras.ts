import { Component, computed, input, signal } from '@angular/core';
import { telaPequena } from './tela';

export interface PontoGrafico {
  /** Texto completo, no destaque e para leitores de tela (ex.: "ter, 15/12/2026"). */
  rotulo: string;
  /** Texto do eixo x (ex.: "15/12"). */
  rotuloCurto: string;
  valor: number;
  /** Informação extra no destaque (ex.: "4 comandas"). */
  detalhe?: string;
}

/**
 * Gráfico de barras simples (uma série, uma cor), em HTML/CSS. Passar o mouse ou o foco
 * do teclado numa barra mostra o valor dela na linha de cima; sem valores, fica só o eixo
 * com um aviso dentro.
 */
@Component({
  selector: 'app-grafico-barras',
  template: `
    <p class="min-h-5 text-right text-sm text-slate-600" aria-live="polite">
      @if (ativo(); as p) {
        <span class="font-medium text-slate-900">{{ p.rotulo }}</span>
        @if (p.detalhe) { · {{ p.detalhe }} }
        · <span class="font-medium text-slate-900">{{ formatar(p.valor) }}</span>
      } @else if (maior() > 0) {
        <span class="text-slate-400">{{ telaPequena() ? 'Toque nas barras' : 'Passe o mouse nas barras' }}</span>
      }
    </p>
    <div class="mt-2 flex gap-2">
      <!-- eixo y: só o topo e o zero -->
      <div class="flex flex-col justify-between text-right text-[11px] tabular-nums text-slate-400" [style.height.px]="altura()" aria-hidden="true">
        <span class="-mt-1.5">{{ maior() > 0 ? formatar(maior(), true) : '' }}</span>
        <span class="-mb-1.5">{{ formatar(0, true) }}</span>
      </div>
      <div class="min-w-0 flex-1">
        <div
          class="relative border-b border-t border-dashed border-b-slate-300 border-t-slate-200"
          [style.height.px]="altura()"
          role="list"
          [attr.aria-label]="descricao()"
        >
          <div class="absolute inset-0 flex items-end gap-[2px]">
            @for (p of pontos(); track $index; let i = $index) {
              <div
                role="listitem"
                tabindex="0"
                [attr.aria-label]="p.rotulo + ': ' + formatar(p.valor) + (p.detalhe ? ', ' + p.detalhe : '')"
                (mouseenter)="indiceAtivo.set(i)"
                (mouseleave)="indiceAtivo.set(null)"
                (focus)="indiceAtivo.set(i)"
                (blur)="indiceAtivo.set(null)"
                class="flex h-full min-w-0 flex-1 cursor-default items-end rounded-sm outline-none focus-visible:bg-slate-100"
              >
                <div
                  class="w-full rounded-t-[4px] transition-colors"
                  [class]="indiceAtivo() === i ? 'bg-emerald-800' : 'bg-emerald-600'"
                  [style.height.%]="maior() > 0 ? (p.valor / maior()) * 100 : 0"
                  [style.min-height.px]="p.valor > 0 ? 2 : 0"
                ></div>
              </div>
            }
          </div>
          @if (maior() === 0) {
            <div class="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <p class="text-sm font-medium text-slate-600">{{ vazio() }}</p>
              @if (dicaVazio()) {
                <p class="mt-1 text-xs text-slate-500">{{ dicaVazio() }}</p>
              }
            </div>
          }
        </div>
        <div class="mt-1 flex gap-[2px] text-[11px] text-slate-400" aria-hidden="true">
          @for (p of pontos(); track $index; let i = $index) {
            <span class="min-w-0 flex-1 overflow-visible whitespace-nowrap text-center" [class.text-transparent]="!mostrarRotulo(i)">
              {{ p.rotuloCurto }}
            </span>
          }
        </div>
      </div>
    </div>
  `,
})
export class GraficoBarras {
  protected readonly telaPequena = telaPequena;
  readonly pontos = input.required<PontoGrafico[]>();
  /** Como formatar os valores. */
  readonly formato = input<'moeda' | 'numero'>('moeda');
  /** Descrição do gráfico para leitores de tela. */
  readonly descricao = input('Gráfico de barras');
  /** Altura da área das barras, em px. */
  readonly altura = input(192);
  /**
   * Mostrar o rótulo do eixo x a cada N barras (ex.: 3 para horas). Sem valor: todos
   * até 8 barras; acima disso, só o primeiro, o do meio e o último.
   */
  readonly rotuloACada = input<number | null>(null);
  readonly vazio = input('Sem dados no período');
  readonly dicaVazio = input<string | null>(null);

  protected readonly indiceAtivo = signal<number | null>(null);
  protected readonly maior = computed(() => Math.max(0, ...this.pontos().map((p) => p.valor)));
  protected readonly ativo = computed(() => {
    const i = this.indiceAtivo();
    return i === null ? null : (this.pontos()[i] ?? null);
  });

  private readonly moeda = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
  private readonly moedaInteira = new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 0,
  });
  private readonly numero = new Intl.NumberFormat('pt-BR');

  protected formatar(v: number, eixo = false): string {
    if (this.formato() === 'numero') return this.numero.format(v);
    return (eixo ? this.moedaInteira : this.moeda).format(v);
  }

  protected mostrarRotulo(i: number): boolean {
    const n = this.pontos().length;
    const cada = this.rotuloACada();
    if (cada) return i % cada === 0;
    return n <= 8 || i === 0 || i === n - 1 || i === Math.floor((n - 1) / 2);
  }
}

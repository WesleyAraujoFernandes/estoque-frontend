import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, inject, input, model, signal, viewChild } from '@angular/core';
import { Subscription } from 'rxjs';

import { Produto, ProdutosService } from '../core/produtos/produtos.service';
import { telaPequena } from './tela';

/**
 * Campo para escolher um produto pesquisando por nome ou SKU.
 * Uso: <app-seletor-produto [(produto)]="produto" [somenteAtivos]="true" />
 */
@Component({
  selector: 'app-seletor-produto',
  imports: [DecimalPipe, CurrencyPipe],
  template: `
    @if (produto(); as p) {
      <div class="flex items-center justify-between gap-3 rounded-md border border-slate-300 bg-white px-3 py-2 shadow-sm" [class]="compacto() ? 'text-sm' : ''">
        <div class="min-w-0">
          <p class="truncate font-medium text-slate-900">{{ p.nome }}</p>
          @if (!compacto()) {
            <p class="text-xs text-slate-500">
              <span class="font-mono">{{ p.sku }}</span> · saldo {{ p.quantidade | number }} {{ p.unidade }}
              @if (mostrarPreco()) { · {{ p.precoVenda | currency: 'BRL' }} }
            </p>
          }
        </div>
        <button type="button" (click)="limpar()" class="shrink-0 text-sm font-medium text-emerald-700 max-lg:py-2 max-lg:pl-3 hover:text-emerald-900">
          {{ compacto() ? '✕' : 'Trocar' }}
        </button>
      </div>
    } @else {
      <div class="relative">
        <input
          #campo
          type="search"
          [id]="idCampo()"
          [placeholder]="placeholder()"
          [value]="texto()"
          (input)="digitar($event)"
          (focus)="abrir()"
          (blur)="fecharDepois()"
          (keydown)="teclado($event)"
          autocomplete="off"
          role="combobox"
          [attr.aria-expanded]="aberto()"
          class="w-full scroll-mt-28 rounded-md border bg-white px-3 py-2 text-base max-lg:h-11 lg:text-sm shadow-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200"
          [class]="invalido() ? 'border-red-400' : 'border-slate-300'"
        />
        @if (aberto() && (resultados().length || buscando() || texto())) {
          <ul class="absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-md border border-slate-200 bg-white py-1 text-sm shadow-lg" role="listbox">
            @if (buscando() && !resultados().length) {
              <li class="px-3 py-2 text-slate-500">Buscando...</li>
            }
            @for (p of resultados(); track p.id; let i = $index) {
              <li
                role="option"
                [attr.aria-selected]="i === destaque()"
                (mousedown)="$event.preventDefault(); escolher(p)"
                (mouseenter)="destaque.set(i)"
                class="cursor-pointer px-3 py-3 lg:py-2"
                [class.bg-emerald-50]="i === destaque()"
              >
                <p class="font-medium text-slate-900">{{ p.nome }}</p>
                <p class="text-xs text-slate-500">
                  <span class="font-mono">{{ p.sku }}</span> · saldo {{ p.quantidade | number }} {{ p.unidade }}
                  @if (mostrarPreco()) { · <span class="font-medium text-slate-700">{{ p.precoVenda | currency: 'BRL' }}</span> }
                  @if (!p.ativo) { · <span class="text-slate-400">inativo</span> }
                </p>
              </li>
            } @empty {
              @if (!buscando()) {
                <li class="px-3 py-2 text-slate-500">Nenhum produto encontrado.</li>
              }
            }
          </ul>
        }
      </div>
    }
  `,
})
export class SeletorProduto {
  private readonly service = inject(ProdutosService);

  readonly produto = model<Produto | null>(null);
  readonly somenteAtivos = input(false);
  readonly placeholder = input('Buscar produto por nome ou SKU');
  readonly idCampo = input<string>();
  readonly invalido = input(false);
  /** Versão menor, para barras de filtro. */
  readonly compacto = input(false);
  /** Mostra o preço de venda (comandas). */
  readonly mostrarPreco = input(false);

  private readonly campo = viewChild<ElementRef<HTMLInputElement>>('campo');

  protected readonly texto = signal('');
  protected readonly resultados = signal<Produto[]>([]);
  protected readonly buscando = signal(false);
  protected readonly aberto = signal(false);
  protected readonly destaque = signal(0);

  private timer?: ReturnType<typeof setTimeout>;
  private requisicao?: Subscription;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timer);
      this.requisicao?.unsubscribe();
    });
  }

  protected digitar(evento: Event): void {
    this.texto.set((evento.target as HTMLInputElement).value);
    this.aberto.set(true);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.buscar(), 250);
  }

  protected abrir(): void {
    this.aberto.set(true);
    if (!this.resultados().length) this.buscar();
    // O teclado do celular cobre meia tela: sobe o campo para a lista caber.
    if (telaPequena()) setTimeout(() => this.campo()?.nativeElement.scrollIntoView({ block: 'start' }), 300);
  }

  /** Espera um pouco para o clique numa opção ser processado antes de fechar. */
  protected fecharDepois(): void {
    setTimeout(() => this.aberto.set(false), 150);
  }

  protected teclado(e: KeyboardEvent): void {
    const n = this.resultados().length;
    if (e.key === 'ArrowDown' && n) {
      e.preventDefault();
      this.aberto.set(true);
      this.destaque.set((this.destaque() + 1) % n);
    } else if (e.key === 'ArrowUp' && n) {
      e.preventDefault();
      this.destaque.set((this.destaque() - 1 + n) % n);
    } else if (e.key === 'Enter' && this.aberto() && n) {
      e.preventDefault();
      this.escolher(this.resultados()[this.destaque()]);
    } else if (e.key === 'Escape') {
      this.aberto.set(false);
    }
  }

  protected escolher(p: Produto): void {
    this.produto.set(p);
    this.aberto.set(false);
  }

  /** Põe o cursor no campo de busca (ex.: depois de lançar um item). No celular não: abriria o teclado. */
  focar(): void {
    if (telaPequena()) return;
    setTimeout(() => this.campo()?.nativeElement.focus());
  }

  protected limpar(): void {
    this.produto.set(null);
    this.texto.set('');
    this.resultados.set([]);
    // Devolve o foco ao campo de busca, que reaparece no próximo ciclo.
    setTimeout(() => this.campo()?.nativeElement.focus());
  }

  private buscar(): void {
    this.requisicao?.unsubscribe();
    this.buscando.set(true);
    this.requisicao = this.service
      .listar({ busca: this.texto(), ativo: this.somenteAtivos() ? true : null, size: 8 })
      .subscribe({
        next: (p) => {
          this.resultados.set(p.content);
          this.destaque.set(0);
          this.buscando.set(false);
        },
        error: () => {
          this.resultados.set([]);
          this.buscando.set(false);
        },
      });
  }
}

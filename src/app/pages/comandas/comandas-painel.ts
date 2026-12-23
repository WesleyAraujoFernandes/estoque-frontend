import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { ComandaResumo, ComandasService, GarcomRef } from '../../core/comandas/comandas.service';
import { mensagemDeErro } from '../../core/http-erro';
import { ComandasHistorico } from './comandas-historico';
import { AuthService } from '../../core/auth/auth.service';
import { Pode } from '../../core/auth/pode.directive';

/** Atualiza o painel sozinho: várias pessoas atendem ao mesmo tempo. */
const INTERVALO_ATUALIZACAO_MS = 20_000;

/** Painel de comandas abertas (/comandas), com abertura rápida pelo número. */
@Component({
  selector: 'app-comandas-painel',
  imports: [CurrencyPipe, ReactiveFormsModule, RouterLink, ComandasHistorico, Pode],
  templateUrl: './comandas-painel.html',
})
export class ComandasPainel {
  private readonly service = inject(ComandasService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  private readonly campoBusca = viewChild<ElementRef<HTMLInputElement>>('campoBusca');
  private readonly campoMesa = viewChild<ElementRef<HTMLInputElement>>('campoMesa');

  private readonly auth = inject(AuthService);
  protected readonly podeAbrir = computed(() => this.auth.pode('COMANDAS_INCLUIR'));

  protected readonly aba = signal<'abertas' | 'encerradas'>('abertas');

  protected readonly abertas = signal<ComandaResumo[]>([]);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Mensagem vinda da comanda depois de fechar ou cancelar (history.state). */
  protected readonly aviso = signal<string | null>(history.state?.mensagem ?? null);

  /** Número, mesa, cliente ou garçom: filtra o painel; Enter abre a comanda pelo número. */
  protected readonly busca = signal('');
  protected readonly buscaEhNumero = computed(() => /^\d{1,5}$/.test(this.busca().trim()));
  protected readonly agora = signal(Date.now());

  protected readonly filtradas = computed(() => {
    const termo = normalizar(this.busca());
    if (!termo) return this.abertas();
    return this.abertas().filter(
      (c) =>
        String(c.numero).startsWith(termo) ||
        normalizar(c.mesa ?? '').includes(termo) ||
        normalizar(c.cliente ?? '').includes(termo) ||
        normalizar(c.garcom ?? '').includes(termo),
    );
  });

  protected readonly totalEmAberto = computed(() => this.abertas().reduce((s, c) => s + (c.subtotal ?? 0), 0));

  // Abrir comanda
  protected readonly abrindo = signal(false);
  protected readonly salvando = signal(false);
  /** Null enquanto carrega. */
  protected readonly garcons = signal<GarcomRef[] | null>(null);
  protected readonly erroAbrir = signal<string | null>(null);
  protected readonly formAbrir = this.fb.group({
    numero: this.fb.control<number | null>(null, [Validators.required, Validators.min(1), Validators.max(99999)]),
    mesa: ['', [Validators.maxLength(20)]],
    cliente: ['', [Validators.maxLength(100)]],
    garcomId: this.fb.control<number | null>(null, [Validators.required]),
  });

  constructor() {
    if (history.state?.mensagem) history.replaceState({ ...history.state, mensagem: null }, '');
    this.carregar();
    const timer = setInterval(() => {
      this.agora.set(Date.now());
      if (this.aba() === 'abertas' && !document.hidden) this.carregar(true);
    }, INTERVALO_ATUALIZACAO_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    setTimeout(() => this.campoBusca()?.nativeElement.focus());
  }

  /** silencioso: atualização automática, sem esqueleto de carregamento. */
  protected carregar(silencioso = false): void {
    if (!silencioso) this.carregando.set(true);
    this.service.abertas().subscribe({
      next: (lista) => {
        this.abertas.set(lista);
        this.erro.set(null);
        this.carregando.set(false);
      },
      error: (e) => {
        if (!silencioso) this.erro.set(mensagemDeErro(e, 'Não foi possível carregar as comandas.'));
        this.carregando.set(false);
      },
    });
  }

  protected digitar(evento: Event): void {
    this.busca.set((evento.target as HTMLInputElement).value);
  }

  /** Enter no campo: vai para a comanda com esse número, ou oferece abrir uma nova. */
  protected confirmarBusca(): void {
    const texto = this.busca().trim();
    const numero = /^\d{1,5}$/.test(texto) ? Number(texto) : null;
    if (numero) {
      const existente = this.abertas().find((c) => c.numero === numero);
      if (existente) {
        this.router.navigate(['/comandas', existente.id]);
        return;
      }
      if (this.podeAbrir()) this.mostrarAbrir(numero);
    } else if (this.filtradas().length === 1) {
      this.router.navigate(['/comandas', this.filtradas()[0].id]);
    }
  }

  protected mostrarAbrir(numero: number | null = null): void {
    this.erroAbrir.set(null);
    this.formAbrir.reset({ numero: numero ?? this.sugerirNumero(), mesa: '', cliente: '', garcomId: null });
    this.carregarGarcons();
    this.abrindo.set(true);
    setTimeout(() => this.campoMesa()?.nativeElement.focus());
  }

  private carregarGarcons(): void {
    this.service.garcons().subscribe({
      next: (lista) => {
        this.garcons.set(lista);
        if (lista.length === 1) this.formAbrir.controls.garcomId.setValue(lista[0].id);
      },
      error: (e) => this.erroAbrir.set(mensagemDeErro(e, 'Não foi possível carregar os garçons.')),
    });
  }

  protected cancelarAbrir(): void {
    this.abrindo.set(false);
    setTimeout(() => this.campoBusca()?.nativeElement.focus());
  }

  protected abrir(): void {
    if (this.formAbrir.invalid) {
      this.formAbrir.markAllAsTouched();
      return;
    }
    const v = this.formAbrir.getRawValue();
    const numero = Number(v.numero);
    this.salvando.set(true);
    this.erroAbrir.set(null);
    this.service
      .abrir({
        numero,
        mesa: v.mesa.trim() || null,
        cliente: v.cliente.trim() || null,
        observacao: null,
        garcomId: v.garcomId!,
      })
      .subscribe({
        next: (c) => this.router.navigate(['/comandas', c.id]),
        error: (e) => {
          this.salvando.set(false);
          if (e instanceof HttpErrorResponse && e.status === 409) {
            // Outra pessoa abriu esse número agora há pouco: atualiza o painel.
            this.carregar(true);
            this.erroAbrir.set(`A comanda ${numero} já está aberta. Use outro número ou abra a comanda existente.`);
          } else {
            this.erroAbrir.set(mensagemDeErro(e, 'Não foi possível abrir a comanda.'));
          }
        },
      });
  }

  protected abertaHa(abertaEm: string): string {
    const min = Math.max(0, Math.floor((this.agora() - new Date(abertaEm).getTime()) / 60_000));
    if (min < 1) return 'agora';
    if (min < 60) return `há ${min} min`;
    const h = Math.floor(min / 60);
    return `há ${h}h${String(min % 60).padStart(2, '0')}`;
  }

  /** Menor número livre, para agilizar quando não há cartão físico. */
  private sugerirNumero(): number {
    const usados = new Set(this.abertas().map((c) => c.numero));
    let n = 1;
    while (usados.has(n)) n++;
    return n;
  }
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

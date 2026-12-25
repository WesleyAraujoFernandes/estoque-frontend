import { CurrencyPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import {
  ComandaResumo,
  ComandasService,
  GarcomRef,
  MINUTOS_ATENCAO,
  MINUTOS_URGENTE,
  haQuantoTempo,
  minutosDesde,
} from '../../core/comandas/comandas.service';
import { mensagemDeErro } from '../../core/http-erro';
import { ComandasHistorico } from './comandas-historico';
import { AuthService } from '../../core/auth/auth.service';
import { Pode } from '../../core/auth/pode.directive';
import { irParaTopo, telaPequena } from '../../shared/tela';

/** Atualiza o painel sozinho: várias pessoas atendem ao mesmo tempo. */
const INTERVALO_ATUALIZACAO_MS = 20_000;

const CORES = {
  verde: { cartao: 'border-emerald-300 bg-emerald-50 hover:border-emerald-500', tempo: 'text-emerald-800' },
  amarelo: { cartao: 'border-amber-400 bg-amber-100 hover:border-amber-600', tempo: 'text-amber-900' },
  vermelho: { cartao: 'border-red-400 bg-red-100 hover:border-red-600', tempo: 'text-red-800' },
};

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
  /** Os demais abrem no próprio nome (o servidor garante). */
  protected readonly escolheGarcom = computed(() => this.auth.pode('COMANDAS_FECHAR'));
  private readonly meuGarcomId = computed(() => this.auth.usuario()?.garcom?.id ?? null);
  protected readonly ehGarcom = computed(() => this.meuGarcomId() !== null);
  /** O garçom começa vendo só as mesas dele. */
  protected readonly soMinhas = signal(this.ehGarcom());
  /** Comanda com o registro de atendimento em andamento. */
  protected readonly registrando = signal<number | null>(null);
  protected readonly telaPequena = telaPequena;
  /** Até quando ignorar toques em "Atendi a mesa" (ver registrarAtendimento). */
  private toquesLiberadosEm = 0;
  protected readonly minutosAtencao = MINUTOS_ATENCAO;
  protected readonly minutosUrgente = MINUTOS_URGENTE;

  protected readonly aba = signal<'abertas' | 'encerradas'>('abertas');

  protected readonly abertas = signal<ComandaResumo[]>([]);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Mensagem vinda da comanda depois de fechar ou cancelar (history.state). */
  protected readonly aviso = signal<string | null>(history.state?.mensagem ?? null);

  protected readonly minhas = computed(() => this.abertas().filter((c) => c.garcomId === this.meuGarcomId()));
  /** As da opção escolhida: minhas mesas ou todas. */
  protected readonly visiveis = computed(() => (this.soMinhas() ? this.minhas() : this.abertas()));

  /** Número, mesa, cliente ou garçom: filtra o painel; Enter abre a comanda pelo número. */
  protected readonly busca = signal('');
  protected readonly buscaEhNumero = computed(() => /^\d{1,5}$/.test(this.busca().trim()));
  protected readonly agora = signal(Date.now());

  protected readonly filtradas = computed(() => {
    const termo = normalizar(this.busca());
    // No celular, quem espera há mais tempo vem primeiro; no computador, a ordem do servidor.
    let lista = telaPequena()
      ? [...this.visiveis()].sort((a, b) => Date.parse(a.ultimoAtendimentoEm) - Date.parse(b.ultimoAtendimentoEm))
      : this.visiveis();
    // Quem fecha a conta vê primeiro as que pediram o fechamento, a mais antiga na frente
    if (this.escolheGarcom()) {
      const pedido = (c: ComandaResumo) => (c.fechamentoSolicitadoEm ? Date.parse(c.fechamentoSolicitadoEm) : Infinity);
      lista = [...lista].sort((a, b) => (pedido(a) === pedido(b) ? 0 : pedido(a) - pedido(b)));
    }
    if (!termo) return lista;
    return lista.filter(
      (c) =>
        String(c.numero).startsWith(termo) ||
        normalizar(c.mesa ?? '').includes(termo) ||
        normalizar(c.cliente ?? '').includes(termo) ||
        normalizar(c.garcom ?? '').includes(termo),
    );
  });

  protected readonly totalEmAberto = computed(() => this.visiveis().reduce((s, c) => s + (c.subtotal ?? 0), 0));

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
    this.service.encerrada$.pipe(takeUntilDestroyed()).subscribe(() => this.carregar(true));
    this.focarBusca();
  }

  /** No celular não: abriria o teclado por cima dos cartões. */
  private focarBusca(): void {
    if (!telaPequena()) setTimeout(() => this.campoBusca()?.nativeElement.focus());
  }

  /** silencioso: atualização automática, sem esqueleto de carregamento. aviso: erro a manter na tela. */
  protected carregar(silencioso = false, aviso: string | null = null): void {
    if (aviso) this.erro.set(aviso);
    if (!silencioso) this.carregando.set(true);
    this.service.abertas().subscribe({
      next: (lista) => {
        this.agora.set(Date.now());
        this.abertas.set(lista);
        this.erro.set(aviso);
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
    if (this.escolheGarcom()) {
      this.formAbrir.controls.garcomId.enable();
      this.carregarGarcons();
    } else {
      this.formAbrir.controls.garcomId.disable();
    }
    this.abrindo.set(true);
    irParaTopo();
    setTimeout(() => this.campoMesa()?.nativeElement.focus({ preventScroll: telaPequena() }));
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
    this.focarBusca();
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
        garcomId: v.garcomId,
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

  protected readonly haQuantoTempo = haQuantoTempo;

  /** Cor do cartão pelo tempo sem atendimento: verde, amarelo ou vermelho. */
  protected cor(c: ComandaResumo) {
    const min = minutosDesde(c.ultimoAtendimentoEm, this.agora());
    return min >= MINUTOS_URGENTE ? CORES.vermelho : min >= MINUTOS_ATENCAO ? CORES.amarelo : CORES.verde;
  }

  /** Botão "Atendi a mesa": zera o tempo mesmo sem pedido. */
  protected registrarAtendimento(c: ComandaResumo): void {
    if (Date.now() < this.toquesLiberadosEm) return;
    this.registrando.set(c.id);
    this.service.registrarAtendimento(c.id).subscribe({
      next: ({ ultimoAtendimentoEm }) => {
        this.agora.set(Date.now());
        // No celular o cartão muda de lugar: um toque repetido cairia em outra mesa.
        if (telaPequena()) this.toquesLiberadosEm = Date.now() + 700;
        this.abertas.update((lista) => lista.map((x) => (x.id === c.id ? { ...x, ultimoAtendimentoEm } : x)));
        this.erro.set(null);
        this.registrando.set(null);
      },
      error: (e) => {
        this.registrando.set(null);
        this.carregar(true, mensagemDeErro(e, 'Não foi possível registrar o atendimento.'));
      },
    });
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

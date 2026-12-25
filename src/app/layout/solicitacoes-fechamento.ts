import { CurrencyPipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';

import { AuthService } from '../core/auth/auth.service';
import {
  Comanda,
  ComandasService,
  FechamentoComanda as DadosFechamento,
  SolicitacaoFechamento,
  haQuantoTempo,
} from '../core/comandas/comandas.service';
import { mensagemDeErro } from '../core/http-erro';
import { FechamentoComanda, mensagemComandaFechada } from '../pages/comandas/fechamento-comanda';

const INTERVALO_MS = 15_000;
const AVISO_MS = 5_000;

/**
 * Pedidos de fechamento, para quem pode fechar conta: ícone com contador na barra superior, aviso de
 * 5 segundos quando chega pedido novo e pop-up com a fila, para fechar uma conta por vez.
 */
@Component({
  selector: 'app-solicitacoes-fechamento',
  imports: [CurrencyPipe, FechamentoComanda, RouterLink],
  templateUrl: './solicitacoes-fechamento.html',
})
export class SolicitacoesFechamento {
  private readonly auth = inject(AuthService);
  private readonly service = inject(ComandasService);
  private readonly dialogo = viewChild<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly haQuantoTempo = haQuantoTempo;
  protected readonly agora = signal(Date.now());
  protected readonly podeFechar = computed(() => this.auth.pode('COMANDAS_FECHAR'));
  /** A que espera há mais tempo primeiro. */
  protected readonly lista = computed(() => (this.podeFechar() ? this.service.solicitacoes() : []));
  protected readonly total = computed(() => this.lista().length);
  protected readonly rotuloIcone = computed(() => {
    const n = this.total();
    return n === 0 ? 'Nenhum pedido de fechamento' : n === 1 ? '1 pedido de fechamento' : `${n} pedidos de fechamento`;
  });

  // ---------- Aviso de 5 segundos ----------
  /** Pedidos já avisados. Desfazer e pedir de novo conta como outro pedido. */
  private vistos = new Set<string>();
  private readonly avisados = signal<ReadonlySet<string>>(new Set());
  /** Os do aviso que continuam à espera. */
  protected readonly aviso = computed(() => this.lista().filter((s) => this.avisados().has(chave(s))));
  private relogio?: ReturnType<typeof setTimeout>;

  // ---------- Pop-up ----------
  private aberto = false;
  protected readonly comanda = signal<Comanda | null>(null);
  protected readonly carregando = signal(false);
  protected readonly erro = signal<string | null>(null);
  /** "Comanda 5 fechada: R$ 45,00 · troco R$ 5,00." */
  protected readonly sucesso = signal<string | null>(null);
  protected readonly itens = computed(() => (this.comanda()?.itens ?? []).filter((i) => !i.cancelado));

  constructor() {
    effect(() => {
      const lista = this.lista();
      untracked(() => this.avisarNovos(lista));
    });

    this.atualizar();
    const timer = setInterval(() => {
      if (!document.hidden) this.atualizar();
    }, INTERVALO_MS);
    const aoVoltar = () => {
      if (!document.hidden) this.atualizar();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      clearTimeout(this.relogio);
      document.removeEventListener('visibilitychange', aoVoltar);
    });
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.fecharPopup();
        this.atualizar();
      });
  }

  private atualizar(): void {
    this.agora.set(Date.now());
    if (this.podeFechar()) this.service.atualizarSolicitacoes();
  }

  private avisarNovos(lista: SolicitacaoFechamento[]): void {
    const novos = lista.map(chave).filter((c) => !this.vistos.has(c));
    this.vistos = new Set(lista.map(chave));
    // Com o pop-up aberto, o pedido novo já entra na fila que está na tela
    if (!novos.length || this.aberto) return;
    this.avisados.update((atuais) => new Set([...atuais, ...novos]));
    this.contarTempo();
  }

  /** Recomeça os 5 segundos: pedido novo, ou o mouse saiu de cima do aviso. */
  protected contarTempo(): void {
    this.segurarAviso();
    this.relogio = setTimeout(() => this.dispensarAviso(), AVISO_MS);
  }

  /** Mouse ou teclado no aviso: não some enquanto a pessoa vai clicar. */
  protected segurarAviso(): void {
    clearTimeout(this.relogio);
  }

  protected dispensarAviso(): void {
    this.segurarAviso();
    this.avisados.set(new Set());
  }

  protected identificacao(s: SolicitacaoFechamento): string {
    return s.mesa ? `Mesa ${s.mesa} · comanda ${s.numero}` : `Comanda ${s.numero}`;
  }

  /** Com um pedido só, vai direto à conta. */
  protected abrirAviso(): void {
    const pedidos = this.aviso();
    this.abrirFila();
    if (pedidos.length === 1) this.verConta(pedidos[0].comandaId);
  }

  protected abrirFila(): void {
    this.dispensarAviso();
    this.mostrarFila();
    this.sucesso.set(null);
    this.atualizar();
    this.aberto = true;
    this.dialogo()?.nativeElement.showModal();
  }

  protected mostrarFila(): void {
    this.comanda.set(null);
    this.carregando.set(false);
    this.erro.set(null);
    this.atualizar();
  }

  protected verConta(id: number): void {
    this.comanda.set(null);
    this.erro.set(null);
    this.sucesso.set(null);
    this.carregando.set(true);
    this.service.buscar(id).subscribe({
      next: (c) => {
        if (!this.carregando()) return; // voltou à fila antes da resposta
        this.carregando.set(false);
        if (c.status === 'ABERTA') {
          this.comanda.set(c);
          return;
        }
        this.mostrarFila();
        this.erro.set(`A comanda ${c.numero} já foi ${c.status === 'FECHADA' ? 'fechada' : 'cancelada'} por outra pessoa.`);
      },
      error: (e) => {
        this.carregando.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar a conta.'));
      },
    });
  }

  protected readonly enviarFechamento = (dados: DadosFechamento) => this.service.fechar(this.comanda()!.id, dados);

  /** Fica no pop-up, com o que falta fechar (ou só a confirmação, com o troco). */
  protected aoFechar(fechada: Comanda): void {
    this.mostrarFila();
    this.sucesso.set(mensagemComandaFechada(fechada));
  }

  protected fecharPopup(): void {
    this.dialogo()?.nativeElement.close();
  }

  /** Evento "close" do <dialog> (botão, Esc ou clique fora). */
  protected aoFecharPopup(): void {
    this.aberto = false;
    this.comanda.set(null);
    this.carregando.set(false);
  }

  /** Clique no fundo escurecido fecha o pop-up, menos com uma conta aberta: perderia o pagamento digitado. */
  protected cliqueNoFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo()?.nativeElement && !this.comanda()) this.fecharPopup();
  }
}

function chave(s: SolicitacaoFechamento): string {
  return `${s.comandaId}@${s.solicitadoEm}`;
}

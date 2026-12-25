import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { Comanda, ComandaResumo, ComandasService, FechamentoComanda } from '../../core/comandas/comandas.service';
import { mensagemDeErro } from '../../core/http-erro';
import { DashboardResumo } from '../../core/models/dashboard.models';
import { Produto, ProdutosService, maisBarato } from '../../core/produtos/produtos.service';
import { FechamentoComanda as PainelPagamento, mensagemComandaFechada } from '../comandas/fechamento-comanda';
import { Pode } from '../../core/auth/pode.directive';

/** De quanto em quanto tempo a lista de comandas abertas se atualiza sozinha. */
const ATUALIZAR_COMANDAS_MS = 30_000;

/**
 * Tela inicial após o login: saudação, resumo de GET /api/dashboard/resumo e as comandas
 * abertas, com pop-up para ver os detalhes e fechar a conta.
 */
@Component({
  selector: 'app-inicio',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, RouterLink, PainelPagamento, Pode],
  templateUrl: './inicio.html',
})
export class Inicio {
  private readonly http = inject(HttpClient);
  protected readonly auth = inject(AuthService);
  private readonly comandasService = inject(ComandasService);
  private readonly produtosService = inject(ProdutosService);

  protected readonly resumo = signal<DashboardResumo | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Tentou abrir uma tela que o perfil não permite (ver auth.guards). */
  protected readonly semAcesso = signal(!!history.state?.semAcesso);
  protected readonly vePainel = computed(() => this.auth.pode('PRODUTOS_CONSULTAR'));
  protected readonly veComandas = computed(() => this.auth.pode('COMANDAS_CONSULTAR'));
  protected readonly semModulos = computed(() => !this.auth.usuario()?.permissoes.length);

  protected readonly primeiroNome = computed(() => this.auth.usuario()?.nome.split(' ')[0] ?? '');
  protected readonly saudacao = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  });

  // ---------- Reposição ----------
  protected readonly LIMITE_REPOSICAO = 6;
  protected readonly maisBarato = maisBarato;
  /** Ativos no mínimo ou abaixo, mais críticos primeiro (vazio esconde a seção). */
  protected readonly reposicao = signal<Produto[]>([]);

  // ---------- Comandas abertas ----------
  protected readonly comandas = signal<ComandaResumo[] | null>(null);
  protected readonly erroComandas = signal<string | null>(null);
  protected readonly mensagem = signal<string | null>(null);
  protected readonly totalAberto = computed(() => (this.comandas() ?? []).reduce((s, c) => s + (c.subtotal ?? 0), 0));

  // ---------- Pop-up ----------
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly modo = signal<'detalhes' | 'fechar'>('detalhes');
  protected readonly selecionada = signal<Comanda | null>(null);
  protected readonly carregandoComanda = signal(false);
  protected readonly erroComanda = signal<string | null>(null);
  protected readonly itensAtivos = computed(() => (this.selecionada()?.itens ?? []).filter((i) => !i.cancelado));
  private aberto = false;

  constructor() {
    if (history.state?.semAcesso) history.replaceState({ ...history.state, semAcesso: null }, '');
    this.carregar();
    const timer = setInterval(() => {
      if (!this.aberto && document.visibilityState === 'visible') this.carregarComandas();
    }, ATUALIZAR_COMANDAS_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
    this.comandasService.encerrada$.pipe(takeUntilDestroyed()).subscribe(() => this.carregarComandas());
  }

  protected carregar(): void {
    this.carregarComandas();
    if (!this.vePainel()) {
      this.carregando.set(false);
      return;
    }
    this.carregando.set(true);
    this.erro.set(null);
    this.http.get<DashboardResumo>(`${environment.apiUrl}/dashboard/resumo`).subscribe({
      next: (r) => {
        this.resumo.set(r);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar o resumo.'));
        this.carregando.set(false);
      },
    });
    // Falha aqui não deve esconder o resto do início: só não mostra a lista.
    this.produtosService.reposicao().subscribe({ next: (lista) => this.reposicao.set(lista), error: () => {} });
  }

  private carregarComandas(): void {
    if (!this.veComandas()) return;
    this.comandasService.abertas().subscribe({
      next: (lista) => {
        this.comandas.set(lista);
        this.erroComandas.set(null);
      },
      error: (e) => this.erroComandas.set(mensagemDeErro(e, 'Não foi possível carregar as comandas abertas.')),
    });
  }

  /** Abre o pop-up da comanda, nos detalhes ou direto no fechamento. */
  protected abrir(resumo: ComandaResumo, modo: 'detalhes' | 'fechar'): void {
    this.mensagem.set(null);
    this.modo.set(modo);
    this.selecionada.set(null);
    this.erroComanda.set(null);
    this.aberto = true;
    this.dialogo().nativeElement.showModal();
    this.buscar(resumo.id);
  }

  protected buscar(id: number): void {
    this.carregandoComanda.set(true);
    this.comandasService.buscar(id).subscribe({
      next: (c) => {
        this.carregandoComanda.set(false);
        if (c.status !== 'ABERTA') {
          this.erroComanda.set(`A comanda ${c.numero} já foi ${c.status === 'FECHADA' ? 'fechada' : 'cancelada'} por outra pessoa.`);
          this.carregarComandas();
        }
        this.selecionada.set(c);
      },
      error: (e) => {
        this.carregandoComanda.set(false);
        this.erroComanda.set(mensagemDeErro(e, 'Não foi possível carregar a comanda.'));
      },
    });
  }

  /** "Mesa 4 · João", só mesa, só cliente ou vazio. */
  protected identificacao(c: { mesa: string | null; cliente: string | null }): string {
    return [c.mesa ? `Mesa ${c.mesa}` : null, c.cliente].filter(Boolean).join(' · ');
  }

  protected fecharPopup(): void {
    this.dialogo().nativeElement.close();
  }

  /** Evento "close" do <dialog> (botão, Esc ou clique fora). */
  protected aoFecharPopup(): void {
    this.aberto = false;
    this.selecionada.set(null);
  }

  /** Clique no fundo escurecido fecha o pop-up. */
  protected cliqueNoFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fecharPopup();
  }

  /** Usado pelo painel de pagamento do pop-up. */
  protected readonly enviarFechamento = (dados: FechamentoComanda) =>
    this.comandasService.fechar(this.selecionada()!.id, dados);

  protected aoFecharComanda(fechada: Comanda): void {
    this.fecharPopup();
    this.mensagem.set(mensagemComandaFechada(fechada));
    this.carregar();
  }
}

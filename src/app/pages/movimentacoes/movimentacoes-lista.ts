import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { mensagemDeErro } from '../../core/http-erro';
import { Pagina } from '../../core/models/comum.models';
import {
  FiltroMovimentacoes,
  Movimentacao,
  MovimentacoesService,
  ROTULO_TIPO,
  TIPOS_MOVIMENTACAO,
  TipoMovimentacao,
} from '../../core/movimentacoes/movimentacoes.service';
import { Produto, ProdutosService } from '../../core/produtos/produtos.service';
import { SeletorProduto } from '../../shared/seletor-produto';

const TAMANHO_PAGINA = 20;

/** Histórico de movimentações (/estoque/movimentacoes?produtoId=...). */
@Component({
  selector: 'app-movimentacoes-lista',
  imports: [RouterLink, DatePipe, DecimalPipe, CurrencyPipe, SeletorProduto],
  templateUrl: './movimentacoes-lista.html',
})
export class MovimentacoesLista {
  private readonly service = inject(MovimentacoesService);
  private readonly produtos = inject(ProdutosService);

  /** Query param opcional: abre já filtrado por um produto. */
  readonly produtoId = input<string>();

  protected readonly tipos = TIPOS_MOVIMENTACAO;
  protected readonly rotuloTipo = ROTULO_TIPO;

  protected readonly pagina = signal<Pagina<Movimentacao> | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Mensagem vinda do formulário depois de registrar (history.state). */
  protected readonly aviso = signal<string | null>(history.state?.mensagem ?? null);

  // Filtros
  protected readonly produto = signal<Produto | null>(null);
  protected readonly tipo = signal<TipoMovimentacao | null>(null);
  protected readonly dataInicio = signal('');
  protected readonly dataFim = signal('');
  protected readonly numeroPagina = signal(0);

  protected readonly movimentacoes = computed(() => this.pagina()?.content ?? []);
  protected readonly filtrando = computed(
    () => !!this.produto() || !!this.tipo() || !!this.dataInicio() || !!this.dataFim(),
  );
  protected readonly periodoInvalido = computed(
    () => !!this.dataInicio() && !!this.dataFim() && this.dataFim() < this.dataInicio(),
  );

  private requisicao?: Subscription;

  constructor() {
    if (history.state?.mensagem) history.replaceState({ ...history.state, mensagem: null }, '');

    // Filtro inicial vindo do link (?produtoId=...).
    effect(() => {
      const id = Number(this.produtoId());
      if (!id) return;
      untracked(() => this.produtos.buscar(id).subscribe({ next: (p) => this.aplicar(() => this.produto.set(p)) }));
    });

    // Recarrega sempre que um filtro ou a página mudar.
    effect(() => {
      if (this.periodoInvalido()) return;
      const filtro: FiltroMovimentacoes = {
        produtoId: this.produto()?.id ?? null,
        tipo: this.tipo(),
        dataInicio: this.dataInicio() || null,
        dataFim: this.dataFim() || null,
        page: this.numeroPagina(),
        size: TAMANHO_PAGINA,
      };
      untracked(() => this.carregar(filtro));
    });

    inject(DestroyRef).onDestroy(() => this.requisicao?.unsubscribe());
  }

  private carregar(filtro: FiltroMovimentacoes): void {
    this.requisicao?.unsubscribe();
    this.carregando.set(true);
    this.erro.set(null);
    this.requisicao = this.service.listar(filtro).subscribe({
      next: (p) => {
        this.pagina.set(p);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar as movimentações.'));
        this.carregando.set(false);
      },
    });
  }

  protected escolherProduto(p: Produto | null): void {
    this.aplicar(() => this.produto.set(p));
  }

  protected escolherTipo(evento: Event): void {
    const v = (evento.target as HTMLSelectElement).value as TipoMovimentacao | '';
    this.aplicar(() => this.tipo.set(v || null));
  }

  protected escolherData(campo: 'inicio' | 'fim', evento: Event): void {
    const v = (evento.target as HTMLInputElement).value;
    this.aplicar(() => (campo === 'inicio' ? this.dataInicio : this.dataFim).set(v));
  }

  protected limparFiltros(): void {
    this.aplicar(() => {
      this.produto.set(null);
      this.tipo.set(null);
      this.dataInicio.set('');
      this.dataFim.set('');
    });
  }

  protected irParaPagina(n: number): void {
    this.numeroPagina.set(n);
  }

  /** Diferença no saldo (+5, −3, ...). */
  protected variacao(m: Movimentacao): number {
    return m.saldoPosterior - m.saldoAnterior;
  }

  /** Muda um filtro e volta para a primeira página. */
  private aplicar(mudanca: () => void): void {
    mudanca();
    this.numeroPagina.set(0);
  }
}

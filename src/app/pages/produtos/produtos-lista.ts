import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';
import { Pagina } from '../../core/models/comum.models';
import { Produto, ProdutosService } from '../../core/produtos/produtos.service';
import { TipoProduto, TiposProdutoService } from '../../core/tipos-produto/tipos-produto.service';
import { Cartoes } from '../../shared/cartoes';

type FiltroStatus = 'todos' | 'ativos' | 'inativos';

const TAMANHO_PAGINA = 20;

@Component({
  selector: 'app-produtos-lista',
  imports: [Cartoes, RouterLink, CurrencyPipe, DecimalPipe],
  templateUrl: './produtos-lista.html',
})
export class ProdutosLista {
  private readonly service = inject(ProdutosService);
  private readonly tiposService = inject(TiposProdutoService);

  /** Só ADMIN e GERENTE cadastram e editam; os demais apenas consultam. */
  protected readonly auth = inject(AuthService);

  protected readonly pagina = signal<Pagina<Produto> | null>(null);
  protected readonly tipos = signal<TipoProduto[]>([]);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Mensagem vinda do formulário depois de salvar (history.state). */
  protected readonly aviso = signal<string | null>(history.state?.mensagem ?? null);

  // Filtros. A busca digitada só é aplicada após uma pausa na digitação.
  protected readonly buscaDigitada = signal('');
  private readonly busca = signal('');
  protected readonly tipoId = signal<number | null>(null);
  protected readonly status = signal<FiltroStatus>('todos');
  /** ?repor=1 (link "Ver todos" do início) já abre filtrando quem precisa de reposição. */
  protected readonly abaixoDoMinimo = signal(inject(ActivatedRoute).snapshot.queryParamMap.get('repor') === '1');
  protected readonly numeroPagina = signal(0);

  protected readonly produtos = computed(() => this.pagina()?.content ?? []);
  protected readonly filtrando = computed(
    () => !!this.busca() || !!this.tipoId() || this.status() !== 'todos' || this.abaixoDoMinimo(),
  );

  private timerBusca?: ReturnType<typeof setTimeout>;
  private requisicao?: Subscription;

  constructor() {
    if (history.state?.mensagem) history.replaceState({ ...history.state, mensagem: null }, '');

    this.tiposService.listar().subscribe({ next: (t) => this.tipos.set(t) });

    // Recarrega sempre que um filtro ou a página mudar.
    effect(() => {
      const filtro = {
        busca: this.busca(),
        categoriaId: this.tipoId(),
        ativo: this.status() === 'todos' ? null : this.status() === 'ativos',
        abaixoDoMinimo: this.abaixoDoMinimo(),
        page: this.numeroPagina(),
        size: TAMANHO_PAGINA,
      };
      untracked(() => this.carregar(filtro));
    });

    inject(DestroyRef).onDestroy(() => {
      clearTimeout(this.timerBusca);
      this.requisicao?.unsubscribe();
    });
  }

  private carregar(filtro: Parameters<ProdutosService['listar']>[0]): void {
    this.requisicao?.unsubscribe(); // descarta a resposta de uma busca anterior
    this.carregando.set(true);
    this.erro.set(null);
    this.requisicao = this.service.listar(filtro).subscribe({
      next: (p) => {
        this.pagina.set(p);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os produtos.'));
        this.carregando.set(false);
      },
    });
  }

  protected digitarBusca(evento: Event): void {
    const texto = (evento.target as HTMLInputElement).value;
    this.buscaDigitada.set(texto);
    clearTimeout(this.timerBusca);
    this.timerBusca = setTimeout(() => this.aplicar(() => this.busca.set(texto.trim())), 300);
  }

  protected escolherTipo(evento: Event): void {
    const v = (evento.target as HTMLSelectElement).value;
    this.aplicar(() => this.tipoId.set(v ? Number(v) : null));
  }

  protected escolherStatus(s: FiltroStatus): void {
    this.aplicar(() => this.status.set(s));
  }

  protected alternarAbaixoDoMinimo(evento: Event): void {
    const marcado = (evento.target as HTMLInputElement).checked;
    this.aplicar(() => this.abaixoDoMinimo.set(marcado));
  }

  protected limparFiltros(): void {
    clearTimeout(this.timerBusca);
    this.buscaDigitada.set('');
    this.aplicar(() => {
      this.busca.set('');
      this.tipoId.set(null);
      this.status.set('todos');
      this.abaixoDoMinimo.set(false);
    });
  }

  protected irParaPagina(n: number): void {
    this.numeroPagina.set(n);
  }

  /** Muda um filtro e volta para a primeira página. */
  private aplicar(mudanca: () => void): void {
    mudanca();
    this.numeroPagina.set(0);
  }
}

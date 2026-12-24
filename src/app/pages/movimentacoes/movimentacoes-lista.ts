import { CurrencyPipe, DatePipe, DecimalPipe, NgTemplateOutlet } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';
import { Pagina } from '../../core/models/comum.models';
import {
  FiltroMovimentacoes,
  Movimentacao,
  MovimentacaoAgrupada,
  MovimentacoesService,
  ROTULO_TIPO,
  TIPOS_MOVIMENTACAO,
  TipoMovimentacao,
} from '../../core/movimentacoes/movimentacoes.service';
import { Produto, ProdutosService } from '../../core/produtos/produtos.service';
import { SeletorProduto } from '../../shared/seletor-produto';
import { Pode } from '../../core/auth/pode.directive';
import { Cartoes } from '../../shared/cartoes';

const TAMANHO_PAGINA = 20;
/** Limite de movimentações mostradas ao abrir um grupo. */
const MAXIMO_DETALHES = 500;

/** Um grupo aberto: carregando, com erro ou com as movimentações. */
interface Detalhe {
  itens: Movimentacao[] | null;
  erro: string | null;
}

/** Histórico de movimentações, somadas por dia, produto e tipo (/estoque/movimentacoes?produtoId=...). */
@Component({
  selector: 'app-movimentacoes-lista',
  imports: [Cartoes, RouterLink, DatePipe, DecimalPipe, CurrencyPipe, NgTemplateOutlet, SeletorProduto, Pode],
  templateUrl: './movimentacoes-lista.html',
})
export class MovimentacoesLista {
  private readonly service = inject(MovimentacoesService);
  private readonly produtos = inject(ProdutosService);

  /** Query param opcional: abre já filtrado por um produto. */
  readonly produtoId = input<string>();

  protected readonly tipos = TIPOS_MOVIMENTACAO;
  protected readonly rotuloTipo = ROTULO_TIPO;

  protected readonly pagina = signal<Pagina<MovimentacaoAgrupada> | null>(null);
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

  /** Grupos abertos, pela chave do grupo. */
  protected readonly abertos = signal<Record<string, Detalhe>>({});
  protected readonly maximoDetalhes = MAXIMO_DETALHES;

  protected readonly grupos = computed(() => this.pagina()?.content ?? []);
  protected readonly filtrando = computed(
    () => !!this.produto() || !!this.tipo() || !!this.dataInicio() || !!this.dataFim(),
  );
  protected readonly periodoInvalido = computed(
    () => !!this.dataInicio() && !!this.dataFim() && this.dataFim() < this.dataInicio(),
  );

  // Cancelamento de compra
  protected readonly podeCancelar = inject(AuthService).pode('MOVIMENTACOES_EXCLUIR');
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');
  protected readonly compra = signal<Movimentacao | null>(null);
  protected readonly motivo = signal('');
  protected readonly cancelando = signal(false);
  protected readonly erroCancelar = signal<string | null>(null);

  private readonly filtro = computed<FiltroMovimentacoes>(() => ({
    produtoId: this.produto()?.id ?? null,
    tipo: this.tipo(),
    dataInicio: this.dataInicio() || null,
    dataFim: this.dataFim() || null,
    page: this.numeroPagina(),
    size: TAMANHO_PAGINA,
  }));

  private requisicao?: Subscription;
  private detalhes = new Subscription();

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
      const filtro = this.filtro();
      untracked(() => this.carregar(filtro));
    });

    inject(DestroyRef).onDestroy(() => {
      this.requisicao?.unsubscribe();
      this.detalhes.unsubscribe();
    });
  }

  private carregar(filtro: FiltroMovimentacoes): void {
    this.requisicao?.unsubscribe();
    this.carregando.set(true);
    this.erro.set(null);
    this.requisicao = this.service.listarAgrupadas(filtro).subscribe({
      next: (p) => {
        this.detalhes.unsubscribe();
        this.detalhes = new Subscription();
        this.abertos.set({});
        this.pagina.set(p);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar as movimentações.'));
        this.carregando.set(false);
      },
    });
  }

  protected chave(g: MovimentacaoAgrupada): string {
    return `${g.data}-${g.produtoId}-${g.tipo}`;
  }

  /** Abre ou fecha um grupo, buscando as movimentações dele. */
  protected alternar(g: MovimentacaoAgrupada): void {
    const chave = this.chave(g);
    if (this.abertos()[chave]) {
      this.abertos.update(({ [chave]: _, ...resto }) => resto);
      return;
    }
    this.definirDetalhe(chave, { itens: null, erro: null });
    this.detalhes.add(
      this.service
        .listar({ produtoId: g.produtoId, tipo: g.tipo, dataInicio: g.data, dataFim: g.data, size: MAXIMO_DETALHES })
        .subscribe({
          next: (p) => this.preencherDetalhe(chave, { itens: p.content, erro: null }),
          error: (e) =>
            this.preencherDetalhe(chave, {
              itens: null,
              erro: mensagemDeErro(e, 'Não foi possível carregar as movimentações deste grupo.'),
            }),
        }),
    );
  }

  /** Ignora a resposta se o grupo já foi fechado. */
  private preencherDetalhe(chave: string, detalhe: Detalhe): void {
    if (this.abertos()[chave]) this.definirDetalhe(chave, detalhe);
  }

  private definirDetalhe(chave: string, detalhe: Detalhe): void {
    this.abertos.update((a) => ({ ...a, [chave]: detalhe }));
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

  // ---------- Cancelamento de compra ----------

  protected abrirCancelamento(m: Movimentacao): void {
    this.compra.set(m);
    this.motivo.set('');
    this.erroCancelar.set(null);
    this.dialogo().nativeElement.showModal();
  }

  protected fecharCancelamento(): void {
    this.dialogo().nativeElement.close();
  }

  protected digitarMotivo(evento: Event): void {
    this.motivo.set((evento.target as HTMLTextAreaElement).value);
  }

  protected cancelarCompra(): void {
    const m = this.compra();
    const motivo = this.motivo().trim();
    if (!m || this.cancelando()) return;
    if (!motivo) {
      this.erroCancelar.set('Informe o motivo do cancelamento.');
      return;
    }
    this.cancelando.set(true);
    this.erroCancelar.set(null);
    this.service.cancelarCompra(m.id, motivo).subscribe({
      next: (r) => {
        this.cancelando.set(false);
        this.fecharCancelamento();
        const partes = [`Compra cancelada: o saldo de ${m.produtoNome} passou de ${r.saldoAnterior} para ${r.saldoPosterior}.`];
        if (r.custoRestaurado !== null) {
          partes.push(`O custo voltou para ${r.custoRestaurado.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}.`);
        }
        if (r.precoFornecedorRestaurado) partes.push(`O preço de ${m.fornecedorNome} no cadastro voltou ao anterior.`);
        if (r.conferirPrecos) partes.push('Confira o custo e o preço do fornecedor no cadastro do produto: não foi possível voltar aos anteriores.');
        this.aviso.set(partes.join(' '));
        this.carregar(this.filtro());
        window.scrollTo({ top: 0 });
      },
      error: (e) => {
        this.cancelando.set(false);
        this.erroCancelar.set(mensagemDeErro(e, 'Não foi possível cancelar a compra.'));
      },
    });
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

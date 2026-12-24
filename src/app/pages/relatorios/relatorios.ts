import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, WritableSignal, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { Observable, catchError, defer, map, of, switchMap } from 'rxjs';

import { ROTULO_FORMA } from '../../core/comandas/comandas.service';
import { baixarCsv, dataCsv, dataHoraCsv } from '../../core/csv';
import { FornecedoresService } from '../../core/fornecedores/fornecedores.service';
import { mensagemDeErro } from '../../core/http-erro';
import { ROTULO_UNIDADE } from '../../core/produtos/produtos.service';
import {
  CancelamentosRelatorio,
  ComprasRelatorio,
  EstoqueRelatorio,
  ProdutosVendidosRelatorio,
  RelatoriosService,
  VendasRelatorio,
} from '../../core/relatorios/relatorios.service';
import { TiposProdutoService } from '../../core/tipos-produto/tipos-produto.service';
import { GraficoBarras, PontoGrafico } from '../../shared/grafico-barras';
import { AuthService } from '../../core/auth/auth.service';
import { Cartoes } from '../../shared/cartoes';

export type AbaRelatorio = 'vendas' | 'produtos' | 'estoque' | 'compras' | 'cancelamentos';

/** Estado de uma consulta: carregando, erro ou dados. */
interface Estado<T> {
  carregando: boolean;
  erro: string | null;
  dados: T | null;
}

/** Ponto dos gráficos por período: um dia, ou um mês quando o período passa de MAXIMO_BARRAS_DIA. */
interface PontoPeriodo {
  rotulo: string;
  rotuloCurto: string;
  /** Comandas ou compras. */
  quantidade: number;
  valor: number;
}

/** Acima disso, o gráfico é por mês (barras finas demais não se leem). */
const MAXIMO_BARRAS_DIA = 62;

/** Data local (não UTC) em yyyy-MM-dd. */
function isoLocal(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function deIso(iso: string): Date {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(a, m - 1, d);
}

const DIAS_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const DATA_VALIDA = /^\d{4}-\d{2}-\d{2}$/;

/** Um ponto por dia ou, em períodos longos, por mês. */
function porPeriodo(dias: { data: string; quantidade: number; valor: number }[]): PontoPeriodo[] {
  if (dias.length <= MAXIMO_BARRAS_DIA) {
    return dias.map((d) => {
      const dt = deIso(d.data);
      return {
        rotulo: `${DIAS_SEMANA[dt.getDay()]}, ${dataCsv(d.data)}`,
        rotuloCurto: `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`,
        quantidade: d.quantidade,
        valor: d.valor,
      };
    });
  }
  const meses = new Map<string, PontoPeriodo>();
  for (const d of dias) {
    const dt = deIso(d.data);
    const chave = d.data.slice(0, 7);
    const m = meses.get(chave) ?? {
      rotulo: `${MESES[dt.getMonth()]}/${dt.getFullYear()}`,
      rotuloCurto: `${MESES[dt.getMonth()]}/${String(dt.getFullYear()).slice(2)}`,
      quantidade: 0,
      valor: 0,
    };
    m.quantidade += d.quantidade;
    m.valor = Math.round((m.valor + d.valor) * 100) / 100;
    meses.set(chave, m);
  }
  return [...meses.values()];
}

/**
 * Relatórios (/relatorios/:aba, só ADMIN e GERENTE). O período fica na URL
 * (?dataInicio=&dataFim=), para recarregar ou compartilhar o link mostrando o mesmo relatório.
 */
@Component({
  selector: 'app-relatorios',
  imports: [Cartoes, CurrencyPipe, DatePipe, DecimalPipe, RouterLink, RouterLinkActive, GraficoBarras],
  templateUrl: './relatorios.html',
})
export class Relatorios {
  private readonly service = inject(RelatoriosService);
  private readonly router = inject(Router);

  /** Vem de data.aba da rota. */
  readonly aba = input<AbaRelatorio>('vendas');
  readonly dataInicio = input<string>();
  readonly dataFim = input<string>();
  readonly categoriaId = input<string>();
  readonly abaixo = input<string>();
  readonly fornecedorId = input<string>();

  protected readonly rotuloForma = ROTULO_FORMA;
  protected readonly rotuloUnidade = ROTULO_UNIDADE;
  private readonly auth = inject(AuthService);
  private readonly todasAbas: { id: AbaRelatorio; rotulo: string }[] = [
    { id: 'vendas', rotulo: 'Vendas' },
    { id: 'produtos', rotulo: 'Mais vendidos' },
    { id: 'estoque', rotulo: 'Posição do estoque' },
    { id: 'compras', rotulo: 'Compras' },
    { id: 'cancelamentos', rotulo: 'Cancelamentos e ajustes' },
  ];
  /** Só os relatórios que o perfil pode ver. */
  protected readonly abas = computed(() =>
    this.todasAbas.filter((a) => this.auth.pode(`RELATORIO_${a.id.toUpperCase() as Uppercase<AbaRelatorio>}_CONSULTAR`)),
  );

  protected readonly tipos = toSignal(this.auth.pode('RELATORIO_ESTOQUE_CONSULTAR') ? inject(TiposProdutoService).listar().pipe(catchError(() => of([]))) : of([]), {
    initialValue: [],
  });

  protected readonly fornecedores = toSignal(
    this.auth.pode('RELATORIO_COMPRAS_CONSULTAR')
      ? inject(FornecedoresService).listarTodos().pipe(catchError(() => of([])))
      : of([]),
    { initialValue: [] },
  );

  // ---------- Filtros ----------
  protected readonly hoje = isoLocal(new Date());
  private readonly inicioDoMes = isoLocal(new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  /** Período em vigor (da URL; padrão: mês atual até hoje). */
  protected readonly periodo = computed(() => {
    const ini = this.dataInicio();
    const fim = this.dataFim();
    return ini && fim && DATA_VALIDA.test(ini) && DATA_VALIDA.test(fim)
      ? { dataInicio: ini, dataFim: fim }
      : { dataInicio: this.inicioDoMes, dataFim: this.hoje };
  });
  protected readonly categoria = computed(() => Number(this.categoriaId()) || null);
  protected readonly fornecedor = computed(() => Number(this.fornecedorId()) || null);
  protected readonly somenteAbaixo = computed(() => this.abaixo() === '1');

  /** Rascunho dos campos de data até clicar em "Aplicar". */
  protected readonly rascunhoInicio = signal('');
  protected readonly rascunhoFim = signal('');
  protected readonly erroPeriodo = signal<string | null>(null);

  protected readonly atalhos = [
    { rotulo: 'Hoje', periodo: () => ({ dataInicio: this.hoje, dataFim: this.hoje }) },
    {
      rotulo: '7 dias',
      periodo: () => {
        const d = new Date();
        d.setDate(d.getDate() - 6);
        return { dataInicio: isoLocal(d), dataFim: this.hoje };
      },
    },
    { rotulo: 'Este mês', periodo: () => ({ dataInicio: this.inicioDoMes, dataFim: this.hoje }) },
    {
      rotulo: 'Mês passado',
      periodo: () => {
        const n = new Date();
        return {
          dataInicio: isoLocal(new Date(n.getFullYear(), n.getMonth() - 1, 1)),
          dataFim: isoLocal(new Date(n.getFullYear(), n.getMonth(), 0)),
        };
      },
    },
  ];

  // ---------- Dados ----------
  private readonly consulta = computed(() => ({
    aba: this.aba(),
    periodo: this.periodo(),
    categoria: this.categoria(),
    fornecedor: this.fornecedor(),
    somenteAbaixo: this.somenteAbaixo(),
  }));

  protected readonly vendas = signal<Estado<VendasRelatorio>>({ carregando: false, erro: null, dados: null });
  protected readonly produtos = signal<Estado<ProdutosVendidosRelatorio>>({ carregando: false, erro: null, dados: null });
  protected readonly estoque = signal<Estado<EstoqueRelatorio>>({ carregando: false, erro: null, dados: null });
  protected readonly compras = signal<Estado<ComprasRelatorio>>({ carregando: false, erro: null, dados: null });
  protected readonly cancelamentos = signal<Estado<CancelamentosRelatorio>>({ carregando: false, erro: null, dados: null });

  constructor() {
    effect(() => {
      const p = this.periodo();
      untracked(() => {
        this.rascunhoInicio.set(p.dataInicio);
        this.rascunhoFim.set(p.dataFim);
        this.erroPeriodo.set(null);
      });
    });

    // switchMap: trocar de aba ou período no meio de uma consulta descarta a resposta antiga.
    toObservable(this.consulta)
      .pipe(
        switchMap((c) => {
          switch (c.aba) {
            case 'produtos':
              return this.carregar(this.produtos, this.service.produtosVendidos(c.periodo));
            case 'estoque':
              return this.carregar(this.estoque, this.service.estoque(c.categoria, c.somenteAbaixo));
            case 'compras':
              return this.carregar(this.compras, this.service.compras(c.periodo, c.fornecedor));
            case 'cancelamentos':
              return this.carregar(this.cancelamentos, this.service.cancelamentos(c.periodo));
            default:
              return this.carregar(this.vendas, this.service.vendas(c.periodo));
          }
        }),
        takeUntilDestroyed(),
      )
      .subscribe();
  }

  /** Marca "carregando" (mantendo os dados anteriores na tela) e guarda o resultado ou o erro. */
  private carregar<T>(alvo: WritableSignal<Estado<T>>, req: Observable<T>): Observable<unknown> {
    return defer(() => {
      alvo.update((s) => ({ ...s, carregando: true, erro: null }));
      return req.pipe(
        map((dados) => alvo.set({ carregando: false, erro: null, dados })),
        catchError((e) => {
          alvo.update((s) => ({ ...s, carregando: false, erro: mensagemDeErro(e, 'Não foi possível gerar o relatório.') }));
          return of(null);
        }),
      );
    });
  }

  // ---------- Filtros: ações ----------

  protected aplicarPeriodo(): void {
    const ini = this.rascunhoInicio();
    const fim = this.rascunhoFim();
    if (!ini || !fim) {
      this.erroPeriodo.set('Informe as duas datas.');
      return;
    }
    if (fim < ini) {
      this.erroPeriodo.set('A data final é anterior à inicial.');
      return;
    }
    if ((deIso(fim).getTime() - deIso(ini).getTime()) / 86_400_000 + 1 > 367) {
      this.erroPeriodo.set('Escolha um período de até um ano.');
      return;
    }
    this.navegar({ dataInicio: ini, dataFim: fim });
  }

  protected usarAtalho(periodo: { dataInicio: string; dataFim: string }): void {
    this.navegar(periodo);
  }

  protected atalhoAtivo(periodo: { dataInicio: string; dataFim: string }): boolean {
    const p = this.periodo();
    return p.dataInicio === periodo.dataInicio && p.dataFim === periodo.dataFim;
  }

  protected filtrar(mudanca: { categoriaId?: string | null; abaixo?: string | null; fornecedorId?: string | null }): void {
    this.navegar(mudanca);
  }

  private navegar(queryParams: Record<string, string | null>): void {
    this.router.navigate([], { queryParams, queryParamsHandling: 'merge', replaceUrl: true });
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected marcado(evento: Event): boolean {
    return (evento.target as HTMLInputElement).checked;
  }

  protected imprimir(): void {
    window.print();
  }

  // ---------- Vendas: gráfico ----------

  protected readonly pontosVendas = computed(() =>
    porPeriodo((this.vendas().dados?.porDia ?? []).map((d) => ({ data: d.data, quantidade: d.comandas, valor: d.faturamento }))),
  );
  protected readonly porMes = computed(() => (this.vendas().dados?.porDia.length ?? 0) > MAXIMO_BARRAS_DIA);
  /** Pontos do gráfico por dia/mês. */
  protected readonly graficoVendas = computed<PontoGrafico[]>(() =>
    this.pontosVendas().map((p) => ({
      rotulo: p.rotulo,
      rotuloCurto: p.rotuloCurto,
      valor: p.valor,
      detalhe: `${p.quantidade} ${p.quantidade === 1 ? 'comanda' : 'comandas'}`,
    })),
  );

  // ---------- Vendas: gráfico por hora ----------

  protected readonly medidasHora = [
    { v: 'faturamento' as const, r: 'Faturamento' },
    { v: 'comandas' as const, r: 'Comandas' },
  ];
  protected readonly medidaHora = signal<'faturamento' | 'comandas'>('faturamento');

  protected readonly graficoHoras = computed<PontoGrafico[]>(() => {
    const porFaturamento = this.medidaHora() === 'faturamento';
    return (this.vendas().dados?.porHora ?? []).map((h) => ({
      rotulo: `${h.hora}h às ${h.hora}h59`,
      rotuloCurto: `${h.hora}h`,
      valor: porFaturamento ? h.faturamento : h.comandas,
      detalhe: porFaturamento
        ? `${h.comandas} ${h.comandas === 1 ? 'comanda' : 'comandas'}`
        : h.faturamento.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
    }));
  });

  /** Faixa de hora com maior valor na medida escolhida (ex.: "20h às 20h59"). */
  protected readonly horaDePico = computed(() => {
    const pontos = this.graficoHoras();
    const max = Math.max(0, ...pontos.map((p) => p.valor));
    return max > 0 ? (pontos.find((p) => p.valor === max)?.rotulo ?? null) : null;
  });

  protected readonly totalRecebido = computed(() =>
    (this.vendas().dados?.porForma ?? []).reduce((s, f) => s + f.valor, 0),
  );

  // ---------- Compras ----------

  protected readonly comprasPorMes = computed(() => (this.compras().dados?.porDia.length ?? 0) > MAXIMO_BARRAS_DIA);
  protected readonly graficoCompras = computed<PontoGrafico[]>(() =>
    porPeriodo(
      (this.compras().dados?.porDia ?? []).map((d) => ({ data: d.data, quantidade: d.compras, valor: d.total })),
    ).map((p) => ({
      rotulo: p.rotulo,
      rotuloCurto: p.rotuloCurto,
      valor: p.valor,
      detalhe: `${p.quantidade} ${p.quantidade === 1 ? 'compra' : 'compras'}`,
    })),
  );

  /** Quantos produtos ficaram mais caros e mais baratos. */
  protected readonly variacoes = computed(() => {
    const v = (this.compras().dados?.porProduto ?? []).map((p) => p.variacaoPercentual ?? 0);
    return { altas: v.filter((x) => x > 0).length, quedas: v.filter((x) => x < 0).length };
  });

  // ---------- Cancelamentos ----------

  protected estornadas(r: CancelamentosRelatorio): number {
    return r.comandas.filter((c) => c.estornada).length;
  }

  protected valorRetirado(r: CancelamentosRelatorio): number {
    return r.itensRetirados.reduce((s, i) => s + i.valorRetirado, 0);
  }

  // ---------- CSV ----------

  private sufixo(): string {
    const p = this.periodo();
    return `${p.dataInicio}_a_${p.dataFim}`;
  }

  protected exportar(): void {
    switch (this.aba()) {
      case 'vendas': {
        const v = this.vendas().dados;
        if (!v) return;
        // Por dia e, abaixo, por hora do dia (coluna "Período" serve às duas).
        baixarCsv(
          `vendas_${this.sufixo()}`,
          ['Período', 'Comandas', 'Faturamento (R$)'],
          [
            ...v.porDia.map((d) => [dataCsv(d.data), d.comandas, d.faturamento]),
            [],
            ['Por hora do dia (todos os dias do período)'],
            ...v.porHora.map((h) => [`${h.hora}h`, h.comandas, h.faturamento]),
          ],
        );
        return;
      }
      case 'produtos': {
        const r = this.produtos().dados;
        if (!r) return;
        baixarCsv(
          `mais-vendidos_${this.sufixo()}`,
          ['Posição', 'SKU', 'Produto', 'Tipo', 'Unidade', 'Quantidade', 'Faturamento (R$)', 'Custo (R$)', 'Margem (R$)', 'Margem (%)'],
          r.produtos.map((p, i) => [
            i + 1, p.sku, p.nome, p.categoria, ROTULO_UNIDADE[p.unidade], p.quantidade,
            p.faturamento, p.custoEstimado, p.margem, p.margemPercentual,
          ]),
        );
        return;
      }
      case 'estoque': {
        const r = this.estoque().dados;
        if (!r) return;
        baixarCsv(
          `estoque_${this.hoje}`,
          ['SKU', 'Produto', 'Tipo', 'Unidade', 'Saldo', 'Mínimo', 'Ideal', 'Precisa repor', 'Comprar', 'Preço de custo (R$)', 'Preço de venda (R$)', 'Valor a custo (R$)', 'Valor a venda (R$)'],
          r.itens.map((p) => [
            p.sku, p.nome, p.categoria, ROTULO_UNIDADE[p.unidade], p.quantidade, p.estoqueMinimo,
            p.estoqueIdeal, p.abaixoDoMinimo, p.sugestaoReposicao, p.precoCusto, p.precoVenda, p.valorCusto, p.valorVenda,
          ]),
        );
        return;
      }
      case 'compras': {
        const r = this.compras().dados;
        if (!r) return;
        baixarCsv(
          `compras_${this.sufixo()}`,
          ['Data', 'Fornecedor', 'SKU', 'Produto', 'Unidade', 'Quantidade', 'Embalagens', 'Unid. por embalagem', 'Preço da embalagem (R$)', 'Preço por unidade (R$)', 'Total (R$)', 'Documento'],
          r.itens.map((i) => [
            dataHoraCsv(i.data), i.fornecedor, i.sku, i.produto, ROTULO_UNIDADE[i.unidade], i.quantidade,
            i.quantidade / i.unidadesPorEmbalagem, i.unidadesPorEmbalagem, i.precoEmbalagem, i.precoUnitario, i.total, i.documento,
          ]),
        );
        return;
      }
      case 'cancelamentos': {
        const r = this.cancelamentos().dados;
        if (!r) return;
        // Um arquivo só, com uma coluna "Tipo" para separar as três listas.
        const linhas = [
          ...r.comandas.map((c) => [
            c.estornada ? 'Venda estornada' : 'Comanda cancelada', dataHoraCsv(c.canceladaEm),
            c.tipo === 'BALCAO' ? `Balcão ${c.numero}` : `Comanda ${c.numero}`,
            null, null, null, c.valor, c.motivo, c.canceladaPor,
          ]),
          ...r.itensRetirados.map((i) => [
            i.quantidadeNova === 0 ? 'Item cancelado' : 'Item diminuído', dataHoraCsv(i.quando), `Comanda ${i.numeroComanda}`,
            i.produto, i.quantidadeAnterior, i.quantidadeNova, i.valorRetirado, null, i.usuario,
          ]),
          ...r.ajustes.map((a) => [
            'Ajuste de estoque', dataHoraCsv(a.data), null, `${a.sku} ${a.produto}`, a.saldoAnterior, a.saldoPosterior,
            a.valorCusto, a.observacao, null,
          ]),
          ...r.compras.map((c) => [
            'Compra cancelada', dataHoraCsv(c.canceladaEm), null, `${c.produto} (${c.fornecedor})`, c.quantidade, 0,
            c.total, c.motivo, c.canceladaPor,
          ]),
        ];
        baixarCsv(
          `cancelamentos-ajustes_${this.sufixo()}`,
          ['Tipo', 'Data', 'Comanda', 'Produto', 'Qtd. antes', 'Qtd. depois', 'Valor (R$)', 'Motivo / observação', 'Usuário'],
          linhas,
        );
        return;
      }
    }
  }

  protected readonly podeExportar = computed(() => {
    switch (this.aba()) {
      case 'vendas':
        return !!this.vendas().dados;
      case 'produtos':
        return !!this.produtos().dados?.produtos.length;
      case 'estoque':
        return !!this.estoque().dados?.itens.length;
      case 'compras':
        return !!this.compras().dados?.itens.length;
      default: {
        const r = this.cancelamentos().dados;
        return !!r && r.comandas.length + r.itensRetirados.length + r.ajustes.length + r.compras.length > 0;
      }
    }
  });
}

import { DatePipe } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  Alerta,
  AlertasService,
  COR_IMPORTANCIA,
  FiltroAlertas,
  IMPORTANCIAS,
  ImportanciaAlerta,
  PERIODICIDADES,
  PeriodicidadeAlerta,
  ROTULO_IMPORTANCIA,
  ROTULO_PERIODICIDADE,
  SituacaoAlerta,
} from '../../core/alertas/alertas.service';
import { mensagemDeErro } from '../../core/http-erro';
import { Pagina } from '../../core/models/comum.models';
import { AuthService } from '../../core/auth/auth.service';
import { AlertaReposicaoService } from '../../core/produtos/alerta-reposicao.service';
import { Cartoes } from '../../shared/cartoes';
import { telaPequena } from '../../shared/tela';

const TAMANHO_PAGINA = 20;
const ESPERA_BUSCA_MS = 300;

const ORDENACOES = {
  IMPORTANTES: { rotulo: 'Mais importantes primeiro', ordem: 'IMPORTANCIA', direcao: 'DESC' },
  MENOS_IMPORTANTES: { rotulo: 'Menos importantes primeiro', ordem: 'IMPORTANCIA', direcao: 'ASC' },
  RECENTES: { rotulo: 'Mais recentes primeiro', ordem: 'DATA', direcao: 'DESC' },
  ANTIGOS: { rotulo: 'Mais antigos primeiro', ordem: 'DATA', direcao: 'ASC' },
} as const;
type Ordenacao = keyof typeof ORDENACOES;

/** /estoque/alertas: consulta e configuração dos alertas de estoque (ADMIN e GERENTE). */
@Component({
  selector: 'app-alertas-lista',
  imports: [Cartoes, DatePipe, RouterLink],
  templateUrl: './alertas-lista.html',
})
export class AlertasLista {
  protected readonly auth = inject(AuthService);
  private readonly service = inject(AlertasService);
  private readonly indicadores = inject(AlertaReposicaoService);

  /** No celular os filtros ficam lado a lado, com textos mais curtos. */
  protected readonly telaPequena = telaPequena;
  protected readonly importancias = IMPORTANCIAS;
  protected readonly periodicidades = PERIODICIDADES;
  protected readonly rotuloImportancia = ROTULO_IMPORTANCIA;
  protected readonly rotuloPeriodicidade = ROTULO_PERIODICIDADE;
  protected readonly cor = COR_IMPORTANCIA;
  protected readonly ordenacoes = Object.entries(ORDENACOES).map(([valor, o]) => ({ valor, rotulo: o.rotulo }));

  protected readonly pagina = signal<Pagina<Alerta> | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Alertas com alteração em andamento. */
  protected readonly salvando = signal<ReadonlySet<number>>(new Set());

  // Filtros
  protected readonly busca = signal('');
  protected readonly importancia = signal<ImportanciaAlerta | null>(null);
  protected readonly situacao = signal<SituacaoAlerta | null>('ABERTO');
  protected readonly ativo = signal<boolean | null>(null);
  protected readonly ordenacao = signal<Ordenacao>('IMPORTANTES');
  protected readonly numeroPagina = signal(0);

  protected readonly alertas = computed(() => this.pagina()?.content ?? []);
  protected readonly filtrando = computed(
    () => !!this.busca() || !!this.importancia() || this.situacao() !== 'ABERTO' || this.ativo() !== null,
  );

  private requisicao?: Subscription;
  private esperaBusca?: ReturnType<typeof setTimeout>;

  constructor() {
    // Recarrega sempre que um filtro, a ordem ou a página mudar.
    effect(() => {
      const { ordem, direcao } = ORDENACOES[this.ordenacao()];
      const filtro: FiltroAlertas = {
        busca: this.busca(),
        importancia: this.importancia(),
        situacao: this.situacao(),
        ativo: this.ativo(),
        ordem,
        direcao,
        page: this.numeroPagina(),
        size: TAMANHO_PAGINA,
      };
      untracked(() => this.carregar(filtro));
    });

    inject(DestroyRef).onDestroy(() => {
      this.requisicao?.unsubscribe();
      clearTimeout(this.esperaBusca);
    });
  }

  private carregar(filtro: FiltroAlertas): void {
    this.requisicao?.unsubscribe();
    this.carregando.set(true);
    this.erro.set(null);
    this.requisicao = this.service.listar(filtro).subscribe({
      next: (p) => {
        this.pagina.set(p);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os alertas.'));
        this.carregando.set(false);
      },
    });
  }

  // ---------- Filtros ----------

  protected digitarBusca(evento: Event): void {
    const v = (evento.target as HTMLInputElement).value.trim();
    clearTimeout(this.esperaBusca);
    this.esperaBusca = setTimeout(() => this.aplicar(() => this.busca.set(v)), ESPERA_BUSCA_MS);
  }

  protected escolherImportancia(evento: Event): void {
    this.aplicar(() => this.importancia.set((this.valor(evento) || null) as ImportanciaAlerta | null));
  }

  protected escolherSituacao(evento: Event): void {
    this.aplicar(() => this.situacao.set((this.valor(evento) || null) as SituacaoAlerta | null));
  }

  protected escolherAtivo(evento: Event): void {
    const v = this.valor(evento);
    this.aplicar(() => this.ativo.set(v ? v === 'true' : null));
  }

  protected escolherOrdenacao(evento: Event): void {
    this.aplicar(() => this.ordenacao.set(this.valor(evento) as Ordenacao));
  }

  protected limparFiltros(campoBusca: HTMLInputElement): void {
    clearTimeout(this.esperaBusca);
    campoBusca.value = '';
    this.aplicar(() => {
      this.busca.set('');
      this.importancia.set(null);
      this.situacao.set('ABERTO');
      this.ativo.set(null);
    });
  }

  protected irParaPagina(n: number): void {
    this.numeroPagina.set(n);
  }

  // ---------- Ações ----------

  protected alternarAtivo(a: Alerta, evento: Event): void {
    const campo = evento.target as HTMLInputElement;
    this.configurar(a, campo.checked, a.periodicidade, () => (campo.checked = a.ativo));
  }

  protected escolherPeriodicidade(a: Alerta, evento: Event): void {
    const campo = evento.target as HTMLSelectElement;
    this.configurar(a, a.ativo, campo.value as PeriodicidadeAlerta, () => (campo.value = a.periodicidade));
  }

  /** `desfazer` devolve o campo ao valor anterior se o backend recusar. */
  private configurar(a: Alerta, ativo: boolean, periodicidade: PeriodicidadeAlerta, desfazer: () => void): void {
    this.iniciar(a);
    this.service.configurar(a.id, { ativo, periodicidade }).subscribe({
      next: (novo) => {
        this.concluir(novo);
        // Ligar ou desligar muda a quantidade mostrada no menu.
        if (novo.ativo !== a.ativo) this.indicadores.atualizar(true);
      },
      error: (e) => {
        desfazer();
        this.falhar(a, e, 'Não foi possível salvar a configuração.');
      },
    });
  }

  protected descartar(a: Alerta): void {
    this.iniciar(a);
    this.service.descartar([a.id]).subscribe({
      next: () => this.concluir({ ...a, descartadoEm: new Date().toISOString() }),
      error: (e) => this.falhar(a, e, 'Não foi possível descartar.'),
    });
  }

  protected restaurar(a: Alerta): void {
    this.iniciar(a);
    this.service.restaurar(a.id).subscribe({
      next: (novo) => this.concluir(novo),
      error: (e) => this.falhar(a, e, 'Não foi possível restaurar.'),
    });
  }

  private iniciar(a: Alerta): void {
    this.erro.set(null);
    this.salvando.update((s) => new Set(s).add(a.id));
  }

  private concluir(novo: Alerta): void {
    this.liberar(novo.id);
    this.pagina.update((p) => p && { ...p, content: p.content.map((x) => (x.id === novo.id ? novo : x)) });
  }

  private falhar(a: Alerta, e: unknown, padrao: string): void {
    this.liberar(a.id);
    this.erro.set(mensagemDeErro(e, padrao));
  }

  private liberar(id: number): void {
    this.salvando.update((s) => new Set([...s].filter((x) => x !== id)));
  }

  private valor(evento: Event): string {
    return (evento.target as HTMLSelectElement).value;
  }

  /** Muda um filtro e volta para a primeira página. */
  private aplicar(mudanca: () => void): void {
    mudanca();
    this.numeroPagina.set(0);
  }
}

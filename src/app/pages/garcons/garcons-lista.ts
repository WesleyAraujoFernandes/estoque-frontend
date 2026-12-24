import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Garcom, GarconsService, ROTULO_DIA, ROTULO_TURNO } from '../../core/garcons/garcons.service';
import { mensagemDeErro } from '../../core/http-erro';
import { Pode } from '../../core/auth/pode.directive';
import { Cartoes } from '../../shared/cartoes';

type FiltroStatus = 'todos' | 'ativos' | 'inativos';

/** /cadastros/garcons (ADMIN e GERENTE). */
@Component({
  selector: 'app-garcons-lista',
  imports: [Cartoes, CurrencyPipe, DecimalPipe, RouterLink, Pode],
  templateUrl: './garcons-lista.html',
})
export class GarconsLista {
  private readonly service = inject(GarconsService);

  protected readonly rotuloTurno = ROTULO_TURNO;

  protected readonly garcons = signal<Garcom[]>([]);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Mensagem vinda do formulário depois de salvar (history.state). */
  protected readonly aviso = signal<string | null>(history.state?.mensagem ?? null);

  protected readonly busca = signal('');
  protected readonly filtroStatus = signal<FiltroStatus>('todos');

  protected readonly filtrados = computed(() => {
    const termo = normalizar(this.busca());
    const status = this.filtroStatus();
    return this.garcons().filter(
      (g) =>
        (!termo || normalizar(g.nome).includes(termo)) &&
        (status === 'todos' || (status === 'ativos' ? g.ativo : !g.ativo)),
    );
  });
  protected readonly totalAtivos = computed(() => this.garcons().filter((g) => g.ativo).length);

  constructor() {
    if (history.state?.mensagem) history.replaceState({ ...history.state, mensagem: null }, '');
    this.service.listarTodos().subscribe({
      next: (lista) => {
        this.garcons.set(lista);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os garçons.'));
        this.carregando.set(false);
      },
    });
  }

  /** "Seg, Qua, Sex" ou "Todos os dias". */
  protected dias(g: Garcom): string {
    return g.diasTrabalho.length === 7
      ? 'Todos os dias'
      : g.diasTrabalho.map((d) => ROTULO_DIA[d].slice(0, 3)).join(', ');
  }

  protected temComissaoPropria(g: Garcom): boolean {
    return Object.keys(g.comissoesPorTurno).length > 0 || Object.keys(g.comissoesPorDia).length > 0;
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

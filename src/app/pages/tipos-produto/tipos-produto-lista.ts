import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { mensagemDeErro } from '../../core/http-erro';
import { TipoProduto, TiposProdutoService } from '../../core/tipos-produto/tipos-produto.service';
import { Pode } from '../../core/auth/pode.directive';
import { Cartoes } from '../../shared/cartoes';

@Component({
  selector: 'app-tipos-produto-lista',
  imports: [Cartoes, RouterLink, DatePipe, Pode],
  templateUrl: './tipos-produto-lista.html',
})
export class TiposProdutoLista {
  private readonly service = inject(TiposProdutoService);

  protected readonly tipos = signal<TipoProduto[]>([]);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Mensagem vinda do formulário depois de salvar ou excluir (history.state). */
  protected readonly aviso = signal<string | null>(history.state?.mensagem ?? null);

  protected readonly busca = signal('');

  protected readonly filtrados = computed(() => {
    const termo = normalizar(this.busca());
    if (!termo) return this.tipos();
    return this.tipos().filter(
      (t) => normalizar(t.nome).includes(termo) || normalizar(t.descricao ?? '').includes(termo),
    );
  });

  constructor() {
    // Limpa o aviso do histórico para não reaparecer ao recarregar a página.
    if (history.state?.mensagem) history.replaceState({ ...history.state, mensagem: null }, '');
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.service.listar().subscribe({
      next: (lista) => {
        this.tipos.set(lista);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os tipos de produto.'));
        this.carregando.set(false);
      },
    });
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

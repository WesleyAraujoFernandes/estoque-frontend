import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Fornecedor, FornecedoresService } from '../../core/fornecedores/fornecedores.service';
import { formatarCnpj, formatarTelefone, somenteDigitos } from '../../core/formatos';
import { mensagemDeErro } from '../../core/http-erro';
import { Pode } from '../../core/auth/pode.directive';
import { Cartoes } from '../../shared/cartoes';

type FiltroStatus = 'todos' | 'ativos' | 'inativos';

@Component({
  selector: 'app-fornecedores-lista',
  imports: [Cartoes, RouterLink, Pode],
  templateUrl: './fornecedores-lista.html',
})
export class FornecedoresLista {
  private readonly service = inject(FornecedoresService);

  protected readonly formatarCnpj = formatarCnpj;
  protected readonly formatarTelefone = formatarTelefone;

  protected readonly fornecedores = signal<Fornecedor[]>([]);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Mensagem vinda do formulário depois de salvar ou excluir (history.state). */
  protected readonly aviso = signal<string | null>(history.state?.mensagem ?? null);

  protected readonly busca = signal('');
  protected readonly filtroStatus = signal<FiltroStatus>('todos');

  protected readonly filtrados = computed(() => {
    const termo = normalizar(this.busca());
    const digitos = somenteDigitos(this.busca());
    const status = this.filtroStatus();
    return this.fornecedores().filter(
      (f) =>
        (!termo ||
          normalizar(f.nome).includes(termo) ||
          normalizar(f.nomeContato ?? '').includes(termo) ||
          normalizar(f.email ?? '').includes(termo) ||
          (digitos.length >= 3 && (f.cnpj ?? '').includes(digitos))) &&
        (status === 'todos' || (status === 'ativos' ? f.ativo : !f.ativo)),
    );
  });

  protected readonly totalAtivos = computed(() => this.fornecedores().filter((f) => f.ativo).length);

  constructor() {
    if (history.state?.mensagem) history.replaceState({ ...history.state, mensagem: null }, '');
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.service.listarTodos().subscribe({
      next: (lista) => {
        this.fornecedores.set(lista);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os fornecedores.'));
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

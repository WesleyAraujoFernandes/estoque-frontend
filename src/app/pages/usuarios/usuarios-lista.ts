import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';
import { Usuario } from '../../core/models/auth.models';
import { UsuariosService } from '../../core/usuarios/usuarios.service';
import { Cartoes } from '../../shared/cartoes';

type FiltroStatus = 'todos' | 'ativos' | 'inativos';

@Component({
  selector: 'app-usuarios-lista',
  imports: [Cartoes, RouterLink, DatePipe],
  templateUrl: './usuarios-lista.html',
})
export class UsuariosLista {
  private readonly service = inject(UsuariosService);
  protected readonly idLogado = inject(AuthService).usuario()?.id;

  protected readonly usuarios = signal<Usuario[]>([]);
  /** Ids de quem usa a verificação em duas etapas. */
  protected readonly comVerificacao = signal<ReadonlySet<number>>(new Set());
  /** Perfis em uso, para o filtro. */
  protected readonly perfis = computed(() => [...new Set(this.usuarios().map((u) => u.perfil))].sort());
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Mensagem vinda do formulário depois de salvar (history.state). */
  protected readonly aviso = signal<string | null>(history.state?.mensagem ?? null);

  protected readonly busca = signal('');
  protected readonly filtroStatus = signal<FiltroStatus>('todos');
  protected readonly filtroPerfil = signal('');

  protected readonly filtrados = computed(() => {
    const termo = normalizar(this.busca());
    const status = this.filtroStatus();
    const perfil = this.filtroPerfil();
    return this.usuarios().filter(
      (u) =>
        (!termo || normalizar(u.nome).includes(termo) || normalizar(u.email).includes(termo)) &&
        (status === 'todos' || (status === 'ativos' ? u.ativo : !u.ativo)) &&
        (!perfil || u.perfil === perfil),
    );
  });

  protected readonly totalAtivos = computed(() => this.usuarios().filter((u) => u.ativo).length);

  constructor() {
    // Limpa o aviso do histórico para não reaparecer ao recarregar a página.
    if (history.state?.mensagem) history.replaceState({ ...history.state, mensagem: null }, '');
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    // Só um complemento: se falhar, a lista aparece sem essa indicação
    this.service.comVerificacao().subscribe({
      next: (ids) => this.comVerificacao.set(new Set(ids)),
      error: () => this.comVerificacao.set(new Set()),
    });
    this.service.listar().subscribe({
      next: (lista) => {
        this.usuarios.set(lista);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os usuários.'));
        this.carregando.set(false);
      },
    });
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement | HTMLSelectElement).value;
  }
}

function normalizar(texto: string): string {
  return texto.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase().trim();
}

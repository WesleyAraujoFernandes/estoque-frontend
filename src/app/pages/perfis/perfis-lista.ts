import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { mensagemDeErro } from '../../core/http-erro';
import { Perfil, PerfisService } from '../../core/perfis/perfis.service';
import { Cartoes } from '../../shared/cartoes';

@Component({
  selector: 'app-perfis-lista',
  imports: [Cartoes, RouterLink],
  templateUrl: './perfis-lista.html',
})
export class PerfisLista {
  protected readonly perfis = signal<Perfil[]>([]);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  /** Mensagem vinda do formulário depois de salvar ou excluir (history.state). */
  protected readonly aviso = signal<string | null>(history.state?.mensagem ?? null);

  constructor() {
    if (history.state?.mensagem) history.replaceState({ ...history.state, mensagem: null }, '');
    inject(PerfisService)
      .listar()
      .subscribe({
        next: (lista) => {
          this.perfis.set(lista);
          this.carregando.set(false);
        },
        error: (e) => {
          this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os perfis de acesso.'));
          this.carregando.set(false);
        },
      });
  }

  protected acesso(p: Perfil): string {
    if (p.admin) return 'Acesso total';
    const n = Object.keys(p.permissoes).length;
    return n === 0 ? 'Sem acesso' : n === 1 ? '1 módulo' : `${n} módulos`;
  }
}

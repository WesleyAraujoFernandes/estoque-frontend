import { Directive, TemplateRef, ViewContainerRef, computed, effect, inject, input, untracked } from '@angular/core';

import { Permissao } from '../models/auth.models';
import { AuthService } from './auth.service';

/**
 * Mostra o elemento só para quem tem a permissão (ou uma delas).
 * Uso: <button *pode="'PRODUTOS_INCLUIR'"> ou *pode="['PRODUTOS_ALTERAR', 'PRODUTOS_EXCLUIR']"
 * É só visual: quem recusa a operação é a API.
 */
@Directive({ selector: '[pode]' })
export class Pode {
  private readonly auth = inject(AuthService);
  private readonly modelo = inject(TemplateRef);
  private readonly lugar = inject(ViewContainerRef);

  readonly pode = input.required<Permissao | Permissao[]>();
  private readonly permitido = computed(() => this.auth.pode(...[this.pode()].flat()));

  constructor() {
    effect(() => {
      const mostrar = this.permitido();
      untracked(() => {
        this.lugar.clear();
        if (mostrar) this.lugar.createEmbeddedView(this.modelo);
      });
    });
  }
}

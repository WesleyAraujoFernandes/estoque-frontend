import { Component, inject } from '@angular/core';

import { AuthService } from '../../core/auth/auth.service';
import { GarcomExtrato } from './garcom-extrato';

/** O garçom consulta o próprio acerto do mês (/meu-extrato). */
@Component({
  selector: 'app-meu-extrato',
  imports: [GarcomExtrato],
  template: `
    <div class="mx-auto max-w-2xl">
      <p class="text-sm text-slate-500">Atendimento</p>
      <h1 class="text-2xl font-semibold text-slate-900">Meu extrato</h1>
      <p class="mt-1 text-sm text-slate-500">{{ garcom()?.nome }}</p>
      <app-garcom-extrato />
    </div>
  `,
})
export class MeuExtrato {
  private readonly auth = inject(AuthService);
  protected readonly garcom = () => this.auth.usuario()?.garcom;
}

import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';

import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';
import { DashboardResumo } from '../../core/models/dashboard.models';

/** Tela inicial após o login: saudação + resumo de GET /api/dashboard/resumo. */
@Component({
  selector: 'app-inicio',
  imports: [CurrencyPipe, DecimalPipe],
  templateUrl: './inicio.html',
})
export class Inicio {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);

  protected readonly resumo = signal<DashboardResumo | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);

  protected readonly primeiroNome = computed(() => this.auth.usuario()?.nome.split(' ')[0] ?? '');
  protected readonly saudacao = computed(() => {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  });

  constructor() {
    this.carregar();
  }

  protected carregar(): void {
    this.carregando.set(true);
    this.erro.set(null);
    this.http.get<DashboardResumo>(`${environment.apiUrl}/dashboard/resumo`).subscribe({
      next: (r) => {
        this.resumo.set(r);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar o resumo.'));
        this.carregando.set(false);
      },
    });
  }
}

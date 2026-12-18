import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';

import { environment } from '../../../environments/environment';
import { DashboardResumo } from '../models/dashboard.models';

/** De quanto em quanto tempo reconsulta sozinho (com a aba visível). */
const INTERVALO_MS = 60_000;
/** Intervalo mínimo entre consultas pedidas pela navegação. */
const INTERVALO_MINIMO_MS = 15_000;

/**
 * Quantos produtos ativos estão no estoque mínimo ou abaixo, para o indicador discreto do menu.
 * Atualiza a cada minuto e quando o usuário troca de tela (no máximo a cada 15 s).
 * Falhas são ignoradas: o indicador só some até a próxima consulta dar certo.
 */
@Injectable({ providedIn: 'root' })
export class AlertaReposicaoService {
  private readonly http = inject(HttpClient);

  private readonly _quantidade = signal(0);
  readonly quantidade = this._quantidade.asReadonly();

  private timer?: ReturnType<typeof setInterval>;
  private ultimaConsulta = 0;

  /** Começa a acompanhar (chamado pela moldura das telas logadas). */
  iniciar(): void {
    if (this.timer) return;
    this.atualizar(true);
    this.timer = setInterval(() => {
      if (document.visibilityState === 'visible') this.atualizar(true);
    }, INTERVALO_MS);
  }

  /** Para de acompanhar (logout / saída da moldura). */
  parar(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this._quantidade.set(0);
  }

  /** Reconsulta; sem `forcar`, ignora se a última consulta foi há menos de 15 s. */
  atualizar(forcar = false): void {
    const agora = Date.now();
    if (!forcar && agora - this.ultimaConsulta < INTERVALO_MINIMO_MS) return;
    this.ultimaConsulta = agora;
    this.http.get<DashboardResumo>(`${environment.apiUrl}/dashboard/resumo`).subscribe({
      next: (r) => this._quantidade.set(r.produtosAbaixoDoMinimo),
      error: () => {},
    });
  }
}

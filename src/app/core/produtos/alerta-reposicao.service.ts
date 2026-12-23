import { HttpClient } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AlertasService } from '../alertas/alertas.service';
import { AuthService } from '../auth/auth.service';
import { AvisoPendente, AvisosEstoqueService } from '../avisos/avisos-estoque.service';
import { DashboardResumo } from '../models/dashboard.models';

/** De quanto em quanto tempo reconsulta sozinho (com a aba visível). */
const INTERVALO_MS = 60_000;
/** Intervalo mínimo entre consultas pedidas pela navegação. */
const INTERVALO_MINIMO_MS = 15_000;

/**
 * Quantos produtos ativos estão no estoque mínimo ou abaixo e quantos estão sem estoque,
 * para os indicadores discretos do menu. Para quem consulta os alertas, também quantos estão em aberto.
 * Atualiza a cada minuto e quando o usuário troca de tela (no máximo a cada 15 s).
 * Falhas são ignoradas: o indicador só some até a próxima consulta dar certo.
 */
@Injectable({ providedIn: 'root' })
export class AlertaReposicaoService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly avisos = inject(AvisosEstoqueService);
  private readonly alertas = inject(AlertasService);

  private readonly _quantidade = signal(0);
  /** No estoque mínimo ou abaixo (inclui os sem estoque). */
  readonly quantidade = this._quantidade.asReadonly();
  private readonly _semEstoque = signal(0);
  /** Com saldo zero. */
  readonly semEstoque = this._semEstoque.asReadonly();

  private readonly _alertasAbertos = signal(0);
  /** Alertas em aberto e ligados, descartados ou não. */
  readonly alertasAbertos = this._alertasAbertos.asReadonly();

  private readonly _avisoPendente = signal<AvisoPendente | null>(null);
  /** Aviso de estoque baixo enviado ao usuário e ainda não confirmado. */
  readonly avisoPendente = this._avisoPendente.asReadonly();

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
    this._semEstoque.set(0);
    this._alertasAbertos.set(0);
    this._avisoPendente.set(null);
  }

  /** Reconsulta; sem `forcar`, ignora se a última consulta foi há menos de 15 s. */
  atualizar(forcar = false): void {
    const agora = Date.now();
    if (!forcar && agora - this.ultimaConsulta < INTERVALO_MINIMO_MS) return;
    this.ultimaConsulta = agora;
    if (this.auth.pode('PRODUTOS_CONSULTAR')) {
      this.http.get<DashboardResumo>(`${environment.apiUrl}/dashboard/resumo`).subscribe({
        next: (r) => {
          this._quantidade.set(r.produtosAbaixoDoMinimo);
          // Backend antigo não manda o campo: sem indicador até ser atualizado.
          this._semEstoque.set(r.produtosSemEstoque ?? 0);
        },
        error: () => {},
      });
    }
    if (this.auth.pode('ALERTAS_CONSULTAR')) {
      this.alertas.listar({ situacao: 'ABERTO', ativo: true, size: 1 }).subscribe({
        next: (p) => this._alertasAbertos.set(p.totalElements),
        error: () => {},
      });
      this.avisos.pendente().subscribe({
        next: (a) => this._avisoPendente.set(a.produtos.length ? a : null),
        error: () => {},
      });
    }
  }

  /** Confirma o aviso pendente (dentro do sistema) e some com a faixa. */
  confirmarAviso(): Observable<void> {
    return this.avisos.confirmar().pipe(tap(() => this._avisoPendente.set(null)));
  }
}

import { Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { Alerta, AlertasService, COR_IMPORTANCIA, ROTULO_IMPORTANCIA } from '../core/alertas/alertas.service';
import { AuthService } from '../core/auth/auth.service';
import { mensagemDeErro } from '../core/http-erro';
import { Pode } from '../core/auth/pode.directive';

/**
 * Pop-up com os alertas de estoque, mostrado uma vez depois do login de quem consulta os alertas.
 * Fechar só esconde até a próxima vez (conforme a periodicidade); descartar tira o alerta
 * dos próximos logins deste usuário.
 */
@Component({
  selector: 'app-alertas-login',
  imports: [RouterLink, Pode],
  templateUrl: './alertas-login.html',
})
export class AlertasLogin {
  private readonly service = inject(AlertasService);
  private readonly dialogo = viewChild.required<ElementRef<HTMLDialogElement>>('dialogo');

  protected readonly rotulo = ROTULO_IMPORTANCIA;
  protected readonly cor = COR_IMPORTANCIA;

  protected readonly alertas = signal<Alerta[]>([]);
  protected readonly descartando = signal(false);
  protected readonly erro = signal<string | null>(null);

  constructor() {
    const entrou = this.service.consumirLogin();
    if (!entrou || !inject(AuthService).pode('ALERTAS_CONSULTAR')) return;
    this.service
      .pendentes()
      .pipe(takeUntilDestroyed(inject(DestroyRef)))
      .subscribe({
        next: (lista) => {
          if (!lista.length) return;
          this.alertas.set(lista);
          this.dialogo().nativeElement.showModal();
          this.service.registrarExibicao(lista.map((a) => a.id)).subscribe({ error: () => {} });
        },
        // O pop-up é só um lembrete: uma falha aqui não atrapalha a entrada no sistema.
        error: () => {},
      });
  }

  protected descartar(lista: Alerta[]): void {
    const ids = lista.map((a) => a.id);
    this.descartando.set(true);
    this.erro.set(null);
    this.service.descartar(ids).subscribe({
      next: () => {
        this.descartando.set(false);
        this.alertas.update((atual) => atual.filter((a) => !ids.includes(a.id)));
        if (!this.alertas().length) this.fechar();
      },
      error: (e) => {
        this.descartando.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível descartar.'));
      },
    });
  }

  protected fechar(): void {
    this.dialogo().nativeElement.close();
  }

  /** Clique no fundo escurecido fecha o pop-up. */
  protected cliqueNoFundo(evento: MouseEvent): void {
    if (evento.target === this.dialogo().nativeElement) this.fechar();
  }
}

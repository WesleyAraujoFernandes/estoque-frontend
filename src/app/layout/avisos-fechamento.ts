import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';

import { AuthService } from '../core/auth/auth.service';
import { ComandasService, haQuantoTempo } from '../core/comandas/comandas.service';

const INTERVALO_MS = 15_000;
const MAXIMO_VISIVEL = 3;

/** Faixa no topo de qualquer tela, para quem pode fechar conta: mesas em que o garçom pediu o fechamento. */
@Component({
  selector: 'app-avisos-fechamento',
  imports: [RouterLink],
  template: `
    <div role="status">
      @if (visiveis().length) {
        <div class="border-b border-emerald-200 bg-emerald-50">
          <div class="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-sm sm:px-6">
            <strong class="text-emerald-900 max-sm:w-full">{{ total() === 1 ? 'Fechamento solicitado' : total() + ' fechamentos solicitados' }}</strong>
            @for (s of visiveis(); track s.comandaId) {
              <a
                [routerLink]="['/comandas', s.comandaId]"
                class="inline-flex items-center rounded-md border border-emerald-300 bg-white px-3 py-1.5 text-slate-700 hover:border-emerald-500 max-lg:min-h-11 max-sm:w-full"
              >
                <span>
                  <strong class="text-slate-900">{{ s.mesa ? 'Mesa ' + s.mesa + ' · comanda ' + s.numero : 'Comanda ' + s.numero }}</strong>
                  {{ s.solicitadoPor ? '· ' + s.solicitadoPor : '' }} · {{ haQuantoTempo(s.solicitadoEm, agora()) }}
                </span>
              </a>
            }
            @if (total() > visiveis().length) {
              <a routerLink="/comandas" class="inline-flex items-center font-medium text-emerald-800 hover:underline max-lg:min-h-11">e mais {{ total() - visiveis().length }}</a>
            }
          </div>
        </div>
      }
    </div>
  `,
})
export class AvisosFechamento {
  private readonly auth = inject(AuthService);
  private readonly service = inject(ComandasService);

  protected readonly haQuantoTempo = haQuantoTempo;
  protected readonly agora = signal(Date.now());
  private readonly lista = computed(() => (this.auth.pode('COMANDAS_FECHAR') ? this.service.solicitacoes() : []));
  protected readonly total = computed(() => this.lista().length);
  protected readonly visiveis = computed(() => this.lista().slice(0, MAXIMO_VISIVEL));

  constructor() {
    this.atualizar();
    const timer = setInterval(() => {
      if (!document.hidden) this.atualizar();
    }, INTERVALO_MS);
    const aoVoltar = () => {
      if (!document.hidden) this.atualizar();
    };
    document.addEventListener('visibilitychange', aoVoltar);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', aoVoltar);
    });
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.atualizar());
  }

  private atualizar(): void {
    this.agora.set(Date.now());
    if (this.auth.pode('COMANDAS_FECHAR')) this.service.atualizarSolicitacoes();
  }
}

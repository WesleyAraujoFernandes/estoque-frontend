import { Component, inject, input, signal } from '@angular/core';

import { AvisosEstoqueService } from '../../core/avisos/avisos-estoque.service';
import { mensagemDeErro } from '../../core/http-erro';
import { TelaPublica } from '../../layout/tela-publica';

/**
 * Aberta pelo link do aviso de estoque baixo: /confirmar-aviso?token=...
 * Pede um clique para confirmar (filtros de e-mail abrem links sozinhos; assim só a pessoa confirma).
 */
@Component({
  selector: 'app-confirmar-aviso',
  imports: [TelaPublica],
  template: `
    <app-tela-publica>
      @switch (estado()) {
        @case ('pronto') {
          <h1 class="text-xl font-semibold text-slate-900">Aviso de estoque baixo</h1>
          <p class="mt-2 text-sm text-slate-600">
            Confirme que recebeu o aviso. Ele deixa de ser repetido e você só é avisado de novo se outro produto
            ficar abaixo do estoque mínimo.
          </p>
          @if (erro(); as m) {
            <div class="mt-5 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{{ m }}</div>
          }
          <button
            type="button"
            (click)="confirmar()"
            [disabled]="enviando() || !token()"
            class="mt-6 w-full rounded-md bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-700 disabled:opacity-60"
          >
            {{ enviando() ? 'Confirmando...' : 'Confirmar recebimento' }}
          </button>
          @if (!token()) {
            <p class="mt-3 text-center text-sm text-red-600">Link incompleto: abra o link exatamente como veio na mensagem.</p>
          }
        }
        @case ('confirmado') {
          <div class="text-center">
            <div class="mx-auto grid h-12 w-12 place-items-center rounded-full bg-emerald-100 text-xl font-bold text-emerald-700" aria-hidden="true">✓</div>
            <h1 class="mt-4 text-xl font-semibold text-slate-900">Recebimento confirmado</h1>
            <p class="mt-2 text-sm text-slate-600">
              Obrigado{{ nome() ? ', ' + nome() : '' }}. O aviso
              {{ produtos() === 1 ? 'deste produto parou' : 'destes ' + produtos() + ' produtos parou' }}.
              Você será avisado de novo se outro produto ficar abaixo do estoque mínimo.
            </p>
            <!-- href: esta tela abre sem login; recarregar a página faz a entrada no Keycloak -->
            <a href="/cadastros/produtos?repor=1" class="mt-6 inline-block rounded-md bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
              Ver produtos a repor
            </a>
          </div>
        }
      }
    </app-tela-publica>
  `,
})
export class ConfirmarAviso {
  private readonly service = inject(AvisosEstoqueService);

  readonly token = input<string>();

  protected readonly estado = signal<'pronto' | 'confirmado'>('pronto');
  protected readonly enviando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly nome = signal('');
  protected readonly produtos = signal(0);

  protected confirmar(): void {
    const token = this.token();
    if (!token || this.enviando()) return;
    this.enviando.set(true);
    this.erro.set(null);
    this.service.confirmarPorLink(token).subscribe({
      next: (r) => {
        this.nome.set(r.nome);
        this.produtos.set(r.produtos);
        this.estado.set('confirmado');
      },
      error: (e) => {
        this.enviando.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível confirmar agora. Tente de novo.'));
      },
    });
  }
}

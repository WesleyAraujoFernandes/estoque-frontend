import { Component } from '@angular/core';

/** Cartão centralizado com a marca, usado em esqueci/redefinir senha. */
@Component({
  selector: 'app-tela-publica',
  template: `
    <main class="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <div class="w-full max-w-md">
        <div class="mb-6 flex items-center justify-center gap-3">
          <span class="grid h-10 w-10 place-items-center rounded-lg bg-emerald-500 font-bold text-slate-900">S</span>
          <span class="text-xl font-semibold tracking-tight text-slate-900">StockOnYou</span>
        </div>
        <div class="rounded-xl border border-slate-200 bg-white p-8 shadow-sm">
          <ng-content />
        </div>
      </div>
    </main>
  `,
})
export class TelaPublica {}

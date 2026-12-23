import { CurrencyPipe, DatePipe, formatDate } from '@angular/common';
import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';

import {
  Desconto,
  GarconsService,
  MOTIVOS_DESCONTO,
  MotivoDesconto,
  ROTULO_MOTIVO,
} from '../../core/garcons/garcons.service';
import { mensagemDeErro } from '../../core/http-erro';
import { Pagina } from '../../core/models/comum.models';
import { Pode } from '../../core/auth/pode.directive';

/** Descontos de um garçom: lançar, consultar e cancelar os lançados por engano. */
@Component({
  selector: 'app-garcom-descontos',
  imports: [CurrencyPipe, DatePipe, ReactiveFormsModule, Pode],
  templateUrl: './garcom-descontos.html',
})
export class GarcomDescontos {
  private readonly service = inject(GarconsService);

  readonly garcomId = input.required<number>();
  /** Lançou ou cancelou um desconto. */
  readonly alterado = output<void>();

  protected readonly motivos = MOTIVOS_DESCONTO;
  protected readonly rotuloMotivo = ROTULO_MOTIVO;
  protected readonly hoje = formatDate(new Date(), 'yyyy-MM-dd', 'pt-BR');

  protected readonly pagina = signal<Pagina<Desconto> | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);
  protected readonly lancando = signal(false);
  protected readonly salvando = signal(false);
  /** Desconto com a confirmação de cancelamento aberta. */
  protected readonly confirmando = signal<number | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    motivo: ['QUEBRA_UTENSILIO' as MotivoDesconto],
    descricao: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(300)]],
    valor: [null as number | null, [Validators.required, Validators.min(0.01)]],
    data: [this.hoje, [Validators.required]],
  });

  constructor() {
    effect(() => {
      this.garcomId();
      untracked(() => this.carregar(0));
    });
  }

  protected carregar(page: number): void {
    this.carregando.set(true);
    this.service.descontos(this.garcomId(), page).subscribe({
      next: (p) => {
        this.pagina.set(p);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os descontos.'));
        this.carregando.set(false);
      },
    });
  }

  protected invalido(c: AbstractControl): boolean {
    return c.invalid && c.touched;
  }

  protected lancar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    this.salvando.set(true);
    this.erro.set(null);
    this.service.lancarDesconto(this.garcomId(), { ...v, descricao: v.descricao.trim(), valor: v.valor! }).subscribe({
      next: () => {
        this.salvando.set(false);
        this.fechar();
        this.alterado.emit();
        this.carregar(0);
      },
      error: (e) => {
        this.salvando.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível lançar o desconto.'));
      },
    });
  }

  protected fechar(): void {
    this.lancando.set(false);
    this.form.reset();
  }

  protected cancelar(d: Desconto): void {
    this.salvando.set(true);
    this.erro.set(null);
    this.service.cancelarDesconto(this.garcomId(), d.id).subscribe({
      next: (novo) => {
        this.salvando.set(false);
        this.confirmando.set(null);
        this.alterado.emit();
        this.pagina.update((p) => p && { ...p, content: p.content.map((x) => (x.id === novo.id ? novo : x)) });
      },
      error: (e) => {
        this.salvando.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível cancelar o desconto.'));
      },
    });
  }
}

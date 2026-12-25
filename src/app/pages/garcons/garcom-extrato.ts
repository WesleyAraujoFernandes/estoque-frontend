import { CurrencyPipe, DatePipe, DecimalPipe, formatDate } from '@angular/common';
import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';

import { ExtratoGarcom, GarconsService, ROTULO_MOTIVO, ROTULO_TURNO } from '../../core/garcons/garcons.service';
import { mensagemDeErro } from '../../core/http-erro';

/** Acerto do mês de um garçom: salário fixo + comissões − descontos. Sem garcomId, o de quem está logado. */
@Component({
  selector: 'app-garcom-extrato',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, RouterLink],
  templateUrl: './garcom-extrato.html',
})
export class GarcomExtrato {
  private readonly service = inject(GarconsService);

  readonly garcomId = input<number>();

  protected readonly rotuloTurno = ROTULO_TURNO;
  protected readonly rotuloMotivo = ROTULO_MOTIVO;
  private readonly mesAtual = formatDate(new Date(), 'yyyy-MM', 'pt-BR');

  /** AAAA-MM */
  protected readonly mes = signal(this.mesAtual);
  protected readonly ehMesAtual = computed(() => this.mes() >= this.mesAtual);
  protected readonly extrato = signal<ExtratoGarcom | null>(null);
  protected readonly carregando = signal(true);
  protected readonly erro = signal<string | null>(null);

  private busca?: Subscription;

  constructor() {
    effect((onCleanup) => {
      this.garcomId();
      this.mes();
      untracked(() => this.recarregar());
      onCleanup(() => this.busca?.unsubscribe());
    });
  }

  recarregar(): void {
    this.busca?.unsubscribe();
    this.carregando.set(true);
    this.erro.set(null);
    const id = this.garcomId();
    this.busca = (id ? this.service.extrato(id, this.mes()) : this.service.meuExtrato(this.mes())).subscribe({
      next: (e) => {
        this.extrato.set(e);
        this.carregando.set(false);
      },
      error: (e) => {
        this.extrato.set(null);
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar o extrato.'));
        this.carregando.set(false);
      },
    });
  }

  protected mudarMes(delta: number): void {
    const [ano, mes] = this.mes().split('-').map(Number);
    this.mes.set(formatDate(new Date(ano, mes - 1 + delta, 1), 'yyyy-MM', 'pt-BR'));
  }
}

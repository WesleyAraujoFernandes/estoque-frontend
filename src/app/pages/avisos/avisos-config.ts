import { DatePipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';

import {
  AvisosEstoqueService,
  CanalAviso,
  formatarWhatsapp,
  INTERVALOS_HORAS,
  ModoAviso,
  PreferenciaAviso,
  ROTULO_CANAL,
} from '../../core/avisos/avisos-estoque.service';
import { mensagemDeErro } from '../../core/http-erro';
import { AlertaReposicaoService } from '../../core/produtos/alerta-reposicao.service';

/** /conta/avisos: cada ADMIN/GERENTE configura como e quando recebe o aviso de estoque baixo. */
@Component({
  selector: 'app-avisos-config',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './avisos-config.html',
})
export class AvisosConfig {
  private readonly service = inject(AvisosEstoqueService);
  private readonly alerta = inject(AlertaReposicaoService);

  protected readonly canais: CanalAviso[] = ['EMAIL', 'SMS', 'WHATSAPP'];
  protected readonly rotuloCanal = ROTULO_CANAL;
  protected readonly intervalos = INTERVALOS_HORAS;

  protected readonly pref = signal<PreferenciaAviso | null>(null);
  protected readonly carregando = signal(true);
  protected readonly salvando = signal(false);
  /** Canal do teste em andamento. */
  protected readonly testando = signal<CanalAviso | null>(null);
  protected readonly confirmando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly sucesso = signal<string | null>(null);
  protected readonly resultadoTeste = signal<{ entregue: boolean; mensagem: string } | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    ativo: false,
    email: true,
    whatsapp: false,
    numeroWhatsapp: '',
    modo: 'INTERVALO' as ModoAviso,
    intervaloHoras: 4,
    horario: '08:00',
  });

  protected readonly disponivel = computed(() => new Set(this.pref()?.canaisDisponiveis ?? []));

  constructor() {
    this.carregar();
  }

  private carregar(): void {
    this.carregando.set(true);
    this.service.preferencias().subscribe({
      next: (p) => {
        this.aplicar(p);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar a configuração.'));
        this.carregando.set(false);
      },
    });
  }

  private aplicar(p: PreferenciaAviso): void {
    this.pref.set(p);
    this.form.reset({
      ativo: p.ativo,
      email: p.canais.includes('EMAIL'),
      whatsapp: p.canais.includes('WHATSAPP'),
      numeroWhatsapp: formatarWhatsapp(p.whatsapp),
      modo: p.modo,
      intervaloHoras: p.intervaloHoras ?? 4,
      horario: (p.horario ?? '08:00').slice(0, 5),
    });
  }

  protected salvar(): void {
    const v = this.form.getRawValue();
    this.erro.set(null);
    this.sucesso.set(null);
    if (v.ativo && !v.email && !v.whatsapp) {
      this.erro.set('Escolha ao menos um canal para receber o aviso.');
      return;
    }
    if (v.whatsapp && !v.numeroWhatsapp.trim()) {
      this.erro.set('Informe o número de WhatsApp que vai receber o aviso.');
      return;
    }
    if (v.modo === 'DIARIO' && !v.horario) {
      this.erro.set('Informe o horário do aviso diário.');
      return;
    }
    this.salvando.set(true);
    this.service
      .salvar({
        ativo: v.ativo,
        canais: [...(v.email ? (['EMAIL'] as const) : []), ...(v.whatsapp ? (['WHATSAPP'] as const) : [])],
        modo: v.modo,
        intervaloHoras: Number(v.intervaloHoras),
        horario: v.horario || null,
        whatsapp: v.numeroWhatsapp.trim() || null,
      })
      .subscribe({
        next: (p) => {
          this.aplicar(p);
          this.salvando.set(false);
          this.sucesso.set(p.ativo ? 'Configuração salva. Os avisos estão ligados.' : 'Configuração salva. Os avisos estão desligados.');
        },
        error: (e) => {
          this.salvando.set(false);
          this.erro.set(mensagemDeErro(e, 'Não foi possível salvar.'));
        },
      });
  }

  protected testar(canal: CanalAviso): void {
    this.testando.set(canal);
    this.resultadoTeste.set(null);
    this.service.enviarTeste(canal).subscribe({
      next: (r) => {
        this.testando.set(null);
        this.resultadoTeste.set(r);
      },
      error: (e) => {
        this.testando.set(null);
        this.resultadoTeste.set({ entregue: false, mensagem: mensagemDeErro(e, 'Não foi possível enviar o teste.') });
      },
    });
  }

  protected confirmar(): void {
    this.confirmando.set(true);
    this.service.confirmar().subscribe({
      next: () => {
        this.confirmando.set(false);
        this.sucesso.set('Recebimento confirmado. O aviso parou até outro produto ficar abaixo do mínimo.');
        this.alerta.atualizar(true);
        this.carregar();
      },
      error: (e) => {
        this.confirmando.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível confirmar.'));
      },
    });
  }

  protected readonly formatarWhatsapp = formatarWhatsapp;

  protected rotuloIntervalo(h: number): string {
    return h === 1 ? '1 hora' : h === 24 ? '24 horas (1 dia)' : `${h} horas`;
  }
}

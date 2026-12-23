import { Component, computed, effect, inject, input, signal } from '@angular/core';
import {
  AbstractControl,
  FormControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import {
  COMISSAO_PADRAO,
  DIAS_SEMANA,
  DiaSemana,
  Garcom,
  GarcomDados,
  GarconsService,
  ROTULO_DIA,
  ROTULO_TURNO,
  TURNOS,
  Turno,
} from '../../core/garcons/garcons.service';
import { mensagemDeErro } from '../../core/http-erro';
import { GarcomDescontos } from './garcom-descontos';
import { GarcomExtrato } from './garcom-extrato';
import { AuthService } from '../../core/auth/auth.service';
import { Pode } from '../../core/auth/pode.directive';

const LISTA = '/cadastros/garcons';

const porcentagem = [Validators.min(0), Validators.max(100)];
/** Vazio usa a comissão padrão do garçom. */
const comissaoPropria = () => new FormControl<number | null>(null, porcentagem);

function algumDia(c: AbstractControl): ValidationErrors | null {
  return Object.values(c.value as Record<DiaSemana, boolean>).some(Boolean) ? null : { nenhumDia: true };
}

/** Novo garçom (/cadastros/garcons/novo) e edição, com os descontos (/cadastros/garcons/:id). */
@Component({
  selector: 'app-garcom-form',
  imports: [ReactiveFormsModule, RouterLink, GarcomDescontos, GarcomExtrato, Pode],
  templateUrl: './garcom-form.html',
})
export class GarcomForm {
  private readonly service = inject(GarconsService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Parâmetro de rota :id (ausente em /novo). */
  readonly id = input<string>();

  protected readonly turnos = TURNOS;
  protected readonly dias = DIAS_SEMANA;
  protected readonly rotuloTurno = ROTULO_TURNO;
  protected readonly rotuloDia = ROTULO_DIA;

  protected readonly edicao = computed(() => !!this.id());
  private readonly auth = inject(AuthService);
  /** Quem não pode alterar ainda vê os dados. */
  protected readonly somenteLeitura = computed(() => this.edicao() && !this.auth.pode('GARCONS_ALTERAR'));
  protected readonly garcom = signal<Garcom | null>(null);
  protected readonly carregando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly alterandoStatus = signal(false);
  protected readonly erro = signal<string | null>(null);

  protected readonly form = this.fb.group({
    nome: ['', [Validators.required, Validators.pattern(/\S/), Validators.maxLength(100)]],
    turnoPreferencial: ['' as Turno | '', [Validators.required]],
    comissaoPadrao: [COMISSAO_PADRAO as number | null, [Validators.required, ...porcentagem]],
    salarioFixo: [null as number | null, [Validators.min(0)]],
    comissaoTurno: this.fb.group({ MANHA: comissaoPropria(), TARDE: comissaoPropria(), NOITE: comissaoPropria() }),
    trabalha: this.fb.group(
      { SEG: false, TER: false, QUA: false, QUI: false, SEX: false, SAB: false, DOM: false },
      { validators: algumDia },
    ),
    comissaoDia: this.fb.group({
      SEG: comissaoPropria(),
      TER: comissaoPropria(),
      QUA: comissaoPropria(),
      QUI: comissaoPropria(),
      SEX: comissaoPropria(),
      SAB: comissaoPropria(),
      DOM: comissaoPropria(),
    }),
  });

  constructor() {
    effect(() => {
      const id = this.id();
      if (id) this.carregar(Number(id));
    });
  }

  private carregar(id: number): void {
    this.carregando.set(true);
    this.service.buscar(id).subscribe({
      next: (g) => {
        this.form.patchValue({
          nome: g.nome,
          turnoPreferencial: g.turnoPreferencial,
          comissaoPadrao: g.comissaoPadrao,
          salarioFixo: g.salarioFixo,
          comissaoTurno: g.comissoesPorTurno,
          trabalha: Object.fromEntries(g.diasTrabalho.map((d) => [d, true])),
          comissaoDia: g.comissoesPorDia,
        });
        this.garcom.set(g);
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Garçom não encontrado.'));
        this.carregando.set(false);
      },
    });
  }

  /** Dia desmarcado não guarda porcentagem própria. */
  protected aoMudarDia(dia: DiaSemana): void {
    if (!this.form.controls.trabalha.controls[dia].value) this.form.controls.comissaoDia.controls[dia].setValue(null);
  }

  /** Aparece dentro dos campos vazios de turno e dia. */
  protected textoPadrao(): string {
    return `${this.form.controls.comissaoPadrao.value ?? COMISSAO_PADRAO}`.replace('.', ',');
  }

  protected msg(c: AbstractControl): string | null {
    if (c.valid || !c.touched) return null;
    if (c.hasError('required') || c.hasError('pattern')) return 'Campo obrigatório.';
    if (c.hasError('maxlength')) return `Máximo de ${c.getError('maxlength').requiredLength} caracteres.`;
    if (c.hasError('min')) return 'Não pode ser negativo.';
    if (c.hasError('max')) return 'Máximo de 100%.';
    if (c.hasError('nenhumDia')) return 'Marque ao menos um dia.';
    return null;
  }

  protected salvar(): void {
    this.erro.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.erro.set('Confira os campos destacados.');
      return;
    }
    const v = this.form.getRawValue();
    const dados: GarcomDados = {
      nome: v.nome.trim(),
      turnoPreferencial: v.turnoPreferencial as Turno,
      comissaoPadrao: v.comissaoPadrao!,
      comissoesPorTurno: preenchidos(v.comissaoTurno),
      diasTrabalho: DIAS_SEMANA.filter((d) => v.trabalha[d]),
      comissoesPorDia: preenchidos(v.comissaoDia),
      salarioFixo: v.salarioFixo,
    };
    this.salvando.set(true);
    const g = this.garcom();
    (g ? this.service.atualizar(g.id, dados) : this.service.criar(dados)).subscribe({
      next: (salvo) =>
        this.router.navigate([LISTA], {
          state: { mensagem: `Garçom ${salvo.nome} ${g ? 'atualizado' : 'cadastrado'}.` },
        }),
      error: (e) => {
        this.salvando.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível salvar o garçom.'));
      },
    });
  }

  /** Ativa ou inativa na hora (não depende do botão Salvar). */
  protected alternarStatus(g: Garcom): void {
    this.alterandoStatus.set(true);
    this.erro.set(null);
    this.service.alterarStatus(g.id, !g.ativo).subscribe({
      next: (atualizado) => {
        this.garcom.set(atualizado);
        this.alterandoStatus.set(false);
      },
      error: (e) => {
        this.alterandoStatus.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível alterar o status do garçom.'));
      },
    });
  }
}

/** Tira os campos vazios: neles vale a comissão padrão. */
function preenchidos<K extends string>(valores: Record<K, number | null>): Partial<Record<K, number>> {
  return Object.fromEntries(Object.entries(valores).filter(([, v]) => v !== null)) as Partial<Record<K, number>>;
}

import { Component, computed, effect, inject, input, signal } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { mensagemDeErro } from '../../core/http-erro';
import { Usuario } from '../../core/models/auth.models';
import { Garcom, GarconsService } from '../../core/garcons/garcons.service';
import { Perfil, PerfisService } from '../../core/perfis/perfis.service';
import { UsuariosService } from '../../core/usuarios/usuarios.service';

function senhasIguais(g: AbstractControl): ValidationErrors | null {
  const a = g.get('senha')?.value;
  const b = g.get('confirmacao')?.value;
  return a && b && a !== b ? { confirmacaoDiferente: true } : null;
}

/** Novo usuário (/cadastros/usuarios/novo) e edição (/cadastros/usuarios/:id). */
@Component({
  selector: 'app-usuario-form',
  imports: [ReactiveFormsModule, RouterLink],
  templateUrl: './usuario-form.html',
})
export class UsuarioForm {
  private readonly service = inject(UsuariosService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Parâmetro de rota :id (ausente em /novo). */
  readonly id = input<string>();

  protected readonly perfis = signal<Perfil[]>([]);

  private readonly todosGarcons = signal<Garcom[]>([]);
  /** Os ativos e, na edição, o que já está ligado. */
  protected readonly garcons = computed(() =>
    this.todosGarcons().filter((g) => g.ativo || g.id === this.usuario()?.garcom?.id),
  );

  protected readonly edicao = computed(() => !!this.id());
  protected readonly usuario = signal<Usuario | null>(null);
  protected readonly ehVoceMesmo = computed(() => this.usuario()?.id === this.auth.usuario()?.id);

  protected readonly carregando = signal(false);
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly errosCampos = signal<Record<string, string>>({});

  protected readonly form = this.fb.group(
    {
      nome: ['', [Validators.required, Validators.maxLength(100)]],
      email: ['', [Validators.required, Validators.email, Validators.maxLength(150)]],
      perfilId: this.fb.control<number | null>(null, [Validators.required]),
      garcomId: this.fb.control<number | null>(null),
      ativo: [true],
      senha: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirmacao: ['', [Validators.required]],
    },
    { validators: senhasIguais },
  );

  // Redefinir senha (só na edição de outro usuário)
  protected readonly formSenha = this.fb.group(
    {
      senha: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(72)]],
      confirmacao: ['', [Validators.required]],
    },
    { validators: senhasIguais },
  );
  protected readonly redefinindo = signal(false);
  protected readonly senhaMsg = signal<{ ok: boolean; texto: string } | null>(null);

  // Verificação em duas etapas (só na edição de outro usuário)
  protected readonly comVerificacao = signal<boolean | null>(null);
  protected readonly confirmandoRemocao = signal(false);
  protected readonly removendo = signal(false);
  protected readonly verificacaoMsg = signal<{ ok: boolean; texto: string } | null>(null);

  constructor() {
    inject(PerfisService)
      .listar()
      .subscribe({
        next: (lista) => this.perfis.set(lista),
        error: (e) => this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os perfis de acesso.')),
      });
    inject(GarconsService)
      .listarTodos()
      .subscribe({
        next: (lista) => this.todosGarcons.set(lista),
        error: (e) => this.erro.set(mensagemDeErro(e, 'Não foi possível carregar os garçons.')),
      });
    effect(() => {
      const id = this.id();
      if (id) this.carregar(Number(id));
    });
  }

  private carregar(id: number): void {
    // Na edição a senha é trocada à parte: tira os campos de senha do formulário principal.
    this.form.removeControl('senha' as never);
    this.form.removeControl('confirmacao' as never);
    this.carregando.set(true);
    this.service.buscar(id).subscribe({
      next: (u) => {
        this.usuario.set(u);
        this.consultarVerificacao(u.id);
        this.form.patchValue({ nome: u.nome, email: u.email, perfilId: u.perfilId, garcomId: u.garcom?.id ?? null, ativo: u.ativo });
        if (this.ehVoceMesmo()) {
          // O backend não deixa o próprio ADMIN se inativar nem mudar de perfil.
          this.form.controls.perfilId.disable();
          this.form.controls.ativo.disable();
        }
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Usuário não encontrado.'));
        this.carregando.set(false);
      },
    });
  }

  private consultarVerificacao(id: number): void {
    this.service.comVerificacao().subscribe({
      next: (ids) => this.comVerificacao.set(ids.includes(id)),
      error: (e) => this.verificacaoMsg.set({ ok: false, texto: mensagemDeErro(e, 'Não foi possível consultar a verificação.') }),
    });
  }

  protected removerVerificacao(): void {
    const u = this.usuario();
    if (!u) return;
    this.removendo.set(true);
    this.verificacaoMsg.set(null);
    this.service.removerVerificacao(u.id).subscribe({
      next: () => {
        this.removendo.set(false);
        this.confirmandoRemocao.set(false);
        this.comVerificacao.set(false);
        this.verificacaoMsg.set({ ok: true, texto: `Verificação removida. ${u.nome} volta a entrar só com a senha.` });
      },
      error: (e) => {
        this.removendo.set(false);
        this.verificacaoMsg.set({ ok: false, texto: mensagemDeErro(e, 'Não foi possível remover a verificação.') });
      },
    });
  }

  protected msg(campo: string): string | null {
    const servidor = this.errosCampos()[campo];
    const c = this.form.get(campo);
    if (!c) return null;
    if (servidor && !c.dirty) return servidor;
    if (!(c.touched || c.dirty)) return null;
    if (c.hasError('required')) {
      return (
        { nome: 'Informe o nome.', email: 'Informe o e-mail.', senha: 'Informe a senha.', confirmacao: 'Repita a senha.', perfilId: 'Escolha o perfil de acesso.' } as Record<string, string>
      )[campo] ?? 'Campo obrigatório.';
    }
    if (c.hasError('email')) return 'E-mail inválido.';
    if (c.hasError('minlength') || (campo === 'senha' && c.hasError('maxlength'))) return 'A senha deve ter entre 8 e 72 caracteres.';
    if (c.hasError('maxlength')) return `Máximo de ${c.getError('maxlength').requiredLength} caracteres.`;
    if (campo === 'confirmacao' && this.form.hasError('confirmacaoDiferente')) return 'As senhas não conferem.';
    return null;
  }

  protected msgSenha(campo: 'senha' | 'confirmacao'): string | null {
    const c = this.formSenha.controls[campo];
    if (!(c.touched || c.dirty)) return null;
    if (c.hasError('required')) return campo === 'senha' ? 'Informe a nova senha.' : 'Repita a nova senha.';
    if (c.hasError('minlength') || c.hasError('maxlength')) return 'A senha deve ter entre 8 e 72 caracteres.';
    if (campo === 'confirmacao' && this.formSenha.hasError('confirmacaoDiferente')) return 'As senhas não conferem.';
    return null;
  }

  protected salvar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    this.errosCampos.set({});

    const v = this.form.getRawValue() as { nome: string; email: string; perfilId: number; garcomId: number | null; ativo: boolean; senha?: string };
    const dados = { nome: v.nome.trim(), email: v.email.trim(), perfilId: v.perfilId, garcomId: v.garcomId };
    const u = this.usuario();

    const req = u
      ? this.service.atualizar(u.id, { ...dados, ativo: v.ativo })
      : this.service.criar({ ...dados, senha: v.senha! });

    req.subscribe({
      next: (salvo) => {
        this.auth.atualizarUsuarioLocal(salvo);
        const mensagem = u ? `Usuário ${salvo.nome} atualizado.` : `Usuário ${salvo.nome} criado.`;
        this.router.navigate(['/cadastros/usuarios'], { state: { mensagem } });
      },
      error: (e) => {
        this.salvando.set(false);
        this.errosCampos.set(e?.error?.campos ?? {});
        this.erro.set(mensagemDeErro(e, 'Não foi possível salvar o usuário.'));
        this.form.markAsPristine();
      },
    });
  }

  /** Leva à página do Keycloak. */
  protected alterarMinhaSenha(): void {
    this.auth.alterarSenha();
  }

  protected redefinirSenha(): void {
    const u = this.usuario();
    if (!u) return;
    if (this.formSenha.invalid) {
      this.formSenha.markAllAsTouched();
      return;
    }
    this.redefinindo.set(true);
    this.senhaMsg.set(null);
    this.service.redefinirSenha(u.id, this.formSenha.getRawValue().senha).subscribe({
      next: () => {
        this.redefinindo.set(false);
        this.formSenha.reset();
        this.senhaMsg.set({ ok: true, texto: `Senha de ${u.nome} redefinida. Informe a senha provisória ao usuário.` });
      },
      error: (e) => {
        this.redefinindo.set(false);
        this.senhaMsg.set({ ok: false, texto: mensagemDeErro(e, 'Não foi possível redefinir a senha.') });
      },
    });
  }
}

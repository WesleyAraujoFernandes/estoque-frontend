import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { forkJoin, of } from 'rxjs';

import { mensagemDeErro } from '../../core/http-erro';
import { Acao, Permissao } from '../../core/models/auth.models';
import { ModuloAcesso, Perfil, PerfisService, PermissoesPorModulo } from '../../core/perfis/perfis.service';
import { Cartoes } from '../../shared/cartoes';

const LISTA = '/cadastros/perfis';

/** Novo perfil (/cadastros/perfis/novo) e edição (/cadastros/perfis/:id). */
@Component({
  selector: 'app-perfil-form',
  imports: [Cartoes, ReactiveFormsModule, RouterLink],
  templateUrl: './perfil-form.html',
})
export class PerfilForm {
  private readonly service = inject(PerfisService);
  private readonly router = inject(Router);
  private readonly fb = inject(NonNullableFormBuilder);

  /** Parâmetro de rota :id (ausente em /novo). */
  readonly id = input<string>();

  protected readonly acoes: { id: Acao; rotulo: string }[] = [
    { id: 'CONSULTAR', rotulo: 'Consultar' },
    { id: 'INCLUIR', rotulo: 'Incluir' },
    { id: 'ALTERAR', rotulo: 'Alterar' },
    { id: 'FECHAR', rotulo: 'Fechar' },
    { id: 'EXCLUIR', rotulo: 'Excluir' },
  ];

  protected readonly edicao = computed(() => !!this.id());
  protected readonly perfil = signal<Perfil | null>(null);
  private readonly modulos = signal<ModuloAcesso[]>([]);
  protected readonly secoes = computed(() => {
    const nomes = [...new Set(this.modulos().map((m) => m.secao))];
    return nomes.map((nome) => ({ nome, modulos: this.modulos().filter((m) => m.secao === nome) }));
  });
  private readonly marcadas = signal<ReadonlySet<Permissao>>(new Set());

  protected readonly carregando = signal(true);
  protected readonly salvando = signal(false);
  protected readonly erro = signal<string | null>(null);
  protected readonly confirmandoExclusao = signal(false);
  protected readonly excluindo = signal(false);

  protected readonly form = this.fb.group({
    nome: ['', [Validators.required, Validators.maxLength(50)]],
    descricao: ['', [Validators.maxLength(200)]],
  });

  constructor() {
    effect(() => {
      const id = this.id();
      untracked(() => this.carregar(id ? Number(id) : null));
    });
  }

  private carregar(id: number | null): void {
    forkJoin({ modulos: this.service.modulos(), perfil: id ? this.service.buscar(id) : of(null) }).subscribe({
      next: ({ modulos, perfil }) => {
        this.modulos.set(modulos);
        this.perfil.set(perfil);
        if (perfil) {
          this.form.setValue({ nome: perfil.nome, descricao: perfil.descricao ?? '' });
          this.marcadas.set(
            new Set(
              modulos.flatMap((m) => (perfil.permissoes[m.codigo] ?? []).map((a): Permissao => `${m.codigo}_${a}`)),
            ),
          );
        }
        this.carregando.set(false);
      },
      error: (e) => {
        this.erro.set(mensagemDeErro(e, 'Não foi possível carregar o perfil.'));
        this.carregando.set(false);
      },
    });
  }

  protected marcada(m: ModuloAcesso, acao: Acao): boolean {
    return this.marcadas().has(`${m.codigo}_${acao}`);
  }

  /** Incluir, alterar ou excluir exigem consultar; sem consultar, o módulo fica sem acesso. */
  protected alternar(m: ModuloAcesso, acao: Acao): void {
    const novas = new Set(this.marcadas());
    if (this.marcada(m, acao)) {
      if (acao === 'CONSULTAR') m.acoes.forEach((a) => novas.delete(`${m.codigo}_${a}`));
      else novas.delete(`${m.codigo}_${acao}`);
    } else {
      novas.add(`${m.codigo}_CONSULTAR`).add(`${m.codigo}_${acao}`);
    }
    this.marcadas.set(novas);
  }

  protected tudoMarcado(m: ModuloAcesso): boolean {
    return m.acoes.every((a) => this.marcada(m, a));
  }

  protected alternarTudo(m: ModuloAcesso): void {
    const novas = new Set(this.marcadas());
    const tudo = this.tudoMarcado(m);
    m.acoes.forEach((a) => (tudo ? novas.delete(`${m.codigo}_${a}`) : novas.add(`${m.codigo}_${a}`)));
    this.marcadas.set(novas);
  }

  protected erroNome(): string | null {
    const c = this.form.controls.nome;
    if (!c.touched) return null;
    return c.hasError('required') ? 'Informe o nome.' : null;
  }

  protected salvar(): void {
    if (!this.form.controls.nome.value.trim()) this.form.controls.nome.setValue('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.salvando.set(true);
    this.erro.set(null);
    const permissoes: PermissoesPorModulo = {};
    for (const m of this.modulos()) {
      const acoes = m.acoes.filter((a) => this.marcada(m, a));
      if (acoes.length) permissoes[m.codigo] = acoes;
    }
    const v = this.form.getRawValue();
    const dados = { nome: v.nome.trim(), descricao: v.descricao.trim() || null, permissoes };
    const p = this.perfil();
    (p ? this.service.atualizar(p.id, dados) : this.service.criar(dados)).subscribe({
      next: (salvo) => this.voltar(`Perfil ${salvo.nome} ${p ? 'atualizado' : 'criado'}.`),
      error: (e) => {
        this.salvando.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível salvar o perfil.'));
      },
    });
  }

  protected excluir(): void {
    const p = this.perfil()!;
    this.excluindo.set(true);
    this.erro.set(null);
    this.service.excluir(p.id).subscribe({
      next: () => this.voltar(`Perfil ${p.nome} excluído.`),
      error: (e) => {
        this.excluindo.set(false);
        this.confirmandoExclusao.set(false);
        this.erro.set(mensagemDeErro(e, 'Não foi possível excluir o perfil.'));
      },
    });
  }

  private voltar(mensagem: string): void {
    this.router.navigate([LISTA], { state: { mensagem } });
  }
}

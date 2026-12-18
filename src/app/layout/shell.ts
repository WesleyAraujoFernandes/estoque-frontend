import { Component, DestroyRef, ElementRef, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

import { AuthService } from '../core/auth/auth.service';
import { AlertaReposicaoService } from '../core/produtos/alerta-reposicao.service';
import { ROTULO_PERFIL } from '../core/models/auth.models';
import { MENU } from './menu';

/** Moldura das telas autenticadas: menu lateral + barra superior com o menu do usuário. */
@Component({
  selector: 'app-shell',
  host: { '(document:click)': 'fecharMenuSeForaDele($event)' },
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './shell.html',
})
export class Shell {
  private readonly auth = inject(AuthService);
  private readonly elemento = inject(ElementRef<HTMLElement>);

  protected readonly menuAberto = signal(false);
  /** Menu lateral em telas pequenas (gaveta). */
  protected readonly lateralAberta = signal(false);

  protected readonly usuario = this.auth.usuario;
  private readonly alerta = inject(AlertaReposicaoService);
  /** Produtos ativos no estoque mínimo ou abaixo (indicador do menu). */
  protected readonly aRepor = this.alerta.quantidade;
  /** Produtos ativos com saldo zero (indicador vermelho do menu). */
  protected readonly semEstoque = this.alerta.semEstoque;
  protected readonly textoAlerta = computed(() => {
    const n = this.aRepor();
    return n === 1 ? '1 produto precisa de reposição' : `${n} produtos precisam de reposição`;
  });
  protected readonly textoSemEstoque = computed(() => {
    const n = this.semEstoque();
    return n === 1 ? '1 produto sem estoque' : `${n} produtos sem estoque`;
  });
  /** Texto do botão do menu no celular, com os dois avisos. */
  protected readonly rotuloBotaoMenu = computed(() => {
    const avisos = [this.aRepor() > 0 ? this.textoAlerta() : null, this.semEstoque() > 0 ? this.textoSemEstoque() : null]
      .filter(Boolean)
      .join(', ');
    return avisos ? `Abrir menu (${avisos})` : 'Abrir menu';
  });
  protected readonly perfil = computed(() => {
    const p = this.usuario()?.perfil;
    return p ? ROTULO_PERFIL[p] : '';
  });
  protected readonly iniciais = computed(() =>
    (this.usuario()?.nome ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join(''),
  );

  /** Seções do menu, só com os itens que o perfil do usuário pode ver. */
  protected readonly secoes = computed(() => {
    const perfil = this.usuario()?.perfil;
    return MENU.map((s) => ({
      ...s,
      itens: s.itens.filter((i) => !i.perfis || (perfil && i.perfis.includes(perfil))),
    })).filter((s) => s.itens.length > 0 || s.vazio);
  });

  constructor() {
    this.alerta.iniciar();
    inject(DestroyRef).onDestroy(() => this.alerta.parar());

    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.lateralAberta.set(false);
        this.menuAberto.set(false);
        // Depois de uma entrada, venda ou ajuste, o indicador se acerta ao trocar de tela.
        this.alerta.atualizar();
      });
  }

  protected fecharMenuSeForaDele(evento: MouseEvent): void {
    const menu = this.elemento.nativeElement.querySelector('[data-menu-usuario]');
    if (this.menuAberto() && !menu?.contains(evento.target as Node)) {
      this.menuAberto.set(false);
    }
  }

  protected sair(): void {
    this.menuAberto.set(false);
    this.auth.logout();
  }
}

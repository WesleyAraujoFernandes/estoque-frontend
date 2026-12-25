import { DatePipe } from '@angular/common';
import { Component, DestroyRef, ElementRef, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

import { AuthService } from '../core/auth/auth.service';
import { AlertaReposicaoService } from '../core/produtos/alerta-reposicao.service';
import { AlertasLogin } from './alertas-login';
import { MENU } from './menu';
import { SolicitacoesFechamento } from './solicitacoes-fechamento';
import { instalarAplicativo, pedidoDeInstalacao, versaoNova } from '../shared/aplicativo';
import { mostrarErroDoFormulario } from '../shared/tela';
import { modoEscuro } from '../shared/tema';
import { Pode } from '../core/auth/pode.directive';

const SOL =
  'M12 3v2.25m6.364.386l-1.591 1.591M21 12h-2.25m-.386 6.364l-1.591-1.591M12 18.75V21m-4.773-4.227l-1.591 1.591M5.25 12H3m4.227-4.773L5.636 5.636M15.75 12a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0z';
const LUA =
  'M21.752 15.002A9.718 9.718 0 0118 15.75c-5.385 0-9.75-4.365-9.75-9.75 0-1.33.266-2.597.748-3.752A9.753 9.753 0 003 11.25C3 16.635 7.365 21 12.75 21a9.753 9.753 0 009.002-5.998z';

/** Moldura das telas autenticadas: menu lateral + barra superior com o menu do usuário. */
@Component({
  selector: 'app-shell',
  host: { '(document:click)': 'fecharMenuSeForaDele($event)', '(document:visibilitychange)': 'aoVoltarParaAba()' },
  imports: [AlertasLogin, SolicitacoesFechamento, DatePipe, RouterOutlet, RouterLink, RouterLinkActive, Pode],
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
  /** Quem consulta os alertas configura e recebe avisos de estoque baixo. */
  protected readonly recebeAvisos = computed(() => this.auth.pode('ALERTAS_CONSULTAR'));
  protected readonly avisoPendente = this.alerta.avisoPendente;
  protected readonly confirmandoAviso = signal(false);
  protected readonly resumoAviso = computed(() => {
    const ps = this.avisoPendente()?.produtos ?? [];
    const nomes = ps.slice(0, 3).map((p) => p.nome).join(', ');
    return ps.length > 3 ? `${nomes} e mais ${ps.length - 3}` : nomes;
  });

  /** Produtos ativos com saldo zero (indicador vermelho do menu). */
  protected readonly semEstoque = this.alerta.semEstoque;
  /** Alertas em aberto e ligados (indicador do item Alertas). */
  protected readonly alertasAbertos = this.alerta.alertasAbertos;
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
  protected readonly iniciais = computed(() =>
    (this.usuario()?.nome ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join(''),
  );

  /** Seções do menu, só com os itens que o perfil do usuário pode ver. */
  protected readonly secoes = computed(() =>
    MENU.map((s) => ({
      ...s,
      itens: s.itens.filter(
        (i) =>
          (!i.acesso || this.auth.pode(i.acesso)) &&
          (!i.soAdmin || this.auth.admin()) &&
          (!i.soGarcom || !!this.auth.usuario()?.garcom),
      ),
    })).filter((s) => s.itens.length > 0 || s.vazio),
  );

  protected readonly podeInstalar = computed(() => pedidoDeInstalacao() !== null);
  protected readonly versaoNova = versaoNova;
  protected readonly modoEscuro = modoEscuro;
  protected readonly SOL = SOL;
  protected readonly LUA = LUA;

  protected readonly mostrarErro = mostrarErroDoFormulario;

  /** Atalhos da barra de baixo (celular e tablet em pé). */
  protected readonly atalhos = computed(() => this.secoes().flatMap((s) => s.itens.filter((i) => i.barra)));

  protected alternarModo(): void {
    this.auth.alternarModo();
  }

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

  /** O perfil pode ter mudado enquanto a pessoa estava em outra aba. */
  protected aoVoltarParaAba(): void {
    if (document.visibilityState === 'visible') this.auth.atualizarPermissoes();
  }

  protected fecharMenuSeForaDele(evento: MouseEvent): void {
    const menu = this.elemento.nativeElement.querySelector('[data-menu-usuario]');
    if (this.menuAberto() && !menu?.contains(evento.target as Node)) {
      this.menuAberto.set(false);
    }
  }

  protected confirmarAviso(): void {
    this.confirmandoAviso.set(true);
    this.alerta.confirmarAviso().subscribe({
      next: () => this.confirmandoAviso.set(false),
      error: () => this.confirmandoAviso.set(false),
    });
  }

  protected instalar(): void {
    this.menuAberto.set(false);
    void instalarAplicativo();
  }

  protected atualizarSistema(): void {
    location.reload();
  }

  protected alterarSenha(): void {
    this.menuAberto.set(false);
    this.auth.alterarSenha();
  }

  protected sair(): void {
    this.menuAberto.set(false);
    this.auth.logout();
  }
}

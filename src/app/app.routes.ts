import { inject } from '@angular/core';
import { Routes } from '@angular/router';

import { AuthService } from './core/auth/auth.service';
import { adminGuard, authGuard, garcomGuard, podeGuard } from './core/auth/auth.guards';
import { Modulo } from './core/models/auth.models';

const RELATORIOS: { aba: string; titulo: string; modulo: Modulo }[] = [
  { aba: 'vendas', titulo: 'Vendas', modulo: 'RELATORIO_VENDAS' },
  { aba: 'produtos', titulo: 'Mais vendidos', modulo: 'RELATORIO_PRODUTOS' },
  { aba: 'estoque', titulo: 'Posição do estoque', modulo: 'RELATORIO_ESTOQUE' },
  { aba: 'compras', titulo: 'Compras', modulo: 'RELATORIO_COMPRAS' },
  { aba: 'cancelamentos', titulo: 'Cancelamentos e ajustes', modulo: 'RELATORIO_CANCELAMENTOS' },
];

export const routes: Routes = [
  {
    // Sem guarda: link do aviso de estoque baixo; confirma sem login.
    path: 'confirmar-aviso',
    title: 'Confirmar aviso · StockOnYou',
    loadComponent: () => import('./pages/avisos/confirmar-aviso').then((m) => m.ConfirmarAviso),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('./layout/shell').then((m) => m.Shell),
    children: [
      {
        path: 'inicio',
        title: 'Início · StockOnYou',
        loadComponent: () => import('./pages/inicio/inicio').then((m) => m.Inicio),
      },
      {
        path: 'conta/avisos',
        canActivate: [podeGuard('ALERTAS_CONSULTAR')],
        title: 'Avisos de estoque baixo · StockOnYou',
        loadComponent: () => import('./pages/avisos/avisos-config').then((m) => m.AvisosConfig),
      },
      {
        path: 'conta/verificacao',
        title: 'Verificação em duas etapas · StockOnYou',
        loadComponent: () => import('./pages/conta/verificacao').then((m) => m.Verificacao),
      },
      {
        path: 'cadastros/usuarios',
        canActivate: [adminGuard],
        children: [
          {
            path: '',
            title: 'Usuários · StockOnYou',
            loadComponent: () => import('./pages/usuarios/usuarios-lista').then((m) => m.UsuariosLista),
          },
          {
            path: 'novo',
            title: 'Novo usuário · StockOnYou',
            loadComponent: () => import('./pages/usuarios/usuario-form').then((m) => m.UsuarioForm),
          },
          {
            path: ':id',
            title: 'Editar usuário · StockOnYou',
            loadComponent: () => import('./pages/usuarios/usuario-form').then((m) => m.UsuarioForm),
          },
        ],
      },
      {
        path: 'cadastros/perfis',
        canActivate: [adminGuard],
        children: [
          {
            path: '',
            title: 'Perfis de acesso · StockOnYou',
            loadComponent: () => import('./pages/perfis/perfis-lista').then((m) => m.PerfisLista),
          },
          {
            path: 'novo',
            title: 'Novo perfil de acesso · StockOnYou',
            loadComponent: () => import('./pages/perfis/perfil-form').then((m) => m.PerfilForm),
          },
          {
            path: ':id',
            title: 'Perfil de acesso · StockOnYou',
            loadComponent: () => import('./pages/perfis/perfil-form').then((m) => m.PerfilForm),
          },
        ],
      },
      {
        path: 'balcao',
        canActivate: [podeGuard('COMANDAS_FECHAR')],
        title: 'Venda de balcão · StockOnYou',
        loadComponent: () => import('./pages/balcao/balcao').then((m) => m.Balcao),
      },
      {
        path: 'meu-extrato',
        canActivate: [garcomGuard],
        title: 'Meu extrato · StockOnYou',
        loadComponent: () => import('./pages/garcons/meu-extrato').then((m) => m.MeuExtrato),
      },
      {
        path: 'comandas',
        canActivate: [podeGuard('COMANDAS_CONSULTAR')],
        children: [
          {
            path: '',
            title: 'Comandas · StockOnYou',
            loadComponent: () => import('./pages/comandas/comandas-painel').then((m) => m.ComandasPainel),
          },
          {
            path: ':id',
            title: 'Comanda · StockOnYou',
            loadComponent: () => import('./pages/comandas/comanda-detalhe').then((m) => m.ComandaDetalhe),
          },
        ],
      },
      {
        path: 'estoque/movimentacoes',
        canActivate: [podeGuard('MOVIMENTACOES_CONSULTAR')],
        children: [
          {
            path: '',
            title: 'Movimentações · StockOnYou',
            loadComponent: () =>
              import('./pages/movimentacoes/movimentacoes-lista').then((m) => m.MovimentacoesLista),
          },
          {
            path: 'nova',
            canActivate: [podeGuard('MOVIMENTACOES_INCLUIR')],
            title: 'Nova movimentação · StockOnYou',
            loadComponent: () =>
              import('./pages/movimentacoes/movimentacao-form').then((m) => m.MovimentacaoForm),
          },
        ],
      },
      {
        path: 'estoque/alertas',
        canActivate: [podeGuard('ALERTAS_CONSULTAR')],
        title: 'Alertas de estoque · StockOnYou',
        loadComponent: () => import('./pages/alertas/alertas-lista').then((m) => m.AlertasLista),
      },
      {
        path: 'cadastros/produtos',
        canActivate: [podeGuard('PRODUTOS_CONSULTAR')],
        children: [
          {
            path: '',
            title: 'Produtos · StockOnYou',
            loadComponent: () => import('./pages/produtos/produtos-lista').then((m) => m.ProdutosLista),
          },
          {
            path: 'novo',
            canActivate: [podeGuard('PRODUTOS_INCLUIR')],
            title: 'Novo produto · StockOnYou',
            loadComponent: () => import('./pages/produtos/produto-form').then((m) => m.ProdutoForm),
          },
          {
            path: ':id',
            canActivate: [podeGuard('PRODUTOS_ALTERAR', 'PRODUTOS_EXCLUIR')],
            title: 'Editar produto · StockOnYou',
            loadComponent: () => import('./pages/produtos/produto-form').then((m) => m.ProdutoForm),
          },
        ],
      },
      {
        path: 'relatorios',
        children: [
          {
            // O primeiro que o perfil pode ver
            path: '',
            pathMatch: 'full',
            redirectTo: () => {
              const auth = inject(AuthService);
              return `/relatorios/${(RELATORIOS.find((x) => auth.pode(`${x.modulo}_CONSULTAR`)) ?? RELATORIOS[0]).aba}`;
            },
          },
          ...RELATORIOS.map(({ aba, titulo, modulo }) => ({
            path: aba,
            canActivate: [podeGuard(`${modulo}_CONSULTAR`)],
            title: `${titulo} · Relatórios · StockOnYou`,
            data: { aba },
            loadComponent: () => import('./pages/relatorios/relatorios').then((m) => m.Relatorios),
          })),
        ],
      },
      {
        path: 'cadastros/garcons',
        canActivate: [podeGuard('GARCONS_CONSULTAR')],
        children: [
          {
            path: '',
            title: 'Garçons · StockOnYou',
            loadComponent: () => import('./pages/garcons/garcons-lista').then((m) => m.GarconsLista),
          },
          {
            path: 'novo',
            canActivate: [podeGuard('GARCONS_INCLUIR')],
            title: 'Novo garçom · StockOnYou',
            loadComponent: () => import('./pages/garcons/garcom-form').then((m) => m.GarcomForm),
          },
          {
            path: ':id',
            title: 'Editar garçom · StockOnYou',
            loadComponent: () => import('./pages/garcons/garcom-form').then((m) => m.GarcomForm),
          },
        ],
      },
      {
        path: 'cadastros/fornecedores',
        canActivate: [podeGuard('FORNECEDORES_CONSULTAR')],
        children: [
          {
            path: '',
            title: 'Fornecedores · StockOnYou',
            loadComponent: () =>
              import('./pages/fornecedores/fornecedores-lista').then((m) => m.FornecedoresLista),
          },
          {
            path: 'novo',
            canActivate: [podeGuard('FORNECEDORES_INCLUIR')],
            title: 'Novo fornecedor · StockOnYou',
            loadComponent: () => import('./pages/fornecedores/fornecedor-form').then((m) => m.FornecedorForm),
          },
          {
            path: ':id',
            canActivate: [podeGuard('FORNECEDORES_ALTERAR', 'FORNECEDORES_EXCLUIR')],
            title: 'Editar fornecedor · StockOnYou',
            loadComponent: () => import('./pages/fornecedores/fornecedor-form').then((m) => m.FornecedorForm),
          },
        ],
      },
      {
        path: 'cadastros/tipos-produto',
        canActivate: [podeGuard('CATEGORIAS_CONSULTAR')],
        children: [
          {
            path: '',
            title: 'Tipos de produto · StockOnYou',
            loadComponent: () =>
              import('./pages/tipos-produto/tipos-produto-lista').then((m) => m.TiposProdutoLista),
          },
          {
            path: 'novo',
            canActivate: [podeGuard('CATEGORIAS_INCLUIR')],
            title: 'Novo tipo de produto · StockOnYou',
            loadComponent: () =>
              import('./pages/tipos-produto/tipo-produto-form').then((m) => m.TipoProdutoForm),
          },
          {
            path: ':id',
            canActivate: [podeGuard('CATEGORIAS_ALTERAR', 'CATEGORIAS_EXCLUIR')],
            title: 'Editar tipo de produto · StockOnYou',
            loadComponent: () =>
              import('./pages/tipos-produto/tipo-produto-form').then((m) => m.TipoProdutoForm),
          },
        ],
      },
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
    ],
  },
  { path: '**', redirectTo: 'inicio' },
];

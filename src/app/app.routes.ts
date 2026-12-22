import { Routes } from '@angular/router';

import { authGuard, perfilGuard, visitanteGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [visitanteGuard],
    title: 'Entrar · StockOnYou',
    loadComponent: () => import('./pages/login/login').then((m) => m.Login),
  },
  {
    path: 'esqueci-senha',
    canActivate: [visitanteGuard],
    title: 'Esqueci minha senha · StockOnYou',
    loadComponent: () => import('./pages/esqueci-senha/esqueci-senha').then((m) => m.EsqueciSenha),
  },
  {
    // Sem guarda: o link do e-mail pode ser aberto mesmo com alguém logado no navegador.
    path: 'redefinir-senha',
    title: 'Nova senha · StockOnYou',
    loadComponent: () => import('./pages/redefinir-senha/redefinir-senha').then((m) => m.RedefinirSenha),
  },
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
        path: 'conta/senha',
        title: 'Alterar senha · StockOnYou',
        loadComponent: () => import('./pages/alterar-senha/alterar-senha').then((m) => m.AlterarSenha),
      },
      {
        path: 'conta/avisos',
        canActivate: [perfilGuard('ADMIN', 'GERENTE')],
        title: 'Avisos de estoque baixo · StockOnYou',
        loadComponent: () => import('./pages/avisos/avisos-config').then((m) => m.AvisosConfig),
      },
      {
        path: 'cadastros/usuarios',
        canActivate: [perfilGuard('ADMIN')],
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
        // Venda de balcão: qualquer perfil.
        path: 'balcao',
        title: 'Venda de balcão · StockOnYou',
        loadComponent: () => import('./pages/balcao/balcao').then((m) => m.Balcao),
      },
      {
        // Atendimento: qualquer perfil abre, lança, fecha e cancela.
        path: 'comandas',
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
        // Consultar e registrar: qualquer perfil.
        path: 'estoque/movimentacoes',
        children: [
          {
            path: '',
            title: 'Movimentações · StockOnYou',
            loadComponent: () =>
              import('./pages/movimentacoes/movimentacoes-lista').then((m) => m.MovimentacoesLista),
          },
          {
            path: 'nova',
            title: 'Nova movimentação · StockOnYou',
            loadComponent: () =>
              import('./pages/movimentacoes/movimentacao-form').then((m) => m.MovimentacaoForm),
          },
        ],
      },
      {
        path: 'estoque/alertas',
        canActivate: [perfilGuard('ADMIN', 'GERENTE')],
        title: 'Alertas de estoque · StockOnYou',
        loadComponent: () => import('./pages/alertas/alertas-lista').then((m) => m.AlertasLista),
      },
      {
        // Consulta: qualquer perfil. Cadastro e edição: ADMIN e GERENTE.
        path: 'cadastros/produtos',
        children: [
          {
            path: '',
            title: 'Produtos · StockOnYou',
            loadComponent: () => import('./pages/produtos/produtos-lista').then((m) => m.ProdutosLista),
          },
          {
            path: 'novo',
            canActivate: [perfilGuard('ADMIN', 'GERENTE')],
            title: 'Novo produto · StockOnYou',
            loadComponent: () => import('./pages/produtos/produto-form').then((m) => m.ProdutoForm),
          },
          {
            path: ':id',
            canActivate: [perfilGuard('ADMIN', 'GERENTE')],
            title: 'Editar produto · StockOnYou',
            loadComponent: () => import('./pages/produtos/produto-form').then((m) => m.ProdutoForm),
          },
        ],
      },
      {
        path: 'relatorios',
        canActivate: [perfilGuard('ADMIN', 'GERENTE')],
        children: [
          { path: '', pathMatch: 'full', redirectTo: 'vendas' },
          ...(
            [
              ['vendas', 'Vendas'],
              ['produtos', 'Mais vendidos'],
              ['estoque', 'Posição do estoque'],
              ['cancelamentos', 'Cancelamentos e ajustes'],
            ] as const
          ).map(([aba, titulo]) => ({
            path: aba,
            title: `${titulo} · Relatórios · StockOnYou`,
            data: { aba },
            loadComponent: () => import('./pages/relatorios/relatorios').then((m) => m.Relatorios),
          })),
        ],
      },
      {
        path: 'cadastros/garcons',
        canActivate: [perfilGuard('ADMIN', 'GERENTE')],
        children: [
          {
            path: '',
            title: 'Garçons · StockOnYou',
            loadComponent: () => import('./pages/garcons/garcons-lista').then((m) => m.GarconsLista),
          },
          {
            path: 'novo',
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
        canActivate: [perfilGuard('ADMIN', 'GERENTE')],
        children: [
          {
            path: '',
            title: 'Fornecedores · StockOnYou',
            loadComponent: () =>
              import('./pages/fornecedores/fornecedores-lista').then((m) => m.FornecedoresLista),
          },
          {
            path: 'novo',
            title: 'Novo fornecedor · StockOnYou',
            loadComponent: () => import('./pages/fornecedores/fornecedor-form').then((m) => m.FornecedorForm),
          },
          {
            path: ':id',
            title: 'Editar fornecedor · StockOnYou',
            loadComponent: () => import('./pages/fornecedores/fornecedor-form').then((m) => m.FornecedorForm),
          },
        ],
      },
      {
        path: 'cadastros/tipos-produto',
        canActivate: [perfilGuard('ADMIN', 'GERENTE')],
        children: [
          {
            path: '',
            title: 'Tipos de produto · StockOnYou',
            loadComponent: () =>
              import('./pages/tipos-produto/tipos-produto-lista').then((m) => m.TiposProdutoLista),
          },
          {
            path: 'novo',
            title: 'Novo tipo de produto · StockOnYou',
            loadComponent: () =>
              import('./pages/tipos-produto/tipo-produto-form').then((m) => m.TipoProdutoForm),
          },
          {
            path: ':id',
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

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
      { path: '', pathMatch: 'full', redirectTo: 'inicio' },
    ],
  },
  { path: '**', redirectTo: 'inicio' },
];

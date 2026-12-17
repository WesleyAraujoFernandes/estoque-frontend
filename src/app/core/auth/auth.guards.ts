import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { Perfil } from '../models/auth.models';
import { AuthService } from './auth.service';

/** Exige login; sem token válido, manda para /login guardando a URL pedida. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService);
  if (auth.autenticado()) return true;
  return inject(Router).createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
};

/** Tela de login: quem já está logado vai direto para o início. */
export const visitanteGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return auth.autenticado() ? inject(Router).createUrlTree(['/inicio']) : true;
};

/** Uso: canActivate: [authGuard, perfilGuard('ADMIN', 'GERENTE')] */
export const perfilGuard =
  (...perfis: Perfil[]): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    return auth.temPerfil(...perfis) ? true : inject(Router).createUrlTree(['/inicio']);
  };

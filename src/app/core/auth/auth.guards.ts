import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';

import { Perfil } from '../models/auth.models';
import { AuthService } from './auth.service';

/** Exige login. Quem leva ao Keycloak é AuthService.iniciar(), antes da primeira tela. */
export const authGuard: CanActivateFn = () => inject(AuthService).logado();

/** Uso: canActivate: [authGuard, perfilGuard('ADMIN', 'GERENTE')] */
export const perfilGuard =
  (...perfis: Perfil[]): CanActivateFn =>
  () => {
    const auth = inject(AuthService);
    return auth.temPerfil(...perfis) ? true : inject(Router).createUrlTree(['/inicio']);
  };

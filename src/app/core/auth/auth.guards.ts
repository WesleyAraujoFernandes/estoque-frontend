import { inject } from '@angular/core';
import { CanActivateFn, RedirectCommand, Router } from '@angular/router';

import { Permissao } from '../models/auth.models';
import { AuthService } from './auth.service';

/** Exige login. Quem leva ao Keycloak é AuthService.iniciar(), antes da primeira tela. */
export const authGuard: CanActivateFn = () => inject(AuthService).logado();

/** Exige uma das permissões. Uso: canActivate: [podeGuard('PRODUTOS_CONSULTAR')] */
export const podeGuard =
  (...permissoes: Permissao[]): CanActivateFn =>
  () =>
    inject(AuthService).pode(...permissoes) || semAcesso();

/** Usuários e perfis: só o administrador. */
export const adminGuard: CanActivateFn = () => inject(AuthService).admin() || semAcesso();

/** Só para quem entrou com o login de um garçom. */
export const garcomGuard: CanActivateFn = () => !!inject(AuthService).usuario()?.garcom || semAcesso();

/** Volta ao início, que explica o motivo. */
function semAcesso(): RedirectCommand {
  return new RedirectCommand(inject(Router).createUrlTree(['/inicio']), { state: { semAcesso: true } });
}

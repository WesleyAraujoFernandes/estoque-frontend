import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

const ROTAS_PUBLICAS = ['/auth/login', '/auth/esqueci-senha', '/auth/redefinir-senha'];

/**
 * - Envia "Authorization: Bearer <token>" nas chamadas à API (exceto as rotas públicas).
 * - Se a API responder 401 (token expirado/inválido ou usuário desativado), encerra a sessão
 *   e volta para o login com aviso de sessão expirada.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);

  const ehApi = req.url.startsWith(environment.apiUrl);
  // Rotas públicas: não levam token e um 401 nelas não significa sessão expirada.
  const ehLogin = ROTAS_PUBLICAS.some((r) => req.url.startsWith(`${environment.apiUrl}${r}`));

  let requisicao = req;
  if (ehApi && !ehLogin) {
    const token = auth.token;
    if (token) {
      requisicao = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
    }
  }

  return next(requisicao).pipe(
    catchError((erro: unknown) => {
      if (ehApi && !ehLogin && erro instanceof HttpErrorResponse && erro.status === 401) {
        auth.sessaoExpirada(router.url);
      }
      return throwError(() => erro);
    }),
  );
};

import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';

import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

/** Rotas da API que dispensam login. */
const ROTAS_PUBLICAS = ['/avisos-estoque/confirmar-link'];

/**
 * - Envia "Authorization: Bearer <token>" só nas chamadas à API, renovando o token se preciso.
 * - Um 401 com token recém-conferido significa que o sistema recusou o usuário.
 * - Um 403 indica que o perfil não permite a operação: o menu e os botões se acertam.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const ehApi = req.url.startsWith(`${environment.apiUrl}/`);
  const ehPublica = ROTAS_PUBLICAS.some((r) => req.url.startsWith(`${environment.apiUrl}${r}`));
  if (!ehApi || ehPublica) return next(req);

  const auth = inject(AuthService);
  return from(auth.token()).pipe(
    switchMap((token) => next(req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }))),
    catchError((erro: unknown) => {
      if (erro instanceof HttpErrorResponse && erro.status === 401) auth.acessoRecusado();
      if (erro instanceof HttpErrorResponse && erro.status === 403) auth.atualizarPermissoes();
      return throwError(() => erro);
    }),
  );
};

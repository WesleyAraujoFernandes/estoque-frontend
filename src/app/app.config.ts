import { registerLocaleData } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import localePt from '@angular/common/locales/pt';
import {
  ApplicationConfig,
  LOCALE_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
} from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { AuthService } from './core/auth/auth.service';

registerLocaleData(localePt);

/** Telas abertas sem login (link do aviso de estoque baixo). */
const TELAS_PUBLICAS = ['/confirmar-aviso'];

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(withInterceptors([authInterceptor])),
    // Entra no Keycloak antes da primeira tela
    provideAppInitializer(() =>
      TELAS_PUBLICAS.includes(location.pathname) ? undefined : inject(AuthService).iniciar(),
    ),
    { provide: LOCALE_ID, useValue: 'pt-BR' },
  ],
};

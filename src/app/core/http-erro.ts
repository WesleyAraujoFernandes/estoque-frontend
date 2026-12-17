import { HttpErrorResponse } from '@angular/common/http';

import { ProblemDetail } from './models/auth.models';

/** Converte um erro HTTP em mensagem amigável, usando o "detail" do backend quando houver. */
export function mensagemDeErro(erro: unknown, padrao = 'Ocorreu um erro inesperado.'): string {
  if (erro instanceof HttpErrorResponse) {
    if (erro.status === 0) {
      return 'Não foi possível conectar ao servidor. Verifique se o backend está no ar.';
    }
    const corpo = erro.error as ProblemDetail | null;
    if (corpo?.campos) {
      const primeiro = Object.values(corpo.campos)[0];
      if (primeiro) return primeiro;
    }
    if (corpo?.detail) return corpo.detail;
  }
  return padrao;
}

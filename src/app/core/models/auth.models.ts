export type Perfil = 'ADMIN' | 'GERENTE' | 'OPERADOR';

export interface Usuario {
  id: number;
  nome: string;
  email: string;
  perfil: Perfil;
  ativo: boolean;
  criadoEm: string;
}

/** Formato de erro do backend (application/problem+json). */
export interface ProblemDetail {
  title?: string;
  status?: number;
  detail?: string;
  campos?: Record<string, string>;
}

export const PERFIS: Perfil[] = ['ADMIN', 'GERENTE', 'OPERADOR'];

export const ROTULO_PERFIL: Record<Perfil, string> = {
  ADMIN: 'Administrador',
  GERENTE: 'Gerente',
  OPERADOR: 'Operador',
};

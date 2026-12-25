export type Acao = 'CONSULTAR' | 'INCLUIR' | 'ALTERAR' | 'FECHAR' | 'EXCLUIR';

/** Módulos que podem ser liberados num perfil (os mesmos do backend). */
export type Modulo =
  | 'COMANDAS'
  | 'MOVIMENTACOES'
  | 'ALERTAS'
  | 'PRODUTOS'
  | 'CATEGORIAS'
  | 'FORNECEDORES'
  | 'GARCONS'
  | 'RELATORIO_VENDAS'
  | 'RELATORIO_PRODUTOS'
  | 'RELATORIO_ESTOQUE'
  | 'RELATORIO_COMPRAS'
  | 'RELATORIO_CANCELAMENTOS';

/** Ex.: PRODUTOS_CONSULTAR. */
export type Permissao = `${Modulo}_${Acao}`;

/** Garçom que usa um login: só id e nome. */
export interface GarcomLigado {
  id: number;
  nome: string;
}

/** Usuário na tela de usuários. */
export interface Usuario {
  id: number;
  nome: string;
  email: string;
  perfilId: number;
  /** Nome do perfil de acesso. */
  perfil: string;
  /** Garçom ligado a este login. */
  garcom: GarcomLigado | null;
  ativo: boolean;
  criadoEm: string;
}

/** Quem está usando o sistema (/auth/me). */
export interface UsuarioLogado {
  id: number;
  nome: string;
  email: string;
  perfil: string;
  /** Acesso total, inclusive a usuários e perfis. */
  admin: boolean;
  modoEscuro: boolean;
  /** Preenchido quando quem entrou é um garçom. */
  garcom: GarcomLigado | null;
  permissoes: Permissao[];
}

/** Formato de erro do backend (application/problem+json). */
export interface ProblemDetail {
  title?: string;
  status?: number;
  detail?: string;
  campos?: Record<string, string>;
}

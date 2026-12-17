/** Página devolvida pelo backend (PageResponse). */
export interface Pagina<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Referência resumida a outra entidade (id + nome). */
export interface Ref {
  id: number;
  nome: string;
}

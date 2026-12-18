/** Resposta de GET /api/dashboard/resumo. */
export interface DashboardResumo {
  totalProdutosAtivos: number;
  /** Ativos no estoque mínimo ou abaixo (precisam de reposição). */
  produtosAbaixoDoMinimo: number;
  /** Ativos com saldo zero (já contados em produtosAbaixoDoMinimo). */
  produtosSemEstoque: number;
  valorTotalEmEstoque: number;
  movimentacoesHoje: number;
}

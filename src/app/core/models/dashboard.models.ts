/** Resposta de GET /api/dashboard/resumo. */
export interface DashboardResumo {
  totalProdutosAtivos: number;
  produtosAbaixoDoMinimo: number;
  valorTotalEmEstoque: number;
  movimentacoesHoje: number;
}

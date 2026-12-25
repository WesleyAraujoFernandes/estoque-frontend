import { Permissao } from '../core/models/auth.models';

export interface ItemMenu {
  rotulo: string;
  rota: string;
  /** Ícone: caminho SVG (heroicons outline, 24x24). */
  icone: string;
  /** Permissão para ver o item; sem ela, todos veem. */
  acesso?: Permissao;
  /** Só o administrador vê. */
  soAdmin?: boolean;
  /** Só quem entrou com o login de um garçom vê. */
  soGarcom?: boolean;
  /** Mostra ao lado do item o indicador discreto de produtos a repor. */
  alertaReposicao?: boolean;
  /** Aparece também na barra de baixo, no celular. */
  barra?: boolean;
  /** Mostra ao lado do item a quantidade de alertas em aberto. */
  contadorAlertas?: boolean;
}

export interface SecaoMenu {
  titulo?: string;
  itens: ItemMenu[];
  /** Texto mostrado quando a seção ainda não tem itens visíveis. */
  vazio?: string;
}

const ICONE = {
  inicio: 'M2.25 12l8.954-8.955a1.126 1.126 0 011.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25',
  // heroicons "clipboard-document-list"
  comandas:
    'M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z',
  // heroicons "arrows-right-left"
  movimentacoes: 'M7.5 21L3 16.5m0 0L7.5 12M3 16.5h13.5m0-13.5L21 7.5m0 0L16.5 12M21 7.5H7.5',
  // heroicons "bell-alert"
  alertas:
    'M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0M3.124 7.5A8.969 8.969 0 015.292 3m13.416 0a8.969 8.969 0 012.168 4.5',
  // heroicons "cube"
  produtos:
    'M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9',
  // heroicons "truck"
  fornecedores:
    'M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12',
  // heroicons "identification"
  garcons:
    'M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 002.25-2.25V6.75A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25v10.5A2.25 2.25 0 004.5 19.5zm6-10.125a1.875 1.875 0 11-3.75 0 1.875 1.875 0 013.75 0zm1.294 6.336a6.721 6.721 0 01-3.17.789 6.721 6.721 0 01-3.168-.789 3.376 3.376 0 016.338 0z',
  // heroicons "tag"
  tiposProduto:
    'M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z M6 6h.008v.008H6V6z',
  // heroicons "shopping-bag"
  balcao:
    'M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007zM8.625 10.5a.375.375 0 11-.75 0 .375.375 0 01.75 0zm7.5 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z',
  // heroicons "banknotes"
  meuExtrato:
    'M2.25 18.75a60.07 60.07 0 0115.797 2.101c.727.198 1.453-.342 1.453-1.096V18.75M3.75 4.5v.75A.75.75 0 013 6h-.75m0 0v-.375c0-.621.504-1.125 1.125-1.125H20.25M2.25 6v9m18-10.5v.75c0 .414.336.75.75.75h.75m-1.5-1.5h.375c.621 0 1.125.504 1.125 1.125v9.75c0 .621-.504 1.125-1.125 1.125h-.375m1.5-1.5H21a.75.75 0 00-.75.75v.75m0 0H3.75m0 0h-.375a1.125 1.125 0 01-1.125-1.125V15m1.5 1.5v-.75A.75.75 0 003 15h-.75M15 10.5a3 3 0 11-6 0 3 3 0 016 0zm3 0h.008v.008H18V10.5zm-12 0h.008v.008H6V10.5z',
  // heroicons "chart-bar"
  vendas:
    'M3 13.125C3 12.504 3.504 12 4.125 12h2.25c.621 0 1.125.504 1.125 1.125v6.75C7.5 20.496 6.996 21 6.375 21h-2.25A1.125 1.125 0 013 19.875v-6.75zM9.75 8.625c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125v11.25c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V8.625zM16.5 4.125c0-.621.504-1.125 1.125-1.125h2.25C20.496 3 21 3.504 21 4.125v15.75c0 .621-.504 1.125-1.125 1.125h-2.25a1.125 1.125 0 01-1.125-1.125V4.125z',
  // heroicons "arrow-trending-up"
  maisVendidos: 'M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941',
  // heroicons "archive-box"
  posicaoEstoque:
    'M20.25 7.5l-.625 10.632a2.25 2.25 0 01-2.247 2.118H6.622a2.25 2.25 0 01-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125z',
  // heroicons "shopping-cart"
  compras:
    'M2.25 3h1.386c.51 0 .955.343 1.087.835l.383 1.437M7.5 14.25a3 3 0 00-3 3h15.75m-12.75-3h11.218c1.121-2.3 2.1-4.684 2.924-7.138a60.114 60.114 0 00-16.536-1.84M7.5 14.25L5.106 5.272M6 20.25a.75.75 0 11-1.5 0 .75.75 0 011.5 0zm12.75 0a.75.75 0 11-1.5 0 .75.75 0 011.5 0z',
  // heroicons "x-circle"
  cancelamentos: 'M9.75 9.75l4.5 4.5m0-4.5l-4.5 4.5M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  // heroicons "key"
  perfis:
    'M15.75 5.25a3 3 0 013 3m3 0a6 6 0 01-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1121.75 8.25z',
  usuarios:
    'M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
};

/**
 * Menu lateral. Para incluir uma tela nova, adicione um item na seção certa
 * (e a rota correspondente em app.routes.ts, com o mesmo podeGuard).
 */
export const MENU: SecaoMenu[] = [
  { itens: [{ rotulo: 'Início', rota: '/inicio', icone: ICONE.inicio, barra: true }] },
  {
    titulo: 'Atendimento',
    itens: [
      { rotulo: 'Comandas', rota: '/comandas', acesso: 'COMANDAS_CONSULTAR', icone: ICONE.comandas, barra: true },
      { rotulo: 'Balcão', rota: '/balcao', acesso: 'COMANDAS_FECHAR', icone: ICONE.balcao, barra: true },
      { rotulo: 'Meu extrato', rota: '/meu-extrato', soGarcom: true, icone: ICONE.meuExtrato, barra: true },
    ],
  },
  {
    titulo: 'Estoque',
    itens: [
      { rotulo: 'Movimentações', rota: '/estoque/movimentacoes', acesso: 'MOVIMENTACOES_CONSULTAR', icone: ICONE.movimentacoes },
      {
        rotulo: 'Alertas',
        rota: '/estoque/alertas', acesso: 'ALERTAS_CONSULTAR',
        icone: ICONE.alertas,
        contadorAlertas: true,
      },
    ],
  },
  {
    titulo: 'Cadastros',
    itens: [
      { rotulo: 'Produtos', rota: '/cadastros/produtos', acesso: 'PRODUTOS_CONSULTAR', icone: ICONE.produtos, alertaReposicao: true },
      {
        rotulo: 'Tipos de produto',
        rota: '/cadastros/tipos-produto', acesso: 'CATEGORIAS_CONSULTAR',
        icone: ICONE.tiposProduto,
      },
      {
        rotulo: 'Fornecedores',
        rota: '/cadastros/fornecedores', acesso: 'FORNECEDORES_CONSULTAR',
        icone: ICONE.fornecedores,
      },
      { rotulo: 'Garçons', rota: '/cadastros/garcons', acesso: 'GARCONS_CONSULTAR', icone: ICONE.garcons },
      { rotulo: 'Usuários', rota: '/cadastros/usuarios', soAdmin: true, icone: ICONE.usuarios },
      { rotulo: 'Perfis de acesso', rota: '/cadastros/perfis', soAdmin: true, icone: ICONE.perfis },
    ],
  },
  {
    titulo: 'Relatórios',
    itens: [
      { rotulo: 'Vendas', rota: '/relatorios/vendas', acesso: 'RELATORIO_VENDAS_CONSULTAR', icone: ICONE.vendas },
      { rotulo: 'Mais vendidos', rota: '/relatorios/produtos', acesso: 'RELATORIO_PRODUTOS_CONSULTAR', icone: ICONE.maisVendidos },
      { rotulo: 'Posição do estoque', rota: '/relatorios/estoque', acesso: 'RELATORIO_ESTOQUE_CONSULTAR', icone: ICONE.posicaoEstoque },
      { rotulo: 'Compras', rota: '/relatorios/compras', acesso: 'RELATORIO_COMPRAS_CONSULTAR', icone: ICONE.compras },
      {
        rotulo: 'Cancelamentos e ajustes',
        rota: '/relatorios/cancelamentos', acesso: 'RELATORIO_CANCELAMENTOS_CONSULTAR',
        icone: ICONE.cancelamentos,
      },
    ],
  },
];

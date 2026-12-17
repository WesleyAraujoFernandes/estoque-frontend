import { Perfil } from '../core/models/auth.models';

export interface ItemMenu {
  rotulo: string;
  rota: string;
  /** Ícone: caminho SVG (heroicons outline, 24x24). */
  icone: string;
  /** Se informado, só esses perfis veem o item. */
  perfis?: Perfil[];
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
  // heroicons "cube"
  produtos:
    'M21 7.5l-9-5.25L3 7.5m18 0l-9 5.25m9-5.25v9l-9 5.25M3 7.5l9 5.25M3 7.5v9l9 5.25m0-9v9',
  // heroicons "truck"
  fornecedores:
    'M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 00-10.026 0 1.106 1.106 0 00-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12',
  // heroicons "tag"
  tiposProduto:
    'M9.568 3H5.25A2.25 2.25 0 003 5.25v4.318c0 .597.237 1.17.659 1.591l9.581 9.581c.699.699 1.78.872 2.607.33a18.095 18.095 0 005.223-5.223c.542-.827.369-1.908-.33-2.607L11.16 3.66A2.25 2.25 0 009.568 3z M6 6h.008v.008H6V6z',
  usuarios:
    'M15 19.128a9.38 9.38 0 002.625.372 9.337 9.337 0 004.121-.952 4.125 4.125 0 00-7.533-2.493M15 19.128v-.003c0-1.113-.285-2.16-.786-3.07M15 19.128v.106A12.318 12.318 0 018.624 21c-2.331 0-4.512-.645-6.374-1.766l-.001-.109a6.375 6.375 0 0111.964-3.07M12 6.375a3.375 3.375 0 11-6.75 0 3.375 3.375 0 016.75 0zm8.25 2.25a2.625 2.625 0 11-5.25 0 2.625 2.625 0 015.25 0z',
};

/**
 * Menu lateral. Para incluir uma tela nova, adicione um item na seção certa
 * (e a rota correspondente em app.routes.ts, com o mesmo perfilGuard).
 */
export const MENU: SecaoMenu[] = [
  { itens: [{ rotulo: 'Início', rota: '/inicio', icone: ICONE.inicio }] },
  {
    titulo: 'Atendimento',
    itens: [{ rotulo: 'Comandas', rota: '/comandas', icone: ICONE.comandas }],
  },
  {
    titulo: 'Estoque',
    itens: [{ rotulo: 'Movimentações', rota: '/estoque/movimentacoes', icone: ICONE.movimentacoes }],
  },
  {
    titulo: 'Cadastros',
    itens: [
      { rotulo: 'Produtos', rota: '/cadastros/produtos', icone: ICONE.produtos },
      {
        rotulo: 'Tipos de produto',
        rota: '/cadastros/tipos-produto',
        icone: ICONE.tiposProduto,
        perfis: ['ADMIN', 'GERENTE'],
      },
      {
        rotulo: 'Fornecedores',
        rota: '/cadastros/fornecedores',
        icone: ICONE.fornecedores,
        perfis: ['ADMIN', 'GERENTE'],
      },
      { rotulo: 'Usuários', rota: '/cadastros/usuarios', icone: ICONE.usuarios, perfis: ['ADMIN'] },
    ],
  },
  { titulo: 'Relatórios', itens: [], vazio: 'Em breve' },
];

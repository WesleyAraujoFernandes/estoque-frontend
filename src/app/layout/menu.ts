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
    titulo: 'Cadastros',
    itens: [{ rotulo: 'Usuários', rota: '/cadastros/usuarios', icone: ICONE.usuarios, perfis: ['ADMIN'] }],
  },
  { titulo: 'Relatórios', itens: [], vazio: 'Em breve' },
];

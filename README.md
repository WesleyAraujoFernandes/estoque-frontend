# StockOnYou · Frontend

Telas do sistema de estoque, comandas e venda de balcão para bares e restaurantes, no computador, no tablet e no celular.
**Angular 20**, **Tailwind CSS 4** e **Nx**. A API e a instalação ficam no
[`estoque-backend`](https://github.com/WesleyAraujoFernandes/estoque-backend).

## Rodar em desenvolvimento

Pré-requisitos: Node.js, o Keycloak e a API no ar (veja o README do backend).

```bash
npm install
npm start
```

Abra http://localhost:4200 e entre com um usuário cadastrado no sistema. O login acontece na página do Keycloak.

| Ambiente         | Arquivo em `src/environments`     | API                         | Login             |
|------------------|-----------------------------------|-----------------------------|-------------------|
| Desenvolvimento  | `environment.development.ts`      | `http://localhost:8080/api` | `localhost:8091`  |
| Aparelhos da rede| `environment.ts`                  | `/api`, no mesmo endereço   | porta 8443        |

## Publicar para os aparelhos da rede

Na pasta do `estoque-backend`:

```powershell
powershell -ExecutionPolicy Bypass -File rede\publicar-tela.ps1
```

O script compila esta pasta e publica em `https://ENDERECO`. Quem estiver com o sistema aberto recebe um aviso para atualizar.

## Telas

| Seção       | Tela                         | Rota                       |
|-------------|------------------------------|----------------------------|
| —           | Início, com o resumo do dia  | `/inicio`                  |
| Atendimento | Comandas abertas e histórico | `/comandas`                |
|             | Venda de balcão              | `/balcao`                  |
| Estoque     | Movimentações                | `/estoque/movimentacoes`   |
|             | Alertas                      | `/estoque/alertas`         |
| Cadastros   | Produtos                     | `/cadastros/produtos`      |
|             | Tipos de produto             | `/cadastros/tipos-produto` |
|             | Fornecedores                 | `/cadastros/fornecedores`  |
|             | Garçons, descontos e extrato | `/cadastros/garcons`       |
|             | Meu extrato (login do garçom) | `/meu-extrato`            |
|             | Usuários (só administrador)  | `/cadastros/usuarios`      |
|             | Perfis de acesso (só administrador) | `/cadastros/perfis` |
| Relatórios  | Vendas, mais vendidos, posição do estoque, compras, cancelamentos e ajustes | `/relatorios/...` |
| Conta       | Avisos de estoque baixo por e-mail | `/conta/avisos`      |
|             | Verificação em duas etapas   | `/conta/verificacao`       |
| Sem login   | Confirmar aviso pelo link do e-mail | `/confirmar-aviso`  |

## Modo escuro

É o padrão. O interruptor na barra superior grava a escolha no usuário, que a encontra em qualquer aparelho; uma cópia do
último modo fica no navegador para a abertura (`shared/tema.ts`). As telas não têm classes próprias para o
escuro: `styles.css` dá um segundo valor às cores do Tailwind em uso. A impressão é sempre clara.

## Login e permissões

- **Login** (`core/auth/auth.service.ts`): Keycloak, com OAuth2 (Authorization Code com PKCE). O sistema não vê a senha, e o
  token fica só na memória da página. Alterar a senha e recuperá-la também são telas do Keycloak,
  assim como ativar e desativar a verificação em duas etapas.
- **Permissões:** vêm de `/api/auth/me`. No template, `*pode="'PRODUTOS_INCLUIR'"` mostra só para quem tem; no código,
  `auth.pode(...)`. É só visual: quem recusa a operação é a API.
- **Rotas** (`core/auth/auth.guards.ts`): `authGuard` exige login, `podeGuard('PRODUTOS_INCLUIR')` exige a permissão e
  `adminGuard` é só para administrador.
- **Chamadas** (`core/auth/auth.interceptor.ts`): enviam o token à API. Um 401 mostra "Sem acesso", e um 403 atualiza as
  permissões.
- **Menu** (`layout/menu.ts`): cada item tem a permissão que exige. Tela nova: inclua a rota em `app.routes.ts` com o mesmo
  `podeGuard`.

## Celular e tablet

- **Abaixo de 1024 px:** menu em gaveta, barra de atalhos embaixo e controles do tamanho do dedo (`shared/tela.ts`, `styles.css`).
- **Abaixo de 768 px:** as tabelas viram blocos, com a diretiva `appCartoes` (`shared/cartoes.ts`).
- **Aplicativo instalável** (`public/manifest.webmanifest`, `public/sw.js`, `shared/aplicativo.ts`): ícone na tela inicial, tela
  cheia e avisos de falta de conexão e de versão nova. Não funciona sem conexão: nenhum dado do sistema fica guardado no aparelho.
  Ao mudar o `sem-conexao.html`, mude também a versão em `sw.js`.

## Estrutura

```
src/app
├── core/      Serviços da API, login, permissões, modelos e formatos
├── layout/    Moldura das telas, menu e alertas do login
├── pages/     Uma pasta por tela
└── shared/    Gráfico, seletor de produto, tabelas em blocos e aplicativo
public/        Ícones, manifesto e página de "sem conexão"
```

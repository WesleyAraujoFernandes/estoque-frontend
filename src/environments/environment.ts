/** Produção: ajuste apiUrl e keycloak.url para os endereços públicos do backend e do Keycloak. */
export const environment = {
  production: true,
  apiUrl: '/api',
  keycloak: { url: `${location.origin}/keycloak`, realm: 'estoque-realm', clientId: 'estoque-app' },
};

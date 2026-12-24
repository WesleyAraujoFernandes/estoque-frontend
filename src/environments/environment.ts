/** Aparelhos da rede: tela e API no mesmo endereço; login na porta 8443 (ver rede/ no backend). */
export const environment = {
  production: true,
  apiUrl: '/api',
  keycloak: { url: `https://${location.hostname}:8443`, realm: 'estoque-realm', clientId: 'estoque-app' },
};

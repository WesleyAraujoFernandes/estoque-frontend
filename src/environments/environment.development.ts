/** Desenvolvimento: backend Spring Boot local (CORS já libera http://localhost:4200). */
export const environment = {
  production: false,
  apiUrl: 'http://localhost:8080/api',
  keycloak: { url: 'http://localhost:8091', realm: 'estoque-realm', clientId: 'estoque-app' },
};

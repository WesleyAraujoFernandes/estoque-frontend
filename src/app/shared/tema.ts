import { signal } from '@angular/core';

/**
 * A escolha é do usuário e fica no servidor (AuthService). Aqui fica uma cópia do último modo usado neste
 * aparelho, que o index.html aplica antes do login; sem ela, escuro.
 */
const CHAVE = 'stockonyou.tema';
const raiz = document.documentElement;
const escuro = signal(raiz.classList.contains('escuro'));

export const modoEscuro = escuro.asReadonly();

export function aplicarModo(valor: boolean): void {
  mostrar(valor);
  localStorage.setItem(CHAVE, valor ? 'escuro' : 'claro');
}

function mostrar(valor: boolean): void {
  escuro.set(valor);
  raiz.classList.toggle('escuro', valor);
  // Barra do navegador e do aplicativo instalado
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', valor ? '#162033' : '#ffffff');
}

// Trocado em outra aba
addEventListener('storage', (e) => {
  if (e.key === CHAVE) mostrar(e.newValue !== 'claro');
});

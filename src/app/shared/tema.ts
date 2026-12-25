import { signal } from '@angular/core';

/** Escolha guardada neste aparelho; sem ela, claro. O index.html a aplica antes de a tela aparecer. */
const CHAVE = 'stockonyou.tema';
const raiz = document.documentElement;
const escuro = signal(raiz.classList.contains('escuro'));

export const modoEscuro = escuro.asReadonly();

export function alternarTema(): void {
  aplicar(!escuro());
  localStorage.setItem(CHAVE, escuro() ? 'escuro' : 'claro');
}

function aplicar(valor: boolean): void {
  escuro.set(valor);
  raiz.classList.toggle('escuro', valor);
  // Barra do navegador e do aplicativo instalado
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', valor ? '#162033' : '#ffffff');
}

// Trocado em outra aba
addEventListener('storage', (e) => {
  if (e.key === CHAVE) aplicar(e.newValue === 'escuro');
});

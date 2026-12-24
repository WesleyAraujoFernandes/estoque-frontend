import { signal } from '@angular/core';

/** Celular ou tablet em pé: mesmo limite do "lg" do Tailwind, em que o menu lateral vira gaveta. */
const consulta = matchMedia('(max-width: 1023.98px)');
const pequena = signal(consulta.matches);
consulta.addEventListener('change', (e) => pequena.set(e.matches));

export const telaPequena = pequena.asReadonly();

/** Nas telas pequenas, volta ao início da página ao trocar o que ela mostra. */
export function irParaTopo(): void {
  if (telaPequena()) setTimeout(() => window.scrollTo(0, 0));
}

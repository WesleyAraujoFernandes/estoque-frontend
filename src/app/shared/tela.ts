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

/** Mensagem geral do formulário ou a de um campo. */
const MENSAGEM = '[role=alert], p.text-red-600';

/**
 * Com o "Salvar" fixo no rodapé, o erro pode ficar fora da vista: leva a tela até o primeiro campo
 * com problema ou, se quem recusou foi o servidor, até a mensagem quando ela aparecer.
 */
export function mostrarErroDoFormulario(evento: Event): void {
  const form = evento.target;
  const pagina = evento.currentTarget;
  if (!telaPequena() || !(form instanceof HTMLElement) || !(pagina instanceof HTMLElement)) return;
  const observador = new MutationObserver((mudancas) => {
    for (const no of mudancas.flatMap((m) => [...m.addedNodes])) {
      if (!(no instanceof HTMLElement)) continue;
      const alerta = no.matches(MENSAGEM) ? no : no.querySelector(MENSAGEM);
      if (alerta) {
        observador.disconnect();
        alerta.scrollIntoView({ block: 'center' });
        return;
      }
    }
  });
  observador.observe(pagina, { childList: true, subtree: true });
  setTimeout(() => observador.disconnect(), 15_000);
  setTimeout(() => {
    const campo = form.querySelector('.campo-erro, .border-red-400, .text-red-600');
    if (campo) {
      observador.disconnect();
      campo.scrollIntoView({ block: 'center' });
    }
  }, 50);
}

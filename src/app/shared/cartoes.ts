import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';

/**
 * Tabela que, no celular, mostra cada linha como um bloco com o nome de cada campo (estilos em
 * styles.css, ".cartoes"). Nada fica escondido nem cortado; nas telas maiores continua tabela.
 *
 * Uso: <table appCartoes> ou <table appCartoes="1">, em que o número é a coluna usada como título
 * do bloco (padrão: a primeira). Os nomes vêm do cabeçalho; cabeçalho só para leitor de tela
 * (sr-only) indica a coluna de ações.
 */
@Directive({ selector: 'table[appCartoes]', host: { class: 'cartoes' } })
export class Cartoes {
  readonly titulo = input(0, { alias: 'appCartoes', transform: (v: string | number) => Number(v) || 0 });

  private readonly tabela = inject<ElementRef<HTMLTableElement>>(ElementRef).nativeElement;

  constructor() {
    const observador = new MutationObserver(() => this.marcar());
    afterNextRender(() => {
      this.marcar();
      observador.observe(this.tabela, { childList: true, subtree: true, characterData: true });
    });
    inject(DestroyRef).onDestroy(() => observador.disconnect());
  }

  private marcar(): void {
    const colunas = [...(this.tabela.tHead?.rows[0]?.cells ?? [])].map((th) => ({
      nome: texto(th),
      acoes: !!th.querySelector('.sr-only'),
    }));
    for (const corpo of this.tabela.tBodies) {
      for (const linha of corpo.rows) {
        let coluna = 0;
        for (const celula of linha.cells) {
          const papel =
            !texto(celula) && !celula.querySelector('input, select, div')
              ? 'vazia'
              : celula.colSpan > 1
                ? 'inteira'
                : coluna === this.titulo()
                  ? 'titulo'
                  : colunas[coluna]?.acoes
                    ? 'acoes'
                    : 'campo';
          celula.dataset['papel'] = papel;
          celula.dataset['rotulo'] = papel === 'campo' ? (colunas[coluna]?.nome ?? '') : '';
          coluna += celula.colSpan;
        }
      }
    }
  }
}

function texto(e: Element): string {
  return (e.textContent ?? '').replace(/\s+/g, ' ').trim();
}

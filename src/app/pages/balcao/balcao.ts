import { CurrencyPipe } from '@angular/common';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Comanda, ComandasService, FechamentoComanda } from '../../core/comandas/comandas.service';
import { Produto } from '../../core/produtos/produtos.service';
import { SeletorProduto } from '../../shared/seletor-produto';
import { irParaTopo, telaPequena } from '../../shared/tela';
import { FechamentoComanda as PainelPagamento, mensagemComandaFechada } from '../comandas/fechamento-comanda';

interface LinhaVenda {
  produto: Produto;
  quantidade: number;
}

/**
 * Venda de balcão (/balcao): o cliente escolhe, paga na hora e vai embora.
 * Os itens ficam só na tela até concluir; aí a venda é gravada já fechada e o estoque é baixado.
 */
@Component({
  selector: 'app-balcao',
  imports: [CurrencyPipe, RouterLink, SeletorProduto, PainelPagamento],
  templateUrl: './balcao.html',
})
export class Balcao {
  private readonly service = inject(ComandasService);

  private readonly seletor = viewChild(SeletorProduto);
  private readonly campoQuantidade = viewChild<ElementRef<HTMLInputElement>>('campoQuantidade');

  protected readonly produto = signal<Produto | null>(null);
  protected readonly quantidade = signal(1);
  protected readonly itens = signal<LinhaVenda[]>([]);
  protected readonly cliente = signal('');
  protected readonly erroItem = signal<string | null>(null);
  protected readonly telaPequena = telaPequena;
  /** No celular, os itens e o pagamento aparecem um de cada vez. */
  protected readonly pagando = signal(false);

  /** Muda a cada venda concluída: recria o painel de pagamento zerado. */
  protected readonly chaveVenda = signal(0);
  protected readonly ultimaVenda = signal<Comanda | null>(null);
  protected readonly mensagemVenda = computed(() => {
    const v = this.ultimaVenda();
    return v ? mensagemComandaFechada(v) : null;
  });

  protected readonly quantidadeTotal = computed(() => this.itens().reduce((s, i) => s + i.quantidade, 0));
  /** Em centavos para não errar arredondamento. */
  protected readonly subtotal = computed(
    () => this.itens().reduce((s, i) => s + Math.round(i.produto.precoVenda * 100) * i.quantidade, 0) / 100,
  );

  /** Linhas cujo saldo (no momento em que o produto foi escolhido) não cobre a quantidade. */
  protected readonly semSaldo = computed(() =>
    this.itens().filter((i) => i.quantidade > i.produto.quantidade).map((i) => i.produto.id),
  );

  /** Chamado pelo painel de pagamento ao confirmar. */
  protected readonly enviar = (dados: FechamentoComanda) =>
    this.service.venderBalcao({
      itens: this.itens().map((i) => ({ produtoId: i.produto.id, quantidade: i.quantidade })),
      cliente: this.cliente().trim() || null,
      desconto: dados.desconto,
      pagamentos: dados.pagamentos,
    });

  protected escolherProduto(p: Produto | null): void {
    this.produto.set(p);
    this.erroItem.set(null);
    if (p && !telaPequena()) {
      // Produto escolhido: vai para a quantidade (Enter adiciona).
      setTimeout(() => {
        const campo = this.campoQuantidade()?.nativeElement;
        campo?.focus();
        campo?.select();
      });
    }
  }

  protected definirQuantidade(evento: Event): void {
    const n = Math.trunc(Number((evento.target as HTMLInputElement).value));
    this.quantidade.set(Number.isFinite(n) ? n : 0);
  }

  protected somarQuantidade(delta: number): void {
    this.quantidade.update((q) => Math.min(9999, Math.max(1, (q || 0) + delta)));
  }

  /** Adiciona o produto escolhido; se já estiver na venda, soma na mesma linha. */
  protected adicionar(): void {
    const p = this.produto();
    const qtd = this.quantidade();
    if (!p) {
      this.erroItem.set('Escolha o produto.');
      return;
    }
    if (!(qtd >= 1 && qtd <= 9999)) {
      this.erroItem.set('Quantidade de 1 a 9999.');
      return;
    }
    this.ultimaVenda.set(null);
    this.itens.update((linhas) => {
      const existente = linhas.find((l) => l.produto.id === p.id);
      return existente
        ? linhas.map((l) => (l === existente ? { ...l, quantidade: Math.min(9999, l.quantidade + qtd) } : l))
        : [...linhas, { produto: p, quantidade: qtd }];
    });
    this.produto.set(null);
    this.quantidade.set(1);
    this.erroItem.set(null);
    this.seletor()?.focar();
  }

  protected alterarLinha(linha: LinhaVenda, delta: number): void {
    const nova = linha.quantidade + delta;
    if (nova <= 0) {
      this.removerLinha(linha);
      return;
    }
    this.itens.update((ls) => ls.map((l) => (l === linha ? { ...l, quantidade: Math.min(9999, nova) } : l)));
  }

  protected removerLinha(linha: LinhaVenda): void {
    this.itens.update((ls) => ls.filter((l) => l !== linha));
  }

  protected mostrarPagamento(mostrar: boolean): void {
    this.pagando.set(mostrar);
    irParaTopo();
  }

  protected limpar(): void {
    this.mostrarPagamento(false);
    this.itens.set([]);
    this.cliente.set('');
    this.produto.set(null);
    this.quantidade.set(1);
    this.erroItem.set(null);
    this.chaveVenda.update((k) => k + 1);
    this.seletor()?.focar();
  }

  protected aoConcluir(venda: Comanda): void {
    this.limpar();
    this.ultimaVenda.set(venda);
  }

  protected valor(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }
}

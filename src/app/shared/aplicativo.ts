import { signal } from '@angular/core';

import { environment } from '../../environments/environment';

/** Evento do Chrome e do Edge; ainda não está nos tipos do TypeScript. */
interface PedidoDeInstalacao extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/** Intervalo mínimo entre duas procuras por versão nova. */
const RECONFERIR_MS = 60_000;
const PROCURAR_A_CADA_MS = 15 * 60_000;

const pedido = signal<PedidoDeInstalacao | null>(null);
const nova = signal(false);
let ultimaProcura = Date.now();

/** O navegador só oferece a instalação com o certificado confiável e o sistema ainda não instalado. */
export const pedidoDeInstalacao = pedido.asReadonly();
/** Há uma tela mais nova no servidor do que a que está aberta. */
export const versaoNova = nova.asReadonly();

/** Chamado antes de o Angular iniciar: o navegador pode oferecer a instalação logo na abertura. */
export function prepararAplicativo(): void {
  addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pedido.set(e as PedidoDeInstalacao);
  });
  addEventListener('appinstalled', () => pedido.set(null));

  if (!environment.production) return;
  // Sem certificado confiável o registro é recusado, e o sistema funciona do mesmo jeito
  navigator.serviceWorker?.register('/sw.js').catch(() => {});
  // Instalado, o sistema passa dias aberto sem recarregar
  document.addEventListener('visibilitychange', () => void procurarVersaoNova());
  setInterval(() => void procurarVersaoNova(), PROCURAR_A_CADA_MS);
}

/** Mostra a pergunta do navegador. Cada pedido só pode ser usado uma vez. */
export async function instalarAplicativo(): Promise<void> {
  const p = pedido();
  pedido.set(null);
  await p?.prompt();
}

async function procurarVersaoNova(): Promise<void> {
  const agora = Date.now();
  if (nova() || document.visibilityState !== 'visible' || agora - ultimaProcura < RECONFERIR_MS) return;
  ultimaProcura = agora;
  try {
    const r = await fetch('/', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
    if (!r.ok) return;
    const publicada = versao(new DOMParser().parseFromString(await r.text(), 'text/html'));
    if (publicada && publicada !== versao(document)) nova.set(true);
  } catch {
    // Sem resposta: procura de novo depois
  }
}

/** O nome do arquivo principal muda a cada publicação com alterações. */
function versao(pagina: Document): string | null {
  return pagina.querySelector('script[src^="main-"]')?.getAttribute('src') ?? null;
}

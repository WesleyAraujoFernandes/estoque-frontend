/*
 * Só troca a tela de erro do navegador por um aviso quando o servidor não responde (aparelho fora do
 * Wi-Fi, computador desligado). O sistema não é guardado no aparelho: tela e dados vêm sempre do servidor.
 * Ao mudar o sem-conexao.html, mude também a versão.
 */
const GUARDADO = 'sem-conexao-3';
const AVISO = '/sem-conexao.html';
/** Fora do Wi-Fi, o endereço da rede local pode demorar minutos para falhar. */
const ESPERA_MS = 10000;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(GUARDADO)
      .then((c) => c.add(new Request(AVISO, { cache: 'reload' })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== GUARDADO).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  // Cancelar, e não só desistir: um pedido pendurado seguraria a próxima tentativa
  e.respondWith(
    fetch(e.request, { signal: AbortSignal.timeout(ESPERA_MS) }).catch(async (erro) => {
      const aviso = await caches.match(AVISO);
      if (aviso) return aviso;
      throw erro;
    }),
  );
});

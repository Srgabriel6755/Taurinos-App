const CACHE_NAME = 'taurinos-cache-v1.0.4';
const ARQUIVOS_ESTATICOS = [
  './',
  './index.html',
  './logo-taurinos.png',
  './version.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(ARQUIVOS_ESTATICOS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'ATUALIZAR' || event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  // Sempre busca version.json atualizado da rede primeiro
  if (event.request.url.includes('version.json')) {
    event.respondWith(
      fetch(event.request, { cache: 'no-store' }).catch(() =>
        caches.match(event.request)
      )
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((resposta) => {
        if (
          !resposta ||
          resposta.status !== 200 ||
          resposta.type !== 'basic'
        ) {
          return resposta;
        }
        const copia = resposta.clone();
        caches
          .open(CACHE_NAME)
          .then((cache) => cache.put(event.request, copia));
        return resposta;
      });
    })
  );
});

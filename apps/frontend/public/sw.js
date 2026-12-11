const CACHE_NAME = 'mercado-facil-pwa-v1';

const STATIC_SHELL = [
  '/',
  '/index.html',
  '/logo.png',
  '/logo-nobg.png',
  '/manifest.webmanifest',
];

// Instalação do Service Worker
self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(STATIC_SHELL).catch((err) => {
        console.warn('[SW] Aviso ao pré-carregar shell:', err);
      });
    }),
  );
});

// Ativação e limpeza de caches obsoletos
self.addEventListener('activate', (event) => {
  event.waitUntil(
    Promise.all([
      self.clients.claim(),
      caches.keys().then((keys) => {
        return Promise.all(
          keys.map((key) => {
            if (key !== CACHE_NAME) {
              return caches.delete(key);
            }
          }),
        );
      }),
    ]),
  );
});

// Interceptação de requisições
self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // 1. Ignorar WebSockets, Socket.IO e métodos que não sejam GET
  if (
    request.method !== 'GET' ||
    url.protocol.startsWith('ws') ||
    url.pathname.includes('/socket.io/')
  ) {
    return;
  }

  // 2. Requisições para API backend (localhost ou rotas de dados)
  // Estratégia: Network-First (sempre dados frescos, sem cache antigo)
  const isApiRequest =
    url.hostname.includes('localhost') ||
    url.pathname.startsWith('/auth') ||
    url.pathname.startsWith('/sales') ||
    url.pathname.startsWith('/products') ||
    url.pathname.startsWith('/cash') ||
    url.pathname.startsWith('/tenants') ||
    url.pathname.startsWith('/users') ||
    url.pathname.startsWith('/receivables');

  if (isApiRequest) {
    event.respondWith(
      fetch(request).catch(() => {
        return new Response(
          JSON.stringify({
            error: 'offline',
            message: 'Você está offline. Verifique sua conexão com a internet.',
          }),
          {
            status: 503,
            headers: { 'Content-Type': 'application/json' },
          },
        );
      }),
    );
    return;
  }

  // 3. Navegação de páginas HTML (SPA)
  // Se falhar a rede, serve o index.html em cache
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => {
        return caches.match('/index.html').then((cached) => {
          return cached || fetch(request);
        });
      }),
    );
    return;
  }

  // 4. Arquivos estáticos (JS, CSS, Fontes, Imagens)
  // Estratégia: Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          if (networkResponse && networkResponse.status === 200) {
            const clone = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
          }
          return networkResponse;
        })
        .catch(() => cachedResponse);

      return cachedResponse || fetchPromise;
    }),
  );
});

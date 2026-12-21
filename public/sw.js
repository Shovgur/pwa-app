const CACHE_NAME = 'bookingo-v6';
const ASSETS = ['/'];

function isApiPath(pathname) {
  return pathname === '/api' || pathname.startsWith('/api/');
}

function isPrivateRequest(request) {
  try {
    const url = new URL(request.url);
    if (isApiPath(url.pathname)) return true;
  } catch {
    // ignore malformed URLs
  }
  return request.headers.has('Authorization');
}

function isPrivateResponse(response) {
  const cacheControl = (response.headers.get('Cache-Control') || '').toLowerCase();
  return /\bprivate\b/.test(cacheControl) || /\bno-store\b/.test(cacheControl);
}

async function purgePrivateCaches() {
  const names = await caches.keys();
  await Promise.all(names.map(async (name) => {
    const cache = await caches.open(name);
    const requests = await cache.keys();
    await Promise.all(
      requests.filter(isPrivateRequest).map((request) => cache.delete(request)),
    );
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => purgePrivateCaches())
  );
  self.clients.claim();
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'CLEAR_PRIVATE_CACHES') {
    event.waitUntil(purgePrivateCaches());
  }
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;

  const url = new URL(event.request.url);
  // Игнорируем все, что не http/https (например, chrome-extension://)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return;

  // API и запросы с токеном не перехватываем: они не попадают в Cache Storage
  // и не отдаются из кэша офлайн (в т.ч. брони и профиль предыдущего пользователя).
  if (isPrivateRequest(event.request)) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (!isPrivateResponse(response)) {
          const clone = response.clone();
          event.waitUntil(
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone))
          );
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});

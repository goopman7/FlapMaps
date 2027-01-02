const CACHE_NAME = 'flapmaps-shell-v20';
const VFR_TILE_CACHE = 'flapmaps-vfr-tiles-v1';
const SHELL_ASSETS = [
  '/',
  '/manifest.json',
  '/terms.html',
  '/privacy.html',
  '/delete-account.html',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => {}))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== VFR_TILE_CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);

  // OFFLINE VFR CHARTS: Serve pilot-downloaded FAA VFR Sectional tiles from local Cache Storage aloft
  if (
    url.hostname === 'tiles.arcgis.com' &&
    url.pathname.includes('/VFR_Sectional/MapServer/tile/')
  ) {
    event.respondWith(
      caches.open(VFR_TILE_CACHE).then((cache) =>
        cache.match(req).then((cached) => {
          if (cached) return cached;
          return fetch(req).then((resp) => {
            if (resp && resp.ok) {
              cache.put(req, resp.clone()).catch(() => {});
            }
            return resp;
          });
        })
      )
    );
    return;
  }

  // SAFETY: Never serve stale cached responses for live FAA/weather/radar/Supabase/airfield APIs
  if (
    url.pathname.startsWith('/api/') ||
    url.hostname.includes('supabase.co') ||
    url.hostname.includes('open-meteo.com') ||
    url.hostname.includes('overpass-api.de') ||
    url.hostname.includes('arcgis.com') ||
    url.hostname.includes('photon.komoot.io') ||
    url.hostname.includes('nominatim.openstreetmap.org') ||
    url.hostname.includes('mesonet.agron.iastate.edu')
  ) {
    return;
  }

  // Navigation requests: network-first, fall back to cached app shell when offline aloft
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((resp) => {
          if (resp && resp.ok) {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('/')))
    );
    return;
  }

  // Same-origin static assets (JS/CSS/icons/legal HTML): stale-while-revalidate
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(req).then((cached) => {
        const networkPromise = fetch(req)
          .then((resp) => {
            if (resp && resp.ok) {
              const copy = resp.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
            }
            return resp;
          })
          .catch(() => cached);
        return cached || networkPromise;
      })
    );
  }
});

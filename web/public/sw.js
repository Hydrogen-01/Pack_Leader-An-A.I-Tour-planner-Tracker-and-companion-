// Pack Leader Offline Map Tile Service Worker
// Caches visited & pre-downloaded Geoapify / OpenStreetMap tiles for seamless offline navigation.

const TILE_CACHE_NAME = 'packleader-map-tiles-v1';
const MAX_CACHED_TILES = 1200;

function isMapTileRequest(url) {
  return (
    url.hostname.includes('tile.openstreetmap.org') ||
    url.hostname.includes('maps.geoapify.com') ||
    url.hostname.includes('basemaps.cartocdn.com')
  );
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('packleader-map-tiles-') && key !== TILE_CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try {
    url = new URL(req.url);
  } catch {
    return;
  }

  if (!isMapTileRequest(url)) return;

  // Cache-first for map tiles: instant offline fallback with zero difference when network drops
  event.respondWith(
    caches.open(TILE_CACHE_NAME).then(async (cache) => {
      const cached = await cache.match(req);
      if (cached) {
        // Refresh in background when online (stale-while-revalidate)
        fetch(req)
          .then((fresh) => {
            if (fresh && fresh.ok) cache.put(req, fresh.clone());
          })
          .catch(() => {});
        return cached;
      }

      try {
        const res = await fetch(req);
        if (res && res.ok) {
          cache.put(req, res.clone());
          // Light cache cap maintenance
          cache.keys().then((keys) => {
            if (keys.length > MAX_CACHED_TILES) {
              cache.delete(keys[0]);
            }
          });
        }
        return res;
      } catch {
        return new Response('', { status: 503, statusText: 'Offline - tile not cached yet' });
      }
    })
  );
});

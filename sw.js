/* Carta Olivia — service worker
   Guarda una copia local de la app para que la tablet abra siempre,
   incluso si se cae el wifi del restaurante.
   Sube este archivo junto a index.html. */

const VERSION = 'olivia-v1';
const SHELL = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png'
];

// Al instalar: guardar la app
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VERSION)
      .then(c => Promise.allSettled(SHELL.map(u => c.add(u))))
      .then(() => self.skipWaiting())
  );
});

// Al activar: borrar versiones viejas
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

const esHoja  = u => u.hostname.includes('docs.google.com') || u.hostname.includes('script.google.com');
const esMapa  = u => u.hostname.includes('arcgisonline.com') || u.hostname.includes('unsplash.com');
const esLib   = u => u.hostname.includes('cdnjs.cloudflare.com') || u.hostname.includes('fonts.g');

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (_) { return; }

  // La hoja de cálculo y las métricas: siempre de la red, nunca en caché.
  // Si no hay red, la app ya tiene su propia copia de los datos.
  if (esHoja(url)) return;

  // Mapa y fotos de cócteles: de la red, sin guardar (pesan mucho)
  if (esMapa(url)) return;

  // La página: primero la red (para recibir actualizaciones), si falla la copia local
  if (req.mode === 'navigate' || (req.destination === 'document')) {
    e.respondWith(
      fetch(req)
        .then(r => {
          const copia = r.clone();
          caches.open(VERSION).then(c => c.put('./index.html', copia)).catch(() => {});
          return r;
        })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  // Librerías externas e imágenes propias: primero la copia local, luego la red
  if (esLib(url) || url.origin === self.location.origin) {
    e.respondWith(
      caches.match(req).then(hit => {
        if (hit) {
          fetch(req).then(r => {
            if (r && (r.ok || r.type === 'opaque'))
              caches.open(VERSION).then(c => c.put(req, r.clone())).catch(() => {});
          }).catch(() => {});
          return hit;
        }
        return fetch(req).then(r => {
          if (r && (r.ok || r.type === 'opaque')) {
            const copia = r.clone();
            caches.open(VERSION).then(c => c.put(req, copia)).catch(() => {});
          }
          return r;
        });
      })
    );
  }
});

// Service worker: guarda la estructura de la app para usarla sin conexión.
// Los datos del usuario viven en IndexedDB, no aquí.
const VERSION = 'radar-v1';
const ARCHIVOS = [
  './',
  './index.html',
  './captura.html',
  './manifest.json',
  './css/styles.css',
  './js/app.js',
  './js/util.js',
  './js/db.js',
  './js/estado.js',
  './js/inicio.js',
  './js/ronda.js',
  './js/vacantes.js',
  './js/captura.js',
  './js/empresas.js',
  './js/compartir.js',
  './js/respaldo.js',
  './js/ajustes.js',
  './data/familias.json',
  './data/ubicaciones.json',
  './data/fuentes.json',
  './data/empresas.json',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/icons/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Páginas: primero la red (para recibir actualizaciones), luego la copia guardada.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((r) => {
          const copia = r.clone();
          caches.open(VERSION).then((c) => c.put(url.pathname.endsWith('captura.html') ? './captura.html' : './index.html', copia));
          return r;
        })
        .catch(async () => {
          const c = await caches.open(VERSION);
          if (url.pathname.endsWith('captura.html')) return (await c.match('./captura.html')) || c.match('./index.html');
          return c.match('./index.html');
        })
    );
    return;
  }

  // Archivos de la app: copia guardada y actualización en segundo plano.
  e.respondWith(
    caches.open(VERSION).then(async (c) => {
      const guardada = await c.match(req, { ignoreSearch: true });
      const red = fetch(req)
        .then((r) => { if (r.ok) c.put(req, r.clone()); return r; })
        .catch(() => guardada);
      return guardada || red;
    })
  );
});

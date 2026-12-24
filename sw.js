// VERSION dipende dal contenuto dei file: se non è aggiornata, il test fallisce e indica il valore giusto.
const VERSION = '039a53eb451a';
const FILES = ['./', 'style.css', 'app.js', 'core.js', 'i18n.js', 'icons.js', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png'];
const CACHE = `spese-${VERSION}`;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith('spese-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const page = e.request.mode === 'navigate';
  e.respondWith(caches.open(CACHE)
    .then((c) => c.match(page ? './' : e.request))
    .then((hit) => hit ?? fetch(e.request)));
});

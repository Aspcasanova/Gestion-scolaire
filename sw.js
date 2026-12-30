const CACHE_NAME = "kalanko-v74";
const SHELL_CACHE = "kalanko-shell-v74";
const IMG_CACHE = "kalanko-img-v74";
const KEEP_CACHES = [CACHE_NAME, SHELL_CACHE, IMG_CACHE];
const ASSETS = [
  './',
  './manifest.json',
  './css/styles.css',
  './css/tokens.css',
  './css/base.css',
  './css/components.css',
  './css/login.css',
  './js/security.js',
  './js/db.js',
  './js/utils.js',
  './js/exporter.js',
  './js/cloud.js',
  './js/google.js',
  './js/registry.js',
  './js/charts.js',
  './js/app.js',
  './js/main.js',
  './js/views/dashboard.js',
  './js/views/students.js',
  './js/views/teachers.js',
  './js/views/staff.js',
  './js/views/classes.js',
  './js/views/grades.js',
  './js/views/attendance.js',
  './js/views/payments.js',
  './js/views/salaries.js',
  './js/views/timetable.js',
  './js/views/idcards.js',
  './js/views/settings.js',
  './js/views/etablissements.js',
  './js/views/journal.js',
  './js/views/super.js',
  './js/views/admin.js',
  './js/views/rollover.js',
  './js/views/seed.js',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    /* Un asset en échec (404, redirection Cloudflare…) ne doit plus faire
       échouer tout le pré-cachage : le cache reste utilisable hors ligne. */
    caches.open(CACHE_NAME).then((cache) =>
      Promise.allSettled(ASSETS.map((a) => cache.add(a)))
    ).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => !KEEP_CACHES.includes(k)).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  /* L'API ne doit jamais être servie depuis le cache : sinon la console
     Super affiche des données périmées après une action (réparer, message…). */
  if (url.pathname.startsWith('/api/')) return;
  const isAppShell = url.origin === self.location.origin && (
    url.pathname === '/' || url.pathname === '/index.html' ||
    url.pathname.startsWith('/js/') || url.pathname.startsWith('/css/') ||
    url.pathname === '/sw.js' || url.pathname === '/manifest.json' ||
    event.request.mode === 'navigate'
  );

  if (isAppShell) {
    /* Cache d'abord (stale-while-revalidate) : l'application s'ouvre
       instantanément, même sans connexion ; la mise à jour se télécharge en
       arrière-plan et sera servie au prochain rechargement.
       Filet de sécurité : sans cache ni réseau, on sert la page d'accueil '/'. */
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const network = fetch(event.request).then((response) => {
          if (response && response.status === 200 && !response.redirected) {
            const clone = response.clone();
            caches.open(SHELL_CACHE).then((cache) => cache.put(event.request, clone));
          }
          return response;
        }).catch(() => cached || caches.match('./'));
        return cached || network;
      })
    );
    return;
  }

  event.respondWith(
    caches.match(event.request).then((cached) => {
      const network = fetch(event.request).then((response) => {
        if (response && response.status === 200 && response.type === 'basic') {
          const clone = response.clone();
          const dest = /\.(png|jpe?g|webp|gif|svg|ico)$/i.test(url.pathname) ? IMG_CACHE : CACHE_NAME;
          caches.open(dest).then((cache) => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => cached || caches.match('./'));
      return cached || network;
    })
  );
});

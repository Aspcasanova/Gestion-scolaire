const CACHE_NAME = "kalanko-v54";
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/styles.css',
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
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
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
    url.pathname === '/sw.js' || url.pathname === '/manifest.json'
  );

  if (isAppShell) {
    /* Cache d'abord (stale-while-revalidate) : l'application s'ouvre
       instantanément, même sans connexion ; la mise à jour se télécharge en
       arrière-plan et sera servie au prochain rechargement. */
    event.respondWith(
      caches.match(event.request).then((cached) => {
        const network = fetch(event.request).then((response) => {
          if (response && response.status === 200) {
            const clone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }
          return response;
        }).catch(() => cached || caches.match('./index.html'));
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
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      }).catch(() => cached || caches.match('./index.html'));
      return cached || network;
    })
  );
});

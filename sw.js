const CACHE_NAME = "kalanko-v24";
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

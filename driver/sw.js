// Salut Staff service worker: keeps the app screens on the phone so it opens with a weak signal.
// Only the app files are cached. /api/staff (pupil data) is never cached here; the app keeps its own copy.
var CACHE = 'salut-staff-v17';
var FILES = ['/driver/', '/driver/app.js', '/driver/staff.css', '/driver/manifest.webmanifest', '/assets/app-icon-192.png', '/assets/logo-128.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('salut-staff-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Network first (so an update shows at once), the saved copy when offline.
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.indexOf('/api/') === 0) return;
  if (url.pathname.indexOf('/driver/') !== 0 && FILES.indexOf(url.pathname) < 0) return;
  e.respondWith(fetch(e.request).then(function (res) {
    var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); });
    return res;
  }).catch(function () { return caches.match(e.request).then(function (hit) { return hit || caches.match('/driver/'); }); }));
});

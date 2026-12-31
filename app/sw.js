// Salut Transport (/app/) service worker: keeps the app screens on the phone so it opens with a weak signal.
// Only the app files are cached. /api/ (pupil and billing data) is never cached here; the app keeps its own copy.
var CACHE = 'salut-app-v13';
var FILES = ['/app/', '/app/shell.js', '/driver/app.js', '/driver/staff.css', '/app/manifest.webmanifest', '/app/icon-192.png', '/assets/logo-128.png'];
// The billing screens (/admin/) are kept only on a phone that opened them, so a driver's phone never downloads them.
var LATER = ['/admin/app.js', '/admin/admin.css'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('salut-app-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

// Saved copy first, so the app opens at once even with a weak signal (owner 24 Dec 2026), and a fresh copy is
// fetched behind it for the next opening. A new version (a new CACHE name above) is installed in full by 'install'.
self.addEventListener('fetch', function (e) {
  var url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin || url.pathname.indexOf('/api/') === 0) return;
  if (FILES.concat(LATER).indexOf(url.pathname) < 0) return;
  var fresh = fetch(e.request).then(function (res) {
    if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
    return res;
  });
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
    if (hit) { e.waitUntil(fresh.catch(function () {})); return hit; }
    return fresh.catch(function () { return e.request.mode === 'navigate' ? caches.match('/app/') : Response.error(); });
  }));
});

// Admin notifications (owner 13 Dec 2026): a pupil Tak datang, a trip ended. Tapping one opens the app.
self.addEventListener('push', function (e) {
  var m = {}; try { m = e.data ? e.data.json() : {}; } catch (err) { m = { title: 'Salut Transport', body: e.data ? e.data.text() : '' }; }
  // A parent's notice: an open app loads the new list at once (owner 20 Dec 2026).
  if (String(m.tag || '').indexOf('notis-') === 0) e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    list.forEach(function (c) { c.postMessage({ type: 'notis' }); }); }));
  e.waitUntil(self.registration.showNotification(m.title || 'Salut Transport', {
    body: m.body || '', tag: m.tag || undefined, icon: '/app/icon-192.png', badge: '/app/icon-192.png', data: { url: '/app/' }
  }));
});
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var url = (e.notification.data && e.notification.data.url) || '/app/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) if (list[i].url.indexOf('/app/') >= 0 && 'focus' in list[i]) return list[i].focus();
    return self.clients.openWindow(url);
  }));
});

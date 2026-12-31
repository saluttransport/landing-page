// Salut Transport (PWA, salut.my/app): one app, one log-in (owner 21 Dec 2026). It opens the side that belongs to the
// person: Van = /driver/app.js (drivers, and the van admins Ummi and Abi), Bil = /admin/app.js (the owner only).
// The two sides stay separate files: a fault in one leaves the other working, and a driver's phone never loads the
// billing screens. Access is decided by the server (BILL_ADMIN_PHONES), never here; this file only picks what to show.
(function () {
  'use strict';
  var L = localStorage, S = sessionStorage, VAN = 'salutStaff.', BIL = 'salutAdmin.', APP = 'salutApp.';
  var demo = (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || /^deploy-preview-\d+--saluttransport\.netlify\.app$/.test(location.hostname)) && /[?&]demo\b/.test(location.search);
  function json(k) { try { return JSON.parse(L.getItem(k) || 'null') || {}; } catch (e) { return {}; } }
  function set(k, v) { if (v == null) L.removeItem(k); else L.setItem(k, v); }
  function hasBill() { return L.getItem(APP + 'bill') === '1'; }
  function side() { return L.getItem(APP + 'side') === 'bil' && hasBill() && L.getItem(BIL + 'token') ? 'bil' : 'van'; }

  // Ask the server whether this log-in may open the bills. done('1' yes, '0' no, '' could not ask).
  function askBill(token, done) {
    if (demo) return done(json(VAN + 'driver').van === 'ADMIN' ? '1' : '0');
    fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'adm_summary', data: {}, token: token }) })
      .then(function (r) { return r.json(); }).then(function (r) { done(r && r.ok ? '1' : r && r.error === 'NOT_BILL_ADMIN' ? '0' : '', r); }, function () { done(''); });
  }
  function openBill(r) { set(APP + 'bill', '1'); set(BIL + 'token', L.getItem(VAN + 'token')); set(BIL + 'me', L.getItem(VAN + 'driver')); if (r && r.months) set(BIL + 'sum', JSON.stringify(r)); }

  // Both sides use the newest log-in token and the same text size and theme.
  function go(to) {
    var from = side() === 'bil' ? BIL : VAN, dest = from === BIL ? VAN : BIL, sk = function (p) { return p === BIL ? p + 'set' : p + 'settings'; };
    if (L.getItem(from + 'token')) set(dest + 'token', L.getItem(from + 'token'));
    var a = json(sk(from)), b = json(sk(dest)); ['text', 'theme', 'haptic'].forEach(function (k) { if (a[k] !== undefined) b[k] = a[k]; }); set(sk(dest), JSON.stringify(b));
    set(APP + 'side', to); S.setItem(APP + 'switched', '1'); location.reload();
  }
  function clearBill() { var s = json(BIL + 'set'); if (s.payPush) { s.payPush = false; set(BIL + 'set', JSON.stringify(s)); } ['token', 'me', 'sum', 'lockId', 'paidSeen', 'status', 'msgs', 'stus', 'at'].forEach(function (k) { L.removeItem(BIL + k); }); ['bill', 'side', 'lockId'].forEach(function (k) { L.removeItem(APP + k); }); }

  var switched = S.getItem(APP + 'switched') === '1'; S.removeItem(APP + 'switched');
  window.SALUT_APP = {
    version: '1.1.0', demo: demo, name: 'Salut Transport', lockKey: APP + 'lockId', sw: ['/app/sw.js', '/app/'], switched: switched,
    word: 'TRANSPORT'.split('').map(function (c) { return '<span>' + c + '</span>'; }).join(''),
    hasBill: hasBill,
    // Payment notifications chosen on the Bil side: the Van side must not cancel this phone's subscription then.
    payPush: function () { return hasBill() && json(BIL + 'set').payPush === true; },
    relock: function () { var n = json(BIL + 'set').relock; return hasBill() ? [0, 60, 300][n === undefined ? 1 : n] * 1000 : 120000; },
    // The Bil | Van switch in the top bar, only for a person who may open the bills.
    chip: function (now) {
      return hasBill() ? '<span class="sf-side" role="group" aria-label="Tukar bahagian">' + [['bil', 'Bil'], ['van', 'Van']].map(function (x) {
        return '<button type="button" class="press' + (now === x[0] ? ' on' : '') + '" data-side="' + x[0] + '" aria-pressed="' + (now === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</span>' : '';
    },
    signedIn: function (res, next) {
      if (!res.driver || !res.driver.admin) { set(APP + 'bill', '0'); return next(); }
      askBill(res.token, function (yes, r) { if (yes !== '1') { set(APP + 'bill', yes || null); return next(); } openBill(r); set(APP + 'side', 'bil'); S.setItem(APP + 'switched', '1'); location.reload(); });
    },
    // Logging out on the Bil side happens on the Van side, which also switches this phone's notifications off.
    out: function (expired) { S.setItem(APP + 'out', expired ? 'expired' : 'out'); set(APP + 'side', 'van'); location.reload(); },
    takeOut: function () { var o = S.getItem(APP + 'out'); S.removeItem(APP + 'out'); return o; },
    signedOut: clearBill,
    noBill: function () { clearBill(); set(APP + 'bill', '0'); location.reload(); }
  };
  document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('[data-side]'); if (b && b.dataset.side !== side()) go(b.dataset.side); });

  // First start on a phone that already used Salut Driver or Salut Admin in the browser: keep the Face ID lock on.
  if (!L.getItem(APP + 'lockId')) { var old = L.getItem(BIL + 'lockId') || L.getItem(VAN + 'lockId'); if (old && L.getItem(VAN + 'token')) set(APP + 'lockId', old); }
  if (L.getItem(VAN + 'token') && json(VAN + 'driver').admin && L.getItem(APP + 'bill') === null)
    askBill(L.getItem(VAN + 'token'), function (yes, r) { if (yes === '1') openBill(r); else if (yes) set(APP + 'bill', yes); });

  // Auto-update (owner 26 Dec 2026): an iPhone resumes the app without reloading it, so a new version never showed.
  // When the app opens or comes back to the front, ask the server (HEAD, which the service worker lets through) for each
  // app file's ETag. If one changed since last time, drop the saved copy of the changed files and reload, but only when
  // nothing is open on screen (a form, a sheet, the PIN lock), so nothing being typed is lost.
  var FILES = ['/app/shell.js', '/driver/app.js', '/driver/staff.css', '/admin/app.js', '/admin/admin.css'], TAGS = APP + 'tags', last = 0, waiting = false;
  function busy() {
    var a = document.activeElement;
    return !!(document.querySelector('[data-sheet], [data-lock], .sf-sheet-wrap, .sf-lock') || (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)));
  }
  function apply(changed) {
    waiting = false;
    var drop = window.caches ? caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf('salut-app-') === 0; }).map(function (k) {
        return caches.open(k).then(function (c) { return Promise.all(changed.map(function (f) { return c.delete(f, { ignoreSearch: true }); })); });
      }));
    }) : Promise.resolve();
    drop.catch(function () {}).then(function () { location.reload(); });
  }
  function check() {
    if (demo || !window.fetch || Date.now() - last < 60000) return;
    last = Date.now();
    var old = json(TAGS);
    Promise.all(FILES.map(function (f) {
      return fetch(f, { method: 'HEAD', cache: 'no-store' }).then(function (r) { return r.ok ? r.headers.get('etag') || '' : ''; }, function () { return ''; });
    })).then(function (tags) {
      var now = {}, changed = [];
      FILES.forEach(function (f, i) { now[f] = tags[i] || old[f] || ''; if (tags[i] && old[f] && old[f] !== tags[i]) changed.push(f); });
      if (!changed.length) return set(TAGS, JSON.stringify(now));
      if (busy()) { waiting = true; return; }
      set(TAGS, JSON.stringify(now));
      apply(changed);
    });
  }
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') { if (waiting) { last = 0; } check(); } });
  document.addEventListener('focusout', function () { if (waiting) setTimeout(function () { if (waiting && !busy()) { last = 0; check(); } }, 500); });
  setTimeout(check, 4000);

  // Tap the top bar = back to the top of the page (owner 31 Dec 2026: "like other apps"). iOS scrolls only the page itself
  // when the status bar is tapped, and this app scrolls its middle part (so the tab bar stays put), so the top bar does it.
  var topBar = document.querySelector('[data-top]'), main = document.getElementById('app');
  if (topBar && main) topBar.addEventListener('click', function (e) {
    if (e.target.closest('button, a, input, select, textarea, label')) return;
    if (main.scrollTop > 0) main.scrollTo({ top: 0, behavior: 'smooth' });
  });
  function script(src) { var s = document.createElement('script'); s.src = src; document.body.appendChild(s); }
  if (side() === 'bil') {
    // The style and the screens load side by side (owner 24 Dec 2026: open faster); the screens wait only for the style.
    var css = document.createElement('link'), js = document.createElement('link'), once = false, run = function () { if (!once) { once = true; script('/admin/app.js'); } };
    js.rel = 'preload'; js.as = 'script'; js.href = '/admin/app.js'; document.head.appendChild(js);
    css.rel = 'stylesheet'; css.href = '/admin/admin.css'; css.onload = css.onerror = run; document.head.appendChild(css); setTimeout(run, 3000);
  } else script('/driver/app.js');
})();

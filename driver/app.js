// Salut Driver (formerly "Salut Staff"): app pemandu (PWA). Talks only to /api/staff (Netlify function -> Apps Script "Salut Staff API").
// Owner decisions 11 Dec 2026: phone + PIN log-in, driver orders the stops, two steps Naik then Sampai, a short note
// per trip, no notifications. Marks are saved on the phone first and sent in order, so a weak signal loses nothing.
// Layout like a phone app: brand bar + bottom tabs (Hari ini / Ringkasan / Profil); inside a trip a navigation bar
// with back, Susun and Nota. Log keluar lives in Profil.
(function () {
  'use strict';
  var KEY_TOKEN = 'salutStaff.token', KEY_DRIVER = 'salutStaff.driver', KEY_DATA = 'salutStaff.today', KEY_VANS = 'salutStaff.vans', KEY_QUEUE = 'salutStaff.queue';
  // U = set when this file runs inside the one app Salut Transport (/app/shell.js, owner 21 Dec 2026); null on /driver/.
  var U = window.SALUT_APP || null, NAME = U ? U.name : 'Salut Driver';
  var VERSION = '2.10.1';
  var OFFICE_PHONE = '60123539977';
  var app = document.getElementById('app'), top = document.querySelector('[data-top]'), tabbar = document.querySelector('[data-tabbar]');
  var toastEl = document.querySelector('[data-toast]'), netEl = document.querySelector('[data-net]');
  var state = { token: localStorage.getItem(KEY_TOKEN) || '', driver: readJson(KEY_DRIVER), data: readJson(KEY_DATA), vans: readJson(KEY_VANS), students: null, q: '', openStu: '', openVans: {}, openTrips: {}, tab: 'today', trip: '', page: '', sorting: null, open: '', showDone: false };
  var DEMO = U ? U.demo : /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]demo\b/.test(location.search);

  // ---------- small helpers ----------
  function readJson(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function saveJson(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  // A saved list from another day (owner 16 Dec 2026): never shown or used as today's.
  function stale(d) { return !!(d && d.date && d.date !== today()); }
  function today() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  // A short message at the bottom. With undoFn it shows an "Undo" button for 5 seconds (owner 11 Dec 2026: a tap on
  // Naik is easy to make by mistake).
  function toast(msg, undoFn) {
    toastEl.innerHTML = '<span>' + esc(msg) + '</span>' + (undoFn ? '<button class="sf-undo" type="button">Undo</button>' : '');
    toastEl.hidden = false; clearTimeout(toast.t);
    if (undoFn) toastEl.querySelector('.sf-undo').onclick = function () { clearTimeout(toast.t); toastEl.hidden = true; buzz(); undoFn(); };
    toast.t = setTimeout(function () { toastEl.hidden = true; }, undoFn ? 5000 : 2400);
  }
  // ---------- Tetapan (owner 13 Dec 2026): kept on this phone only ----------
  var KEY_SET = 'salutStaff.settings';
  var SET = Object.assign({ text: 'normal', theme: 'auto', haptic: true, nav: 'both', sound: false }, readJson(KEY_SET) || {});
  function saveSet() { saveJson(KEY_SET, SET); applySet(); }
  // Theme: the stylesheet's dark-mode blocks are switched on (dark), off (light) or left to the phone (auto).
  function applySet() {
    document.documentElement.setAttribute('data-text', SET.text);
    [].forEach.call(document.styleSheets, function (sh) {
      var rules; try { rules = sh.cssRules; } catch (e) { return; }
      [].forEach.call(rules || [], function (r) {
        if (!r.media || !/prefers-color-scheme/.test(r.media.mediaText + (r.__orig || ''))) return;
        if (!r.__orig) r.__orig = r.media.mediaText;
        r.media.mediaText = SET.theme === 'dark' ? 'all' : SET.theme === 'light' ? 'not all' : r.__orig;
      });
    });
    var dark = SET.theme === 'dark' || (SET.theme === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
  }
  // Haptic tap: Android only. iPhone does not let web apps vibrate (tried the iOS 18 switch trick, it did not work on
  // the owner's iPhone, 13 Dec 2026), so the Getaran setting is hidden there; the marking sound confirms instead.
  var IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  function canBuzz() { return !!navigator.vibrate; }
  function buzz() { if (SET.haptic && navigator.vibrate) navigator.vibrate(12); }
  // Sound when a pupil is marked (owner 13 Dec 2026, off by default). Owner's choice: Naik = set B "Kayu" (a soft
  // marimba note); Sampai = set C "Loceng" two rising glass bells; Tak datang = set C one low bell. Made with Web Audio, no sound files.
  // iPhone stays quiet in silent mode.
  var actx = null;
  function chime(status) {
    if (!SET.sound) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      var notes = status === 'Naik' ? [[784, 0]] : status === 'Sampai' ? [[1047, 0], [1568, .14]] : status === 'Tak datang' ? [[523, 0]] : [];
      // partials [ratio, loudness, fade speed]: marimba = note + a soft wooden overtone; bell = note + two "glass" partials
      var parts = status === 'Naik' ? [[1, 1.3, 9], [3.9, .45, 30]] : [[1, 1, 5], [2.76, .5, 9], [5.4, .25, 14]];
      notes.forEach(function (n) {
        parts.forEach(function (p) {
          var o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + n[1], peak = 0.22 * p[1];
          o.type = 'sine'; o.frequency.value = n[0] * p[0];
          g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + 0.003);
          g.gain.setTargetAtTime(0.0001, t0 + 0.003, 1 / p[2]);
          o.connect(g); g.connect(actx.destination); o.start(t0); o.stop(t0 + 0.85);
        });
      });
    } catch (e) { /* no sound on this phone */ }
  }
  // ---------- Kunci Face ID (owner 13 Dec 2026, cara B): the app opens only after Face ID / Touch ID / fingerprint ----------
  // A passkey on this phone only (WebAuthn, platform authenticator). It locks the screen; it is not the log-in, so the
  // server is not involved. Locks again after 2 minutes in the background.
  var KEY_LOCK = U ? U.lockKey : 'salutStaff.lockId', lockedAt = 0, hiddenAt = 0;
  function canLock() { return !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext); }
  function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function rnd(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
  function lockOn() { return !!localStorage.getItem(KEY_LOCK); }
  function enableLock() {
    var d = state.driver || {};
    return navigator.credentials.create({ publicKey: {
      rp: { name: NAME, id: location.hostname }, challenge: rnd(32),
      user: { id: rnd(16), name: d.name || NAME, displayName: d.name || NAME },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000
    } }).then(function (c) { localStorage.setItem(KEY_LOCK, b64(c.rawId)); });
  }
  function unlockCheck() {
    return navigator.credentials.get({ publicKey: { challenge: rnd(32), rpId: location.hostname, userVerification: 'required', timeout: 60000,
      allowCredentials: [{ type: 'public-key', id: unb64(localStorage.getItem(KEY_LOCK)) }] } });
  }
  function showLock() {
    if (!state.token || !lockOn() || document.querySelector('[data-lock]')) return;
    var el = document.createElement('div'); el.className = 'sf-lock'; el.setAttribute('data-lock', '');
    el.innerHTML = '<div class="in"><div class="sf-lock-ic">' + I.lock + '</div>' +
      '<h2>' + NAME + ' dikunci</h2><p>Buka dengan Face ID atau cap jari.</p>' +
      '<button class="sf-btn press" data-unlock>Buka</button><button class="sf-textbtn" data-lockout>Log keluar</button><div class="sf-error" data-lockerr hidden></div></div>';
    document.body.appendChild(el); lockedAt = Date.now();
    var go = function () {
      unlockCheck().then(function () { el.remove(); }, function () { var e = el.querySelector('[data-lockerr]'); e.textContent = 'Tidak berjaya. Tekan Buka untuk cuba lagi.'; e.hidden = false; });
    };
    el.querySelector('[data-unlock]').onclick = go;
    el.querySelector('[data-lockout]').onclick = function () { if (confirm('Log keluar? Anda perlu log masuk semula dengan PIN.')) { localStorage.removeItem(KEY_LOCK); el.remove(); logout(); } };
    setTimeout(go, 300);   // iPhone may ask for a tap first; the Buka button is there for that
  }
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) hiddenAt = Date.now(); else if (hiddenAt && Date.now() - hiddenAt >= (U ? U.relock() : 120000)) showLock();
  });
  // ---------- Admin notifications (owner 13 Dec 2026): Tak datang and trip end, sent by the server as Web Push ----------
  var VAPID = 'BI7zwtaFTA1ZWUv5y2D7JQMbrj21uKDSNnj_qijaSKAdpkKMDvwPNr7t_-pxSjioRQEd9QKRCk63f9kaQUcYZ5Q';
  var KEY_PUSH = 'salutStaff.push';
  var PUSH = Object.assign({ naik: false, sampai: false, absent: false, finish: false, notis: false }, readJson(KEY_PUSH) || {});
  function canPush() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function pushNote() {
    if (canPush()) return '';
    return IOS ? 'Untuk notifikasi di iPhone, buka app dari ikon di skrin utama (Add to Home Screen), iOS 16.4 ke atas.' : 'Telefon atau browser ini tidak menyokong notifikasi.';
  }
  // Switches answer at once (owner 13 Dec 2026: on/off felt slow). The choice is saved on the phone straight away and
  // sent to the server a moment later, one request for several quick taps. Only the first switch-on waits, because the
  // phone has to ask for permission and register for notifications.
  var pushTimer = null, pushSent = JSON.stringify(PUSH);
  document.addEventListener('visibilitychange', function () { if (document.hidden && pushTimer) { clearTimeout(pushTimer); pushTimer = null; pushSync(); } });
  function pushAny(p) { return (U && U.payPush()) || p.naik || p.sampai || p.absent || p.finish || p.notis; }
  function pushReady() {
    return navigator.serviceWorker.ready.then(function (reg) {
      return reg.pushManager.getSubscription().then(function (sub) {
        if (sub) return sub;
        var ask = Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission();
        return ask.then(function (perm) {
          if (perm !== 'granted') throw new Error('DENIED');
          return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(VAPID) });
        });
      });
    });
  }
  function pushSync() {
    var want = JSON.stringify(PUSH); if (want === pushSent) return;
    var p = JSON.parse(want);
    navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription(); }).then(function (sub) {
      if (!pushAny(p)) return api('pushsub', { off: true, sub: sub ? sub.toJSON() : {} }).then(function (r) { if (sub && r && r.ok) sub.unsubscribe(); return r; });
      if (!sub) return { ok: false };
      return api('pushsub', { sub: sub.toJSON(), naik: p.naik, sampai: p.sampai, absent: p.absent, finish: p.finish, notis: p.notis });
    }).then(function (res) {
      if (res && res.ok) pushSent = want; else toast('Notifikasi belum dikemas kini. Cuba lagi bila ada internet.');
    });
  }
  function greet() { var h = new Date().getHours(); return h < 12 ? 'Selamat pagi' : h < 14 ? 'Selamat tengah hari' : h < 19 ? 'Selamat petang' : 'Selamat malam'; }
  function firstName(n) { return String(n || '').split(' ')[0]; }
  var DAYS = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'], MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
  function niceDate(iso) { var p = String(iso || today()).split('-').map(Number), d = new Date(p[0], p[1] - 1, p[2]); return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()]; }
  function niceTime(t) { if (!t) return 'Masa belum ditetapkan'; var m = /^(\d+):(\d+) (am|pm)$/.exec(t); if (!m) return t; var h = +m[1] % 12 + (m[3] === 'pm' ? 12 : 0); return m[1] + ':' + m[2] + (h < 12 ? ' pagi' : h < 13 ? ' tengah hari' : h < 19 ? ' petang' : ' malam'); }
  function initials(name) { var w = String(name || '?').replace(/\b(bin|binti|bt|b|a\/l|a\/p)\b\.?/gi, ' ').trim().split(/\s+/); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); }
  var AV = ['#e9a21b', '#0f8b8d', '#2563eb', '#db2777', '#7c3aed', '#16a34a', '#ea580c', '#0891b2'];
  function avColor(id) { var h = 0; String(id).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return AV[h % AV.length]; }
  var ERR = { NOT_STARTED: 'Perjalanan belum dimulakan: tiada pelajar ditanda.', BAD_LOGIN: 'Nombor telefon atau PIN salah.', LOCKED: 'Terlalu banyak cubaan. Cuba lagi selepas 15 minit atau hubungi admin.',
    AUTH: 'Sila log masuk semula.', NO_TRIP: 'Perjalanan ini sudah berubah. Senarai dimuat semula.', NO_STUDENT: 'Pelajar ini sudah tiada dalam perjalanan ini. Senarai dimuat semula.',
    NOT_CONFIGURED: 'Sistem belum disediakan. Hubungi admin.', NETWORK: 'Tiada sambungan internet.',
    WRONG_PIN: 'PIN sekarang salah.', WEAK_PIN: 'PIN terlalu mudah (contoh 1111 atau 1234). Pilih PIN lain.', SAME_PIN: 'PIN baru sama dengan PIN sekarang.', BAD_PIN: 'PIN mesti 4 nombor.' };

  // Icons drawn for this app (simple strokes).
  var I = {
    wa: '<svg class="ic wa" viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.8 14.04c-.24.69-1.42 1.32-1.96 1.37-.5.05-1.13.07-1.82-.11a16.6 16.6 0 0 1-1.65-.61c-2.9-1.25-4.79-4.17-4.94-4.36-.14-.19-1.18-1.57-1.18-3s.75-2.13 1.02-2.42c.27-.29.58-.36.78-.36l.56.01c.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.37-.43.5-.14.14-.29.3-.13.59.17.29.74 1.22 1.59 1.97 1.09.97 2.01 1.27 2.3 1.42.29.14.46.12.63-.07.17-.19.72-.84.92-1.13.19-.29.38-.24.65-.14.27.1 1.68.79 1.97.94.29.14.48.22.55.34.07.12.07.69-.17 1.39z"/></svg>',   // the real WhatsApp logo (owner 31 Dec 2026)
    search: '<svg class="ic" viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
    kids: '<svg class="ic" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.4"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M14.5 19a4 4 0 0 1 6.5-3"/></svg>',
    sun: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 3v2M5.6 5.6l1.4 1.4M3 12h2M19 12h2M17 7l1.4-1.4"/><path d="M7 15a5 5 0 0 1 10 0"/><path d="M3 19h18"/></svg>',
    home: '<svg class="ic" viewBox="0 0 24 24"><path d="M4 11l8-6 8 6"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/></svg>',
    pin: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 21s-6-5.6-6-11a6 6 0 0 1 12 0c0 5.4-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/></svg>',
    flag: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/></svg>',
    warn: '<svg class="ic" viewBox="0 0 24 24"><path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/></svg>',
    check: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    x: '<svg class="ic" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    phone: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    chat: '<svg class="ic" viewBox="0 0 24 24"><path d="M4 20l1.4-4A8 8 0 1 1 8 18.6z"/><path d="M9 10h6M9 13h4"/></svg>',
    sort: '<svg class="ic" viewBox="0 0 24 24"><path d="M8 4v16M8 4L5 7M8 4l3 3M16 20V4M16 20l-3-3M16 20l3-3"/></svg>',
    note: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 4h10l4 4v12H5z"/><path d="M14 4v5h5M8 13h8M8 16h5"/></svg>',
    back: '<svg class="ic" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>',
    chev: '<svg class="ic" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>',
    up: '<svg class="ic" viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg class="ic" viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
    refresh: '<svg class="ic" viewBox="0 0 24 24"><path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/></svg>',
    out: '<svg class="ic" viewBox="0 0 24 24"><path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/></svg>',
    van: '<svg class="ic" viewBox="0 0 24 24"><path d="M3 16V8a2 2 0 0 1 2-2h10l4 4h2v6h-2"/><path d="M3 16h2M9 16h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>',
    today: '<svg class="ic" viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/><path d="M9 15l2 2 4-4"/></svg>',
    chart: '<svg class="ic" viewBox="0 0 24 24"><path d="M5 20V10M12 20V4M19 20v-7"/></svg>',
    lock: '<svg class="ic" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
    user: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',
    gear: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    help: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.5V14M12 17h.01"/></svg>',
    info: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>'
  };
  var BRAND = '<span class="sf-brandmark" aria-label="' + NAME + '"><span class="sf-brand-icon"><img src="/assets/logo-128.png" alt="" width="38" height="38"></span><span class="sf-wordmark" aria-hidden="true"><b><span>S</span><span>A</span><span>L</span><span>U</span><span>T</span></b><small>' + (U ? U.word : '<span>D</span><span>R</span><span>I</span><span>V</span><span>E</span><span>R</span>') + '</small></span></span>';

  // ---------- API ----------
  function api(action, data, tok) {
    if (DEMO) return demoApi(action, data || {});
    var sent = tok !== undefined ? tok : state.token;
    return fetch('/api/staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: action, data: data || {}, token: sent }) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'UPSTREAM' }; }); },
            function () { return { ok: false, error: 'NETWORK' }; })
      .then(function (res) {
        // The server sends a fresh log-in now and then while the app is used (owner 16 Dec 2026), so it never runs out.
        if (res && res.token && state.token && sent === state.token && action !== 'login') { state.token = res.token; localStorage.setItem(KEY_TOKEN, res.token); }
        return res || { ok: false, error: 'UPSTREAM' };
      });
  }

  // ---------- offline queue: marks, order and notes stay on the phone until the server has them ----------
  function queue() { return readJson(KEY_QUEUE) || []; }
  // Each item remembers whose it is, so it survives a log-out and is sent after the same person logs in again.
  function owner() { var d = state.driver || {}; return (d.name || '') + '|' + (d.van || ''); }
  function enqueue(item) {
    // A list from another day never writes marks (owner 16 Dec 2026): reload today's list instead.
    if (item.data && item.data.date && item.data.date !== today()) { toast('Senarai ini bukan untuk hari ini. Memuat senarai hari ini…'); load(); return; }
    enqueue.at = Date.now(); item.who = owner(); var q = queue(); q.push(item); saveJson(KEY_QUEUE, q); showSync(); flush();
  }
  // "✓ Semua dihantar" / "2 belum dihantar": tells the driver whether the marks have reached the office.
  function syncHtml() { var n = queue().length; return n ? '<span class="sf-sync wait">' + I.refresh + n + ' belum dihantar</span>' : '<span class="sf-sync ok">' + I.check + 'Semua dihantar</span>'; }
  function showSync() { document.querySelectorAll('[data-sync]').forEach(function (el) { el.innerHTML = syncHtml(); }); }
  // Sent one at a time, in order. A mark leaves the phone only when the server has it, or when the server says it can
  // never be saved (the pupil or trip is gone, the date is too old). Anything else (no signal, server busy, an error
  // on the server) keeps it and tries again later, waiting a little longer each time (owner 16 Dec 2026).
  var NET_TEXT = netEl.textContent, NEVER = { NO_TRIP: 1, NO_STUDENT: 1, BAD_STATUS: 1, NOT_STARTED: 1, OLD_DATE: 1, BAD_REQUEST: 1, NOT_ADMIN: 1 };
  function flush() {
    clearTimeout(flush.t);
    if (flush.running || !state.token) return; var q = queue(); if (!q.length) { netEl.hidden = true; return; }
    flush.running = true;
    var item = q[0];
    api(item.action, item.data).then(function (res) {
      flush.running = false;
      if (!res.ok && res.error === 'AUTH') return logout(true);   // the marks stay on the phone for the next log-in
      if (res.ok || NEVER[res.error]) {
        var now = queue(); if (now.length && JSON.stringify(now[0]) === JSON.stringify(item)) now.shift(); saveJson(KEY_QUEUE, now);
        flush.tries = 0;
        if (!res.ok) { toast(ERR[res.error] || 'Tanda ini tidak dapat disimpan.'); load(); }
        showSync();
        if (now.length) flush(); else netEl.hidden = true;
        return;
      }
      flush.tries = (flush.tries || 0) + 1;
      netEl.textContent = res.error === 'NETWORK' ? NET_TEXT : 'Server sibuk. Tanda disimpan dalam telefon dan akan dihantar semula.';
      netEl.hidden = false; showSync();
      flush.t = setTimeout(flush, Math.min(60000, 4000 * Math.pow(2, Math.min(flush.tries - 1, 4))));   // 4, 8, 16, 32, 60 s
    });
  }
  window.addEventListener('online', flush);
  // Coming back to the app (or the signal coming back) refreshes the list, so changes made in STUDENT_CONTROL show up
  // without pressing anything. Not while sorting or writing a note, and at most once every 30 seconds.
  function autoRefresh() {
    if (document.visibilityState !== 'visible' || !state.token || state.sorting || state.page === 'note') return;
    flush(); if (!load.at || Date.now() - load.at > 30000) load();
  }
  // iOS ignores user-scalable=no: block the pinch gesture itself so the fixed tab bar stays at the bottom
  ['gesturestart', 'gesturechange'].forEach(function (ev) { document.addEventListener(ev, function (e) { e.preventDefault(); }, { passive: false }); });
  // iPhone keyboard (owner 13 Dec 2026): size the app to the visible area, hide the tab bar while typing, and never let
  // the whole page be dragged up (only the middle part scrolls).
  if (window.visualViewport) {
    var vv = window.visualViewport, fullH = vv.height;
    var fit = function () {
      fullH = Math.max(fullH, vv.height);
      var kb = vv.height < fullH - 120, b = document.body;
      b.classList.toggle('kb-open', kb);
      // Keyboard open: the app ends at the top of the keyboard. Closed: back to all four edges (no fixed height).
      if (kb) { b.style.height = Math.round(vv.height) + 'px'; } else { b.style.height = ''; }
      if (window.scrollY || vv.offsetTop) window.scrollTo(0, 0);
    };
    vv.addEventListener('resize', fit); vv.addEventListener('scroll', fit); window.addEventListener('orientationchange', function () { fullH = 0; setTimeout(fit, 300); }); fit();
  }
  window.addEventListener('scroll', function () { if (window.scrollY) window.scrollTo(0, 0); }, { passive: true });
  // iPhone: after the keyboard closes, put the page back so the tab bar sits at the bottom again (owner 13 Dec 2026)
  document.addEventListener('focusout', function () { setTimeout(function () { if (!/INPUT|TEXTAREA/.test((document.activeElement || {}).tagName || '')) window.scrollTo(0, 0); }, 60); });
  document.addEventListener('visibilitychange', autoRefresh);
  // Admins: refresh every minute while the app is on screen (owner 12 Dec 2026). Skipped while typing or sorting.
  setInterval(function () {
    if (!state.token || !isAdmin() || document.visibilityState !== 'visible' || state.sorting || state.page || state.trip) return;
    var a = document.activeElement; if (a && /INPUT|TEXTAREA/.test(a.tagName)) return;
    var y = app.scrollTop; load().then(function () { (app.scrollTop = y); });
  }, 60000);
  window.addEventListener('online', autoRefresh);
  // Drivers: every 2 minutes while the app is open, so a parent's tak naik notice shows up (owner 20 Dec 2026). With a
  // notification it is at once. Not while marks are waiting to be sent: the loaded list would not have them yet.
  function noticeRefresh() {
    if (!state.token || !isDriver() || document.visibilityState !== 'visible' || state.sorting || state.page || queue().length || document.querySelector('[data-sheet]')) return;
    var y = app.scrollTop; load().then(function () { app.scrollTop = y; });
  }
  setInterval(noticeRefresh, 120000);
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', function (e) { if (e.data && e.data.type === 'notis') { if (isDriver()) noticeRefresh(); else load(); } });
  // The app left open past midnight: load the new day's list within a minute (owner 16 Dec 2026).
  setInterval(function () {
    if (!state.token || document.visibilityState !== 'visible' || state.sorting || state.page === 'note') return;
    if (stale(isDriver() ? state.data : state.vans)) load();
  }, 60000);

  // ---------- data ----------
  function load() {
    load.at = Date.now();
    var jobs = [], failed = '', started = Date.now();
    function got(res, key, field) {
      // A mark made while this list was on its way is newer than the list: keep the one on screen (owner 20 Dec 2026).
      if (field === 'data' && res.ok && (enqueue.at || 0) >= started && state.data && !stale(state.data)) return;
      if (res.ok) { state[field] = res; state.driver = res.driver; saveJson(key, res); saveJson(KEY_DRIVER, res.driver); if (field === 'data') applyQueue(); }
      else if (res.error === 'AUTH') failed = 'AUTH';
      else failed = failed || res.error || 'NETWORK';
    }
    if (isDriver()) jobs.push(api('today', { date: today() }).then(function (r) { got(r, KEY_DATA, 'data'); }));
    if (isAdmin()) jobs.push(api('overview', { date: today() }).then(function (r) { got(r, KEY_VANS, 'vans'); }));
    return Promise.all(jobs).then(function () {
      if (failed === 'AUTH') return logout(true);
      var have = isDriver() ? state.data : state.vans;
      if (failed) toast(have && !stale(have) ? 'Guna senarai tersimpan (' + (ERR[failed] || 'tiada sambungan') + ')' : (ERR[failed] || 'Tidak dapat memuatkan senarai hari ini.'));
      if (ADMIN_TABS.indexOf(state.tab) >= 0 && !isAdmin()) state.tab = 'today';
      if (!isDriver() && ADMIN_TABS.indexOf(state.tab) < 0 && state.tab !== 'profile') state.tab = 'home';
      render();
      if (isAdmin()) loadStudents();
    });
  }
  // Admin = may open "Semua van"; driver = has a van of their own. Ummi is both (owner 12 Dec 2026).
  var ADMIN_TABS = ['home', 'vans', 'students'];
  // Pelajar list: fetched in the background after the main load, so the tab opens at once (owner 12 Dec 2026).
  function loadStudents() {
    if (loadStudents.busy) return; loadStudents.busy = true;
    api('students', { date: today() }).then(function (r) {
      loadStudents.busy = false; loadStudents.failed = !r.ok;
      if (r.ok) state.students = r;
      // Semua van with a trip open: its names come from this list
      if (state.tab === 'vans' && !state.trip && app.querySelector('[data-names]')) { var y = app.scrollTop; render(); app.scrollTop = y; return; }
      if (!r.ok) return;
      if (state.tab !== 'students' || state.trip) return;
      var a = document.activeElement;
      if (app.querySelector('[data-list]') && a && a.matches && a.matches('[data-q]')) drawStudents(); else render();
    });
  }
  function isAdmin() { return !!(state.driver && state.driver.admin); }
  function isDriver() { var d = state.driver; return !!(d && (d.driver === undefined ? !d.admin : d.driver)); }
  function applyQueue() { if (!isDriver() || !state.data || !state.data.trips) return; queue().forEach(function (it) { if (it.action !== 'mark') return; var s = findStudent(it.data.trip, it.data.studentId); if (s) s.status = it.data.status; }); }
  function findTrip(key) { return state.data && state.data.trips && state.data.trips.filter(function (t) { return t.key === key; })[0]; }
  function findStudent(tripKey, id) { var t = findTrip(tripKey); return t && t.students.filter(function (s) { return s.id === id; })[0]; }
  function counts(t) { var c = { naik: 0, sampai: 0, tak: 0, all: t.students.length }; t.students.forEach(function (s) { if (s.status === 'Naik') c.naik++; if (s.status === 'Sampai') c.sampai++; if (s.status === 'Tak datang') c.tak++; }); c.done = c.sampai + c.tak; return c; }
  // Parents' notices for pupils not marked yet (owner 20 Dec 2026)
  function notisCount(t) { return t.students.filter(function (s) { return s.notis && !s.status; }).length; }
  function notisText(n) { return [n.reason, n.note].filter(Boolean).join(' · ') + (n.at ? (n.reason || n.note ? ' · ' : '') + 'diterima ' + n.at.replace(/\d+:\d\d (am|pm)$/, niceTime) : ''); }
  function tripTitle(t) { return (t.leg === 'Pergi' ? 'Pergi · ' : 'Balik · ') + niceTime(t.time); }

  // ---------- frame: top bar + tab bar ----------
  function brandBar() { document.body.classList.remove('is-login'); setTimeout(syncBack, 0);
    top.innerHTML = '<div class="sf-bar">' + BRAND + (U && U.hasBill() ? U.chip('van') : state.driver ? '<span class="sf-vanchip">' + (isDriver() ? I.van + esc(state.driver.van) : I.user + 'Admin') + '</span>' : '') + '</div>';
  }
  function navBar(title, left, right) { document.body.classList.remove('is-login');
    top.innerHTML = '<div class="sf-nav"><div class="l">' + (left || '') + '</div><h1>' + esc(title) + '</h1><div class="r">' + (right || '') + '</div></div>';
    setTimeout(syncBack, 0);
  }

  // ---------- Back (owner 13 Dec 2026): the top-left button, a swipe from the left edge, and Android's back ----------
  // Every page with a back/Batal button keeps one history entry on top, so Android's back button or gesture (and any
  // browser back) returns to the page before instead of closing the app.
  // One history entry per level, so a swipe back from Nota lands on the pupil list, not on Hari ini (owner 13 Dec 2026).
  // Level 0 = a tab, 1 = a trip or Tetapan, 2 = Nota or Susun laluan inside a trip.
  var backSkip = 0;
  function backBtn() { return state.token ? top.querySelector('[data-back], [data-cancel]') : null; }
  function level() { if (!state.token || !backBtn()) return 0; return state.sorting || (state.page === 'note' && state.trip) ? 2 : 1; }
  function histLevel() { return (history.state && history.state.d) || 0; }
  function syncBack() {
    var want = level(), have = histLevel();
    while (have < want) { have++; history.pushState({ sub: 1, d: have }, ''); }
    if (have > want) { backSkip++; history.go(want - have); }
  }
  window.addEventListener('popstate', function () {
    if (backSkip) { backSkip--; return; }
    if (document.querySelector('[data-sheet]')) { closeSheet(); syncBack(); return; }
    var guard = 3;
    while (level() > histLevel() && guard--) { var b = backBtn(); if (!b) break; b.click(); }
  });
  // Tap anywhere outside a text box to close the keyboard (owner 13 Dec 2026)
  document.addEventListener('pointerdown', function (e) {
    var a = document.activeElement;
    if (!a || !/^(INPUT|TEXTAREA)$/.test(a.tagName)) return;
    if (e.target.closest && e.target.closest('input, textarea, select, label, [data-clear]')) return;
    a.blur();
  }, true);
  // Swipe back: no custom gesture. iPhone home-screen apps (iOS 26+) and Android already swipe back through history,
  // and the history entry above makes that swipe return to the page before. A custom swipe on top of the phone's own
  // made the page move twice (owner 13 Dec 2026).
  function tabs(show) {
    tabbar.hidden = !show; app.classList.toggle('no-tabs', !show); if (show) document.body.classList.remove('is-login');
    if (!show) return;
    var absent = 0; if (state.data && state.data.trips && !stale(state.data)) state.data.trips.forEach(function (t) { absent += counts(t).tak; });
    var T = !isDriver() ? [['home', I.home, 'Utama'], ['vans', I.van, 'Semua van'], ['students', I.kids, 'Pelajar'], ['profile', I.user, 'Profil']]
      : isAdmin() ? [['home', I.home, 'Utama'], ['today', I.today, 'Hari ini'], ['students', I.kids, 'Pelajar'], ['profile', I.user, 'Profil']]
      : [['today', I.today, 'Hari ini'], ['summary', I.chart, 'Ringkasan', absent], ['profile', I.user, 'Profil']];
    var idx = 0; T.forEach(function (x, i) { if (state.tab === x[0]) idx = i; });
    tabbar.innerHTML = '<div class="in" style="--n:' + T.length + '"><span class="sf-glass" aria-hidden="true"></span>' + T.map(function (x) { return '<button class="sf-tab' + (state.tab === x[0] ? ' on' : '') + '" data-tab="' + x[0] + '">' + x[1] + x[2] + (x[3] ? '<span class="dot">' + x[3] + '</span>' : '') + '</button>'; }).join('') + '</div>';
    // Liquid-glass pill under the active tab: it slides from the last tab to the new one (owner 13 Dec 2026)
    var g = tabbar.querySelector('.sf-glass'), from = tabs.last == null ? idx : tabs.last;
    g.style.transform = 'translateX(' + from * 100 + '%)';
    if (from !== idx) requestAnimationFrame(function () { requestAnimationFrame(function () { g.classList.add('move'); g.style.transform = 'translateX(' + idx * 100 + '%)'; }); });
    tabs.last = idx;
    tabbar.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { buzz(); state.tab = b.getAttribute('data-tab'); state.trip = ''; state.page = ''; render('in'); (app.scrollTop = 0); if (state.tab === 'students') loadStudents(); }; });
  }

  // ---------- views ----------
  // Child photos (owner 31 Dec 2026): approved by the admin, shown only for children on this van, kept in memory only
  // (never saved on the phone). Avatars marked data-face get the photo; the open row shows it big.
  var FACE = {}, FACE_ASKED = {};
  function fillFaces() {
    var els = app.querySelectorAll('[data-face]'), need = [];
    els.forEach(function (el) { var id = el.getAttribute('data-face'); if (FACE[id]) putFace(el, FACE[id]); else if (!FACE_ASKED[id] && need.indexOf(id) < 0) need.push(id); });
    need = need.slice(0, 40); if (!need.length || !state.token) return;
    need.forEach(function (id) { FACE_ASKED[id] = 1; });
    api('photos', { ids: need }).then(function (r) {
      if (!r || !r.ok || !r.photos) return;
      Object.keys(r.photos).forEach(function (id) { FACE[id] = r.photos[id]; });
      app.querySelectorAll('[data-face]').forEach(function (el) { var img = FACE[el.getAttribute('data-face')]; if (img) putFace(el, img); });
    });
  }
  function putFace(el, img) { el.style.backgroundImage = 'url(' + img + ')'; el.classList.add('has-face'); if (el.hasAttribute('data-big')) el.hidden = false; }
  function render(anim) {
    setTimeout(fillFaces, 0);
    var cls = anim === 'push' ? 'view-push' : anim === 'in' ? 'view-in' : '';
    if (!state.token) return renderLogin();
    if (state.tab === 'profile' && state.page === 'settings') return renderSettings(cls);
    if (state.tab === 'profile' && !state.trip && !state.sorting) return renderProfile(cls);   // needs no trip data (admin-only had none: endless loading)
    if (state.tab === 'students' && isAdmin()) return state.students ? renderStudents(cls) : (brandBar(), tabs(true), app.innerHTML = skeleton());
    var needVans = state.tab === 'vans' || state.tab === 'home' || (!isDriver() && state.tab !== 'profile');
    if (needVans ? !state.vans : !state.data) { brandBar(); tabs(true); app.innerHTML = skeleton(); return; }
    if (stale(needVans ? state.vans : state.data)) { state.trip = ''; state.page = ''; state.sorting = null; return renderStale(needVans ? state.vans : state.data, cls); }
    if (state.sorting) return renderSort();
    if (state.page === 'note' && findTrip(state.trip)) return renderNote(findTrip(state.trip));
    if (state.trip && findTrip(state.trip)) return renderTrip(findTrip(state.trip), cls);
    state.trip = ''; state.page = '';
    if (state.tab === 'profile') return renderProfile(cls);
    if (needVans) return state.tab === 'vans' ? renderVans(cls) : renderHome(cls);
    if (state.tab === 'summary') return renderSummary(cls);
    renderToday(cls);
  }
  // The only list on the phone is from another day and today's could not be loaded (owner 16 Dec 2026): say so and
  // offer to try again. The old list is not shown, so no pupil can be marked on the wrong day.
  function renderStale(d, cls) {
    brandBar(); tabs(true);
    app.innerHTML = '<div class="' + (cls || '') + '"><div class="sf-muted" style="margin:4px 2px 0">' + esc(niceDate(today())) + '</div><h1 class="sf-large">' + greet() + ', ' + esc(firstName((state.driver || {}).name)) + '</h1>' +
      '<div class="sf-alert" style="margin:12px 0">' + I.warn + '<span>Senarai hari ini belum dapat dimuat. Senarai dalam telefon ialah untuk <b>' + esc(niceDate(d.date)) + '</b>, jadi ia tidak dipaparkan supaya tiada tanda pada tarikh yang salah.</span></div>' +
      '<div class="sf-empty card"><b>Semak internet, kemudian cuba lagi</b><div class="sf-muted">Senarai akan dimuat sendiri bila ada sambungan.</div>' +
      '<button class="sf-btn press" data-retry style="margin-top:12px">Cuba lagi</button></div>' +
      (queue().length ? '<div style="margin:12px 2px" data-sync>' + syncHtml() + '</div>' : '') + '</div>';
    app.querySelector('[data-retry]').onclick = function () { buzz(); toast('Memuat semula…'); load(); };
  }
  function skeleton() { var s = ''; for (var i = 0; i < 3; i++) s += '<div class="sk card"><i style="width:40%"></i><i style="width:70%"></i><i style="width:55%"></i></div>'; return s; }

  function renderLogin(err) {
    top.innerHTML = ''; tabs(false); document.body.classList.add('is-login');
    app.innerHTML = '<div class="sf-login card view-in"><div class="sf-loginmark"><span class="sf-brand-icon"><img src="/assets/logo-128.png" alt="" width="60" height="60"></span><span class="sf-wordmark big" aria-hidden="true"><b><span>S</span><span>A</span><span>L</span><span>U</span><span>T</span></b><small>' + (U ? U.word : '<span>D</span><span>R</span><span>I</span><span>V</span><span>E</span><span>R</span>') + '</small></span></div><h1>' + (U ? 'Log masuk' : 'Log masuk pemandu') + '</h1>' +
      '<div class="sf-muted">Guna nombor telefon dan PIN daripada admin.</div><form data-login>' +
      '<div class="sf-field"><label for="ph">No. telefon</label><input class="sf-input" id="ph" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="012-345 6789" required></div>' +
      '<div class="sf-field"><label for="pin">PIN</label><input class="sf-input sf-pin" id="pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="current-password" placeholder="••••" required></div>' +
      '<button class="sf-btn press" type="submit">Log masuk</button>' + (err ? '<div class="sf-error">' + esc(err) + '</div>' : '') +
      (queue().length ? '<p class="sf-muted" style="margin-top:12px">' + queue().length + ' tanda masih dalam telefon. Ia akan dihantar selepas anda log masuk.</p>' : '') +
      '<p class="sf-muted" style="margin-top:14px">Terlupa PIN? <a class="sf-help" href="https://wa.me/' + OFFICE_PHONE + '?text=' + encodeURIComponent('Salam admin, saya terlupa PIN app ' + NAME + '.') + '" target="_blank" rel="noopener">Hubungi admin di WhatsApp</a></p></form></div>';
    app.querySelector('[data-login]').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target, btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Sedang semak…';
      api('login', { phone: f.phone.value, pin: f.pin.value }).then(function (res) {
        if (!res.ok) return renderLogin(ERR[res.error] || 'Tidak dapat log masuk. Cuba lagi.');
        state.token = res.token; state.driver = res.driver; state.tab = isAdmin() ? 'home' : 'today';   // Utama first for admins (owner 13 Dec 2026)
        localStorage.setItem(KEY_TOKEN, res.token); saveJson(KEY_DRIVER, res.driver);
        // Marks left on the phone by this person are sent now; another person's cannot be sent from this account.
        var q = queue(), mine = q.filter(function (it) { return !it.who || it.who === owner(); });
        if (mine.length < q.length) { saveJson(KEY_QUEUE, mine); setTimeout(function () { toast((q.length - mine.length) + ' tanda akaun lain tidak dapat dihantar dari akaun ini.'); }, 600); }
        var start = function () { render(); load(); flush(); };
        if (U) U.signedIn(res, start); else start();
      });
    });
  }

  function ring(c) {
    var r = 19, len = 2 * Math.PI * r, frac = c.all ? c.done / c.all : 0;
    return '<div class="sf-ring"><svg viewBox="0 0 46 46"><circle class="bg" cx="23" cy="23" r="' + r + '"/><circle class="fg" cx="23" cy="23" r="' + r + '" stroke-dasharray="' + len.toFixed(1) + '" stroke-dashoffset="' + (len * (1 - frac)).toFixed(1) + '"/></svg><span>' + c.done + '/' + c.all + '</span></div>';
  }

  function renderToday(cls) {
    brandBar(); tabs(true);
    var d = state.data, hello = greet();
    var html = '<div class="' + cls + '"><div class="sf-muted" style="margin:4px 2px 0">' + esc(niceDate(d.date)) + '</div>' +
      '<h1 class="sf-large">' + hello + ', ' + esc((d.driver.name || '').split(' ')[0]) + '</h1><div class="sf-sub">' + (d.holiday && d.holiday.off ? 'Hari cuti' : d.trips.length + ' perjalanan hari ini') + '</div>';
    if (d.holiday && d.holiday.off && !state.showAnyway) {
      html += '<div class="sf-empty card"><span class="sf-done-ic" style="background:var(--amber-soft);color:#b7791f">' + I.today + '</span><b>Hari ini cuti</b><div class="sf-muted">' + esc(d.holiday.reason) + '. Tiada perjalanan sekolah dijadualkan.</div>' +
        '<button class="sf-textbtn" data-anyway style="margin-top:8px">Tunjuk senarai juga</button></div>';
      app.innerHTML = html + '</div>';
      app.querySelector('[data-anyway]').onclick = function () { buzz(); state.showAnyway = true; render(); };
      return;
    }
    if (!d.trips.length) html += '<div class="sf-empty card">Tiada pelajar untuk van ini.<br>Hubungi admin jika ini salah.</div>';
    var nowMin = new Date().getHours() * 60 + new Date().getMinutes(), next = nextTrip(d.trips, nowMin);
    html += '<div style="margin:-8px 2px 14px" data-sync>' + syncHtml() + '</div>';
    d.trips.forEach(function (t) {
      var c = counts(t), done = (c.all && c.done === c.all) || !!t.finishedAt;
      html += '<button class="sf-trip card press' + (t === next ? ' is-next' : '') + '" data-trip="' + esc(t.key) + '"><span class="sf-icon ' + (t.leg === 'Pergi' ? 'pergi' : 'balik') + '">' + (t.leg === 'Pergi' ? I.sun : I.home) + '</span>' +
        '<span class="sf-t"><span class="sf-time">' + esc(niceTime(t.time)) + '</span><span class="sf-meta">' + (t.leg === 'Pergi' ? 'Pergi ke sekolah' : 'Balik dari sekolah') + ' · ' + c.all + ' pelajar</span>' +
        '<span class="sf-pills">' + (t === next ? '<span class="sf-pill next">Seterusnya</span>' : '') + (t.finishedAt ? '<span class="sf-pill ok">' + I.check + 'Tamat ' + esc(t.finishedAt) + '</span>' : done ? '<span class="sf-pill ok">' + I.check + 'Selesai</span>' : '') + (c.naik ? '<span class="sf-pill ok">Dalam van ' + c.naik + '</span>' : '') +
        (c.tak ? '<span class="sf-pill no">Tak datang ' + c.tak + '</span>' : '') + (notisCount(t) ? '<span class="sf-pill new">Parent maklum ' + notisCount(t) + '</span>' : '') + (t.note ? '<span class="sf-pill">' + I.note + 'Nota</span>' : '') + '</span></span>' + ring(c) + '</button>';
    });
    app.innerHTML = html + '</div>';
    app.querySelectorAll('[data-trip]').forEach(function (b) { b.onclick = function () { buzz(); state.trip = b.getAttribute('data-trip'); state.open = ''; state.showDone = false; render('push'); (app.scrollTop = 0); }; });
  }

  // The trip to do next: the first one not finished whose time is no more than 90 minutes ago (or still to come).
  function tmin(time) { var m = /^(\d+):(\d+) (am|pm)$/.exec(time || ''); return m ? (+m[1] % 12 + (m[3] === 'pm' ? 12 : 0)) * 60 + +m[2] : 9999; }
  function nextTrip(trips, nowMin) {
    var open = trips.filter(function (t) { var c = counts(t); return !t.finishedAt && !(c.all && c.done === c.all); });
    return open.filter(function (t) { return tmin(t.time) >= nowMin - 90; })[0] || null;
  }

  // Admin "Utama" (owner 12 Dec 2026): today's totals, warnings first, trips running now, latest notes.
  function renderHome(cls) {
    brandBar(); tabs(true);
    var d = state.vans, vans = d.vans || [], now = new Date(), nowMin = now.getHours() * 60 + now.getMinutes(), off = d.holiday && d.holiday.off;
    var tot = { all: 0, sampai: 0, naik: 0, tak: 0 }, warn = [], late = [], live = [], notes = [];
    vans.forEach(function (v) { v.trips.forEach(function (t) {
      tot.all += t.total; tot.sampai += t.sampai; tot.naik += t.naik; tot.tak += t.tak;
      var lbl = v.van + ' · ' + (t.leg === 'Pergi' ? 'Pergi ' : 'Balik ') + niceTime(t.time);
      if (t.finishedAt && t.inVan.length) warn.push(lbl + ': ' + t.inVan.length + ' masih bertanda Naik (' + t.inVan.join(', ') + ')');
      // 20 minutes past the trip time and nobody marked yet (owner 12 Dec 2026)
      if (!off && d.date === today() && !t.finishedAt && t.total && !(t.naik + t.sampai + t.tak) && tmin(t.time) <= nowMin - 20) late.push(lbl + ': belum mula (' + (v.drivers.join(', ') || 'tiada pemandu') + ')');
      var done = t.sampai + t.tak, m = tmin(t.time);
      if (!t.finishedAt && done < t.total && (t.naik > 0 || (!off && m <= nowMin + 30 && m >= nowMin - 120))) live.push({ v: v, t: t, lbl: lbl, done: done });
      if (t.note) notes.push({ lbl: lbl, note: t.note });
    }); });
    var html = '<div class="' + cls + '"><div class="sf-muted" style="margin:4px 2px 0">' + esc(niceDate(d.date)) + '</div><h1 class="sf-large">' + greet() + ', ' + esc(firstName((state.driver || {}).name)) + '</h1>' +
      '<div class="sf-sub">' + (off ? 'Cuti: ' + esc(d.holiday.reason) : 'Hari sekolah') + ' · ' + vans.length + ' van · dikemas kini setiap minit</div>' +
      '<div class="sf-stat4"><div class="card"><b>' + tot.all + '</b><span>Jumlah</span></div><div class="card"><b style="color:var(--ok)">' + tot.sampai + '</b><span>Sampai</span></div>' +
      '<div class="card"><b style="color:var(--teal)">' + tot.naik + '</b><span>Dalam van</span></div><div class="card"><b style="color:var(--no)">' + tot.tak + '</b><span>Tak datang</span></div></div>';
    warn.forEach(function (w) { html += '<div class="sf-alert" style="margin:10px 0 0">' + I.warn + '<span>' + esc(w) + '</span></div>'; });
    late.forEach(function (w) { html += '<div class="sf-late" style="margin:10px 0 0">' + I.warn + '<span>' + esc(w) + '</span></div>'; });
    // Day off (owner 16 Dec 2026): no "Sedang berjalan" list from the timetable; only a trip someone is really marking
    // (a replacement class) still shows.
    if (off && !live.length) html += '<div class="sf-empty card" style="margin-top:14px"><span class="sf-done-ic" style="background:var(--amber-soft);color:#b7791f">' + I.today + '</span><b>Tiada perjalanan hari ini (cuti sekolah)</b><div class="sf-muted">' + esc(d.holiday.reason) + '.</div></div>';
    else html += '<div class="sf-section">Sedang berjalan</div>';
    if (!(off && !live.length)) html += live.length ? '<div class="sf-group card">' + live.map(function (x) { var pct = x.t.total ? Math.round(x.done / x.t.total * 100) : 0;
      return '<button class="sf-item press" data-go="vans" data-gotrip="' + esc(x.v.van + '|' + x.t.key) + '" style="display:block;text-align:left;width:100%"><div class="row" style="display:flex;justify-content:space-between;gap:8px"><b>' + esc(x.lbl) + '</b><span class="sf-muted">' + x.done + '/' + x.t.total + '</span></div>' +
        '<div class="sf-progress" style="margin-top:6px"><i style="width:' + pct + '%"></i></div><div class="sf-small" style="margin-top:4px">' + esc(x.v.drivers.join(', ') || 'Tiada pemandu') + (x.t.naik ? ' · Dalam van ' + x.t.naik : '') + (x.t.tak ? ' · Tak datang ' + x.t.tak : '') + '</div></button>'; }).join('') + '</div>'
      : '<div class="sf-empty card">' + (off ? 'Hari ini cuti.' : 'Tiada perjalanan sedang berjalan sekarang.') + '</div>';
    if (notes.length) html += '<div class="sf-section">Nota pemandu</div><div class="sf-group card">' + notes.map(function (n) { return '<div class="sf-item"><div class="k"><div class="sf-name">' + esc(n.lbl) + '</div><div class="sf-small" style="white-space:normal">' + esc(n.note) + '</div></div></div>'; }).join('') + '</div>';
    html += '<div class="sf-group card" style="margin-top:14px"><button class="sf-item press" data-go="vans"><span class="ico" style="background:var(--navy)">' + I.van + '</span><span class="k">Lihat semua van</span><span class="chev">' + I.chev + '</span></button></div>';
    app.innerHTML = html + '</div>';
    app.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { buzz(); state.tab = 'vans';
      var k = b.getAttribute('data-gotrip'); if (k) { state.openVans[k.split('|')[0]] = true; state.openTrips[k] = true; }
      render('in'); (app.scrollTop = 0); }; });
  }

  // Admin "Pelajar" (owner 12 Dec 2026): find a child, see van, time and today's status, call the guardian.
  function renderStudents(cls) {
    brandBar(); tabs(true);
    var d = state.students;
    app.innerHTML = '<div class="' + cls + '"><div class="sf-muted" style="margin:4px 2px 0">' + esc(niceDate(d.date)) + '</div><h1 class="sf-large">Pelajar</h1>' +
      '<div class="sf-sub">' + d.students.length + ' pelajar Active ada van</div>' +
      '<div class="sf-search">' + I.search + '<input class="sf-input" data-q type="search" placeholder="Nama, sekolah, kawasan atau van" value="' + esc(state.q) + '" autocomplete="off"><button type="button" class="sf-clear" data-clear aria-label="Padam carian"' + (state.q ? '' : ' hidden') + '><svg viewBox="0 0 24 24"><path d="M8 8l8 8M16 8l-8 8"/></svg></button></div><div data-list></div></div>';
    var q = app.querySelector('[data-q]');
    var clr = app.querySelector('[data-clear]');
    q.oninput = function () { state.q = q.value; clr.hidden = !q.value; drawStudents(); };
    // ⊗ clears the search, like the iPhone search bar (owner 13 Dec 2026); the keyboard stays open for a new search
    clr.onpointerdown = function (e) { e.preventDefault(); };
    clr.onclick = function () { buzz(); q.value = ''; state.q = ''; clr.hidden = true; drawStudents(); q.focus(); };
    drawStudents();
  }
  function legText(l) {
    var st = l.status === 'Sampai' ? 'Sampai' + (l.sampaiAt ? ' ' + l.sampaiAt : '') : l.status === 'Naik' ? 'Dalam van' + (l.naikAt ? ' sejak ' + l.naikAt : '') : l.status === 'Tak datang' ? 'Tak datang' : 'Belum';
    return { cls: l.status === 'Sampai' ? 'ok' : l.status === 'Naik' ? 'live' : l.status === 'Tak datang' ? 'no' : '', st: st };
  }
  function drawStudents() {
    var box = app.querySelector('[data-list]'); if (!box) return;
    // Keyword search (owner 31 Dec 2026): name, ID, class, school, parent, area, van, time and pickup/drop points.
    var hay = function (x) { return [x.name, x.id, x.kelas, x.school, x.parent, x.area].concat((x.legs || []).map(function (l) { return [l.leg, l.van, l.time, niceTime(l.time), l.from, l.to].join(' '); }))
      .filter(Boolean).join(' | ').toLowerCase().replace(/\s+/g, ' '); };
    var q = state.q.trim().toLowerCase().replace(/\s+/g, ' '), list = state.students.students.filter(function (x) { return !q || hay(x).indexOf(q) >= 0; });
    if (!list.length) { box.innerHTML = '<div class="sf-empty card">Tiada pelajar dijumpai.</div>'; return; }
    var shown = list.slice(0, 60);
    box.innerHTML = (q ? '<div class="sf-muted" style="margin:2px 4px 8px">' + list.length + ' pelajar dijumpai</div>' : '') + '<div class="sf-list card">' + shown.map(function (x) {
      var open = state.openStu === x.id;
      var pills = x.legs.map(function (l) { var t = legText(l); return '<span class="sf-pill ' + t.cls + '">' + (l.leg === 'Pergi' ? 'Pergi' : 'Balik') + ': ' + esc(t.st) + '</span>'; }).join('');
      var row = '<div class="sf-row' + (open ? ' is-open' : '') + '" data-stu="' + esc(x.id) + '"><div class="sf-av" data-face="' + esc(x.id) + '" style="background-color:' + avColor(x.id) + '">' + esc(initials(x.name)) + '</div>' +
        '<div class="sf-rmain"><div class="sf-name">' + esc(x.name) + '</div><div class="sf-small">' + esc([x.kelas, x.school].filter(Boolean).join(' · ')) + '</div><div class="sf-pills" style="margin-top:5px">' + pills + '</div></div></div>';
      if (!open) return row;
      return row + '<div class="sf-detail"><div class="sf-facebig" data-face="' + esc(x.id) + '" data-big hidden></div>' + x.legs.map(function (l) { return '<div class="sf-small" style="white-space:normal;margin-top:4px"><b>' + (l.leg === 'Pergi' ? 'Pergi ' : 'Balik ') + esc(niceTime(l.time)) + '</b> · Van ' + esc(l.van) + ' · ' + esc(l.from) + ' → ' + esc(l.to) + '</div>'; }).join('') +
        '<div class="sf-small" style="margin-top:4px">' + esc(x.id) + (x.area ? ' · ' + esc(x.area) : '') + '</div>' + contact(x) + '</div>';
    }).join('') + '</div>' + (list.length > shown.length ? '<div class="sf-muted" style="text-align:center;margin:10px 0">' + (list.length - shown.length) + ' lagi. Taip untuk cari.</div>' : '');
    box.querySelectorAll('[data-stu]').forEach(function (r) { r.onclick = function () { buzz(); var id = r.getAttribute('data-stu'); state.openStu = state.openStu === id ? '' : id; drawStudents(); }; });
    fillFaces();
  }

  // The names inside one trip (owner 19 Dec 2026): tap a trip in Semua van. Shown before the driver marks anyone and on
  // days off too. Read only: there is no mark button here. Comes from the Pelajar list, matched by van + trip.
  function tripNames(van, t, date) {
    var d = state.students;
    if (!d || d.date !== date) return '<div class="sf-names" data-names><div class="sf-muted">' + (loadStudents.failed ? 'Nama tidak dapat dimuat. Semak internet, kemudian cuba lagi.' : 'Memuat nama pelajar…') + '</div></div>';
    var rows = [];
    d.students.forEach(function (x) { x.legs.forEach(function (l) { if (l.van === van && l.key === t.key) rows.push({ x: x, l: l }); }); });
    // Same order as the driver's list (URUTAN), owner 30 Dec 2026; pupils not in it stay A-Z at the end.
    var ord = {}; (t.order || []).forEach(function (id, i) { ord[id] = i; });
    rows.sort(function (a, b) { var ia = ord[a.x.id], ib = ord[b.x.id]; if (ia === undefined && ib === undefined) return 0; if (ia === undefined) return 1; if (ib === undefined) return -1; return ia - ib; });
    return '<div class="sf-names" data-names>' + (rows.length ? rows.map(function (r) { var st = legText(r.l);
      return '<div class="nm"><div class="k"><div class="sf-name">' + esc(r.x.name) + '</div><div class="sf-small">' + esc([r.x.kelas, r.x.school].filter(Boolean).join(' · ')) + '</div>' +
        '<div class="sf-small">' + esc(r.l.from) + ' → ' + esc(r.l.to) + (r.x.area ? ' · ' + esc(r.x.area) : '') + '</div>' + (r.l.notis && !r.l.status ? '<div class="sf-notis">' + I.note + 'Parent maklum: tak naik' + (r.l.notis.reason ? ' · ' + esc(r.l.notis.reason) : '') + '</div>' : '') + '</div><span class="sf-pill ' + st.cls + '">' + esc(st.st) + '</span></div>'; }).join('')
      : '<div class="sf-muted">Tiada nama dijumpai untuk perjalanan ini.</div>') + '</div>';
  }

  // Admin: every van at once (owner 11 Dec 2026, idea 4). Read only.
  function renderVans(cls) {
    brandBar(); tabs(true);
    var d = state.vans, vans = d.vans || [];
    var html = '<div class="' + cls + '"><div class="sf-muted" style="margin:4px 2px 0">' + esc(niceDate(d.date)) + '</div><h1 class="sf-large">Semua van</h1>' +
      '<div class="sf-sub">' + (d.holiday && d.holiday.off ? 'Cuti: ' + esc(d.holiday.reason) + ' · ' : '') + vans.length + ' van · dikemas kini setiap minit</div>';
    // Day off (owner 16 Dec 2026): say so plainly instead of every trip showing "Belum mula"; the list stays one tap away.
    var off = d.holiday && d.holiday.off;
    if (off && !state.showVansAnyway) {
      html += '<div class="sf-empty card"><span class="sf-done-ic" style="background:var(--amber-soft);color:#b7791f">' + I.today + '</span><b>Tiada perjalanan hari ini (cuti sekolah)</b><div class="sf-muted">' + esc(d.holiday.reason) + '.</div>' +
        '<button class="sf-textbtn" data-vansanyway style="margin-top:8px">Tunjuk senarai van juga</button></div>';
      app.innerHTML = html + '</div>';
      app.querySelector('[data-vansanyway]').onclick = function () { buzz(); state.showVansAnyway = true; render(); };
      return;
    }
    if (!vans.length) html += '<div class="sf-empty card">Tiada van dengan pelajar Active dalam STUDENT_CONTROL.</div>';
    vans.forEach(function (v) {
      // Each van folds open on tap (owner 12 Dec 2026): closed shows one summary line only.
      var sum = { all: 0, done: 0, naik: 0, tak: 0, warn: 0 };
      v.trips.forEach(function (t) { sum.all += t.total; sum.done += t.sampai + t.tak; sum.naik += t.naik; sum.tak += t.tak; if (t.finishedAt && t.inVan.length) sum.warn++; });
      var open = !!state.openVans[v.van];
      html += '<div class="sf-vancard card' + (open ? ' is-open' : '') + '"><button class="hd press" data-van="' + esc(v.van) + '"><span class="sf-vanchip">' + I.van + esc(v.van) + '</span>' +
        '<span class="sf-muted">' + esc(v.drivers.join(', ') || 'Tiada pemandu') + '</span><span class="chev">' + (open ? I.up : I.down) + '</span></button>' +
        '<div class="sf-pills" style="margin-top:8px"><span class="sf-pill">' + v.trips.length + ' perjalanan · ' + sum.done + '/' + sum.all + '</span>' +
        (sum.naik ? '<span class="sf-pill ok">Dalam van ' + sum.naik + '</span>' : '') + (sum.tak ? '<span class="sf-pill no">Tak datang ' + sum.tak + '</span>' : '') +
        (sum.warn ? '<span class="sf-pill no">' + I.warn + 'Amaran</span>' : '') + '</div>';
      if (!open) { html += '</div>'; return; }
      v.trips.forEach(function (t) {
        var done = t.sampai + t.tak, pct = t.total ? Math.round(done / t.total * 100) : 0;
        var tk = v.van + '|' + t.key, named = !!state.openTrips[tk];
        html += '<div class="sf-vtrip"><button type="button" class="row press" data-names-of="' + esc(tk) + '" aria-expanded="' + named + '"><b>' + esc((t.leg === 'Pergi' ? 'Pergi · ' : 'Balik · ') + niceTime(t.time)) + '</b><span class="sf-muted">' + done + '/' + t.total + '<span class="chev">' + (named ? I.up : I.down) + '</span></span></button>' +
          '<div class="sf-progress"><i style="width:' + pct + '%"></i></div><div class="sf-pills">' +
          (t.finishedAt ? '<span class="sf-pill ok">' + I.check + 'Tamat ' + esc(t.finishedAt) + '</span>' : '') +
          (t.naik ? '<span class="sf-pill ok">Dalam van ' + t.naik + '</span>' : '') + (t.tak ? '<span class="sf-pill no">Tak datang ' + t.tak + '</span>' : '') +
          (!done && !t.naik && !t.finishedAt && !off ? '<span class="sf-pill">Belum mula</span>' : '') + '</div>' +
          (t.finishedAt && t.inVan.length ? '<div class="sf-alert" style="margin-top:8px">' + I.warn + '<span>Ditamatkan dengan ' + t.inVan.length + ' masih bertanda Naik: ' + esc(t.inVan.join(', ')) + '</span></div>' : '') +
          ((t.maklum || []).length ? '<div class="sf-small" style="margin-top:6px"><b>Parent maklum tak naik:</b> ' + esc(t.maklum.join(', ')) + '</div>' : '') +
          (t.absent.length ? '<div class="sf-small" style="margin-top:6px"><b>Tak datang:</b> ' + esc(t.absent.join(', ')) + '</div>' : '') +
          (t.note ? '<div class="sf-note">' + I.note + '<span>' + esc(t.note) + '</span></div>' : '') + (named ? tripNames(v.van, t, d.date) : '') + '</div>';
      });
      html += '</div>';
    });
    app.innerHTML = html + '</div>';
    app.querySelectorAll('[data-van]').forEach(function (b) { b.onclick = function () { buzz(); var k = b.getAttribute('data-van'); state.openVans[k] = !state.openVans[k]; var y = app.scrollTop; render(); (app.scrollTop = y); }; });
    app.querySelectorAll('[data-names-of]').forEach(function (b) { b.onclick = function () {
      buzz(); var k = b.getAttribute('data-names-of'); state.openTrips[k] = !state.openTrips[k];
      if (state.openTrips[k] && (!state.students || state.students.date !== d.date)) { loadStudents.failed = false; loadStudents(); }
      var y = app.scrollTop; render(); app.scrollTop = y;
    }; });
  }

  function renderSummary(cls) {
    brandBar(); tabs(true);
    var d = state.data, all = 0, done = 0, absent = [], notes = [];
    d.trips.forEach(function (t) { var c = counts(t); all += c.all; done += c.done;
      t.students.forEach(function (s) { if (s.status === 'Tak datang') absent.push({ s: s, t: t }); });
      if (t.note) notes.push(t); });
    var html = '<div class="' + cls + '"><h1 class="sf-large">Ringkasan</h1><div class="sf-sub">' + esc(niceDate(d.date)) + ' · Van ' + esc(d.driver.van) + '</div>' +
      '<div class="sf-stat3"><div class="card"><b>' + d.trips.length + '</b><span>Perjalanan</span></div><div class="card"><b>' + done + '/' + all + '</b><span>Selesai</span></div><div class="card"><b style="color:var(--no)">' + absent.length + '</b><span>Tak datang</span></div></div>';
    html += '<div class="sf-section">Tak datang hari ini</div>';
    html += absent.length ? '<div class="sf-group card">' + absent.map(function (x) { return '<div class="sf-item"><div class="sf-av" style="width:34px;height:34px;font-size:12.5px;background:' + avColor(x.s.id) + '">' + esc(initials(x.s.name)) + '</div><div class="k"><div class="sf-name">' + esc(x.s.name) + '</div><div class="sf-small">' + esc(tripTitle(x.t)) + '</div></div></div>'; }).join('') + '</div>'
      : '<div class="sf-empty card">Tiada pelajar ditanda tak datang.</div>';
    html += '<div class="sf-section">Nota perjalanan</div>';
    html += notes.length ? '<div class="sf-group card">' + notes.map(function (t) { return '<div class="sf-item"><div class="k"><div class="sf-name">' + esc(tripTitle(t)) + '</div><div class="sf-small" style="white-space:normal">' + esc(t.note) + '</div></div></div>'; }).join('') + '</div>'
      : '<div class="sf-empty card">Tiada nota hari ini.</div>';
    app.innerHTML = html + '</div>';
  }


  function renderProfile(cls) {
    brandBar(); tabs(true);
    var d = state.driver || {};
    var html = '<div class="' + cls + '"><h1 class="sf-large">Profil</h1><div class="sf-sub">' + (d.admin && isDriver() ? 'Akaun pemandu & admin' : d.admin ? 'Akaun admin' : 'Akaun pemandu') + '</div>' +
      '<div class="sf-profile card"><div class="sf-av">' + esc(initials(d.name)) + '</div><div><b>' + esc(d.name) + '</b><span class="sf-vanchip" style="margin-top:6px">' + (isDriver() ? I.van + esc(d.van) + (d.admin ? ' · Admin' : '') : I.user + 'Admin') + '</span></div></div>' +
      '<div class="sf-section">Aplikasi</div><div class="sf-group card">' +
      '<button class="sf-item press" data-settings><span class="ico" style="background:var(--navy)">' + I.gear + '</span><span class="k">Tetapan</span><span class="chev">' + I.chev + '</span></button>' +
      '<button class="sf-item press" data-reload><span class="ico" style="background:var(--teal)">' + I.refresh + '</span><span class="k">Muat semula senarai</span><span class="chev">' + I.chev + '</span></button>' +
      '<a class="sf-item press" href="https://wa.me/' + OFFICE_PHONE + '" target="_blank" rel="noopener"><span class="ico" style="background:#16a34a">' + I.help + '</span><span class="k">Bantuan: WhatsApp admin</span><span class="chev">' + I.chev + '</span></a>' +
      '<div class="sf-item"><span class="ico" style="background:#7c8b97">' + I.info + '</span><span class="k">Versi app</span><span class="v">' + (U ? U.version + ' · ' : '') + VERSION + (DEMO ? ' (demo)' : '') + '</span></div></div>' +
      '<div class="sf-section">&nbsp;</div><div class="sf-group card"><button class="sf-item danger press" data-logout>Log keluar</button></div></div>';
    app.innerHTML = html;
    app.querySelector('[data-reload]').onclick = function () { buzz(); toast('Memuat semula…'); load(); };
    app.querySelector('[data-logout]').onclick = function () {
      var n = queue().length;
      if (confirm(n ? 'Ada ' + n + ' tanda belum dihantar ke pejabat. Ia kekal dalam telefon dan dihantar selepas anda log masuk semula. Log keluar juga?' : 'Log keluar dari ' + NAME + '?')) logout();
    };
    app.querySelector('[data-settings]').onclick = function () { buzz(); state.page = 'settings'; render('push'); };
  }

  // Tetapan: its own page, opened from Profil (owner 13 Dec 2026)
  function renderSettings(cls) {
    navBar('Tetapan', '<button class="sf-navbtn" data-back>' + I.back + 'Profil</button>', '');
    tabs(true);
    app.innerHTML = '<div class="' + cls + '">' + settingsHtml() + '</div>';
    top.querySelector('[data-back]').onclick = function () { buzz(); state.page = ''; render('in'); };
    // Changes happen in place so the glass pill can slide to the new choice (owner 13 Dec 2026)
    app.querySelectorAll('[data-set]').forEach(function (b) { b.onclick = function () {
      var k = b.getAttribute('data-set'), v = b.getAttribute('data-val');
      buzz();
      if (k === 'lock') {
        var sw = b.querySelector('.sf-switch');
        if (lockOn()) { localStorage.removeItem(KEY_LOCK); sw.classList.remove('on'); toast('Kunci Face ID dimatikan'); return; }
        enableLock().then(function () { sw.classList.add('on'); toast('Kunci Face ID dihidupkan'); }, function () { toast('Face ID tidak dapat dihidupkan di telefon ini.'); });
        return;
      }
      if (k === 'haptic' || k === 'sound') { SET[k] = !SET[k]; b.querySelector('.sf-switch').classList.toggle('on', SET[k]); saveSet(); if (k === 'sound' && SET.sound) chime('Sampai'); return; }
      if (SET[k] === v) return;
      SET[k] = v;
      var seg = b.parentNode, btns = [].slice.call(seg.querySelectorAll('button')), g = seg.querySelector('.sf-glass');
      btns.forEach(function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
      g.classList.remove('move'); void g.offsetWidth; g.classList.add('move');
      g.style.transform = 'translateX(' + btns.indexOf(b) * 100 + '%)';
      setTimeout(saveSet, k === 'text' ? 260 : 120);
    }; });
    app.querySelector('[data-pin]').onclick = function () { buzz(); changePin(); };
    app.querySelectorAll('[data-push]').forEach(function (b) { b.onclick = function () {
      var kind = b.getAttribute('data-push'), sw = b.querySelector('.sf-switch'), on = !PUSH[kind];
      buzz(); sw.classList.toggle('on', on);
      var apply = function () { PUSH[kind] = on; saveJson(KEY_PUSH, PUSH); clearTimeout(pushTimer); pushTimer = setTimeout(pushSync, 700); };
      if (!on) return apply();
      pushReady().then(apply, function (e) {
        sw.classList.remove('on');
        toast(e && e.message === 'DENIED' ? 'Notifikasi disekat. Benarkan dalam Settings telefon.' : 'Tidak berjaya. Cuba lagi.');
      });
    }; });
  }

  function seg(key, opts) {
    var at = 0; opts.forEach(function (o, i) { if (SET[key] === o[0]) at = i; });
    return '<div class="sf-seg" role="group" style="--n:' + opts.length + '"><span class="sf-glass" aria-hidden="true" style="transform:translateX(' + at * 100 + '%)"></span>' + opts.map(function (o) {
      return '<button type="button" class="press' + (SET[key] === o[0] ? ' on' : '') + '" data-set="' + key + '" data-val="' + o[0] + '" aria-pressed="' + (SET[key] === o[0]) + '">' + o[1] + '</button>';
    }).join('') + '</div>';
  }
  function settingsHtml() {
    return '<div class="sf-section">Paparan & akaun</div><div class="sf-group card sf-settings">' +
      '<div class="sf-setrow"><div class="k">Saiz tulisan</div>' + seg('text', [['normal', 'Biasa'], ['large', 'Besar'], ['xl', 'Paling besar']]) + '</div>' +
      '<div class="sf-setrow"><div class="k">Tema</div>' + seg('theme', [['auto', 'Ikut telefon'], ['light', 'Cerah'], ['dark', 'Gelap']]) + '</div>' +
      '<div class="sf-setrow"><div class="k">App navigasi</div>' + seg('nav', [['both', 'Dua-dua'], ['waze', 'Waze'], ['google', 'Google Maps']]) + '</div>' +
      (canBuzz() ? '<button class="sf-item press" data-set="haptic"><span class="k">Getaran bila tekan</span><span class="sf-switch' + (SET.haptic ? ' on' : '') + '"><i></i></span></button>' : '') +
      '<button class="sf-item press" data-set="sound"><span class="k">Bunyi bila tanda pelajar</span><span class="sf-switch' + (SET.sound ? ' on' : '') + '"><i></i></span></button>' +
      (canLock() ? '<button class="sf-item press" data-set="lock"><span class="k">Kunci dengan Face ID / cap jari</span><span class="sf-switch' + (lockOn() ? ' on' : '') + '"><i></i></span></button>' : '') +
      '<button class="sf-item press" data-pin><span class="ico" style="background:var(--navy)">' + I.user + '</span><span class="k">Tukar PIN</span><span class="chev">' + I.chev + '</span></button></div>' +
      (isAdmin() ? '<div class="sf-section">Notifikasi admin</div><div class="sf-group card sf-settings">' +
        (pushNote() ? '<div class="sf-setrow"><div class="sf-muted" style="margin:0">' + esc(pushNote()) + '</div></div>' :
        [['notis', '📋 Parent maklum tak naik'], ['naik', '🚌 Pelajar naik van'], ['sampai', '✅ Pelajar sampai'], ['absent', '⚠️ Pelajar tak datang'], ['finish', '🏁 Perjalanan tamat']].map(function (x) {
          return '<button class="sf-item press" data-push="' + x[0] + '"><span class="k">' + x[1] + '</span><span class="sf-switch' + (PUSH[x[0]] ? ' on' : '') + '"><i></i></span></button>';
        }).join('') +
        (isDriver() ? '<div class="sf-setrow"><div class="sf-muted" style="margin:0">Notifikasi untuk van anda sendiri tidak dihantar ke telefon ini, kecuali notis parent.</div></div>' : '')) +
        '</div>' : '<div class="sf-section">Notifikasi</div><div class="sf-group card sf-settings">' + (pushNote() ? '<div class="sf-setrow"><div class="sf-muted" style="margin:0">' + esc(pushNote()) + '</div></div>' :
        '<button class="sf-item press" data-push="notis"><span class="k">📋 Parent maklum tak naik</span><span class="sf-switch' + (PUSH.notis ? ' on' : '') + '"><i></i></span></button>') + '</div>');
  }
  function changePin() {
    var f = function (id, label) { return '<div class="sf-field"><label for="' + id + '">' + label + '</label><input class="sf-input sf-pin" id="' + id + '" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" placeholder="••••"></div>'; };
    sheet('Tukar PIN', f('pinOld', 'PIN sekarang') + f('pinNew', 'PIN baru (4 nombor)') + f('pinNew2', 'Taip PIN baru sekali lagi') + '<div class="sf-error" data-pinerr hidden></div>', [
      ['Batal', closeSheet, 'sec'],
      ['Simpan PIN', function () {
        var o = document.getElementById('pinOld').value, n = document.getElementById('pinNew').value, n2 = document.getElementById('pinNew2').value, er = document.querySelector('[data-pinerr]');
        var show = function (m) { er.textContent = m; er.hidden = false; };
        if (!/^\d{4}$/.test(o) || !/^\d{4}$/.test(n)) return show('PIN mesti 4 nombor.');
        if (n !== n2) return show('PIN baru tak sama. Taip semula.');
        api('pin', { oldPin: o, newPin: n }).then(function (res) {
          if (!res.ok) return show(ERR[res.error] || 'Tidak berjaya. Cuba lagi.');
          closeSheet(); toast('PIN baru disimpan');
        });
      }, 'main']]);
    setTimeout(function () { var x = document.getElementById('pinOld'); if (x) x.focus(); }, 250);
  }

  // One short row per pupil; tap opens the details. Pupils already Sampai / Tak datang fold into "Selesai" at the
  // bottom, so the list gets shorter as the trip goes on (owner 11 Dec 2026: cards were too long).
  function place(t, s) { var p = t.leg === 'Pergi' ? s.from : s.to; return p === 'Rumah' ? 'Rumah' + (s.area ? ' · ' + s.area.split(', ').pop() : '') : p; }
  function renderTrip(t, cls) {
    navBar(tripTitle(t), '<button class="sf-navbtn" data-back>' + I.back + 'Kembali</button>',
      '<button class="sf-navbtn icon" data-sort aria-label="Susun laluan">' + I.sort + '</button><button class="sf-navbtn icon" data-note aria-label="Nota perjalanan">' + I.note + '</button>');
    tabs(false);
    var c = counts(t), pct = c.all ? Math.round(c.done / c.all * 100) : 0, todo = [], done = [];
    t.students.forEach(function (s, i) { s._n = i + 1; (s.status === 'Sampai' || s.status === 'Tak datang' ? done : todo).push(s); });
    var html = '<div class="' + (cls || '') + '"><div class="sf-tripsum"><b>' + c.done + ' daripada ' + c.all + ' selesai</b><span data-sync>' + syncHtml() + '</span></div><div class="sf-progress"><i style="width:' + pct + '%"></i></div>' +
      '<div class="sf-pills" style="margin:0 2px 14px"><span class="sf-pill">Belum ' + (c.all - c.done - c.naik) + '</span><span class="sf-pill ok">Dalam van ' + c.naik + '</span>' +
      '<span class="sf-pill blue">Sampai ' + c.sampai + '</span><span class="sf-pill no">Tak datang ' + c.tak + '</span>' + (notisCount(t) ? '<span class="sf-pill new">Parent maklum ' + notisCount(t) + '</span>' : '') + '</div>';
    // One tap when the van reaches the school or transit (owner 12 Dec 2026)
    if (c.naik && !t.finishedAt) html += '<button class="sf-allarrive press" data-allarrive>' + I.check + 'Semua dalam van dah sampai (' + c.naik + ')</button>';
    if (!t.ordered && t.students.length > 1 && todo.length) html += '<div class="sf-muted" style="margin:-4px 4px 10px">Susunan ikut kawasan. Tekan ' + '<b>⇅</b> di atas untuk ikut jalan anda.</div>';
    if (!todo.length) html += '<div class="sf-empty card"><span class="sf-done-ic">' + I.check + '</span><b>Semua pelajar selesai</b><div class="sf-muted">Tekan "Selesai" di bawah untuk lihat atau batal tanda.</div></div>';
    if (todo.length) html += '<div class="sf-list card">' + todo.map(function (s) { return row(t, s); }).join('') + '</div>';
    if (done.length) {
      html += '<button class="sf-donehead press" data-showdone>' + (state.showDone ? I.up : I.down) + 'Selesai (' + done.length + ')</button>';
      if (state.showDone) html += '<div class="sf-list card">' + done.map(function (s) { return row(t, s); }).join('') + '</div>';
    }
    html += t.finishedAt
      ? '<div class="sf-finished card"><span class="sf-done-ic">' + I.check + '</span><div class="k"><b>Perjalanan tamat ' + esc(t.finishedAt) + '</b><div class="sf-muted">Tekan "Buka semula" jika belum habis.</div></div><button class="sf-textbtn" data-reopen>Buka semula</button></div>'
      : '<button class="sf-finish press" data-finish>' + I.flag + 'Tamat perjalanan</button>';
    html += '<div class="sf-notecard card"><div class="hd"><b>Nota perjalanan</b><button class="sf-textbtn" data-note2>' + (t.note ? 'Ubah' : 'Tulis') + '</button></div>' +
      (t.note ? '<div style="margin-top:6px">' + esc(t.note) + '</div>' : '<div class="sf-muted" style="margin-top:4px">Contoh: hujan lebat, lambat 10 minit.</div>') + '</div></div>';
    app.innerHTML = html;
    top.querySelector('[data-back]').onclick = function () { buzz(); state.trip = ''; state.open = ''; render('in'); (app.scrollTop = 0); };
    top.querySelector('[data-sort]').onclick = function () { buzz(); state.sorting = t.students.map(function (s) { return { id: s.id, name: s.name }; }); render(); (app.scrollTop = 0); };
    top.querySelector('[data-note]').onclick = app.querySelector('[data-note2]').onclick = function () { buzz(); state.page = 'note'; render(); (app.scrollTop = 0); };
    var sd = app.querySelector('[data-showdone]'); if (sd) sd.onclick = function () { state.showDone = !state.showDone; keepScroll(); };
    var fb = app.querySelector('[data-finish]'); if (fb) fb.onclick = function () { buzz(); finishTrip(t); };
    var ab = app.querySelector('[data-allarrive]'); if (ab) ab.onclick = function () {
      var list = t.students.filter(function (s) { return s.status === 'Naik'; }), left = t.students.filter(function (s) { return !s.status; });
      buzz();
      // Pupils not marked yet: ask first (owner 13 Dec 2026)
      if (left.length && !ab.confirmed) {
        return sheet('Masih ada ' + left.length + ' pelajar belum ditanda',
          '<div class="sf-muted" style="margin:4px 0 12px">' + left.slice(0, 8).map(function (s) { return esc(s.name); }).join('<br>') + (left.length > 8 ? '<br>… dan ' + (left.length - 8) + ' lagi' : '') +
          '<br><br>Hanya ' + list.length + ' pelajar dalam van akan ditanda Sampai. Yang belum ditanda tidak berubah.</div>',
          [['Kembali', closeSheet, 'sec'], ['Teruskan', function () { closeSheet(); ab.confirmed = true; ab.onclick(); ab.confirmed = false; }, 'main']]);
      }
      chime('Sampai'); list.forEach(function (s) { s.status = 'Sampai'; enqueue({ action: 'mark', data: { date: state.data.date, trip: t.key, studentId: s.id, status: 'Sampai' } }); });
      saveJson(KEY_DATA, state.data); keepScroll();
      toast(list.length + ' pelajar: Sampai', function () {
        list.forEach(function (s) { s.status = 'Naik'; enqueue({ action: 'mark', data: { date: state.data.date, trip: t.key, studentId: s.id, status: 'Naik' } }); });
        saveJson(KEY_DATA, state.data); keepScroll();
      });
    };
    var rb = app.querySelector('[data-reopen]'); if (rb) rb.onclick = function () {
      buzz(); t.finishedAt = ''; enqueue({ action: 'finish', data: { date: state.data.date, trip: t.key, undo: true } }); saveJson(KEY_DATA, state.data); keepScroll(); };
    app.querySelectorAll('[data-open]').forEach(function (r) { r.onclick = function (e) { if (e.target.closest('button,a')) return; var id = r.getAttribute('data-open'); state.open = state.open === id ? '' : id; keepScroll(); }; });
    app.querySelectorAll('[data-mark]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-id'), status = b.getAttribute('data-mark'), s = findStudent(t.key, id);
        // Undo a mark: ask in a bottom panel (a browser confirm box does not show everywhere) (owner 13 Dec 2026)
        if (status === '' && !b.confirmed) {
          return sheet('Batal tanda?', '<div class="sf-muted" style="margin:4px 0 12px">' + esc(s.name) + ' akan kembali ke "Belum".</div>',
            [['Kembali', closeSheet, 'sec'], ['Batal tanda', function () { closeSheet(); b.confirmed = true; b.onclick(); b.confirmed = false; }, 'danger']]);
        }
        var prev = s.status;
        buzz(); chime(status); s.status = status; if (status === 'Sampai' || status === 'Tak datang') state.open = '';
        enqueue({ action: 'mark', data: { date: state.data.date, trip: t.key, studentId: id, status: status } });
        saveJson(KEY_DATA, state.data); keepScroll();
        if (status) toast(s.name.split(' ')[0] + ': ' + status, function () {
          s.status = prev; enqueue({ action: 'mark', data: { date: state.data.date, trip: t.key, studentId: id, status: prev } });
          saveJson(KEY_DATA, state.data); keepScroll();
        });
      };
    });
  }
  function keepScroll() { var y = app.scrollTop; render(); (app.scrollTop = y); }

  // "Tamat perjalanan": if a pupil is still marked Naik (on board, not Sampai), warn first and list them
  // (owner 11 Dec 2026, "budak masih dalam van").
  function finishTrip(t) {
    var inVan = t.students.filter(function (s) { return s.status === 'Naik'; });
    var unmarked = t.students.filter(function (s) { return !s.status; });
    function done() {
      var d = new Date(), h = d.getHours(), m = d.getMinutes();
      t.finishedAt = (h % 12 || 12) + ':' + (m < 10 ? '0' : '') + m + (h < 12 ? ' am' : ' pm');
      enqueue({ action: 'finish', data: { date: state.data.date, trip: t.key } }); saveJson(KEY_DATA, state.data);
      closeSheet(); toast('Perjalanan ditamatkan'); state.trip = ''; render('in'); (app.scrollTop = 0);
    }
    function names(list) {
      return '<div class="sf-group card" style="margin-top:10px;max-height:38vh;overflow:auto">' + list.map(function (s) { return '<div class="sf-item"><div class="sf-av" style="width:34px;height:34px;font-size:12.5px;background:' + avColor(s.id) + '">' + esc(initials(s.name)) + '</div><div class="k"><div class="sf-name">' + esc(s.name) + '</div><div class="sf-small">' + esc(place(t, s)) + '</div></div></div>'; }).join('') + '</div>';
    }
    // Nothing marked at all: the trip has not started, so it cannot be ended (owner 12 Dec 2026)
    if (t.students.length && unmarked.length === t.students.length) {
      if (navigator.vibrate) navigator.vibrate([60, 60, 60]);
      return sheet('Perjalanan belum dimulakan', '<div class="sf-alert">' + I.warn + '<span>Tiada pelajar ditanda <b>Naik</b> atau <b>Tak datang</b> lagi. Tandakan pelajar dulu sebelum tamat perjalanan.</span></div>', [['OK', closeSheet, 'main']]);
    }
    if (inVan.length) {
      if (navigator.vibrate) navigator.vibrate([60, 60, 60]);
      return sheet('Budak masih dalam van!', '<div class="sf-alert">' + I.warn + '<span>' + inVan.length + ' pelajar ditanda <b>Naik</b> tetapi belum <b>Sampai</b>. Pastikan semua dah turun sebelum tamat.</span></div>' + names(inVan),
        [['Semak semula', closeSheet, 'main'], ['Tamat juga', done, 'danger']]);
    }
    if (unmarked.length) {
      if (navigator.vibrate) navigator.vibrate([60, 60, 60]);
      return sheet(unmarked.length + ' pelajar belum ditanda', '<div class="sf-alert">' + I.warn + '<span>Tandakan setiap pelajar <b>Naik</b> atau <b>Tak datang</b> sebelum tamat.</span></div>' + names(unmarked),
        [['Semak semula', closeSheet, 'main'], ['Tamat juga', done, 'danger']]);
    }
    sheet('Tamat perjalanan?', '<p class="sf-muted">' + esc(tripTitle(t)) + '. Semua pelajar dah selesai.</p>', [['Batal', closeSheet, 'sec'], ['Tamat', done, 'main']]);
  }

  // Bottom sheet used for confirmations.
  function sheet(title, body, buttons) {
    closeSheet();
    var el = document.createElement('div'); el.className = 'sf-sheet-wrap'; el.setAttribute('data-sheet', '');
    el.innerHTML = '<div class="sf-sheet" role="dialog" aria-modal="true"><div class="sf-grab"></div><h2>' + esc(title) + '</h2>' + body +
      '<div class="sf-sheet-btns">' + buttons.map(function (b, i) { return '<button class="sf-sbtn ' + b[2] + ' press" data-b="' + i + '">' + esc(b[0]) + '</button>'; }).join('') + '</div></div>';
    document.body.appendChild(el);
    el.addEventListener('click', function (e) { if (e.target === el) closeSheet(); });
    el.querySelectorAll('[data-b]').forEach(function (b) { b.onclick = function () { buttons[+b.getAttribute('data-b')][1](); }; });
  }
  function closeSheet() { var el = document.querySelector('[data-sheet]'); if (el) el.remove(); }

  function row(t, s) {
    var open = state.open === s.id, st = s.status, id = esc(s.id);
    var quick = st === '' ? '<button class="sf-quick naik press" data-mark="Naik" data-id="' + id + '">' + I.check + 'Naik</button>'
      : st === 'Naik' ? '<button class="sf-quick sampai press" data-mark="Sampai" data-id="' + id + '">' + I.flag + 'Sampai</button>'
      : st === 'Sampai' ? '<span class="sf-badge ok">' + I.check + 'Sampai' + (s.sampaiAt ? ' ' + esc(s.sampaiAt) : '') + '</span>'
      : '<span class="sf-badge no">' + I.x + 'Tak datang</span>';
    var html = '<div class="sf-row' + (open ? ' is-open' : '') + (st === 'Tak datang' ? ' is-absent' : '') + '" data-open="' + id + '">' +
      '<div class="sf-av" data-face="' + esc(s.id) + '" style="background-color:' + avColor(s.id) + '">' + esc(initials(s.name)) + '<em>' + s._n + '</em></div>' +
      '<div class="sf-rmain"><div class="sf-name">' + esc(s.name) + (s.notes ? ' <span class="sf-warn" title="Ada nota">' + I.warn + '</span>' : '') + (s.baru ? ' <span class="sf-pill new">Baru</span>' : '') + '</div>' +
      '<div class="sf-small">' + (st === 'Naik' ? '<b class="sf-in">Dalam van · </b>' : '') + esc(place(t, s)) + '</div>' + (s.notis && st !== 'Sampai' ? '<div class="sf-notis">' + I.note + 'Parent: tak naik</div>' : '') + '</div>' + quick + '</div>';
    if (open) {
      var fromRow = '<div>' + (t.leg === 'Pergi' ? I.pin : I.flag) + '<span><b>' + (t.leg === 'Pergi' ? 'Ambil: ' : 'Dari: ') + '</b>' + esc(s.from) + (t.leg === 'Pergi' && s.address ? '<br><span class="sf-small">' + esc(s.address) + '</span>' : '') + '</span></div>';
      var toRow = '<div>' + (t.leg === 'Pergi' ? I.flag : I.pin) + '<span><b>' + (t.leg === 'Pergi' ? 'Ke: ' : 'Hantar: ') + '</b>' + esc(s.to) + (t.leg === 'Balik' && s.address ? '<br><span class="sf-small">' + esc(s.address) + '</span>' : '') + '</span></div>';
      html += '<div class="sf-detail"><div class="sf-facebig" data-face="' + esc(s.id) + '" data-big hidden></div><div class="sf-small">' + esc([s.kelas, s.school].filter(Boolean).join(' · ')) + '</div><div class="sf-route">' + fromRow + toRow + '</div>' +
        (s.notis ? '<div class="sf-note">' + I.note + '<span><b>Parent maklum: tak naik</b><br>' + esc(notisText(s.notis)) + '</span></div>' : '') +
        (s.notes ? '<div class="sf-note">' + I.warn + '<span>' + esc(s.notes) + '</span></div>' : '') + actions(s) + navLinks(t, s) + contact(s) + '</div>';
    }
    return html;
  }

  // Inside the opened row: the less common buttons (the next step is already on the row itself).
  function actions(s) {
    var id = esc(s.id);
    if (s.status === '') return '<div class="sf-acts"><button class="sf-act tak press" data-mark="Tak datang" data-id="' + id + '">' + I.x + 'Tak datang</button></div>';
    return '<div class="sf-acts"><button class="sf-act batal press" data-mark="" data-id="' + id + '">Batal tanda (' + esc(s.status) + ')</button></div>';
  }

  // Waze / Google Maps to the pickup (Pergi) or drop-off (Balik): the home address, or the transit/school name.
  function navPick(html) {
    if (SET.nav === 'both') return html;
    var keep = SET.nav === 'waze' ? /waze\.com/ : /google\.com\/maps/;
    return html.replace(/<a class="nav press"[^>]*>.*?<\/a>/g, function (a) { return keep.test(a) ? a : ''; });
  }
  function navLinks(t, s) { return navPick(navLinksAll(t, s)); }
  function navLinksAll(t, s) {
    // Pin from tab LOKASI (navLL "lat,lng") when the stop is a transit with a pin; otherwise a search text (owner 12 Dec 2026)
    var p = t.leg === 'Pergi' ? s.from : s.to;
    if (s.navLL) {
      var ll = encodeURIComponent(s.navLL);
      return '<div class="sf-contact"><a class="nav press" href="https://waze.com/ul?ll=' + ll + '&navigate=yes" target="_blank" rel="noopener">' + I.pin + 'Waze</a>' +
        '<a class="nav press" href="https://www.google.com/maps/dir/?api=1&destination=' + ll + '" target="_blank" rel="noopener">' + I.pin + 'Google Maps</a></div>';
    }
    var q = s.navQ || (p === 'Rumah' ? s.address : p + ', Bandar Baru Bangi, Selangor');
    if (!q) return '';
    var e = encodeURIComponent(q);
    return '<div class="sf-contact"><a class="nav press" href="https://waze.com/ul?q=' + e + '&navigate=yes" target="_blank" rel="noopener">' + I.pin + 'Waze</a>' +
      '<a class="nav press" href="https://www.google.com/maps/dir/?api=1&destination=' + e + '" target="_blank" rel="noopener">' + I.pin + 'Google Maps</a></div>';
  }

  // One line per parent: Bapa / Ibu, call, WhatsApp (owner 20 Dec 2026; before, the full name in one crowded row).
  function contact(s) {
    if (!s.phones || !s.phones.length) return '';
    return '<div class="sf-people">' + s.phones.map(function (p, i) {
      var who = (s.phoneLabels || [])[i] || (i ? 'Penjaga 2' : 'Penjaga');
      return '<div class="sf-person"><b>' + esc(who) + '</b><a class="tel press" href="tel:+' + esc(p) + '" aria-label="Telefon ' + esc(who) + '">' + I.phone + 'Telefon</a>' +
        '<a class="wa press" href="https://wa.me/' + esc(p) + '" target="_blank" rel="noopener" aria-label="WhatsApp ' + esc(who) + '">' + I.wa + 'WhatsApp</a></div>';
    }).join('') + '</div>';
  }

  function renderSort(movedIndex) {
    navBar('Susun laluan', '<button class="sf-navbtn" data-cancel>Batal</button>', '<button class="sf-navbtn save" data-save>Simpan</button>');
    tabs(false);
    var list = state.sorting, html = '<div class="sf-sub" style="margin-top:4px">Yang paling atas diambil dulu. Tekan anak panah untuk alih.</div>';
    list.forEach(function (s, i) {
      html += '<div class="sf-sort card' + (i === movedIndex ? ' moved' : '') + '"><span class="n">' + (i + 1) + '</span><span class="sf-name">' + esc(s.name) + '</span>' +
        '<button class="press" aria-label="Alih ke atas" data-up="' + i + '"' + (i === 0 ? ' disabled' : '') + '>' + I.up + '</button><button class="press" aria-label="Alih ke bawah" data-down="' + i + '"' + (i === list.length - 1 ? ' disabled' : '') + '>' + I.down + '</button></div>';
    });
    app.innerHTML = html;
    function move(i, j) { buzz(); var x = list[i]; list[i] = list[j]; list[j] = x; var y = app.scrollTop; renderSort(j); (app.scrollTop = y); }
    app.querySelectorAll('[data-up]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-up'); move(i, i - 1); }; });
    app.querySelectorAll('[data-down]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-down'); move(i, i + 1); }; });
    top.querySelector('[data-cancel]').onclick = function () { state.sorting = null; render(); };
    top.querySelector('[data-save]').onclick = function () {
      var t = findTrip(state.trip), ids = list.map(function (s) { return s.id; }), pos = {};
      ids.forEach(function (id, i) { pos[id] = i; });
      t.students.sort(function (a, b) { return pos[a.id] - pos[b.id]; }); t.students.forEach(function (s) { s.baru = false; }); t.ordered = true;
      enqueue({ action: 'order', data: { trip: t.key, ids: ids } }); saveJson(KEY_DATA, state.data);
      state.sorting = null; buzz(); toast('Susunan disimpan'); render();
    };
  }

  function renderNote(t) {
    navBar('Nota perjalanan', '<button class="sf-navbtn" data-cancel>Batal</button>', '<button class="sf-navbtn save" data-save>Simpan</button>');
    tabs(false);
    app.innerHTML = '<div class="view-in"><div class="sf-sub" style="margin-top:4px">' + esc(tripTitle(t)) + '. Disimpan untuk admin sahaja, tiada mesej dihantar.</div>' +
      '<textarea class="sf-input card" maxlength="300" data-text placeholder="Contoh: hujan lebat, lambat 10 minit">' + esc(t.note) + '</textarea></div>';
    top.querySelector('[data-cancel]').onclick = function () { state.page = ''; render(); };
    top.querySelector('[data-save]').onclick = function () {
      t.note = app.querySelector('[data-text]').value.replace(/\s+/g, ' ').trim().slice(0, 300);
      enqueue({ action: 'note', data: { date: state.data.date, trip: t.key, text: t.note } }); saveJson(KEY_DATA, state.data);
      state.page = ''; buzz(); toast('Nota disimpan'); render();
    };
  }

  // Log out (owner 16 Dec 2026): marks not yet sent stay on the phone (KEY_QUEUE is kept), and this phone stops getting
  // admin notifications: the server is told while the log-in still works, and the phone's subscription is cancelled
  // (a cancelled one is also removed from NOTIFIKASI the next time a notification is sent).
  function pushOff(tok) {
    if (!canPush() || DEMO) return;
    navigator.serviceWorker.getRegistration(U ? U.sw[1] : '/driver/').then(function (reg) { return reg && reg.pushManager.getSubscription(); }).then(function (sub) {
      if (!sub) return;
      var tell = tok ? api('pushsub', { off: true, sub: sub.toJSON() }, tok) : Promise.resolve();
      return tell.then(function () { return sub.unsubscribe(); });
    }).catch(function () {});
  }
  function logout(expired) {
    pushOff(expired ? '' : state.token);
    clearTimeout(pushTimer); pushTimer = null; clearTimeout(flush.t);
    PUSH = { naik: false, sampai: false, absent: false, finish: false, notis: false }; pushSent = JSON.stringify(PUSH);
    [KEY_TOKEN, KEY_DRIVER, KEY_DATA, KEY_VANS, KEY_LOCK, KEY_PUSH].forEach(function (k) { localStorage.removeItem(k); });
    state = { token: '', driver: null, data: null, vans: null, students: null, q: '', openStu: '', openVans: {}, openTrips: {}, tab: 'today', trip: '', page: '', sorting: null, open: '', showDone: false, showAnyway: false };
    if (U) U.signedOut();
    renderLogin(expired ? ERR.AUTH : '');
  }

  // ---------- demo mode (localhost?demo only): fake data, nothing is sent anywhere ----------
  function demoApi(action, data) {
    var db = demoApi.db = demoApi.db || { trips: [
      { key: 'Pergi 6:30 am', leg: 'Pergi', time: '6:30 am', ordered: false, note: '', students: [
        { id: 'D1', name: 'Aiman Hakim', kelas: 'Darjah 3', school: 'SK Jalan 3', from: 'Rumah', to: 'SK Jalan 3', address: 'No 1, Jalan 3/51, Seksyen 3', area: 'Seksyen 3, Jln 3/51', parent: 'Puan Contoh', phones: ['60100000001'], notes: 'Tunggu depan pagar', status: '', baru: false, notis: { reason: 'Sakit', note: 'demam sejak semalam', at: '5:52 am' } },
        { id: 'D2', name: 'Siti Nur Aisyah', kelas: 'Tingkatan 2', school: 'SMK Jalan 3', from: 'Transit Flat PKNS (Seksyen 3)', to: 'SMK Jalan 3', address: '', parent: 'Encik Contoh', phones: ['60100000002', '60100000003'], phoneLabels: ['Bapa', 'Ibu'], notes: 'Alahan kacang', status: '', baru: false },
        { id: 'D3', name: 'Danish Iskandar', kelas: 'Darjah 1', school: 'SK Jalan 3', from: 'Rumah', to: 'SK Jalan 3', address: 'No 9, Jalan 3/6K, Seksyen 3', area: 'Seksyen 3, Jln 3/6K', parent: 'Puan Demo', phones: ['60100000004'], notes: '', status: '', baru: true }
      ].concat(['Hana Sofea', 'Irfan Haikal', 'Nur Iman', 'Adam Rayyan', 'Aisyah Humaira', 'Luqman Hakim', 'Zara Alya', 'Harith Danish', 'Qistina Sofia', 'Rayyan Iskandar'].map(function (n, k) {
        return { id: 'E' + k, name: n, kelas: 'Darjah ' + (k % 6 + 1), school: 'SK Jalan 3', from: 'Rumah', to: 'SK Jalan 3', address: 'No ' + (k + 10) + ', Jalan 3/' + (40 + k) + ', Seksyen 3', area: 'Seksyen 3, Jln 3/' + (40 + k), parent: 'Penjaga ' + (k + 1), phones: ['6010000010' + k], notes: k === 3 ? 'Asma, bawa inhaler' : '', status: '', baru: false }; })) },
      { key: 'Balik 1:00 pm', leg: 'Balik', time: '1:00 pm', ordered: false, note: '', students: [
        { id: 'D1', name: 'Aiman Hakim', kelas: 'Darjah 3', school: 'SK Jalan 3', from: 'SK Jalan 3', to: 'Rumah', address: 'No 1, Jalan 3/51, Seksyen 3', area: 'Seksyen 3, Jln 3/51', parent: 'Puan Contoh', phones: ['60100000001'], notes: '', status: '', baru: false }] }] };
    var me = state.driver || { name: 'Demo Pemandu', van: 'WA 2438 U', admin: false, driver: true };
    var res;
    if (action === 'login') res = data.pin === '1234' ? { ok: true, token: 'demo', driver: { name: 'Demo Pemandu', van: 'WA 2438 U' } }
      : data.pin === '9999' ? { ok: true, token: 'demo-admin', driver: { name: 'Demo Admin', van: 'ADMIN', admin: true, driver: false } }
      : data.pin === '5555' ? { ok: true, token: 'demo-both', driver: { name: 'Demo Ummi', van: 'WA 2438 U', admin: true, driver: true } } : { ok: false, error: 'BAD_LOGIN' };
    else if (action === 'overview') res = me.admin ? { ok: true, date: today(), driver: me, holiday: /[?&]cuti\b/.test(location.search) ? { off: true, reason: 'Cuti akhir tahun' } : { off: false, reason: '' }, vans: [
      { van: 'WA 2438 U', drivers: ['Ummi'], trips: db.trips.map(function (t) { var n = { naik: [], sampai: 0, tak: [] }; t.students.forEach(function (s) { if (s.status === 'Naik') n.naik.push(s.name); if (s.status === 'Sampai') n.sampai++; if (s.status === 'Tak datang') n.tak.push(s.name); });
        return { key: t.key, leg: t.leg, time: t.time, total: t.students.length, naik: n.naik.length, sampai: n.sampai, tak: n.tak.length, absent: n.tak, inVan: n.naik, maklum: t.students.filter(function (s) { return s.notis && !s.status; }).map(function (s) { return s.name; }), finishedAt: t.finishedAt || '', note: t.note }; }) },
      { van: 'BGL 6186', drivers: ['Roslan'], trips: [{ key: 'Pergi 6:30 am', leg: 'Pergi', time: '6:30 am', total: 9, naik: 2, sampai: 5, tak: 1, absent: ['Contoh Tak Datang'], inVan: ['Contoh A', 'Contoh B'], finishedAt: '', note: 'Jalan sesak di Seksyen 3' }] },
      { van: 'WKB 2924', drivers: [], trips: [{ key: 'Balik 1:00 pm', leg: 'Balik', time: '1:00 pm', total: 7, naik: 0, sampai: 0, tak: 0, absent: [], inVan: [], finishedAt: '', note: '' }] }] } : { ok: false, error: 'NOT_ADMIN' };
    else if (action === 'students') res = me.admin ? { ok: true, date: today(), students: db.trips[0].students.map(function (s) { var b = db.trips[1].students.filter(function (x) { return x.id === s.id; })[0];
      return { id: s.id, name: s.name, kelas: s.kelas, school: s.school, parent: s.parent, phones: s.phones, phoneLabels: s.phoneLabels, area: s.area, legs: [{ leg: 'Pergi', key: db.trips[0].key, van: 'WA 2438 U', time: '6:30 am', from: s.from, to: s.to, status: s.status, notis: s.notis || null, naikAt: s.status ? '6:41' : '', sampaiAt: s.status === 'Sampai' ? '7:02' : '' }].concat(b ? [{ leg: 'Balik', key: db.trips[1].key, van: 'WA 2438 U', time: '1:00 pm', from: b.from, to: b.to, status: b.status, naikAt: '', sampaiAt: '' }] : []) }; }).sort(function (a, b) { return a.name.localeCompare(b.name); }) } : { ok: false, error: 'NOT_ADMIN' };
    else if (action === 'today') res = { ok: true, date: today(), driver: me, holiday: /[?&]cuti\b/.test(location.search) ? { off: true, reason: 'Hujung minggu' } : { off: false, reason: '' }, trips: JSON.parse(JSON.stringify(db.trips)) };
    else if (action === 'pushsub') res = { ok: true };
    else if (action === 'photos') res = { ok: true, photos: (data.ids || []).indexOf('D1') >= 0 ? { D1: '/assets/logo-128.png' } : {} };
    else if (action === 'pin') res = data.oldPin === '1234' || data.oldPin === '9999' || data.oldPin === '5555' ? (/^(\d)\1{3}$/.test(data.newPin) || data.newPin === '1234' ? { ok: false, error: 'WEAK_PIN' } : { ok: true }) : { ok: false, error: 'WRONG_PIN' };
    else if (action === 'mark') { db.trips.forEach(function (t) { if (t.key === data.trip) t.students.forEach(function (s) { if (s.id === data.studentId) s.status = data.status; }); }); res = { ok: true }; }
    else if (action === 'order') { var t = db.trips.filter(function (x) { return x.key === data.trip; })[0], pos = {}; data.ids.forEach(function (id, i) { pos[id] = i; }); t.students.sort(function (a, b) { return pos[a.id] - pos[b.id]; }); t.ordered = true; res = { ok: true }; }
    else if (action === 'finish') { db.trips.forEach(function (t) { if (t.key === data.trip) t.finishedAt = data.undo ? '' : '07:15'; }); res = { ok: true }; }
    else if (action === 'note') { db.trips.forEach(function (t) { if (t.key === data.trip) t.note = data.text; }); res = { ok: true, text: data.text }; }
    return new Promise(function (r) { setTimeout(function () { r(res); }, 150); });
  }

  // ---------- start ----------
  if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register(U ? U.sw[0] : '/driver/sw.js', { scope: U ? U.sw[1] : '/driver/' }).catch(function () {});
  applySet();
  if (state.token && isAdmin()) state.tab = 'home';
  // Same browser, old Salut Driver still registered for notifications: move them here, so nothing arrives twice.
  if (U && !DEMO && state.token && canPush() && pushAny(PUSH)) navigator.serviceWorker.getRegistration('/driver/').then(function (reg) {
    return reg && reg.pushManager.getSubscription().then(function (sub) {
      if (!sub) return;
      return api('pushsub', { off: true, sub: sub.toJSON() }).then(function () { return sub.unsubscribe(); }).then(pushReady).then(function () { pushSent = ''; pushSync(); });
    });
  }).catch(function () {});
  var leaving = U && U.takeOut();
  if (state.token && leaving) logout(leaving === 'expired');
  else if (state.token) { render(); load(); flush(); if (!(U && U.switched)) showLock(); } else renderLogin();
})();

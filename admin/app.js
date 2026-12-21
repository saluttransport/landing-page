// Salut Admin (PWA, salut.my/admin): the owner's billing app, Tahap 1 = pantau (owner 20-21 Dec 2026).
// Talks only to /api/admin (Netlify function -> Apps Script "Salut Staff API", file Admin.gs). Log-in is the same phone
// and PIN as Salut Driver; the server lets in only the phones in BILL_ADMIN_PHONES (the owner). Read only, except a
// family note and "Dah dilihat" on a chat message. Same look as Salut Driver (owner: keseragaman).
(function () {
  'use strict';
  // U = set when this file runs inside the one app Salut Transport (/app/shell.js, owner 21 Dec 2026); null on /admin/.
  var U = window.SALUT_APP || null, NAME = U ? U.name : 'Salut Admin';
  var VERSION = '1.2.0';
  var KEY = { token: 'salutAdmin.token', me: 'salutAdmin.me', sum: 'salutAdmin.sum', lock: U ? U.lockKey : 'salutAdmin.lockId', set: 'salutAdmin.set', paid: 'salutAdmin.paidSeen' };
  var DEMO = U ? U.demo : (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || /^deploy-preview-\d+--saluttransport\.netlify\.app$/.test(location.hostname)) && /[?&]demo\b/.test(location.search);
  var app = document.getElementById('app'), top = document.querySelector('[data-top]'), bar = document.querySelector('[data-tabbar]'), toastEl = document.querySelector('[data-toast]');
  var SET = Object.assign({ text: 'normal', theme: 'auto', haptic: true, relock: 1, sound: true }, readJson(KEY.set) || {});
  var state = { token: localStorage.getItem(KEY.token) || '', me: readJson(KEY.me), tab: 'home', month: '', sum: readJson(KEY.sum), fam: null, famData: null,
    feed: null, msgs: null, q: '', f: 'all', page: '', busy: false };

  // ---------- helpers ----------
  function readJson(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function saveJson(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rm(n) { return 'RM' + Number(n || 0).toLocaleString('en-MY', { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 }); }
  var BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
  function monthName(m) { var p = String(m || '').split('-'); return p.length === 2 ? BULAN[+p[1] - 1] + ' ' + p[0] : '-'; }
  function shortMonth(m) { var p = String(m || '').split('-'); return p.length === 2 ? BULAN[+p[1] - 1].slice(0, 3) : ''; }
  function when(iso) {
    if (!iso) return '';
    var d = new Date(iso.length === 16 ? iso + ':00' : iso), now = new Date(), y = new Date(now.getTime() - 864e5); if (isNaN(d)) return iso;
    var h = d.getHours(), t = (h % 12 || 12) + ':' + ('0' + d.getMinutes()).slice(-2) + (h < 12 ? ' pagi' : h < 13 ? ' tengah hari' : h < 19 ? ' petang' : ' malam');
    var same = function (a) { return a.toDateString() === d.toDateString(); };
    return same(now) ? t : same(y) ? 'Semalam, ' + t : d.getDate() + ' ' + BULAN[d.getMonth()].slice(0, 3) + ', ' + t;
  }
  function niceDay(d) { var p = String(d || '').split('-'); return p.length === 3 ? +p[2] + ' ' + BULAN[+p[1] - 1].slice(0, 3) + ' ' + p[0] : d; }
  function niceTime(t) { var m = /^(\d+):(\d+) (am|pm)$/.exec(t || ''); if (!m) return t || '-'; var h = +m[1] % 12 + (m[3] === 'pm' ? 12 : 0); return m[1] + ':' + m[2] + (h < 12 ? ' pagi' : h < 13 ? ' tengah hari' : h < 19 ? ' petang' : ' malam'); }
  function dayHead(iso) { var d = new Date(iso.slice(0, 10) + 'T00:00:00'), now = new Date(); if (d.toDateString() === now.toDateString()) return 'Hari ini';
    if (d.toDateString() === new Date(now.getTime() - 864e5).toDateString()) return 'Semalam'; return d.getDate() + ' ' + BULAN[d.getMonth()]; }
  function toast(msg) { toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.hidden = true; }, 2400); }
  function ic(p) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>'; }
  var I = {
    home: ic('<path d="M4 11l8-6 8 6"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>'), bill: ic('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
    act: ic('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'), user: ic('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    search: ic('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'), back: ic('<path d="M15 5l-7 7 7 7"/>'), chev: ic('<path d="M9 5l7 7-7 7"/>'),
    check: ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), warn: ic('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>'),
    phone: ic('<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'), chat: ic('<path d="M4 20l1.4-4A8 8 0 1 1 8 18.6z"/><path d="M9 10h6M9 13h4"/>'),
    link: ic('<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5"/><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5"/>'),
    note: ic('<path d="M5 4h10l4 4v12H5z"/><path d="M14 4v5h5M8 13h8M8 16h5"/>'), msg: ic('<path d="M4 5h16v11H8l-4 4z"/>'), lock: ic('<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    gear: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    info: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
    refresh: ic('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>')
  };
  // Logo + wordmark exactly as salut.my, Salut Driver (owner 20 Dec 2026: keseragaman).
  var BRAND = '<span class="sf-brandmark" aria-label="' + NAME + '"><span class="sf-brand-icon"><img src="/assets/logo-128.png" alt="" width="38" height="38"></span><span class="sf-wordmark" aria-hidden="true"><b>' +
    'SALUT'.split('').map(function (c) { return '<span>' + c + '</span>'; }).join('') + '</b><small>' + (U ? U.word : 'ADMIN'.split('').map(function (c) { return '<span>' + c + '</span>'; }).join('')) + '</small></span></span>';
  var ERR = { BAD_LOGIN: 'Nombor telefon atau PIN salah.', LOCKED: 'Terlalu banyak cubaan. Cuba lagi selepas 15 minit.', NOT_BILL_ADMIN: 'Akaun ini tidak dibenarkan membuka Salut Admin.',
    NETWORK: 'Tiada sambungan internet.', UPSTREAM: 'Server sibuk. Cuba lagi sekejap.', BUSY: 'Server sibuk. Cuba lagi sekejap.', NO_FAMILY: 'Keluarga tidak dijumpai.',
    WRONG_PIN: 'PIN sekarang salah.', SAME_PIN: 'PIN baru sama dengan PIN sekarang.', WEAK_PIN: 'PIN terlalu mudah (contoh 1111 atau 1234). Pilih PIN lain.', BAD_PIN: 'PIN mesti 4 nombor.' };

  // ---------- the same helpers as Salut Driver (owner 21 Dec 2026: both apps must look and behave the same) ----------
  function greet() { var h = new Date().getHours(); return h < 12 ? 'Selamat pagi' : h < 14 ? 'Selamat tengah hari' : h < 19 ? 'Selamat petang' : 'Selamat malam'; }
  function firstName(n) { return String(n || '').split(' ')[0]; }
  function initials(name) { var w = String(name || '?').replace(/\b(bin|binti|bt|b|a\/l|a\/p)\b\.?/gi, ' ').trim().split(/\s+/); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); }
  function skeleton() { var s = ''; for (var i = 0; i < 3; i++) s += '<div class="sk card"><i style="width:40%"></i><i style="width:70%"></i><i style="width:55%"></i></div>'; return s; }
  function todayText() { var n = new Date(); return ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'][n.getDay()] + ', ' + n.getDate() + ' ' + BULAN[n.getMonth()]; }
  function saveSet() { saveJson(KEY.set, SET); applySet(); }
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
  function canBuzz() { return !!navigator.vibrate; }
  function buzz() { if (SET.haptic && navigator.vibrate) navigator.vibrate(12); }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.press, .sf-tab, .sf-navbtn')) buzz(); });
  // Tap anywhere outside a text box to close the keyboard (owner 13 Dec 2026)
  document.addEventListener('pointerdown', function (e) {
    var a = document.activeElement;
    if (!a || !/^(INPUT|TEXTAREA)$/.test(a.tagName)) return;
    if (e.target.closest && e.target.closest('input, textarea, select, label, [data-clear]')) return;
    a.blur();
  }, true);

  // ---------- server ----------
  function api(action, data, tok) {
    if (DEMO) return demoApi(action, data || {});
    return fetch('/api/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: action, data: data || {}, token: tok !== undefined ? tok : state.token }) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'UPSTREAM' }; }); }, function () { return { ok: false, error: 'NETWORK' }; })
      .then(function (res) { if (res && res.token && state.token && action !== 'login') { state.token = res.token; localStorage.setItem(KEY.token, res.token); } return res || { ok: false, error: 'UPSTREAM' }; });
  }
  function failed(res) {
    if (U && res.error === 'NOT_BILL_ADMIN') { U.noBill(); return true; }
    if (res.error === 'AUTH' || res.error === 'NOT_BILL_ADMIN') { logout(ERR[res.error] || 'Sila log masuk semula.', true); return true; }
    toast(ERR[res.error] || 'Tidak berjaya. Cuba lagi.'); return true;
  }
  function load(quiet) {
    if (state.busy) return Promise.resolve(); state.busy = true;
    var jobs = [api('adm_summary', { month: state.month }).then(function (r) {
      if (!r.ok) return quiet || failed(r);
      chimeIfPaid(r); state.sum = r; state.month = r.month; saveJson(KEY.sum, r);
    }), api('adm_messages').then(function (r) { if (r.ok) state.msgs = r; })];
    if (state.tab === 'feed') jobs.push(loadFeed());
    return Promise.all(jobs).then(function () {
      state.busy = false; var a = document.activeElement;
      if (quiet && (state.page || document.querySelector('[data-sheet]') || (a && a.hasAttribute('data-q')))) return;   // never redraw under the owner's fingers
      render();
    });
  }
  function loadFeed() { return api('adm_feed').then(function (r) { if (r.ok) state.feed = r; }); }
  function openFamily(cid) {
    state.fam = cid; state.famData = null; render('push'); app.scrollTop = 0;
    api('adm_family', { cid: cid }).then(function (r) { if (state.fam !== cid) return; if (!r.ok) { failed(r); state.fam = null; } else state.famData = r; render(); });
  }

  // "Duit masuk" (owner 20 Dec 2026): a short sound of our own when a new payment shows up while the app is open.
  function chimeIfPaid(r) {
    var seen = readJson(KEY.paid) || [], ids = (r.payments || []).map(function (p) { return p.cid + '|' + p.at; });
    var fresh = ids.filter(function (k) { return seen.indexOf(k) < 0; });
    saveJson(KEY.paid, ids.concat(seen).slice(0, 60));
    if (seen.length && fresh.length && SET.sound && document.visibilityState === 'visible') { chime(); toast(fresh.length > 1 ? fresh.length + ' bayaran baru masuk' : 'Bayaran baru masuk'); }
  }
  function chime() {
    try {
      var A = window.AudioContext || window.webkitAudioContext; if (!A) return; var c = chime.c = chime.c || new A(), t = c.currentTime;
      [[1318.5, 0], [1760, 0.09], [2093, 0.18]].forEach(function (n) { var o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.value = n[0];
        g.gain.setValueAtTime(0.0001, t + n[1]); g.gain.exponentialRampToValueAtTime(0.22, t + n[1] + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + n[1] + 0.45);
        o.connect(g); g.connect(c.destination); o.start(t + n[1]); o.stop(t + n[1] + 0.5); });
    } catch (e) { /* no sound: fine */ }
  }

  // ---------- Face ID lock (a passkey on this phone; the server is not involved) ----------
  var hiddenAt = 0;
  function canLock() { return !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext); }
  function b64(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function rnd(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
  function lockOn() { return !!localStorage.getItem(KEY.lock); }
  function enableLock() {
    return navigator.credentials.create({ publicKey: { rp: { name: NAME, id: location.hostname }, challenge: rnd(32), user: { id: rnd(16), name: NAME, displayName: NAME },
      pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000 } })
      .then(function (c) { localStorage.setItem(KEY.lock, b64(c.rawId)); });
  }
  function showLock() {
    if (!state.token || !lockOn() || document.querySelector('[data-lock]')) return;
    var el = document.createElement('div'); el.className = 'sf-lock'; el.setAttribute('data-lock', '');
    el.innerHTML = '<div class="in"><div class="sf-lock-ic">' + I.lock + '</div><h2>' + NAME + ' dikunci</h2><p>Buka dengan Face ID atau cap jari.</p>' +
      '<button class="sf-btn press" data-unlock>Buka</button><button class="sf-textbtn" data-lockout>Log keluar</button><div class="sf-error" data-lockerr hidden></div></div>';
    document.body.appendChild(el);
    var go = function () {
      navigator.credentials.get({ publicKey: { challenge: rnd(32), rpId: location.hostname, userVerification: 'required', timeout: 60000,
        allowCredentials: [{ type: 'public-key', id: unb64(localStorage.getItem(KEY.lock)) }] } })
        .then(function () { el.remove(); }, function () { var e = el.querySelector('[data-lockerr]'); e.textContent = 'Tidak berjaya. Tekan Buka untuk cuba lagi.'; e.hidden = false; });
    };
    el.querySelector('[data-unlock]').onclick = go;
    el.querySelector('[data-lockout]').onclick = function () { localStorage.removeItem(KEY.lock); el.remove(); logout(); };
    setTimeout(go, 300);
  }
  // Locks again after the chosen time away from the app (owner 20 Dec 2026: 1 minit by default; 0 = at once).
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (hiddenAt && Date.now() - hiddenAt >= [0, 60, 300][SET.relock] * 1000) showLock();
    if (state.token && !document.querySelector('[data-lock]')) load(true);
  });
  setInterval(function () { if (state.token && document.visibilityState === 'visible' && !document.querySelector('[data-sheet]')) load(true); }, 60000);

  // ---------- frame ----------
  function header() {
    var sub = state.fam ? 'Kembali' : state.page === 'settings' ? 'Profil' : '';
    top.innerHTML = sub
      ? '<div class="sf-nav"><div class="l"><button class="sf-navbtn" data-back>' + I.back + sub + '</button></div><h1>' + (state.fam ? 'Keluarga' : 'Tetapan') + '</h1><div class="r"></div></div>'
      : '<div class="sf-bar">' + BRAND + (U ? U.chip('bil') : '<span class="sf-vanchip">' + I.user + 'Admin</span>') + '</div>';
    var b = top.querySelector('[data-back]'); if (b) b.onclick = function () { state.fam = null; state.famData = null; state.page = ''; render('in'); };
    setTimeout(syncBack, 0);
  }
  // Back, as in Salut Driver: Keluarga and Tetapan keep one history entry, so a swipe or Android's back returns to the
  // page before instead of closing the app.
  var backSkip = 0;
  function syncBack() {
    var want = state.token && (state.fam || state.page) ? 1 : 0, have = (history.state && history.state.d) || 0;
    if (have < want) history.pushState({ sub: 1, d: 1 }, '');
    if (have > want) { backSkip++; history.go(want - have); }
  }
  window.addEventListener('popstate', function () {
    if (backSkip) { backSkip--; return; }
    if (document.querySelector('[data-sheet]')) { closeSheet(); syncBack(); return; }
    var b = top.querySelector('[data-back]'); if (b) b.click();
  });
  function tabs(show) {
    bar.hidden = !show; app.classList.toggle('no-tabs', !show); if (!show) return;
    var n = state.msgs && state.msgs.items ? state.msgs.items.length : 0;
    var T = [['home', I.home, 'Utama', n], ['bills', I.bill, 'Bil'], ['feed', I.act, 'Aktiviti'], ['me', I.user, 'Profil']];
    var idx = T.map(function (x) { return x[0]; }).indexOf(state.tab);
    bar.innerHTML = '<div class="in" style="--n:' + T.length + '"><span class="sf-glass" aria-hidden="true"></span>' + T.map(function (x) {
      return '<button class="sf-tab' + (state.tab === x[0] ? ' on' : '') + '" data-tab="' + x[0] + '">' + x[1] + x[2] + (x[3] ? '<span class="dot">' + x[3] + '</span>' : '') + '</button>'; }).join('') + '</div>';
    // The glass pill slides from the last tab to the new one, as in Salut Driver
    var g = bar.querySelector('.sf-glass'), from = tabs.last == null ? idx : tabs.last;
    g.style.transform = 'translateX(' + from * 100 + '%)';
    if (from !== idx) requestAnimationFrame(function () { requestAnimationFrame(function () { g.classList.add('move'); g.style.transform = 'translateX(' + idx * 100 + '%)'; }); });
    tabs.last = idx;
    bar.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { state.tab = b.dataset.tab; state.page = ''; render('in'); app.scrollTop = 0; if (state.tab === 'feed') loadFeed().then(function () { render(); }); }; });
  }
  // Movement only when the page changes (anim), not at every minute's refresh.
  function render(anim) {
    if (!state.token) return renderLogin();
    var cls = anim === 'push' ? 'view-push' : anim === 'in' ? 'view-in' : '';
    document.body.classList.remove('is-login'); header(); tabs(!state.fam);
    var h = state.fam ? family() : state.tab === 'me' ? (state.page === 'settings' ? settings() : me()) : !state.sum ? skeleton() : { home: home, bills: bills, feed: feed }[state.tab]();
    app.innerHTML = '<div class="' + cls + '">' + h + '</div>';
    bind();
  }

  // ---------- log-in ----------
  function renderLogin(msg) {
    document.body.classList.add('is-login'); top.innerHTML = ''; tabs(false);
    // Same card, fields and texts as the Salut Driver log-in (owner 21 Dec 2026: the two must look the same).
    app.innerHTML = '<div class="sf-login card view-in"><div class="sf-loginmark">' + BRAND.replace('sf-wordmark"', 'sf-wordmark big"').replace('width="38" height="38"', 'width="60" height="60"') + '</div><h1>Log masuk admin</h1>' +
      '<div class="sf-muted">Guna nombor telefon dan PIN Salut Driver.</div><form data-login>' +
      '<div class="sf-field"><label for="ph">No. telefon</label><input class="sf-input" id="ph" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="012-345 6789" required></div>' +
      '<div class="sf-field"><label for="pin">PIN</label><input class="sf-input sf-pin" id="pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="current-password" placeholder="••••" required></div>' +
      '<button class="sf-btn press" type="submit">Log masuk</button><div class="sf-error" data-err' + (msg ? '' : ' hidden') + '>' + esc(msg || '') + '</div></form></div>';
    app.querySelector('[data-login]').onsubmit = function (e) {
      e.preventDefault();
      var b = this.querySelector('button'), err = app.querySelector('[data-err]'); b.disabled = true; b.textContent = 'Sedang semak…';
      api('login', { phone: document.getElementById('ph').value, pin: document.getElementById('pin').value }, '').then(function (r) {
        if (!r.ok) { b.disabled = false; b.textContent = 'Log masuk'; err.textContent = ERR[r.error] || 'Tidak berjaya.'; err.hidden = false; return; }
        state.token = r.token; state.me = r.driver; localStorage.setItem(KEY.token, r.token); saveJson(KEY.me, r.driver);
        return api('adm_summary', {}).then(function (s) {
          if (!s.ok) { b.disabled = false; logout(ERR[s.error] || 'Tidak berjaya.'); return; }
          state.sum = s; state.month = s.month; saveJson(KEY.sum, s); chimeIfPaid(s); load(true); render('in');
        });
      });
    };
  }
  function logout(msg, expired) {
    if (U) return U.out(expired);
    [KEY.token, KEY.me, KEY.sum, KEY.lock, KEY.paid].forEach(function (k) { localStorage.removeItem(k); });
    state = { token: '', me: null, tab: 'home', month: '', sum: null, fam: null, famData: null, feed: null, msgs: null, q: '', f: 'all', page: '', busy: false };
    tabs.last = null; closeSheet(); renderLogin(msg);
  }

  // ---------- screens ----------
  var P = { paid: ['ok', 'Dah bayar'], due: ['new', 'Belum bayar'], late: ['no', 'Lewat'], old: ['no', 'Tertunggak'], hold: ['', 'Hold'] };
  function kind(f) { return f.status === 'paid' ? 'paid' : f.status === 'hold' ? 'hold' : f.oldMonths && f.oldMonths.length ? 'old' : f.late ? 'late' : 'due'; }
  function pill(k) { return '<span class="sf-pill ' + P[k][0] + '">' + P[k][1] + '</span>'; }
  function monthPick() { var s = state.sum; return '<select class="ad-month" data-month aria-label="Bulan">' + (s.months.length ? s.months : ['']).slice().reverse().map(function (m) {
    return '<option value="' + esc(m) + '"' + (m === s.month ? ' selected' : '') + '>' + esc(m ? monthName(m) : 'Tiada bil') + '</option>'; }).join('') + '</select>'; }
  // Heading as in Salut Driver: date, large title, grey line; the month picker sits on the grey line.
  function head(t, sub) { return '<div class="sf-muted" style="margin:4px 2px 0">' + esc(todayText()) + '</div><h1 class="sf-large">' + esc(t) + '</h1><div class="ad-head"><div class="sf-sub">' + esc(sub) + '</div>' + (state.sum.months.length ? monthPick() : '') + '</div>'; }
  function famRow(f) {
    var k = kind(f), amt = k === 'old' ? f.oldAmount + (f.status === 'due' ? f.amount : 0) : f.amount;
    return '<button class="sf-item tall press" data-fam="' + esc(f.cid) + '"><span class="k"><span class="sf-name">' + esc(f.parent) + '</span><span class="sf-small">' + esc(f.kids.join(', ')) + '</span>' +
      (f.note ? '<span class="ad-notel">' + I.note + esc(f.note) + '</span>' : '') + '</span><span class="ad-right"><span class="ad-rm">' + rm(amt) + '</span>' + pill(k) + '</span></button>';
  }
  function home() {
    var s = state.sum, t = s.totals, pct = t.billed ? Math.round(t.paid / t.billed * 100) : 0, h = head(greet() + ', ' + firstName((state.me || {}).name || 'Admin'), t.families ? t.families + ' keluarga · dikemas kini setiap minit' : 'Dikemas kini setiap minit');
    if (!s.months.length) return h + '<div class="sf-empty card"><b>Belum ada bil</b>Bil Januari dibuat sendiri pada 25 Disember, 7 pagi.</div>' + messages();
    h += '<div class="card ad-hero"><div class="lab">Dah terkumpul</div><div class="amt">' + rm(t.paid) + '</div><div class="of">daripada ' + rm(t.billed) + '</div>' +
      '<div class="sf-progress"><i style="width:' + pct + '%"></i></div><div class="ft"><span>' + pct + '%</span><span>Baki ' + rm(t.billed - t.paid) + '</span></div></div>';
    h += '<div class="ad-tiles"><button class="card ad-tile press" data-filter="paid"><b style="color:var(--ok)">' + t.paidCount + '</b><span>Dah bayar</span></button>' +
      '<button class="card ad-tile press" data-filter="due"><b style="color:#b7791f">' + t.dueCount + '</b><span>Belum bayar</span></button>' +
      '<button class="card ad-tile press" data-filter="old"><b style="color:var(--no)">' + t.arrearsCount + '</b><span>Tertunggak</span><small>' + rm(t.arrears) + '</small></button></div>';
    // The 25th check (owner 20 Dec 2026): did every invoice reach WhatsApp?
    var iv = s.invoices;
    if (iv.bills) h += '<div class="sf-section">Invois ' + esc(monthName(s.month)) + '</div><div class="sf-group card"><div class="sf-item tall"><span class="ad-ic ' + (iv.failed.length ? 'no' : 'ok') + '">' + (iv.failed.length ? I.warn : I.check) + '</span>' +
      '<span class="k"><span class="sf-name">' + iv.sent + ' daripada ' + iv.bills + ' invois dihantar</span><span class="sf-small">' + (iv.failed.length ? iv.failed.length + ' belum sampai WhatsApp' : 'Semua dah sampai WhatsApp') + '</span></span></div>' +
      iv.failed.map(function (f) { return '<button class="sf-item tall press" data-fam="' + esc(f.cid) + '"><span class="k"><span class="sf-name">' + esc(f.parent) + '</span><span class="sf-small">' + esc(f.status === 'ERROR' ? 'WhatsApp gagal' : 'Belum dihantar') + '</span></span><span class="chev">' + I.chev + '</span></button>'; }).join('') + '</div>';
    h += messages();
    if (s.attention.length || s.errors) h += '<div class="sf-section">Perlu perhatian</div><div class="sf-group card">' + s.attention.map(function (a) {
      return '<button class="sf-item tall press" data-fam="' + esc(a.cid) + '"><span class="ad-ic amber">' + I.bill + '</span><span class="k"><span class="sf-name">' + esc(a.parent) + '</span><span class="sf-small">' + a.months + ' bulan belum bayar · ' + rm(a.amount) + '</span></span><span class="chev">' + I.chev + '</span></button>'; }).join('') +
      (s.errors ? '<button class="sf-item tall press" data-goto="feed"><span class="ad-ic no">' + I.warn + '</span><span class="k"><span class="sf-name">' + s.errors + ' ralat sistem</span><span class="sf-small">14 hari lepas, belum ditanda selesai</span></span><span class="chev">' + I.chev + '</span></button>' : '') + '</div>';
    h += '<div class="sf-section">Bayaran terkini</div>' + (s.payments.length ? '<div class="sf-group card">' + s.payments.map(function (p) {
      return '<button class="sf-item tall press" data-fam="' + esc(p.cid) + '"><span class="ad-ic ok">' + I.check + '</span><span class="k"><span class="sf-name">' + esc(p.parent) + '</span><span class="sf-small">' + esc(when(p.at)) + '</span></span><span class="ad-rm">' + rm(p.amount) + '</span></button>'; }).join('') + '</div>'
      : '<div class="sf-empty card">Belum ada bayaran bulan ini.</div>');
    return h;
  }
  // Mesej perlu dilihat (owner 20 Dec 2026): a family's WhatsApp about money or stopping. Save it as a note, or mark seen.
  function messages() {
    var m = state.msgs; if (!m || m.off || !m.items.length) return '';
    return '<div class="sf-section">Mesej perlu dilihat (' + m.items.length + ')</div><div class="sf-group card">' + m.items.slice(0, 8).map(function (x) {
      return '<div class="sf-item tall ad-msg"><span class="ad-ic blue">' + I.msg + '</span><span class="k"><button class="ad-link" data-fam="' + esc(x.cid) + '">' + esc(x.parent) + '</button>' +
        '<span class="ad-quote">' + esc(x.text) + '</span><span class="sf-small">' + esc(when(x.at)) + '</span><span class="ad-btns"><button class="ad-sbtn press" data-mnote="' + esc(x.key) + '">Simpan nota</button>' +
        '<button class="ad-sbtn sec press" data-mseen="' + esc(x.key) + '">Dah dilihat</button></span></span></div>'; }).join('') + '</div>';
  }
  function listHtml() {
    var q = state.q.toLowerCase(), l = state.sum.families.filter(function (f) { return (state.f === 'all' || kind(f) === state.f || (state.f === 'due' && kind(f) === 'late')) && (!q || (f.parent + ' ' + f.kids.join(' ') + ' ' + f.cid).toLowerCase().indexOf(q) >= 0); });
    return l.length ? '<div class="sf-muted" style="margin:0 4px 8px">' + l.length + ' keluarga</div><div class="sf-group card">' + l.map(famRow).join('') + '</div>' : '<div class="sf-empty card"><b>Tiada keluarga dijumpai</b>Cuba nama lain atau tukar tapisan.</div>';
  }
  function bills() {
    var f = state.sum.families, n = function (k) { return f.filter(function (x) { return kind(x) === k || (k === 'due' && kind(x) === 'late'); }).length; };
    return head('Bil', f.length + ' keluarga dengan bil') + '<div class="sf-search">' + I.search + '<input class="sf-input" type="search" data-q placeholder="Nama penjaga, anak atau ID" aria-label="Cari" value="' + esc(state.q) + '" autocomplete="off"><button type="button" class="sf-clear" data-clear aria-label="Padam carian"' + (state.q ? '' : ' hidden') + '><svg viewBox="0 0 24 24"><path d="M8 8l8 8M16 8l-8 8"/></svg></button></div>' +
      '<div class="ad-chips">' + [['all', 'Semua', f.length], ['due', 'Belum bayar', n('due')], ['old', 'Tertunggak', n('old')], ['paid', 'Dah bayar', n('paid')], ['hold', 'Hold', n('hold')]].map(function (c) {
        return '<button class="ad-chip' + (state.f === c[0] ? ' on' : '') + '" data-chip="' + c[0] + '">' + c[1] + ' ' + c[2] + '</button>'; }).join('') + '</div><div data-list>' + listHtml() + '</div>';
  }
  function family() {
    var d = state.famData; if (!d) return skeleton();
    var b = d.bills.filter(function (x) { return x.month === state.sum.month; })[0] || d.bills[0], old = d.bills.filter(function (x) { return b && x.month < b.month && x.status === 'due'; });
    var h = '<h1 class="sf-large" style="font-size:24px;margin-bottom:12px">' + esc(d.parent) + '</h1>';
    if (b) {
      var k = b.status === 'paid' ? 'paid' : b.status === 'hold' ? 'hold' : old.length ? 'old' : b.late ? 'late' : 'due';
      h += '<div class="card ad-bill"><div class="top"><div><div class="sf-muted">' + esc(monthName(b.month)) + '</div><div class="amt">' + rm(b.amount) + '</div>' +
        '<div class="sf-small">' + (b.status === 'paid' ? 'Dibayar ' + esc(when(b.paidAt)) : 'Tarikh akhir ' + esc(niceDay(b.due))) + '</div></div>' + pill(k) + '</div>' +
        (old.length ? '<div class="sf-alert" style="margin-top:12px">' + I.warn + '<span>Belum bayar juga: ' + esc(old.map(function (o) { return monthName(o.month); }).join(', ')) + '. Jumlah tunggakan ' + rm(old.reduce(function (a, o) { return a + o.amount; }, 0) + (b.status === 'due' ? b.amount : 0)) + '.</span></div>' : '') + '</div>';
    }
    h += '<div class="ad-acts">' + d.phones.map(function (p) {
      return '<div class="ad-person"><b>' + esc(p.label) + '</b><a class="press" href="https://wa.me/' + esc(p.phone) + '" target="_blank" rel="noopener">' + I.chat + 'WhatsApp</a><a class="press" href="tel:+' + esc(p.phone) + '">' + I.phone + 'Telefon</a></div>'; }).join('') +
      (b && b.url && b.status !== 'paid' ? '<button class="ad-copy press" data-copy="' + esc(b.url) + '">' + I.link + 'Salin pautan bayaran</button>' : '') + '</div>';
    h += '<div class="sf-section">Nota</div><div class="sf-group card">' + (d.notes.length ? d.notes.slice().reverse().map(function (n) {
      return '<div class="sf-item tall"><span class="ad-ic amber">' + I.note + '</span><span class="k"><span class="sf-name" style="white-space:normal">' + esc(n.text) + '</span><span class="sf-small">' + esc(when(n.at)) + '</span></span></div>'; }).join('') : '') +
      '<button class="sf-item press" data-addnote><span class="k" style="color:var(--teal);font-weight:700">+ Tambah nota</span></button></div>';
    h += '<div class="sf-section">Anak</div><div class="sf-group card">' + d.kids.map(function (c) {
      var leg = function (n, l) { return l ? n + ' ' + esc(l.van) + ' · ' + esc(niceTime(l.time)) : ''; };
      return '<div class="sf-item tall"><span class="k"><span class="sf-name">' + esc(c.name) + '</span><span class="sf-small">' + esc([c.school, c.session].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="sf-small">' + [leg('Pergi', c.pergi), leg('Balik', c.balik)].filter(Boolean).join('<br>') + '</span></span><span class="ad-rm">' + esc(c.fee) + '</span></div>'; }).join('') + '</div>';
    var sent = d.sent.filter(function (x) { return b && x.month === b.month; }), word = { MONTHLY_INVOICE: 'Invois dihantar', DUE_DATE: 'Peringatan 5hb', OVERDUE: 'Peringatan 10hb', FINAL: 'Peringatan akhir', PAID: 'Resit dihantar' };
    if (sent.length) h += '<div class="sf-section">WhatsApp ' + esc(b ? shortMonth(b.month) : '') + '</div><div class="card ad-tl">' + sent.map(function (x) {
      var w = Object.keys(word).filter(function (k) { return x.type.indexOf(k) >= 0; })[0]; return '<div class="t ' + (x.ok ? 'ok' : 'no') + '"><b>' + esc((word[w] || x.type) + (x.ok ? '' : ' (gagal)')) + '</b><div class="sf-small">' + esc(when(x.at)) + '</div></div>'; }).join('') + '</div>';
    var others = d.bills.filter(function (x) { return !b || x.key !== b.key; });
    if (others.length) h += '<div class="sf-section">Bulan lain</div><div class="sf-group card">' + others.map(function (x) {
      return '<div class="sf-item"><span class="k">' + esc(monthName(x.month)) + '</span><span class="ad-rm">' + rm(x.amount) + '</span>' + pill(x.status === 'paid' ? 'paid' : x.status === 'hold' ? 'hold' : 'old') + '</div>'; }).join('') + '</div>';
    return h;
  }
  function feed() {
    var f = state.feed, top = '<div class="sf-muted" style="margin:4px 2px 0">' + esc(todayText()) + '</div><h1 class="sf-large">Aktiviti</h1><div class="sf-sub">14 hari lepas · dikemas kini setiap minit</div>';
    if (!f) return top + skeleton();
    if (!f.items.length) return top + '<div class="sf-empty card">Tiada aktiviti dalam 14 hari lepas.</div>';
    var icon = { paid: ['ok', I.check], reg: ['blue', I.user], sent: ['', I.chat], warn: ['amber', I.warn], error: ['no', I.warn] }, groups = [], last = '';
    f.items.forEach(function (x) { var d = dayHead(x.at); if (d !== last) { groups.push([d, []]); last = d; } groups[groups.length - 1][1].push(x); });
    return top + groups.map(function (g) { return '<div class="sf-section">' + esc(g[0]) + '</div><div class="sf-group card">' + g[1].map(function (x) {
      var c = icon[x.kind] || icon.sent, tag = x.cid ? 'button' : 'div';
      return '<' + tag + ' class="sf-item tall' + (x.cid ? ' press' : '') + '"' + (x.cid ? ' data-fam="' + esc(x.cid) + '"' : '') + '><span class="ad-ic ' + c[0] + '">' + c[1] + '</span><span class="k"><span class="sf-name" style="white-space:normal">' + esc(x.text) + '</span><span class="sf-small">' + esc(when(x.at)) + '</span></span></' + tag + '>'; }).join('') + '</div>'; }).join('');
  }
  // Profil and Tetapan: the same pages as Salut Driver (owner 21 Dec 2026)
  function me() {
    var n = (state.me && state.me.name) || 'Admin';
    return '<h1 class="sf-large">Profil</h1><div class="sf-sub">Akaun admin</div>' +
      '<div class="sf-profile card"><div class="sf-av">' + esc(initials(n)) + '</div><div><b>' + esc(n) + '</b><span class="sf-vanchip" style="margin-top:6px">' + I.user + 'Admin</span></div></div>' +
      '<div class="sf-section">Aplikasi</div><div class="sf-group card">' +
      '<button class="sf-item press" data-settings><span class="ico" style="background:var(--navy)">' + I.gear + '</span><span class="k">Tetapan</span><span class="chev">' + I.chev + '</span></button>' +
      '<button class="sf-item press" data-reload><span class="ico" style="background:var(--teal)">' + I.refresh + '</span><span class="k">Muat semula data</span><span class="chev">' + I.chev + '</span></button>' +
      '<div class="sf-item"><span class="ico" style="background:#7c8b97">' + I.info + '</span><span class="k">Versi app</span><span class="v">' + (U ? U.version + ' · ' : '') + VERSION + (DEMO ? ' (demo)' : '') + '</span></div></div>' +
      '<div class="sf-section">&nbsp;</div><div class="sf-group card"><button class="sf-item danger press" data-logout>Log keluar</button></div>';
  }
  function seg(key, opts) {
    var at = 0; opts.forEach(function (o, i) { if (String(SET[key]) === o[0]) at = i; });
    return '<div class="sf-seg" role="group" style="--n:' + opts.length + '"><span class="sf-glass" aria-hidden="true" style="transform:translateX(' + at * 100 + '%)"></span>' + opts.map(function (o, i) {
      return '<button type="button" class="press' + (i === at ? ' on' : '') + '" data-seg="' + key + '" data-val="' + o[0] + '" aria-pressed="' + (i === at) + '">' + o[1] + '</button>'; }).join('') + '</div>';
  }
  function settings() {
    var sw = function (k, label, on) { return '<button class="sf-item press" data-sw="' + k + '"><span class="k">' + label + '</span><span class="sf-switch' + (on ? ' on' : '') + '"><i></i></span></button>'; };
    return '<div class="sf-section">Paparan & akaun</div><div class="sf-group card sf-settings">' +
      '<div class="sf-setrow"><div class="k">Saiz tulisan</div>' + seg('text', [['normal', 'Biasa'], ['large', 'Besar'], ['xl', 'Paling besar']]) + '</div>' +
      '<div class="sf-setrow"><div class="k">Tema</div>' + seg('theme', [['auto', 'Ikut telefon'], ['light', 'Cerah'], ['dark', 'Gelap']]) + '</div>' +
      (canBuzz() ? sw('haptic', 'Getaran bila tekan', SET.haptic) : '') + sw('sound', 'Bunyi bila bayaran masuk (app dibuka)', SET.sound) +
      (canLock() ? sw('lock', 'Kunci dengan Face ID / cap jari', lockOn()) +
        '<div class="sf-setrow"><div class="k">Kunci semula selepas keluar app</div>' + seg('relock', [['0', 'Serta-merta'], ['1', '1 minit'], ['2', '5 minit']]) + '</div>' : '') +
      '<button class="sf-item press" data-pin><span class="ico" style="background:var(--navy)">' + I.user + '</span><span class="k">Tukar PIN</span><span class="chev">' + I.chev + '</span></button></div>' +
      '<div class="sf-muted" style="margin:10px 4px">' + (U ? 'PIN ini sama untuk Bil dan Van.' : 'PIN ini sama untuk Salut Admin dan Salut Driver. Tukar di sini, kedua-dua app ikut.') + '</div>';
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

  // ---------- events ----------
  function sheet(title, body, buttons) {
    closeSheet(); var el = document.createElement('div'); el.className = 'sf-sheet-wrap'; el.setAttribute('data-sheet', '');
    el.innerHTML = '<div class="sf-sheet" role="dialog" aria-modal="true"><div class="sf-grab"></div><h2>' + esc(title) + '</h2>' + body + '<div class="sf-sheet-btns">' + buttons.map(function (b, i) {
      return '<button class="sf-sbtn ' + b[2] + ' press" data-b="' + i + '">' + esc(b[0]) + '</button>'; }).join('') + '</div></div>';
    document.body.appendChild(el); el.addEventListener('click', function (e) { if (e.target === el) closeSheet(); });
    el.querySelectorAll('[data-b]').forEach(function (b) { b.onclick = function () { buttons[+b.dataset.b][1](); }; });
  }
  function closeSheet() { var el = document.querySelector('[data-sheet]'); if (el) el.remove(); }
  function noteSheet(cid, text, src) {
    sheet('Nota keluarga', '<div class="sf-muted" style="margin:0 0 8px">Untuk rujukan awak sahaja. Nota tak ubah bil atau peringatan.</div><textarea class="sf-input" data-notetext rows="4" maxlength="500" style="font-size:16px">' + esc(text || '') + '</textarea>',
      [['Batal', closeSheet, 'sec'], ['Simpan', function () {
        var t = document.querySelector('[data-notetext]').value.trim(); if (!t) return;
        api('adm_note', { cid: cid, text: t, src: src || '' }).then(function (r) { if (!r.ok) return failed(r); closeSheet(); toast('Nota disimpan');
          if (src && state.msgs) state.msgs.items = state.msgs.items.filter(function (x) { return x.key !== src; });
          if (state.fam === cid) openFamily(cid); load(true); });
      }, 'main']]);
    setTimeout(function () { var x = document.querySelector('[data-notetext]'); if (x) x.focus(); }, 250);
  }
  function bind() {
    app.querySelectorAll('[data-fam]').forEach(function (b) { b.onclick = function () { openFamily(b.dataset.fam); }; });
    app.querySelectorAll('[data-filter]').forEach(function (b) { b.onclick = function () { state.f = b.dataset.filter; state.q = ''; state.tab = 'bills'; render('in'); app.scrollTop = 0; }; });
    app.querySelectorAll('[data-chip]').forEach(function (b) { b.onclick = function () { state.f = b.dataset.chip; render(); }; });
    app.querySelectorAll('[data-goto]').forEach(function (b) { b.onclick = function () { state.tab = b.dataset.goto; render('in'); app.scrollTop = 0; loadFeed().then(function () { render(); }); }; });
    var m = app.querySelector('[data-month]'); if (m) m.onchange = function () { state.month = m.value; state.sum.month = m.value; load(); };
    var q = app.querySelector('[data-q]'), clr = app.querySelector('[data-clear]');
    var draw = function () { var l = app.querySelector('[data-list]'); l.innerHTML = listHtml(); l.querySelectorAll('[data-fam]').forEach(function (b) { b.onclick = function () { openFamily(b.dataset.fam); }; }); };
    if (q) {
      q.oninput = function () { state.q = q.value; clr.hidden = !q.value; draw(); };
      clr.onpointerdown = function (e) { e.preventDefault(); };
      clr.onclick = function () { q.value = ''; state.q = ''; clr.hidden = true; draw(); q.focus(); };
    }
    app.querySelectorAll('[data-mnote]').forEach(function (b) { b.onclick = function () { var x = state.msgs.items.filter(function (i) { return i.key === b.dataset.mnote; })[0]; if (x) noteSheet(x.cid, x.text, x.key); }; });
    app.querySelectorAll('[data-mseen]').forEach(function (b) { b.onclick = function () { var k = b.dataset.mseen; state.msgs.items = state.msgs.items.filter(function (i) { return i.key !== k; }); render();
      api('adm_seen', { key: k }).then(function (r) { if (!r.ok) failed(r); }); }; });
    var an = app.querySelector('[data-addnote]'); if (an) an.onclick = function () { noteSheet(state.fam); };
    var cp = app.querySelector('[data-copy]'); if (cp) cp.onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(cp.dataset.copy) : Promise.reject()).then(function () { toast('Pautan disalin'); }, function () { prompt('Salin pautan:', cp.dataset.copy); }); };
    var st = app.querySelector('[data-settings]'); if (st) st.onclick = function () { state.page = 'settings'; render('push'); app.scrollTop = 0; };
    var pn = app.querySelector('[data-pin]'); if (pn) pn.onclick = changePin;
    // Settings change in place so the glass pill can slide, as in Salut Driver
    app.querySelectorAll('[data-seg]').forEach(function (b) { b.onclick = function () {
      var k = b.dataset.seg, v = k === 'relock' ? +b.dataset.val : b.dataset.val; if (SET[k] === v) return; SET[k] = v;
      var wrap = b.parentNode, btns = [].slice.call(wrap.querySelectorAll('button')), g = wrap.querySelector('.sf-glass');
      btns.forEach(function (x) { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
      g.classList.remove('move'); void g.offsetWidth; g.classList.add('move'); g.style.transform = 'translateX(' + btns.indexOf(b) * 100 + '%)';
      setTimeout(saveSet, k === 'text' ? 260 : 120);
    }; });
    app.querySelectorAll('[data-sw]').forEach(function (b) { b.onclick = function () {
      var k = b.dataset.sw, el = b.querySelector('.sf-switch');
      if (k !== 'lock') { SET[k] = !SET[k]; el.classList.toggle('on', SET[k]); saveSet(); if (k === 'sound' && SET.sound) chime(); return; }
      if (lockOn()) { localStorage.removeItem(KEY.lock); el.classList.remove('on'); toast('Kunci Face ID dimatikan'); return; }
      enableLock().then(function () { el.classList.add('on'); toast('Kunci Face ID dihidupkan'); }, function () { toast('Face ID tidak dapat dihidupkan di telefon ini.'); });
    }; });
    var rl = app.querySelector('[data-reload]'); if (rl) rl.onclick = function () { toast('Memuat semula…'); load(); };
    var lo = app.querySelector('[data-logout]'); if (lo) lo.onclick = function () { if (confirm('Log keluar dari ' + NAME + '?')) logout(); };
  }

  // ---------- demo (localhost?demo only): invented families, nothing is sent anywhere ----------
  function demoApi(action, data) {
    var db = demoApi.db = demoApi.db || (function () {
      var F = [['Azman Bin Contoh', ['Adam', 'Alya'], 150, 'pp', 2], ['Rohana Binti Contoh', ['Irfan'], 100, 'pd'], ['Faridah Binti Contoh', ['Hana'], 80, 'pp', 8], ['Kamal Bin Contoh', ['Danish', 'Dania'], 220, 'dd'],
        ['Suhaila Binti Contoh', ['Zara'], 90, 'pp', 7], ['Nizam Bin Contoh', ['Luqman'], 100, 'pp', 5], ['Salmah Binti Contoh', ['Iman'], 80, 'pd'], ['Rizal Bin Contoh', ['Aqil'], 110, 'ph'], ['Norma Binti Contoh', ['Sofea'], 100, 'pp', 4]];
      var bills = [], months = ['2027-01', '2027-02'];
      F.forEach(function (x, i) { months.forEach(function (m, j) { var s = x[3][j]; bills.push({ key: m + '|C' + i, month: m, cid: 'CUS-' + i, parent: x[0], kids: x[1], amount: x[2], status: s === 'p' ? 'paid' : s === 'h' ? 'hold' : 'due',
        late: s === 'd', paidAt: s === 'p' ? m + '-0' + (x[4] || 3) + 'T09:4' + i : '', invoice: i === 6 && j === 1 ? 'ERROR' : 'SENT', url: 'https://www.billplz.com/bills/demo' + i }); }); });
      return { bills: bills, notes: { 'CUS-3': [{ at: '2027-02-06T10:00', text: 'Janji bayar 15hb' }] }, msgs: [{ key: 'm1', at: '2027-02-07T08:15', cid: 'CUS-1', parent: 'Rohana Binti Contoh', text: 'Assalamualaikum, saya bayar hujung minggu ni ye, gaji lambat sikit' }] };
    })();
    var res;
    if (action === 'login') res = data.pin === '1234' ? { ok: true, token: 'demo', driver: { name: 'Awe', van: 'ADMIN', admin: true } } : { ok: false, error: 'BAD_LOGIN' };
    else if (action === 'adm_summary') {
      var months = ['2027-01', '2027-02'], month = months.indexOf(data.month) >= 0 ? data.month : '2027-02';
      var fams = db.bills.filter(function (b) { return b.month === month; }).map(function (b) { var old = db.bills.filter(function (o) { return o.cid === b.cid && o.month < month && o.status === 'due'; });
        var n = db.notes[b.cid] || []; return { cid: b.cid, parent: b.parent, kids: b.kids, amount: b.amount, status: b.status, late: b.late, paidAt: b.paidAt, invoice: b.invoice, oldMonths: old.map(function (o) { return o.month; }), oldAmount: old.reduce(function (a, o) { return a + o.amount; }, 0), note: n.length ? n[n.length - 1].text : '' }; });
      var sum = function (l) { return l.reduce(function (a, f) { return a + f.amount; }, 0); }, paid = fams.filter(function (f) { return f.status === 'paid'; }), billed = fams.filter(function (f) { return f.status !== 'hold'; }), arr = fams.filter(function (f) { return f.oldMonths.length; });
      var failedInv = db.bills.filter(function (b) { return b.month === month && b.invoice !== 'SENT'; });
      res = { ok: true, month: month, months: months, totals: { billed: sum(billed), paid: sum(paid), families: fams.length, paidCount: paid.length, dueCount: fams.filter(function (f) { return f.status === 'due'; }).length, holdCount: fams.length - billed.length, arrearsCount: arr.length, arrears: arr.reduce(function (a, f) { return a + f.oldAmount; }, 0) },
        invoices: { bills: fams.length, sent: fams.length - failedInv.length, failed: failedInv.map(function (b) { return { cid: b.cid, parent: b.parent, status: b.invoice }; }) },
        attention: arr.map(function (f) { return { cid: f.cid, parent: f.parent, months: f.oldMonths.length + (f.status === 'due' ? 1 : 0), amount: f.oldAmount + (f.status === 'due' ? f.amount : 0) }; }), errors: 1,
        payments: paid.slice().sort(function (a, b) { return b.paidAt.localeCompare(a.paidAt); }).slice(0, 5).map(function (f) { return { cid: f.cid, parent: f.parent, amount: f.amount, at: f.paidAt }; }), families: fams };
    } else if (action === 'adm_family') {
      var bs = db.bills.filter(function (b) { return b.cid === data.cid; }).sort(function (a, b) { return b.month.localeCompare(a.month); });
      res = bs.length ? { ok: true, cid: data.cid, parent: bs[0].parent, phones: [{ phone: '60100000001', label: 'Bapa' }, { phone: '60100000002', label: 'Ibu' }],
        kids: bs[0].kids.map(function (k, i) { return { name: k + ' Bin Contoh', school: 'SK Jalan 3', session: 'Pagi', fee: 'RM ' + (bs[0].amount / bs[0].kids.length).toFixed(2), pergi: { van: 'WA 2438 U', time: '6:30 am' }, balik: i ? null : { van: 'WA 2438 U', time: '1:30 pm' } }; }),
        bills: bs.map(function (b) { return { key: b.key, month: b.month, amount: b.amount, status: b.status, late: b.late, due: b.month + '-05', paidAt: b.paidAt, url: b.url, invoice: b.invoice }; }),
        sent: [{ month: '2027-02', type: 'MONTHLY_INVOICE', at: '2027-01-25T07:12', ok: data.cid !== 'CUS-6' }, { month: '2027-02', type: 'DUE_DATE', at: '2027-02-05T09:00', ok: true }], notes: db.notes[data.cid] || [] } : { ok: false, error: 'NO_FAMILY' };
    } else if (action === 'adm_feed') res = { ok: true, items: [{ at: '2027-02-08T09:41', kind: 'paid', text: 'Faridah Binti Contoh bayar RM80.00', cid: 'CUS-2' }, { at: '2027-02-07T14:30', kind: 'reg', text: 'Pendaftaran baru: Contoh' },
      { at: '2027-02-05T09:00', kind: 'sent', text: 'Peringatan 5hb dihantar: 6 mesej' }, { at: '2027-01-25T07:12', kind: 'warn', text: 'Invois dihantar: 15 mesej, 1 gagal' }] };
    else if (action === 'adm_messages') res = { ok: true, items: db.msgs };
    else if (action === 'adm_note') { (db.notes[data.cid] = db.notes[data.cid] || []).push({ at: new Date().toISOString().slice(0, 16), text: data.text }); db.msgs = db.msgs.filter(function (m) { return m.key !== data.src; }); res = { ok: true }; }
    else if (action === 'adm_seen') { db.msgs = db.msgs.filter(function (m) { return m.key !== data.key; }); res = { ok: true }; }
    else if (action === 'pin') res = data.oldPin === '1234' ? { ok: true } : { ok: false, error: 'WRONG_PIN' };
    else res = { ok: false, error: 'BAD_REQUEST' };
    return new Promise(function (r) { setTimeout(function () { r(JSON.parse(JSON.stringify(res))); }, 120); });
  }

  // ---------- start ----------
  if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register(U ? U.sw[0] : '/admin/sw.js', { scope: U ? U.sw[1] : '/admin/' }).catch(function () {});
  applySet();
  if (state.token) { render(); load(true); if (!(U && U.switched)) showLock(); } else renderLogin();
})();

// Salut Admin (PWA, salut.my/admin): the owner's billing app, Tahap 1 = pantau (owner 20-21 Dec 2026).
// Talks only to /api/admin (Netlify function -> Apps Script "Salut Staff API", file Admin.gs). Log-in is the same phone
// and PIN as Salut Driver; the server lets in only the phones in BILL_ADMIN_PHONES (the owner). Read only, except a
// family note and "Dah dilihat" on a chat message. Same look as Salut Driver (owner: keseragaman).
(function () {
  'use strict';
  // U = set when this file runs inside the one app Salut Transport (/app/shell.js, owner 21 Dec 2026); null on /admin/.
  var U = window.SALUT_APP || null, NAME = U ? U.name : 'Salut Admin';
  var VERSION = '2.8.0';
  var KEY = { token: 'salutAdmin.token', me: 'salutAdmin.me', sum: 'salutAdmin.sum', lock: U ? U.lockKey : 'salutAdmin.lockId', set: 'salutAdmin.set', paid: 'salutAdmin.paidSeen', st: 'salutAdmin.status', msgs: 'salutAdmin.msgs', stus: 'salutAdmin.stus', at: 'salutAdmin.at', feed: 'salutAdmin.feed', fams: 'salutAdmin.fams' };
  var DEMO = U ? U.demo : (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || /^deploy-preview-\d+--saluttransport\.netlify\.app$/.test(location.hostname)) && /[?&]demo\b/.test(location.search);
  var app = document.getElementById('app'), top = document.querySelector('[data-top]'), bar = document.querySelector('[data-tabbar]'), toastEl = document.querySelector('[data-toast]');
  var SET = Object.assign({ text: 'normal', theme: 'auto', haptic: true, relock: 1, sound: true }, readJson(KEY.set) || {});
  var state = { token: localStorage.getItem(KEY.token) || '', me: readJson(KEY.me), tab: 'home', month: '', sum: readJson(KEY.sum), fam: null, famData: null,
    st: readJson(KEY.st), at: localStorage.getItem(KEY.at) || '', feed: readJson(KEY.feed), msgs: readJson(KEY.msgs), q: '', f: 'all', page: '', busy: false, stu: '', stus: readJson(KEY.stus), stusAt: 0, stusFail: false, sq: '', sf: 'active' };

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
    wa: '<svg class="ic wa" viewBox="0 0 24 24" aria-hidden="true"><path fill="#25D366" d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38a9.9 9.9 0 0 0 4.74 1.21c5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.8 14.04c-.24.69-1.42 1.32-1.96 1.37-.5.05-1.13.07-1.82-.11a16.6 16.6 0 0 1-1.65-.61c-2.9-1.25-4.79-4.17-4.94-4.36-.14-.19-1.18-1.57-1.18-3s.75-2.13 1.02-2.42c.27-.29.58-.36.78-.36l.56.01c.18.01.42-.07.66.5.24.58.82 2 .89 2.15.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.37-.43.5-.14.14-.29.3-.13.59.17.29.74 1.22 1.59 1.97 1.09.97 2.01 1.27 2.3 1.42.29.14.46.12.63-.07.17-.19.72-.84.92-1.13.19-.29.38-.24.65-.14.27.1 1.68.79 1.97.94.29.14.48.22.55.34.07.12.07.69-.17 1.39z"/></svg>',   // the real WhatsApp logo (owner 31 Dec 2026)
    home: ic('<path d="M4 11l8-6 8 6"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>'), bill: ic('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
    act: ic('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'), user: ic('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    search: ic('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'), back: ic('<path d="M15 5l-7 7 7 7"/>'), chev: ic('<path d="M9 5l7 7-7 7"/>'),
    check: ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), warn: ic('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>'),
    phone: ic('<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'), chat: ic('<path d="M4 20l1.4-4A8 8 0 1 1 8 18.6z"/><path d="M9 10h6M9 13h4"/>'),
    link: ic('<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5"/><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5"/>'),
    pin: ic('<path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/>'), x: ic('<path d="M6 6l12 12M18 6L6 18"/>'),
    note: ic('<path d="M5 4h10l4 4v12H5z"/><path d="M14 4v5h5M8 13h8M8 16h5"/>'), msg: ic('<path d="M4 5h16v11H8l-4 4z"/>'), lock: ic('<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    kids: '<svg class="ic" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9.5" r="2.4"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M14.5 19a4 4 0 0 1 6.5-3"/></svg>',
    gear: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>',
    info: '<svg class="ic" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg>',
    refresh: ic('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>')
  };
  // Logo + wordmark exactly as salut.my, Salut Driver (owner 20 Dec 2026: keseragaman).
  var BRAND = '<span class="sf-brandmark" aria-label="' + NAME + '"><span class="sf-brand-icon"><img src="/assets/logo-128.png" alt="" width="38" height="38"></span><span class="sf-wordmark" aria-hidden="true"><b>' +
    'SALUT'.split('').map(function (c) { return '<span>' + c + '</span>'; }).join('') + '</b><small>' + (U ? U.word : 'ADMIN'.split('').map(function (c) { return '<span>' + c + '</span>'; }).join('')) + '</small></span></span>';
  var ERR = { BAD_LOGIN: 'Nombor telefon atau PIN salah.', LOCKED: 'Terlalu banyak cubaan. Cuba lagi selepas 15 minit.', NOT_BILL_ADMIN: 'Akaun ini tidak dibenarkan membuka Salut Admin.',
    NETWORK: 'Tiada sambungan internet.', UPSTREAM: 'Server sibuk. Cuba lagi sekejap.', BUSY: 'Server sibuk. Cuba lagi sekejap.', NO_FAMILY: 'Keluarga tidak dijumpai.', CHANGED: 'Sheet dah berubah. Data terkini dimuat, cuba sekali lagi.', SHEET_REFUSED: 'Sheet menolak nilai ini. Tiada apa yang berubah.', NO_STUDENT: 'Pelajar tidak dijumpai.',
    BAD_FEE: 'Yuran tidak sah.', BAD_VAN: 'Van tiada dalam senarai.', BAD_TIME: 'Masa tiada dalam senarai.', NO_TIME: 'Pilih masa untuk van.', BAD_DATE: 'Tarikh mula tidak sah.',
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
    if (e.target.closest && e.target.closest('input, textarea, select, label, [data-clear], [data-sclear]')) return;
    a.blur();
  }, true);
  var AV = ['#e9a21b', '#0f8b8d', '#2563eb', '#db2777', '#7c3aed', '#16a34a', '#ea580c', '#0891b2'];
  function avColor(id) { var h = 0; String(id).split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) >>> 0; }); return AV[h % AV.length]; }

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
  // Fast opening (owner 24 Dec 2026): the saved copy shows at once, then ONE call (adm_boot) brings everything new.
  function keep(r) {
    if (r.summary && r.summary.ok) { chimeIfPaid(r.summary); state.sum = r.summary; state.month = r.summary.month; saveJson(KEY.sum, r.summary); }
    if (r.status && r.status.ok) { state.st = r.status; saveJson(KEY.st, r.status); }
    if (r.messages && r.messages.ok) { state.msgs = r.messages; saveJson(KEY.msgs, r.messages); }
    if (r.students && r.students.ok) { state.stus = r.students; state.stusAt = Date.now(); state.stusFail = false; try { saveJson(KEY.stus, r.students); } catch (e) { /* phone storage full: kept in memory only */ } }
    state.at = r.at || new Date().toISOString().slice(0, 16); localStorage.setItem(KEY.at, state.at);
  }
  function loadOld(quiet) {
    var jobs = [api('adm_summary', { month: state.month }).then(function (r) {
      if (!r.ok) return quiet || failed(r);
      chimeIfPaid(r); state.sum = r; state.month = r.month; saveJson(KEY.sum, r);
    }), api('adm_messages').then(function (r) { if (r.ok) state.msgs = r; }), api('adm_status').then(function (r) { if (r.ok) state.st = r; }), loadStudents(true)];
    return Promise.all(jobs).then(function () {
      var my = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 16); state.at = my; localStorage.setItem(KEY.at, my);
    });
  }
  function load(quiet, fresh) {
    if (state.busy) return Promise.resolve(); state.busy = true; refreshing(true);
    var again = false;
    // The server keeps a copy rebuilt every 5 minutes (opens in a second or two). If that copy is over a minute old,
    // it is shown at once and a fresh one is asked for straight after (owner 26 Dec 2026: "masuk-masuk dah updated").
    var job = api('adm_boot', { month: state.month, fresh: !!fresh }).then(function (r) {
      if (r.ok && r.cached && r.age > 60) again = true;
      // A slow sheet can make the single call pass the 15-second limit (UPSTREAM, seen live 26 Dec 2026): then the four
      // smaller calls are tried, so the screen never stays on the saved copy.
      if (r.error === 'UNKNOWN_ACTION' || r.error === 'BAD_REQUEST' || r.error === 'UPSTREAM') return loadOld(quiet);
      if (!r.ok) return quiet || failed(r);
      keep(r);
    });
    var jobs = [job]; if (state.tab === 'feed') jobs.push(loadFeed());
    return Promise.all(jobs).then(function () {
      state.busy = false; refreshing(false); var a = document.activeElement;
      if (quiet && (state.page || document.querySelector('[data-sheet]') || (a && (a.hasAttribute('data-q') || a.hasAttribute('data-sq'))))) return;   // never redraw under the owner's fingers
      render();
    }, function () { state.busy = false; refreshing(false); }).then(function () { if (again) setTimeout(function () { load(true, true); }, 0); });   // not waited on: the ring stops as soon as the ready copy is in
  }
  // "Mengemas kini…" in the page title while new data is on its way, then the time it came.
  function refreshing(on) { var e = app.querySelector('[data-fresh]'); if (e) e.textContent = on ? 'Mengemas kini…' : freshText(); }
  function freshText() { return state.at ? 'Dikemas kini ' + state.at.slice(11, 16) : 'Dikemas kini setiap minit'; }
  // Aktiviti (owner 26 Dec 2026: "lama gila"): the saved copy shows at once, the server's ready copy (rebuilt every 5 minutes)
  // comes in a second or two, and if that copy is over a minute old a fresh one follows.
  function loadFeed(fresh) {
    return api('adm_feed', fresh ? { fresh: true } : {}).then(function (r) {
      if (!r.ok) return; state.feed = r; try { saveJson(KEY.feed, r); } catch (e) { /* phone storage full */ }
      if (!fresh && r.cached && r.age > 60) return loadFeed(true).then(function () { if (state.tab === 'feed' && !state.page && !document.querySelector('[data-sheet]')) render(); });
    });
  }
  // Family page opens at once (owner 31 Dec 2026): the last copy of each family is kept on the phone and shown straight
  // away, then the fresh copy from the server replaces it quietly. Opening the family already on screen (after Betulkan,
  // Tunai, Hantar semula …) only refreshes it, keeping the scroll place.
  var famCache = readJson(KEY.fams) || {};
  function famKeep(cid, r) {
    famCache[cid] = { t: Date.now(), d: r };
    var ks = Object.keys(famCache).sort(function (a, b) { return famCache[b].t - famCache[a].t; });
    ks.slice(200).forEach(function (k) { delete famCache[k]; });
    try { saveJson(KEY.fams, famCache); } catch (e) { famCache = {}; try { localStorage.removeItem(KEY.fams); } catch (e2) { /* storage full */ } }
  }
  function openFamily(cid) {
    var same = state.fam === cid && state.famData;
    if (!same) { scrolls.push(app.scrollTop); state.fam = cid; state.famData = famCache[cid] ? famCache[cid].d : null; render('push'); app.scrollTop = 0; }
    // The server keeps every family page ready (rebuilt every 5 minutes); a copy over a minute old, or a refresh after an
    // action on this family, is asked for again fresh.
    api('adm_family', { cid: cid, fresh: !!same }).then(function (r) {
      if (r.ok) famKeep(cid, r);
      if (r.ok && r.cached && r.age > 60 && state.fam === cid) setTimeout(function () { if (state.fam === cid) openFamily(cid); }, 0);
      if (state.fam !== cid) return;
      if (!r.ok) { if (!state.famData) { failed(r); state.fam = null; render(); } return; }
      state.famData = r; if (state.stu || document.querySelector('[data-sheet]')) return;
      var y = app.scrollTop; render(); app.scrollTop = y;
    });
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
  // Pull down to refresh (owner 26 Dec 2026) on the main tabs: pull past the mark at the top of the page and let go.
  (function () {
    var pill = document.createElement('div'); pill.className = 'ad-ptr'; pill.setAttribute('aria-hidden', 'true');
    pill.innerHTML = '<svg viewBox="0 0 32 32" width="28" height="28"><circle cx="16" cy="16" r="12" class="ad-ptr-bg"/><circle cx="16" cy="16" r="12" class="ad-ptr-arc" transform="rotate(-90 16 16)"/></svg>';
    document.body.appendChild(pill);
    var arc = pill.querySelector('.ad-ptr-arc'), C = 75.4;
    var y0 = -1, pull = 0, MARK = 70, HOLD = 56, busy = false;
    var topLevel = function () { return state.token && !state.page && !state.fam && !state.stu && !document.querySelector('[data-sheet]') && !document.querySelector('[data-lock]'); };
    // Style B (owner 26 Dec 2026): the whole page slides down with the finger and a yellow ring sits in the gap above it,
    // filling as you pull; on release the page holds the gap while the ring spins, then slides back. No words, no time.
    var show = function (h, spin, anim) {
      var gap = Math.min(h, MARK + 30), top = app.getBoundingClientRect().top - (parseFloat((app.style.transform.match(/-?[\d.]+/) || [0])[0]) || 0);
      var ease = anim ? 'transform .25s ease, opacity .2s ease' : 'none';
      app.style.transition = ease; app.style.transform = gap > 0 ? 'translateY(' + gap + 'px)' : '';
      pill.style.transition = ease; pill.style.opacity = gap > 20 ? '1' : '0';
      pill.style.transform = 'translate(-50%,' + (top + Math.max(0, gap - 40) / 2) + 'px)';
      arc.style.strokeDashoffset = spin ? C * 0.3 : C * (1 - Math.min(1, h / MARK));
      pill.classList.toggle('spin', !!spin);
    };
    var back = function () { show(0, false, true); setTimeout(function () { app.style.transition = ''; app.style.transform = ''; busy = false; }, 280); };
    app.addEventListener('touchstart', function (e) { y0 = !busy && app.scrollTop <= 0 && topLevel() && e.touches.length === 1 ? e.touches[0].clientY : -1; pull = 0; }, { passive: true });
    app.addEventListener('touchmove', function (e) {
      if (y0 < 0) return; pull = (e.touches[0].clientY - y0) * 0.5;
      if (pull <= 0 || app.scrollTop > 0) { show(0); return; }
      if (e.cancelable) e.preventDefault();
      show(pull);
    }, { passive: false });
    app.addEventListener('touchend', function () {
      if (y0 < 0) return; y0 = -1;
      if (pull > MARK) { busy = true; show(HOLD, true, true); var t0 = Date.now(), fin = function () { setTimeout(back, Math.max(0, 700 - (Date.now() - t0))); }; load(false, false).then(fin, fin); } else if (pull > 0) back();
      pull = 0;
    });
  })();

  // ---------- frame ----------
  function header() {
    var sub = state.fam || state.stu || state.page === 'list' || state.page === 'photos' ? 'Kembali' : state.page === 'settings' ? 'Profil' : '';
    top.innerHTML = sub
      ? '<div class="sf-nav"><div class="l"><button class="sf-navbtn" data-back>' + I.back + sub + '</button></div><h1>' + (state.stu ? 'Pelajar' : state.fam ? 'Keluarga' : state.page === 'list' ? 'Senarai' : state.page === 'photos' ? 'Gambar baru' : 'Tetapan') + '</h1><div class="r"></div></div>'
      : '<div class="sf-bar">' + BRAND + (U ? U.chip('bil') : '<span class="sf-vanchip">' + I.user + 'Admin</span>') + '</div>';
    var b = top.querySelector('[data-back]'); if (b) b.onclick = function () {
      if (state.stu) state.stu = ''; else { state.fam = null; state.famData = null; state.page = ''; }
      // Back returns to the same place on the page before (owner 26 Dec 2026), not to the top.
      var y = scrolls.length ? scrolls.pop() : 0; render('in'); app.scrollTop = y; requestAnimationFrame(function () { app.scrollTop = y; });
    };
    setTimeout(syncBack, 0);
  }
  // Back, as in Salut Driver: Keluarga and Tetapan keep one history entry, so a swipe or Android's back returns to the
  // page before instead of closing the app.
  var backSkip = 0, scrolls = [];   // scroll position of each page left by going deeper
  function syncBack() {
    var want = state.token ? (state.fam || state.page ? 1 : 0) + (state.stu ? 1 : 0) : 0, have = (history.state && history.state.d) || 0;
    while (have < want) { have++; history.pushState({ sub: 1, d: have }, ''); }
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
    var T = [['home', I.home, 'Utama', n], ['bills', I.bill, 'Bil'], ['stu', I.kids, 'Pelajar', pending().length], ['feed', I.act, 'Aktiviti'], ['me', I.user, 'Profil']];
    var idx = T.map(function (x) { return x[0]; }).indexOf(state.tab);
    bar.innerHTML = '<div class="in" style="--n:' + T.length + '"><span class="sf-glass" aria-hidden="true"></span>' + T.map(function (x) {
      return '<button class="sf-tab' + (state.tab === x[0] ? ' on' : '') + '" data-tab="' + x[0] + '">' + x[1] + x[2] + (x[3] ? '<span class="dot">' + x[3] + '</span>' : '') + '</button>'; }).join('') + '</div>';
    // The glass pill slides from the last tab to the new one, as in Salut Driver
    var g = bar.querySelector('.sf-glass'), from = tabs.last == null ? idx : tabs.last;
    g.style.transform = 'translateX(' + from * 100 + '%)';
    if (from !== idx) requestAnimationFrame(function () { requestAnimationFrame(function () { g.classList.add('move'); g.style.transform = 'translateX(' + idx * 100 + '%)'; }); });
    tabs.last = idx;
    bar.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { scrolls = []; state.tab = b.dataset.tab; state.page = ''; render('in'); app.scrollTop = 0; if (state.tab === 'stu' && Date.now() - state.stusAt > 60000) loadStudents(true).then(function () { if (!document.querySelector('[data-sheet]') && !state.page && !(document.activeElement && document.activeElement.hasAttribute('data-sq'))) render(); }); if (state.tab === 'feed') loadFeed().then(function () { render(); }); }; });
  }
  // Movement only when the page changes (anim), not at every minute's refresh.
  function render(anim) {
    if (!state.token) return renderLogin();
    var cls = anim === 'push' ? 'view-push' : anim === 'in' ? 'view-in' : '';
    document.body.classList.remove('is-login'); header(); tabs(!state.fam && !state.stu);
    var h = state.stu ? student() : state.fam ? family() : state.page === 'list' ? statusList() : state.page === 'photos' ? photos() : state.tab === 'me' ? (state.page === 'settings' ? settings() : me()) : state.tab === 'stu' ? students() : !state.sum ? skeleton() : { home: home, bills: bills, feed: feed }[state.tab]();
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
    [KEY.token, KEY.me, KEY.sum, KEY.lock, KEY.paid, KEY.st, KEY.msgs, KEY.stus, KEY.at, KEY.feed, KEY.fams].forEach(function (k) { localStorage.removeItem(k); });
    state = { token: '', me: null, tab: 'home', month: '', sum: null, st: null, at: '', fam: null, famData: null, feed: null, msgs: null, q: '', f: 'all', page: '', busy: false, stu: '', stus: null, stusAt: 0, stusFail: false, sq: '', sf: 'active' };
    tabs.last = null; closeSheet(); renderLogin(msg);
  }

  // ---------- screens ----------
  var P = { paid: ['ok', 'Dah bayar'], due: ['new', 'Belum bayar'], late: ['no', 'Lewat'], old: ['no', 'Tertunggak'], hold: ['', 'Hold'] };
  function kind(f) { return f.status === 'paid' ? 'paid' : f.status === 'hold' ? 'hold' : f.oldMonths && f.oldMonths.length ? 'old' : f.late ? 'late' : 'due'; }
  function pill(k) { return '<span class="sf-pill ' + P[k][0] + '">' + P[k][1] + '</span>'; }
  function monthPick() { var s = state.sum; return '<select class="ad-month" data-month aria-label="Bulan">' + (s.months.length ? s.months : ['']).slice().reverse().map(function (m) {
    return '<option value="' + esc(m) + '"' + (m === s.month ? ' selected' : '') + '>' + esc(m ? monthName(m) : 'Tiada bil') + '</option>'; }).join('') + '</select>'; }
  // Heading as in Salut Driver: date, large title, grey line; the month picker sits on the grey line.
  function head(t, sub, fresh) { return '<div class="sf-muted" style="margin:4px 2px 0">' + esc(todayText()) + '</div><h1 class="sf-large">' + esc(t) + '</h1><div class="ad-head"><div class="sf-sub">' + esc(sub) + (fresh ? (sub ? ' · ' : '') + '<span data-fresh>' + esc(state.busy ? 'Mengemas kini…' : freshText()) + '</span>' : '') + '</div>' + (state.sum.months.length ? monthPick() : '') + '</div>'; }
  function famRow(f) {
    var k = kind(f), amt = k === 'old' ? f.oldAmount + (f.status === 'due' ? f.amount : 0) : f.amount;
    return '<button class="sf-item tall press" data-fam="' + esc(f.cid) + '"><span class="k"><span class="sf-name">' + esc(f.parent) + '</span><span class="sf-small">' + esc(f.kids.join(', ')) + '</span>' +
      (f.note ? '<span class="ad-notel">' + I.note + esc(f.note) + '</span>' : '') + '</span><span class="ad-right"><span class="ad-rm">' + rm(amt) + '</span>' + pill(k) + '</span></button>';
  }
  function home() {
    var s = state.sum, t = s.totals, pct = t.billed ? Math.round(t.paid / t.billed * 100) : 0, h = head(greet() + ', ' + firstName((state.me || {}).name || 'Admin'), t.families ? t.families + ' keluarga' : '', true);
    h += status();
    if (!s.months.length) return h + '<div class="sf-section">Bil</div><div class="sf-empty card"><b>Belum ada bil</b>Bil Januari dibuat sendiri pada 25 Disember, 7 pagi.</div>' + messages();
    h += '<div class="sf-section">Bil ' + esc(monthName(s.month)) + '</div><div class="card ad-hero"><div class="lab">Dah terkumpul</div><div class="amt">' + rm(t.paid) + '</div><div class="of">daripada ' + rm(t.billed) + '</div>' +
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
  // ---------- Status Salut (owner 24 Dec 2026): registrations, routes and warnings, then the bills ----------
  var WARN = {
    noBill: ['Belum ada bil bulan ini', 'Active selepas bil dibuat, atau adik baru. Buka keluarga: Buat bil susulan, atau Betulkan bil kalau keluarga dah ada bil.', 'no'],
    stopped: ['Berhenti tapi bil belum dibayar', 'Bil masih mengandungi anak yang dah Stop.', 'no'],
    mismatch: ['Bil tak sama dengan yuran sekarang', 'Yuran berubah selepas bil dibuat.', 'amber'],
    noFee: ['Active tanpa yuran', 'Keluarga ini tidak akan dibil.', 'no'],
    noVan: ['Trip tanpa van atau masa', 'Tiada pemandu untuk trip ini.', 'amber'],
    noAddr: ['Ambil di rumah tanpa alamat', 'Pemandu tak tahu nak ke mana.', 'amber'],
    dup: ['Mungkin daftar berganda', 'Menunggu, nama dan tarikh lahir sama.', 'amber']
  };
  function wList(k) { var t = state.st; if (!t) return []; return k === 'noVan' || k === 'noAddr' ? t.route[k] : t.warn[k] || []; }
  function wCount(k) { var t = state.st; return !t ? 0 : k === 'noVan' ? t.route.noVanCount : k === 'noAddr' ? t.route.noAddrCount : k === 'noBill' ? t.warn.noBillCount : wList(k).length; }
  function status() {
    var t = state.st; if (!t) return '';
    var r = t.reg, h = '', keys = Object.keys(WARN).filter(function (k) { return wCount(k); });
    // New child photos (31 Dec 2026): already the profile picture in this app and the driver's; the owner can check them.
    if (t.photos) h += '<div class="sf-group card" style="margin-top:12px"><button class="sf-item tall press" data-photos><span class="ad-ic blue">' + I.user + '</span><span class="k"><span class="sf-name">' + t.photos + ' gambar baru dari ibu bapa</span><span class="sf-small">Dah keluar dalam app driver. Tekan untuk semak.</span></span><span class="chev">' + I.chev + '</span></button></div>';
    if (keys.length || t.warn.batch) h += '<div class="sf-section">Perlu perhatian sekarang</div><div class="sf-group card">' + (t.warn.batch ? '<button class="sf-item tall press" data-goto="feed"><span class="ad-ic no">' + I.warn + '</span><span class="k"><span class="sf-name">Larian bil 25hb tak siap</span><span class="sf-small">Sebahagian bil atau invois belum dibuat. Semak Aktiviti.</span></span><span class="chev">' + I.chev + '</span></button>' : '') +
      keys.map(function (k) { return '<button class="sf-item tall press" data-wlist="' + k + '"><span class="ad-ic ' + WARN[k][2] + '">' + I.warn + '</span><span class="k"><span class="sf-name" style="white-space:normal">' + wCount(k) + ' · ' + WARN[k][0] + '</span><span class="sf-small">' + WARN[k][1] + '</span></span><span class="chev">' + I.chev + '</span></button>'; }).join('') + '</div>';
    h += '<div class="sf-section">Pendaftaran</div><div class="ad-tiles"><button class="card ad-tile press" data-sgo="active"><b style="color:var(--ok)">' + r.active + '</b><span>Active</span></button>' +
      '<button class="card ad-tile press" data-sgo="pending"><b style="color:' + (r.pending ? '#b7791f' : 'var(--muted)') + '">' + r.pending + '</b><span>Menunggu</span></button>' +
      '<button class="card ad-tile press" data-sgo="stop"><b style="color:var(--muted)">' + r.stop + '</b><span>Berhenti</span>' + (r.rejected ? '<small>' + r.rejected + ' ditolak</small>' : '') + '</button></div>' +
      '<div class="sf-group card" style="margin-top:8px"><button class="sf-item tall press" data-wlist="fresh"><span class="ad-ic blue">' + I.user + '</span><span class="k"><span class="sf-name">' + r.fresh.length + ' pendaftaran baru (7 hari)</span><span class="sf-small">' +
      esc(r.fresh.slice(0, 4).map(function (x) { return firstName(x.name); }).join(', ') || 'Tiada') + '</span></span><span class="chev">' + I.chev + '</span></button>' +
      '<button class="sf-item tall press" data-wlist="fee"><span class="ad-ic ' + (r.fee.unpaid ? 'amber' : 'ok') + '">' + (r.fee.unpaid ? I.bill : I.check) + '</span><span class="k"><span class="sf-name">Yuran pendaftaran RM10</span><span class="sf-small">' + r.fee.paid + ' dah bayar · ' + r.fee.unpaid + ' belum · ' + r.fee.exempt + ' dikecualikan</span></span><span class="chev">' + I.chev + '</span></button></div>';
    if (t.route.vans.length) h += '<div class="sf-section">Laluan</div><div class="sf-group card">' + t.route.vans.map(function (v) {
      return '<div class="sf-item"><span class="k">\uD83D\uDE8C ' + esc(v.van) + '</span><span class="v">Pergi ' + v.pergi + ' · Balik ' + v.balik + '</span></div>'; }).join('') + '</div>';
    return h;
  }
  var LIST = { fresh: 'Pendaftaran baru, 7 hari lepas', fee: 'Yuran pendaftaran belum bayar' };
  function statusList() {
    var k = state.list, t = state.st; if (!t) return skeleton();
    var title = LIST[k] || (WARN[k] || [''])[0], l = k === 'fresh' ? t.reg.fresh : k === 'fee' ? t.reg.fee.list : wList(k);
    var h = '<h1 class="sf-large" style="font-size:24px;margin-bottom:4px">' + esc(title) + '</h1><div class="sf-muted" style="margin:0 4px 12px">' + esc(WARN[k] ? WARN[k][1] : l.length + ' orang') + '</div>';
    if (!l.length) return h + '<div class="sf-empty card"><b>Tiada</b>Semua okay.</div>';
    return h + '<div class="sf-group card">' + l.map(function (x) {
      var sub = k === 'fresh' ? x.status + ' · ' + niceDay(x.at) : k === 'fee' ? (x.kids || '') + ' · sejak ' + niceDay(x.at) : k === 'noVan' || k === 'noAddr' ? x.leg + ' · ' + x.parent : k === 'mismatch' ? 'Bil ' + rm(x.amount) + ' · yuran sekarang ' + rm(x.now) :
        k === 'stopped' ? 'Bil ' + rm(x.amount) + ' · berhenti: ' + x.kids.join(', ') : k === 'noBill' ? x.parent + ' · yuran ' + rm(x.fee) : x.parent;
      var tag = x.cid ? 'button class="sf-item tall press" data-fam="' + esc(x.cid) + '"' : x.id ? 'button class="sf-item tall press" data-stu="' + esc(x.id) + '"' : 'div class="sf-item tall"';
      return '<' + tag + '><span class="k"><span class="sf-name">' + esc(x.name || x.parent) + '</span><span class="sf-small">' + esc(sub) + '</span></span>' + (x.cid || x.id ? '<span class="chev">' + I.chev + '</span>' : '') + '</' + tag.split(' ')[0] + '>'; }).join('') + '</div>';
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
      return '<div class="ad-person"><b>' + esc(p.label) + '</b><a class="press" href="https://wa.me/' + esc(p.phone) + '" target="_blank" rel="noopener">' + I.wa + 'WhatsApp</a><a class="press" href="tel:+' + esc(p.phone) + '">' + I.phone + 'Telefon</a></div>'; }).join('') +
      (b && b.url && b.status !== 'paid' ? '<button class="ad-copy press" data-copy="' + esc(b.url) + '">' + I.link + 'Salin pautan bayaran</button>' : '') + '</div>';
    var finfo = infoRow('Alamat', d.address, mapLink(d.address)) + infoRow('Email', d.email) + infoRow('ID keluarga', d.cid);
    // Parent page (owner 31 Dec 2026): the family's own private link to salut.my/anak.
    if (d.parentLink) finfo += '<div class="sf-item tall"><span class="k"><span class="sf-small">Link van anak (untuk ibu bapa)</span><span class="sf-small" style="white-space:normal">Peribadi untuk keluarga ni sahaja</span>' +
      '<span class="ad-linkbtns"><a class="ad-map press" href="' + esc(d.parentLink) + '" target="_blank" rel="noopener">Buka link</a><button class="ad-map press" data-plink>' + I.link + 'Salin link</button><button class="ad-map press" data-preset>Tukar link</button></span></span></div>';
    if (finfo) h += '<div class="sf-section">Maklumat keluarga</div><div class="sf-group card">' + finfo + '</div>';
    // Tahap 3 (owner 26 Dec 2026): rebuild or cancel this month's unpaid bill from the app.
    if (b && b.inv && b.status !== 'paid') h += '<div class="sf-section">Bil ' + esc(monthName(b.month)) + '</div><div class="sf-group card">' +
      '<button class="sf-item tall press" data-billfix="betulkan"><span class="k"><span class="sf-name">Betulkan bil</span><span class="sf-small" style="white-space:normal">Kira semula ikut anak dan yuran sekarang, pautan baru, invois baru</span></span><span class="chev">' + I.chev + '</span></button>' +
      (b.url && b.status !== 'hold' ? '<button class="sf-item tall press" data-billresend><span class="k"><span class="sf-name">Hantar semula invois</span><span class="sf-small" style="white-space:normal">Bil dan pautan sama, invois WhatsApp dihantar sekali lagi ke parent</span></span><span class="chev">' + I.chev + '</span></button>' : '') +
      '<button class="sf-item tall press" data-billpaid><span class="k"><span class="sf-name">Tanda dah bayar (tunai / bank)</span><span class="sf-small" style="white-space:normal">Parent bayar terus: bil ditanda dibayar dan pautan Billplz dipadam</span></span><span class="chev">' + I.chev + '</span></button>' +
      '<button class="sf-item tall press" data-billfix="batal"><span class="k"><span class="sf-name" style="color:var(--no)">Batal bil</span><span class="sf-small" style="white-space:normal">Semua anak berhenti: pautan dipadam, tiada peringatan</span></span><span class="chev">' + I.chev + '</span></button></div>';
    // Bil susulan (owner 26 Dec 2026): no bill this month yet (registered or made Active after the 25th run).
    if (!d.bills.some(function (x) { return x.inv; })) h += '<div class="sf-section">Bil bulan ini</div><div class="sf-group card">' +
      '<button class="sf-item tall press" data-billnew><span class="k"><span class="sf-name">Buat bil susulan</span><span class="sf-small" style="white-space:normal">Belum ada bil bulan ini: bil, pautan bayaran dan invois WhatsApp dibuat sekali</span></span><span class="chev">' + I.chev + '</span></button></div>';
    // Pelarasan (Tahap A, owner 31 Dec 2026): a one-month +/- RM on that month's invoice only; the monthly fee stays.
    var pel = d.pelarasan || [];
    h += '<div class="sf-section">Pelarasan</div><div class="sf-group card">' + pel.map(function (x, i) {
      return '<div class="sf-item tall"><span class="ad-ic ' + (x.rm > 0 ? 'amber' : 'blue') + '">' + I.note + '</span><span class="k"><span class="sf-name">' + esc(monthName(x.month)) + ' · ' + (x.rm > 0 ? '+' : '−') + rm(Math.abs(x.rm)) + '</span>' +
        '<span class="sf-small" style="white-space:normal">' + esc(x.why) + '</span><span class="sf-small">' + esc([x.by, x.at].filter(Boolean).join(' · ')) + '</span></span>' +
        '<button class="ad-del press" data-pdel="' + i + '" aria-label="Padam pelarasan">' + I.x + '</button></div>'; }).join('') +
      '<button class="sf-item press" data-padd><span class="k" style="color:var(--teal);font-weight:700">+ Tambah pelarasan</span></button></div>';
    h += '<div class="sf-section">Nota</div><div class="sf-group card">' + (d.notes.length ? d.notes.slice().reverse().map(function (n) {
      return '<div class="sf-item tall"><span class="ad-ic amber">' + I.note + '</span><span class="k"><span class="sf-name" style="white-space:normal">' + esc(n.text) + '</span><span class="sf-small">' + esc(when(n.at)) + '</span></span></div>'; }).join('') : '') +
      '<button class="sf-item press" data-addnote><span class="k" style="color:var(--teal);font-weight:700">+ Tambah nota</span></button></div>';
    h += '<div class="sf-section">Anak</div><div class="sf-group card">' + d.kids.map(function (c) {
      var leg = function (n, l) { return l ? n + ' ' + esc(l.van) + ' · ' + esc(niceTime(l.time)) : ''; };
      return '<' + (c.id ? 'button data-stu="' + esc(c.id) + '" class="sf-item tall press"' : 'div class="sf-item tall"') + '><span class="k"><span class="sf-name">' + esc(c.name) + '</span><span class="sf-small">' + esc([c.school, c.session].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="sf-small">' + [leg('Pergi', c.pergi), leg('Balik', c.balik)].filter(Boolean).join('<br>') + '</span></span><span class="ad-rm">' + esc(/^[\d.]+$/.test(c.fee) ? rm(c.fee) : c.fee) + '</span>' + (c.id ? '<span class="chev">' + I.chev + '</span></button>' : '</div>'); }).join('') + '</div>';
    var word = { MONTHLY_INVOICE: 'Invois dihantar', DUE_DATE: 'Peringatan 5hb', OVERDUE: 'Peringatan 10hb', FINAL: 'Peringatan akhir', PAID: 'Resit dihantar' };
    var label = function (t) { if (/^ADMIN_/.test(t)) return 'Makluman bayaran ke admin'; var k = Object.keys(word).filter(function (w) { return t.indexOf(w) >= 0; })[0]; return word[k] || t; };
    // One line per message, with every number it went to (owner 26 Dec 2026: Bapa and Ibu each get the invoice, which
    // looked like a duplicate). Same kind, same result, within 10 minutes = one message.
    var sent = [];
    d.sent.filter(function (x) { return b && x.month === b.month; }).forEach(function (x) {
      var l = label(x.type), last = sent[sent.length - 1];
      if (last && last.l === l && last.ok === x.ok && Math.abs(new Date(x.at) - new Date(last.at)) <= 600000) { if (x.to && last.to.indexOf(x.to) < 0) last.to.push(x.to); return; }
      sent.push({ l: l, ok: x.ok, at: x.at, to: x.to ? [x.to] : [] });
    });
    if (sent.length) h += '<div class="sf-section">WhatsApp ' + esc(b ? shortMonth(b.month) : '') + '</div><div class="card ad-tl">' + sent.map(function (x) {
      return '<div class="t ' + (x.ok ? 'ok' : 'no') + '"><b>' + esc(x.l + (x.ok ? '' : ' (gagal)')) + '</b><div class="sf-small">' + esc(when(x.at)) + '</div>' +
        (x.to.length ? '<div class="sf-small">' + esc('Ke ' + x.to.join(', ')) + '</div>' : '') + '</div>'; }).join('') + '</div>';
    var others = d.bills.filter(function (x) { return !b || x.key !== b.key; });
    if (others.length) h += '<div class="sf-section">Bulan lain</div><div class="sf-group card">' + others.map(function (x) {
      return '<div class="sf-item"><span class="k">' + esc(monthName(x.month)) + '</span><span class="ad-rm">' + rm(x.amount) + '</span>' + pill(x.status === 'paid' ? 'paid' : x.status === 'hold' ? 'hold' : 'old') + '</div>'; }).join('') + '</div>';
    return h;
  }
  function feed() {
    var f = state.feed, top = '<div class="sf-muted" style="margin:4px 2px 0">' + esc(todayText()) + '</div><h1 class="sf-large">Aktiviti</h1><div class="sf-sub">14 hari lepas · dikemas kini setiap minit</div>';
    if (!f) return top + skeleton();
    if (!f.items.length) return top + '<div class="sf-empty card">Tiada aktiviti dalam 14 hari lepas.</div>';
    var icon = { paid: ['ok', I.check], reg: ['blue', I.user], sent: ['', I.chat], warn: ['amber', I.warn], error: ['no', I.warn], edit: ['', I.gear] }, groups = [], last = '';
    f.items.forEach(function (x) { var d = dayHead(x.at); if (d !== last) { groups.push([d, []]); last = d; } groups[groups.length - 1][1].push(x); });
    return top + groups.map(function (g) { return '<div class="sf-section">' + esc(g[0]) + '</div><div class="sf-group card">' + g[1].map(function (x) {
      var c = icon[x.kind] || icon.sent, tag = x.cid ? 'button' : 'div';
      return '<' + tag + ' class="sf-item tall' + (x.cid ? ' press' : '') + '"' + (x.cid ? ' data-fam="' + esc(x.cid) + '"' : '') + '><span class="ad-ic ' + c[0] + '">' + c[1] + '</span><span class="k"><span class="sf-name" style="white-space:normal">' + esc(x.text) + '</span><span class="sf-small">' + esc(when(x.at)) + '</span></span></' + tag + '>'; }).join('') + '</div>'; }).join('');
  }
  // ---------- Pelajar (Tahap 2, owner 21 Dec 2026): change fee, van and time, status; approve a registration ----------
  // Every change goes Isi → Semak (sebelum → selepas) → Simpan. The server refuses it if the sheet changed meanwhile.
  function stuList() { return (state.stus && state.stus.students) || []; }
  function pending() { return stuList().filter(function (s) { return s.status === 'Pending'; }); }
  function loadStudents(quiet) {
    return api('adm_students').then(function (r) { if (r.ok) { (r.students || []).forEach(function (s) { if (s.kelas0 === undefined) { s.kelas0 = s.kelas; s.kelas = kelasNow(s.kelas); } }); state.stus = r; state.stusAt = Date.now(); state.stusFail = false; } else { state.stusFail = !state.stus; if (!quiet) failed(r); } });
  }
  function money(n) { return n ? rm(n) : 'Belum ada yuran'; }
  function legWords(v, t) { return v || t ? [v || 'Belum ada van', t ? niceTime(t) : ''].filter(Boolean).join(' · ') : 'Tiada'; }
  function stuPill(s) {
    var m = { Active: ['ok', 'Active'], Pending: ['new', 'Menunggu'], Stop: ['no', 'Berhenti'], Hold: ['', 'Hold'], Rejected: ['', 'Ditolak'] }[s.status] || ['', s.status || '-'];
    return '<span class="sf-pill ' + m[0] + '">' + esc(m[1]) + '</span>';
  }
  // One row per child (owner 26 Dec 2026): a child with two records (e.g. SK in the morning, sekolah agama in the
  // afternoon) shows once. Same child = same name and same parent phone (or parent name when there is no phone).
  function stuKey(s) { return String(s.name || '').trim().toLowerCase().replace(/\s+/g, ' ') + '|' + (s.phone || String(s.parent || '').trim().toLowerCase()); }
  function twinsOf(s) { var k = stuKey(s); return stuList().filter(function (x) { return stuKey(x) === k; }).sort(function (a, b) { return String(a.session || '').localeCompare(String(b.session || '')) || a.id.localeCompare(b.id); }); }
  function inTab(s, want) { return s.status === want || (want === 'Stop' && s.status === 'Hold'); }
  // Search by keyword (owner 31 Dec 2026): name, parents, ID, school, class, session, address, area, van and pickup/drop points,
  // so "SK Jalan 3", "ABIM", "Seksyen 7" or "WKB" all work.
  function stuHay(s) {
    return [s.name, s.parent, s.father, s.mother, s.id, s.cid, s.school, s.kelas, s.session, s.address, s.area, s.vp, s.vb, s.from, s.to, s.trip]
      .filter(Boolean).join(' | ').toLowerCase().replace(/\s+/g, ' ');
  }
  function stuShown() {
    var q = state.sq.trim().toLowerCase().replace(/\s+/g, ' '), want = { active: 'Active', pending: 'Pending', stop: 'Stop' }[state.sf], seen = {}, out = [];
    // Hold pupils were in no tab at all (owner 26 Dec 2026): they show under Berhenti with their own Hold label.
    stuList().filter(function (s) { return inTab(s, want) && (!q || stuHay(s).indexOf(q) >= 0); }).forEach(function (s) {
      var k = stuKey(s); if (seen[k]) { seen[k].recs.push(s); return; }
      seen[k] = { first: s, recs: [s] }; out.push(seen[k]);
    });
    return out.map(function (g) {
      var all = twinsOf(g.first).filter(function (x) { return inTab(x, want); }), f = all[0] || g.first;
      return Object.assign({}, f, { recs: all, fee: all.reduce(function (t, x) { return t + (Number(x.fee) || 0); }, 0),
        school: all.map(function (x) { return x.school; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; }).join(' + ') });
    }).sort(function (a, b) { return want === 'Pending' ? b.at.localeCompare(a.at) : a.name.localeCompare(b.name); });
  }
  function stuListHtml() {
    var l = stuShown(), cut = l.slice(0, 60), none = state.sf === 'pending' && !state.sq;
    if (!l.length) return '<div class="sf-empty card"><b>' + (none ? 'Tiada pendaftaran menunggu' : 'Tiada pelajar dijumpai') + '</b>' + (none ? 'Pendaftaran baru akan keluar di sini.' : 'Cuba perkataan lain atau tukar tapisan.') + '</div>';
    return (state.sq.trim() ? '<div class="sf-muted" style="margin:2px 4px 8px">' + l.length + ' pelajar dijumpai</div>' : '') + '<div class="sf-list card">' + cut.map(function (s) {
      return '<button class="sf-row press ad-row" data-stu="' + esc(s.id) + '"><span class="sf-av" style="background:' + avColor(s.id) + '">' + esc(initials(s.name)) + '</span><span class="sf-rmain"><span class="sf-name">' + esc(s.name) + '</span>' +
        '<span class="sf-small">' + esc([s.kelas, s.school, s.recs && s.recs.length > 1 ? s.recs.length + ' sesi' : ''].filter(Boolean).join(' · ')) + '</span></span><span class="ad-right"><span class="ad-rm">' + (s.fee ? rm(s.fee) : '-') + '</span>' + stuPill(s) + '</span></button>'; }).join('') + '</div>' +
      (l.length > cut.length ? '<div class="sf-muted" style="text-align:center;margin:10px 0">' + (l.length - cut.length) + ' lagi. Taip untuk cari.</div>' : '');
  }
  function students() {
    var head = '<div class="sf-muted" style="margin:4px 2px 0">' + esc(todayText()) + '</div><h1 class="sf-large">Pelajar</h1>';
    if (!state.stus) return head + '<div class="sf-sub">Memuat senarai…</div>' + (state.stusFail ? '<div class="sf-empty card"><b>Senarai tidak dapat dimuat</b>Semak internet, kemudian tekan tab Pelajar sekali lagi.</div>' : skeleton());
    var n = function (x) { var k = {}; stuList().forEach(function (s) { if (inTab(s, x)) k[stuKey(s)] = 1; }); return Object.keys(k).length; };
    return head + '<div class="sf-sub">' + n('Active') + ' pelajar Active</div><div class="sf-search">' + I.search + '<input class="sf-input" type="search" data-sq placeholder="Nama, sekolah, kawasan atau van" aria-label="Cari pelajar" value="' + esc(state.sq) + '" autocomplete="off">' +
      '<button type="button" class="sf-clear" data-sclear aria-label="Padam carian"' + (state.sq ? '' : ' hidden') + '><svg viewBox="0 0 24 24"><path d="M8 8l8 8M16 8l-8 8"/></svg></button></div>' +
      '<div class="ad-chips">' + [['active', 'Active', n('Active')], ['pending', 'Menunggu', n('Pending')], ['stop', 'Berhenti', n('Stop')]].map(function (c) {
        return '<button class="ad-chip' + (state.sf === c[0] ? ' on' : '') + '" data-schip="' + c[0] + '">' + c[1] + ' ' + c[2] + '</button>'; }).join('') + '</div><div data-slist>' + stuListHtml() + '</div>';
  }
  function stuOf(id) { return stuList().filter(function (s) { return s.id === id; })[0]; }
  function student() {
    var s = stuOf(state.stu); if (!s) return state.stus || state.stusFail ? '<div class="sf-empty card"><b>Pelajar tidak dapat dibuka</b>Tekan Kembali dan cuba lagi.</div>' : skeleton();
    var recs = twinsOf(s), many = recs.length > 1;
    var line = function (r, k, v, act) {
      return '<' + (act ? 'button class="sf-item tall press" data-edit="' + act + '" data-sid="' + esc(r.id) + '"' : 'div class="sf-item tall"') + '><span class="k"><span class="sf-small">' + esc(k) + '</span><span class="sf-name" style="white-space:normal">' + esc(v) + '</span></span>' +
        (act ? '<span class="ad-edit">Ubah</span>' : '') + '</' + (act ? 'button' : 'div') + '>'; };
    var h = '<div class="sf-profile card"><div class="sf-av ad-face" data-stuphoto="' + esc(s.id) + '" style="background-color:' + avColor(s.id) + '">' + esc(initials(s.name)) + '</div><div><b style="font-size:17px">' + esc(s.name) + '</b><div class="sf-small" style="white-space:normal">' +
      esc(many ? [s.kelas, recs.length + ' sesi'].filter(Boolean).join(' · ') : [s.kelas, s.school, s.session].filter(Boolean).join(' · ')) + '</div>' + (many ? '' : '<div style="margin-top:6px">' + stuPill(s) + '</div>') + '</div></div>';
    // Perjalanan (owner 1 Jan 2027): trip type and pickup/drop under the address, one line per session for two-session pupils.
    var tripOf = function (r) {
      var ty = String(r.trip || '').toLowerCase().replace(/^\w/, function (c) { return c.toUpperCase(); });
      return [ty, [r.from ? 'Pergi: ' + r.from : '', r.to ? 'Balik: ' + r.to : ''].filter(Boolean).join('\n')].filter(Boolean).join('\n');
    };
    var trips = many ? recs.map(function (r) { var x = tripOf(r); return x ? [r.session ? 'Sesi ' + String(r.session).toLowerCase() : '', r.school].filter(Boolean).join(' · ') + '\n' + x : ''; }).filter(Boolean).join('\n\n') : tripOf(s);
    var tripRow = trips ? '<div class="sf-item tall"><span class="k"><span class="sf-small">Perjalanan' + (many ? ' (' + recs.length + ' sesi)' : '') + '</span><span class="sf-name" style="white-space:pre-line">' + esc(trips) + '</span></span></div>' : '';
    var info = infoRow('Alamat rumah', s.address, mapLink(s.address)) + tripRow +
      infoRow('Kawasan', s.area) + infoRow('Catatan ibu bapa', s.notes) + (s.status === 'Pending' ? infoRow('Tarikh mula diminta', s.reqStart ? niceDay(s.reqStart) : '') : '');
    h += '<button class="sf-textbtn ad-reject" data-photodel="' + esc(s.id) + '" hidden style="margin:2px 0 0">Padam gambar profil</button>';
    if (info) h += '<div class="sf-section">Maklumat pelajar</div><div class="sf-group card">' + info + '</div>';
    recs.forEach(function (r) {
      var can = r.status === 'Active' || r.status === 'Stop', title = many ? esc([r.session ? 'Sesi ' + String(r.session).toLowerCase() : '', r.school].filter(Boolean).join(' · ')) + ' ' + stuPill(r) : '';
      if (r.status === 'Pending') {
        h += (r.dup ? '<div class="sf-alert" style="margin:10px 0">' + I.warn + '<span>' + esc(r.dup) + '</span></div>' : '') +
          '<div class="sf-section">' + (title || 'Pendaftaran baru') + '</div><div class="sf-group card">' + line(r, 'Tarikh daftar', when(r.at)) + line(r, 'Yuran pendaftaran RM10', r.regFee || 'Tiada bil') + line(r, 'Sekolah dan perjalanan', infoWords(r), 'info') + '</div>' +
          '<button class="sf-btn press" data-edit="approve" data-sid="' + esc(r.id) + '" style="margin-top:14px">Luluskan</button><button class="sf-textbtn ad-reject" data-edit="reject" data-sid="' + esc(r.id) + '">Tolak pendaftaran</button>';
      } else {
        h += '<div class="sf-section">' + (title || 'Yuran, van dan status') + '</div><div class="sf-group card">' + line(r, 'Sekolah dan perjalanan', infoWords(r), can && 'info') + line(r, 'Yuran sebulan', money(r.fee), can && 'fee') +
          line(r, 'Pergi' + (r.from ? ' (' + r.from + ')' : ''), legWords(r.vp, r.mp), can && 'van') + line(r, 'Balik' + (r.to ? ' (' + r.to + ')' : ''), legWords(r.vb, r.mb), can && 'van') +
          line(r, 'Status', { Active: 'Active', Stop: 'Berhenti' }[r.status] || r.status, can && 'status') + line(r, 'Tarikh mula', r.start ? niceDay(r.start) : '-', can && 'start') +
          (r.special ? line(r, 'Jadual khas', r.special + (r.specialBad ? ' (ada bahagian yang tak dapat dibaca: semak format)' : '')) : '') + line(r, 'ID pelajar', r.id) + '</div>' +
          (can ? '' : '<div class="sf-muted" style="margin:10px 4px">Pelajar dengan status ini diubah dalam sheet.</div>');
      }
    });
    var total = recs.filter(function (r) { return r.status === 'Active'; }).reduce(function (t, r) { return t + (Number(r.fee) || 0); }, 0);
    if (many && total) h += '<div class="sf-muted" style="margin:10px 4px">Jumlah yuran sebulan: ' + rm(total) + '</div>';
    // Penjaga (owner 26 Dec 2026): father, mother and family ID; the contact buttons are on the family page.
    var fam = s.cid ? '<button class="sf-item tall press" data-stufam="' + esc(s.cid) + '"><span class="k"><span class="sf-small">ID keluarga</span><span class="sf-name">' + esc(s.cid) + '</span></span><span class="chev">' + I.chev + '</span></button>' : '';
    var who = s.father !== undefined || s.mother !== undefined ? line(s, 'Bapa', s.father || '-') + line(s, 'Ibu', s.mother || '-') : line(s, 'Nama', s.parent || '-');
    return h + '<div class="sf-section">Penjaga</div><div class="sf-group card">' + who + (s.phone ? infoRow('Telefon', '+' + s.phone) : '') + infoRow('Email', s.email) + fam + (many ? '' : line(s, 'ID pelajar', s.id)) + '</div>';
  }
  // Class by school year (owner 31 Dec 2026): the class the parent registered is for the 2027 school year; each new school
  // year moves it up one (Darjah 6 -> Tingkatan 1, "5 tahun" -> "6 tahun"), never by the child's birthday.
  function kelasNow(k) {
    var y = Math.max(new Date().getFullYear(), 2027) - 2027, m; if (!y || !k) return k;
    if ((m = /^darjah\s*(\d)/i.exec(k))) { var n = +m[1] + y; return n <= 6 ? 'Darjah ' + n : n <= 11 ? 'Tingkatan ' + (n - 6) : 'Tamat sekolah'; }
    if ((m = /^tingkatan\s*(\d)/i.exec(k))) { var f = +m[1] + y; return f <= 5 ? 'Tingkatan ' + f : 'Tamat sekolah'; }
    if ((m = /^(\d)\s*tahun/i.exec(k))) { var a = +m[1] + y; return a <= 6 ? a + ' tahun' : 'Darjah ' + (a - 6); }
    return k;
  }
  // Tahap A (owner 31 Dec 2026): the details that were only in the sheet.
  function mapLink(addr) { return addr ? '<a class="ad-map press" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(addr) + '" target="_blank" rel="noopener">' + I.pin + 'Buka peta</a>' : ''; }
  function infoRow(k, v, extra) { return v ? '<div class="sf-item tall"><span class="k"><span class="sf-small">' + esc(k) + '</span><span class="sf-name" style="white-space:normal">' + esc(v) + '</span>' + (extra || '') + '</span></div>' : ''; }
  // ---------- child photos (31 Dec 2026) ----------
  var PHOTO = {};   // approved photos already fetched, by pupil ID (kept in memory only)
  function photos() {
    var L = state.photoList; if (!L) { api('adm_photos').then(function (r) { if (!r.ok) return failed(r); state.photoList = r.photos; render(); }); return skeleton(); }
    var h = '<div class="sf-muted" style="margin:2px 2px 10px">' + (L.length ? L.length + ' gambar baru belum ditengok' : 'Tiada gambar baru') + '</div>';
    if (!L.length) return h + '<div class="sf-empty card"><b>Semua dah ditengok</b>Gambar baru dari ibu bapa akan muncul di sini.</div>';
    return h + L.map(function (x, i) {
      return '<div class="card ad-photo"><div class="ad-photo-img" style="background-image:url(' + x.img + ')"></div><div class="sf-name" style="white-space:normal;text-align:center">' + esc(x.name) + '</div>' +
        '<div class="sf-small" style="text-align:center">' + esc([x.parent, when(x.at)].filter(Boolean).join(' · ')) + '' + '</div>' +
        '<div class="sf-sheet-btns"><button class="sf-sbtn danger press" data-prev-no="' + i + '">Padam</button><button class="sf-sbtn main press" data-prev-ok="' + i + '">OK</button></div></div>'; }).join('') +
      '<div class="sf-muted" style="margin:10px 4px">Gambar ni dah jadi gambar profil dalam app awak dan app driver. Tekan OK kalau gambar betul. Padam kalau bukan muka budak tu atau tak sesuai.</div>';
  }
  function photoReview(i, yes) {
    var x = state.photoList[i]; if (!x) return;
    if (!yes && !confirm('Padam gambar ' + x.name + '? Gambar akan hilang dari app driver.')) return;
    loadOn(yes ? 'Menyimpan…' : 'Memadam…');
    api('adm_photo_review', { row: x.row, id: x.id, ok: yes }).then(function (r) {
      loadOff();
      if (r.ok) { state.photoList = r.photos; if (state.st) state.st.photos = r.photos.length; if (!yes) PHOTO[x.id] = ''; toast(yes ? 'Gambar ditanda OK' : 'Gambar dipadam'); render(); return; }
      if (r.error === 'CHANGED') { state.photoList = null; toast('Senarai dah berubah. Dimuat semula.'); render(); return; }
      failed(r);
    });
  }
  function photoFill() {   // the approved photo on the pupil page, fetched once
    var el = app.querySelector('[data-stuphoto]'); if (!el) return; var id = el.dataset.stuphoto;
    var put = function (img) { if (img && el.isConnected) { el.innerHTML = ''; el.style.backgroundImage = 'url(' + img + ')'; el.classList.add('has-photo');
      var b = app.querySelector('[data-photodel]'); if (b) b.hidden = false; } };
    if (PHOTO[id] !== undefined) return put(PHOTO[id]);
    api('adm_photo', { id: id }).then(function (r) { if (r.ok) { PHOTO[id] = r.img || ''; put(PHOTO[id]); } });
  }
  function openStudent(id) { scrolls.push(app.scrollTop); state.stu = id; render('push'); app.scrollTop = 0; if (!stuOf(id)) loadStudents().then(function () { render(); }); }

  // ----- the forms -----
  function pick(id, label, list, val, none) {
    var l = val && list.indexOf(val) < 0 ? [val].concat(list) : list;
    return '<div class="sf-field"><label for="' + id + '">' + label + '</label><select class="sf-input ad-select" id="' + id + '"><option value="">' + none + '</option>' + l.map(function (x) {
      return '<option value="' + esc(x) + '"' + (x === val ? ' selected' : '') + '>' + esc(/ (am|pm)$/.test(x) ? niceTime(x) : x) + '</option>'; }).join('') + '</select></div>';
  }
  function vanFields(s) {
    var o = state.stus;
    return '<div class="ad-two">' + pick('eVp', 'Van pergi', o.vans, s.vp, 'Tiada van') + pick('eMp', 'Masa pergi', o.pergi, s.mp, 'Tiada') + pick('eVb', 'Van balik', o.vans, s.vb, 'Tiada van') + pick('eMb', 'Masa balik', o.balik, s.mb, 'Tiada') + '</div>';
  }
  function feeField(s) { return '<div class="sf-field"><label for="eFee">Yuran sebulan (RM)</label><input class="sf-input" id="eFee" type="text" inputmode="decimal" autocomplete="off" placeholder="Contoh: 120" value="' + (s.fee || '') + '"></div>'; }
  function val(id) { var e = document.getElementById(id); return e ? e.value.trim() : ''; }
  function defaultStart() {
    var t = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }, d = t.getFullYear() + '-' + p(t.getMonth() + 1) + '-' + p(t.getDate());
    return d < '2027-01-04' ? '2027-01-04' : d;
  }
  // Sekolah dan perjalanan (owner 2 Jan 2027): school, class, session, trip type and pickup / drop points.
  function infoWords(r) { return [r.school, [r.kelas, r.session].filter(Boolean).join(' · '), String(r.trip || '').toLowerCase().replace(/^\w/, function (c) { return c.toUpperCase(); }),
    r.from ? 'Pergi: ' + r.from : '', r.to ? 'Balik: ' + r.to : ''].filter(Boolean).join(' · '); }
  function infoSheet(s, keep) {
    var o = state.stus, f = keep || {}, split = function (v) { var p = String(v || '').split(/\s*(?:→|->)\s*/); return [p[0] || '', p[1] || '']; };
    var fp = split(s.from), bp = split(s.to), val = function (k, d) { return f[k] !== undefined ? f[k] : d; };
    var sel = function (id, label, list, cur) { list = (list || []).slice(); if (cur && list.indexOf(cur) < 0) list.unshift(cur);
      return '<div class="sf-field"><label for="' + id + '">' + label + '</label><select class="sf-input" id="' + id + '"><option value="">Pilih</option>' +
        list.map(function (x) { return '<option' + (x === cur ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select></div>'; };
    var kelasList = ['Darjah 1', 'Darjah 2', 'Darjah 3', 'Darjah 4', 'Darjah 5', 'Darjah 6', 'Tingkatan 1', 'Tingkatan 2', 'Tingkatan 3', 'Tingkatan 4', 'Tingkatan 5', '4 tahun', '5 tahun', '6 tahun'];
    var body = sel('iSch', 'Sekolah', o.schools, val('school', s.school)) + '<div class="ad-two">' + sel('iKel', 'Kelas', kelasList, val('kelas', s.kelas)) + sel('iSes', 'Sesi', o.sessions, val('session', s.session)) + '</div>' +
      sel('iTrip', 'Perjalanan', o.trips, val('trip', String(s.trip || '').toUpperCase())) +
      '<div data-ipg><div class="sf-small" style="margin:6px 2px">Pergi</div><div class="ad-two">' + sel('iFa', 'Dari', o.points, val('fa', fp[0])) + sel('iFb', 'Ke', o.points, val('fb', fp[1])) + '</div></div>' +
      '<div data-ibl><div class="sf-small" style="margin:6px 2px">Balik</div><div class="ad-two">' + sel('iBa', 'Dari', o.points, val('ba', bp[0])) + sel('iBb', 'Ke', o.points, val('bb', bp[1])) + '</div></div>';
    var g = function (id) { return document.getElementById(id).value; };
    sheet('Sekolah dan perjalanan', '<div class="sf-muted" style="margin:0 0 4px">' + esc(s.name) + '</div>' + body + '<div class="sf-error" data-eerr hidden></div>', [['Batal', closeSheet, 'sec'], ['Semak', function () {
      var set = { school: g('iSch'), kelas: g('iKel'), session: g('iSes'), trip: g('iTrip'), fa: g('iFa'), fb: g('iFb'), ba: g('iBa'), bb: g('iBb') };
      var e = document.querySelector('[data-eerr]'), bad = function (m) { e.textContent = m; e.hidden = false; };
      if (!set.school || !set.kelas || !set.session || !set.trip) return bad('Pilih sekolah, kelas, sesi dan perjalanan.');
      if (/PERGI/.test(set.trip) && (!set.fa || !set.fb || set.fa === set.fb)) return bad('Pilih tempat ambil dan hantar untuk Pergi.');
      if (/BALIK/.test(set.trip) && (!set.ba || !set.bb || set.ba === set.bb)) return bad('Pilih tempat ambil dan hantar untuk Balik.');
      review('info', s, set);
    }, 'main']]);
    var trip = document.getElementById('iTrip'), show = function () { var v = trip.value; document.querySelector('[data-ipg]').hidden = !/PERGI/.test(v); document.querySelector('[data-ibl]').hidden = !/BALIK/.test(v); };
    trip.onchange = show; show();
  }
  function editSheet(kind, id, keep) {
    var s = stuOf(id); if (!s) return; var f = Object.assign({}, s, keep || {}), next = monthName(state.stus.next);
    if (kind === 'info') return infoSheet(s, keep);
    if (kind === 'status') return review(kind, s, { status: s.status === 'Active' ? 'Stop' : 'Active' });
    if (kind === 'reject') return review(kind, s, {});
    // Tarikh mula (owner 1 Jan 2027)
    if (kind === 'start') return sheet('Tukar tarikh mula', '<div class="sf-muted" style="margin:0 0 4px">' + esc(s.name) + '</div><div class="sf-field"><label for="eStart">Tarikh mula</label><input class="sf-input" id="eStart" type="date" min="2026-01-01" max="2029-12-31" value="' + esc(f.start || defaultStart()) + '"></div><div class="sf-error" data-eerr hidden></div>',
      [['Batal', closeSheet, 'sec'], ['Semak', function () {
        var v = val('eStart'), e = document.querySelector('[data-eerr]'), bad = function (m) { e.textContent = m; e.hidden = false; };
        if (!/^20\d\d-\d\d-\d\d$/.test(v)) return bad('Pilih tarikh mula.');
        if (v === s.start) return bad('Tarikh mula masih sama.');
        review(kind, s, { start: v });
      }, 'main']]);
    var body = (kind === 'van' ? '' : feeField(f)) + (kind === 'fee' ? '' : vanFields(f)) +
      (kind === 'approve' ? '<div class="sf-field"><label for="eStart">Tarikh mula</label><input class="sf-input" id="eStart" type="date" min="2027-01-01" max="2027-12-31" value="' + esc(f.start || defaultStart()) + '"></div>' : '');
    sheet({ fee: 'Tukar yuran', van: 'Tukar van dan masa', approve: 'Luluskan pendaftaran' }[kind], '<div class="sf-muted" style="margin:0 0 4px">' + esc(s.name) + (kind === 'fee' ? ' · bermula bil ' + next : '') + '</div>' + body + '<div class="sf-error" data-eerr hidden></div>', [['Batal', closeSheet, 'sec'], ['Semak', function () {
      var set = {}, bad = function (m) { var e = document.querySelector('[data-eerr]'); e.textContent = m; e.hidden = false; };
      if (kind !== 'van') { var raw = val('eFee').replace(/^rm\s*/i, ''); if (!/^\d{1,4}(\.\d{1,2})?$/.test(raw) || !(+raw > 0)) return bad('Isi yuran dalam nombor, contohnya 120.'); set.fee = +raw; }
      if (kind !== 'fee') { set.vp = val('eVp'); set.mp = val('eMp'); set.vb = val('eVb'); set.mb = val('eMb'); if ((set.vp && !set.mp) || (set.vb && !set.mb)) return bad('Pilih masa untuk van yang dipilih.'); }
      if (kind === 'approve') { set.start = val('eStart'); if (!/^2027-/.test(set.start)) return bad('Pilih tarikh mula dalam tahun 2027.'); if (!set.mp && !set.mb) return bad('Pilih sekurang-kurangnya satu masa, pergi atau balik.'); }
      if (kind === 'fee' && set.fee === s.fee) return bad('Yuran masih sama.');
      if (kind === 'van' && [set.vp, set.mp, set.vb, set.mb].join('|') === [s.vp, s.mp, s.vb, s.mb].join('|')) return bad('Van dan masa masih sama.');
      review(kind, s, set);
    }, 'main']]);
  }
  // The last step always says what changes, from what to what, and what it does to the bills.
  function review(kind, s, set) {
    var next = state.stus.next, rows = [], add = function (k, a, b) { if (a !== b) rows.push([k, a, b]); };
    if (set.fee !== undefined) add('Yuran sebulan', money(s.fee), rm(set.fee));
    if (set.mp !== undefined) { add('Pergi', legWords(s.vp, s.mp), legWords(set.vp, set.mp)); add('Balik', legWords(s.vb, s.mb), legWords(set.vb, set.mb)); }
    if (kind === 'status') add('Status', s.status === 'Active' ? 'Active' : 'Berhenti', set.status === 'Active' ? 'Active' : 'Berhenti');
    if (kind === 'approve') { add('Tarikh mula', '-', niceDay(set.start)); add('Status', 'Menunggu', 'Active'); }
    if (kind === 'start') add('Tarikh mula', s.start ? niceDay(s.start) : '-', niceDay(set.start));
    if (kind === 'reject') add('Status', 'Menunggu', 'Ditolak');
    if (kind === 'info') {
      var pg = /PERGI/.test(set.trip) ? set.fa + ' → ' + set.fb : '', bl = /BALIK/.test(set.trip) ? set.ba + ' → ' + set.bb : '';
      add('Sekolah', s.school || '-', set.school); add('Kelas', s.kelas || '-', set.kelas); add('Sesi', s.session || '-', set.session);
      add('Perjalanan', String(s.trip || '-').toUpperCase(), set.trip); add('Pergi', s.from || '-', pg || '-'); add('Balik', s.to || '-', bl || '-');
    }
    var sm = set.start ? set.start.slice(0, 7) : '', first = sm > next ? sm : next, say = {
      fee: 'Bermula bil ' + monthName(next) + '. Bil yang dah keluar tak berubah.',
      van: 'Senarai pemandu bertukar terus. Yuran tak berubah.',
      status: set.status === 'Stop' ? 'Tiada bil baru mulai ' + monthName(next) + ', dan nama dia keluar daripada senarai pemandu. Bil lama kekal. Kalau semua anak keluarga ini berhenti, peringatan untuk bil lama pun berhenti.'
        : 'Dia masuk semula dalam senarai pemandu dan bil, mulai ' + monthName(next) + '.',
      approve: 'Bil pertama: ' + monthName(first) + '.' + (sm && sm < next ? ' Bil ' + monthName(sm) + ' dah keluar tanpa dia. Kalau nak bil bulan itu juga, buat dalam sheet.' : ''),
      start: 'Bil yang dah keluar tak berubah. Kalau tarikh mula baru lepas bulan bil yang dah keluar, betulkan atau batalkan bil tu di halaman keluarga.',
      info: 'Yuran, bil, van dan masa tak berubah (ubah van di baris van kalau perlu). Senarai laluan ikut maklumat baru bila dikemas kini.',
      reject: 'Dia tak akan dibil dan tak masuk senarai pemandu.' + (/^Dibayar$/i.test(s.regFee) ? ' Yuran pendaftaran RM10 dah dibayar, jadi fikirkan bayaran balik.' : '')
    }[kind];
    var warn = set.fee !== undefined && s.fee && (set.fee > s.fee * 2 || set.fee < s.fee / 2) ? 'Yuran berubah lebih dua kali ganda. Pastikan nombor betul.'
      : kind === 'approve' && !/^(Dibayar|Dikecualikan)$/i.test(s.regFee) ? 'Yuran pendaftaran RM10 belum dibayar.' : '';
    var yes = { status: set.status === 'Stop' ? 'Berhentikan' : 'Aktifkan', approve: 'Luluskan', reject: 'Tolak' }[kind] || 'Simpan';
    sheet('Betul ke?', '<div class="sf-muted" style="margin:0 0 8px">' + esc(s.name) + '</div><div class="sf-group card">' + rows.map(function (r) {
      return '<div class="sf-item tall"><span class="k"><span class="sf-small">' + r[0] + '</span>' + (r[1] === '-' ? '' : '<span class="ad-was">' + esc(r[1]) + '</span>') + '<span class="sf-name" style="white-space:normal">' + esc(r[2]) + '</span></span></div>'; }).join('') + '</div>' +
      (warn ? '<div class="sf-alert" style="margin-top:10px">' + I.warn + '<span>' + warn + '</span></div>' : '') +
      '<div class="sf-muted" style="margin:10px 2px 0">' + esc(say) + ' Parent tak dimaklumkan secara automatik.</div><div class="sf-error" data-eerr hidden></div>',
      [['Kembali', function () { if (kind === 'status' || kind === 'reject') closeSheet(); else if (kind === 'info') infoSheet(s, set); else editSheet(kind, s.id, kind === 'start' ? { start: set.start } : set); }, 'sec'], [yes, function () { save(kind, s, set, yes); }, kind === 'reject' || set.status === 'Stop' ? 'danger' : 'main']]);
  }
  function save(kind, s, set, yes) {
    var btns = document.querySelectorAll('[data-sheet] [data-b]'), err = document.querySelector('[data-eerr]');
    btns.forEach(function (b) { b.disabled = true; }); btns[1].textContent = 'Menyimpan…'; err.hidden = true; loadOn({ approve: 'Meluluskan…', reject: 'Menolak…' }[kind] || 'Menyimpan…');
    var show = function (m) { loadOff(); btns.forEach(function (b) { b.disabled = false; }); btns[1].textContent = yes; err.textContent = m; err.hidden = false; };
    var done = function () { closeSheet(); toast({ approve: 'Pendaftaran diluluskan', reject: 'Pendaftaran ditolak' }[kind] || 'Perubahan disimpan'); render(); };
    api('adm_edit', { id: s.id, kind: kind, set: set, sig: s.sig }).then(function (r) {
      // The list may have been refreshed while the form was open, so update the copy on screen too, and draw again once
      // the fresh list is in (owner test 26 Dec 2026: the saved time showed only after reopening the pupil).
      if (r.ok) { Object.assign(s, r.now); var cur = stuOf(s.id); if (cur && cur !== s) Object.assign(cur, r.now); done();
        loadStudents(true).then(function () { if (!document.querySelector('[data-sheet]')) render(); }); setTimeout(function () { load(true); }, 1500); return; }
      if (r.error === 'AUTH' || r.error === 'NOT_BILL_ADMIN') { closeSheet(); return failed(r); }
      if (r.error === 'CHANGED') return loadStudents(true).then(function () { closeSheet(); toast(ERR.CHANGED); render(); });
      // No answer does not mean it was not saved: look before trying again.
      if (r.error === 'NETWORK' || r.error === 'UPSTREAM') return loadStudents(true).then(function () { var n = stuOf(s.id); if (n && n !== s && n.sig !== s.sig) done(); else show(ERR[r.error]); });
      show(ERR[r.error] || 'Tidak berjaya. Cuba lagi.');
    });
  }

  // ---------- payment notifications with the app closed (only inside Salut Transport, whose service worker shows them) ----------
  var VAPID = 'BI7zwtaFTA1ZWUv5y2D7JQMbrj21uKDSNnj_qijaSKAdpkKMDvwPNr7t_-pxSjioRQEd9QKRCk63f9kaQUcYZ5Q';
  function canPush() { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window; }
  function payPush(on) {
    if (DEMO) return Promise.resolve();
    return navigator.serviceWorker.ready.then(function (reg) { return reg.pushManager.getSubscription().then(function (sub) {
      if (sub || !on) return sub;
      return (Notification.permission === 'granted' ? Promise.resolve('granted') : Notification.requestPermission()).then(function (p) {
        if (p !== 'granted') throw new Error('DENIED'); return reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: unb64(VAPID) }); });
    }); }).then(function (sub) { return sub ? api('adm_push', { on: on, sub: sub.toJSON() }) : { ok: true }; }).then(function (r) { if (!r.ok) throw new Error(r.error); });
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
      (U ? '<div class="sf-section">Notifikasi</div><div class="sf-group card sf-settings">' + (canPush() ? sw('payPush', '💰 Bayaran masuk', SET.payPush) + '<div class="sf-setrow"><div class="sf-muted" style="margin:0">Sampai walaupun app ditutup, lebih kurang 5 minit selepas bayaran direkod.</div></div>'
        : '<div class="sf-setrow"><div class="sf-muted" style="margin:0">Untuk notifikasi, buka app dari ikon di skrin utama.</div></div>') + '</div>' : '') +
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
  function closeSheet() { loadOff(); var el = document.querySelector('[data-sheet]'); if (el) el.remove(); }
  // ---------- betulkan / batal bil (Tahap 3) ----------
  function billRun(inv, action, cid) {
    return api('adm_bill_start', cid ? { cid: cid, action: action } : { invoice: inv, action: action }).then(function (s) {
      if (!s.ok) return s;
      return api('adm_bill_run', { key: s.key }).then(function (r) { r.key = r.key || s.key; return r; });
    }).then(function (r) {
      if (r.result) return r.result;
      if (!r.key || (!r.ok && r.error !== 'UPSTREAM' && r.error !== 'NETWORK')) return r;   // refused: nothing to wait for
      var tries = 0;
      return new Promise(function (done) {
        (function ask() {
          setTimeout(function () { api('adm_bill_status', { key: r.key }).then(function (q) {
            if (q.ok && q.done) return done(q.result || { ok: false, error: 'FAILED' });
            if (++tries >= 20) return done({ ok: false, error: 'SLOW' }); ask(); }); }, 3000);
        })();
      });
    });
  }
  var BILL_ERR = { PAID: 'Bil ni dah dibayar. Tiada apa diubah.', NO_ACTIVE: 'Tiada anak Active dalam keluarga ni. Guna Batal bil.', NO_BILL: 'Bil tak dijumpai dalam bulan semasa.',
    SLOW: 'Masih diproses. Buka keluarga ni semula sebentar lagi untuk semak.', UPSTREAM: 'Tak pasti siap atau tidak. Buka keluarga ni semula sebentar lagi untuk semak.', NETWORK: 'Tiada sambungan internet.',
    HAS_BILL: 'Keluarga ni dah ada bil bulan ini. Guna Betulkan bil.', NO_FAMILY: 'Keluarga tak dijumpai.', TEST_MODE: 'Sistem dalam Test Mode. Tiada bil dibuat.' };
  function billMsg(r) { return BILL_ERR[r.error] || r.message || 'Tidak berjaya. Cuba lagi.'; }
  function billFix(action) {
    var d = state.famData, b = d && d.bills.filter(function (x) { return x.inv && x.status !== 'paid'; })[0]; if (!b) return;
    var after = function () { openFamily(state.fam); load(true); };
    if (action === 'batal') return sheet('Batal bil ' + monthName(b.month) + '?', '<div class="sf-muted" style="margin:0 0 8px">' + esc(d.parent) + ' · ' + rm(b.amount) + '</div>' +
      '<div class="sf-muted" style="margin:0 0 4px">Pautan bayaran dipadam, jadi parent tak boleh bayar bil ni lagi. Bil ditanda Hold dan tiada peringatan dihantar. Parent tak dimaklumkan secara automatik.</div>' +
      '<div class="sf-alert" style="margin-top:10px">' + I.warn + '<span>Guna ini bila semua anak berhenti. Kalau seorang sahaja berhenti, guna Betulkan bil.</span></div>',
      [['Kembali', closeSheet, 'sec'], ['Batalkan bil', function () { busy('Membatalkan…'); billRun(b.inv, 'batal').then(function (r) { closeSheet(); toast(r.ok ? 'Bil dibatalkan' : billMsg(r)); after(); }); }, 'danger']]);
    sheet('Betulkan bil ' + monthName(b.month), '<div class="sf-muted" data-billbody>Menyemak anak dan yuran sekarang…</div>', [['Kembali', closeSheet, 'sec']]);
    billRun(b.inv, 'semak').then(function (r) {
      if (!document.querySelector('[data-billbody]')) return;
      if (!r.ok) return sheet('Betulkan bil', '<div class="sf-muted">' + esc(billMsg(r)) + '</div>', [['Tutup', closeSheet, 'sec']]);
      if (r.same) return sheet('Bil dah betul', '<div class="sf-muted">' + rm(r.oldAmount) + ' untuk ' + esc(r.oldKids.replace(/\n/g, ', ')) + '. Tiada perubahan diperlukan.</div>', [['Tutup', closeSheet, 'sec']]);
      sheet('Betul ke?', '<div class="sf-muted" style="margin:0 0 8px">' + esc(d.parent) + '</div><div class="sf-group card">' +
        '<div class="sf-item tall"><span class="k"><span class="sf-small">Sekarang</span><span class="sf-name" style="text-decoration:line-through;color:var(--muted)">' + rm(r.oldAmount) + '</span><span class="sf-small" style="white-space:normal">' + esc(r.oldKids.replace(/\n/g, ', ')) + '</span></span></div>' +
        '<div class="sf-item tall"><span class="k"><span class="sf-small">Selepas</span><span class="sf-name">' + rm(r.newAmount) + '</span><span class="sf-small" style="white-space:normal">' + esc(r.newKids.replace(/\n/g, ', ')) + '</span></span></div></div>' +
        '<div class="sf-muted" style="margin:10px 4px 0">Pautan bayaran lama dipadam, pautan baru dibuat, dan invois baru dihantar ke WhatsApp parent. Nombor invois kekal.</div>',
        [['Kembali', closeSheet, 'sec'], ['Betulkan & hantar invois', function () { busy('Membetulkan…'); billRun(b.inv, 'betulkan').then(function (x) {
          closeSheet(); toast(x.ok ? (x.same ? 'Bil dah betul' : 'Bil diganti ' + rm(x.newAmount) + (x.invoiceSent ? ', invois dihantar' : ', invois GAGAL dihantar')) : billMsg(x)); after(); }); }, 'main']]);
    });
  }
  // Tanda dibayar (owner 27 Dec 2026): cash or bank transfer straight to Salut.
  function billPaid() {
    var d = state.famData, b = d && d.bills.filter(function (x) { return x.inv && x.status !== 'paid'; })[0]; if (!b) return;
    var method = 'tunai', after = function () { openFamily(state.fam); load(true); };
    var body = function () { return '<div class="sf-muted" style="margin:0 0 8px">' + esc(d.parent) + ' · ' + esc(monthName(b.month)) + ' · ' + rm(b.amount) + '</div>' +
      '<div class="ad-chips" style="margin:0 0 10px">' + [['tunai', 'Tunai'], ['bank', 'Pindahan bank']].map(function (m) { return '<button class="ad-chip' + (method === m[0] ? ' on' : '') + '" data-pm="' + m[0] + '">' + m[1] + '</button>'; }).join('') + '</div>' +
      '<label class="sf-item" style="gap:10px"><input type="checkbox" data-resit> <span class="k"><span class="sf-name" style="white-space:normal">Hantar resit WhatsApp ke parent</span><span class="sf-small" style="white-space:normal">Guna templat resit yang sama macam bayaran Billplz</span></span></label>' +
      '<div class="sf-muted" style="margin:10px 4px 0">Bil ditanda dibayar sepenuhnya, pautan Billplz dipadam supaya parent tak bayar dua kali, dan tiada peringatan lagi.</div>'; };
    var open = function () {
      sheet('Tanda dah bayar?', body(), [['Kembali', closeSheet, 'sec'], ['Tanda dibayar ' + rm(b.amount), function () {
        var resit = document.querySelector('[data-resit]') && document.querySelector('[data-resit]').checked;
        busy('Menanda…'); billRun(b.inv, method + (resit ? '+resit' : '')).then(function (r) {
          closeSheet(); toast(r.ok ? 'Ditanda dibayar (' + (r.method === 'BANK' ? 'bank' : 'tunai') + ')' + (resit ? (r.receiptSent ? ', resit dihantar' : ', resit GAGAL dihantar') : '') : billMsg(r)); after(); }); }, 'main']]);
      document.querySelectorAll('[data-pm]').forEach(function (x) { x.onclick = function () { method = x.dataset.pm; document.querySelectorAll('[data-pm]').forEach(function (y) { y.classList.toggle('on', y === x); }); }; });
    };
    open();
  }
  // Hantar semula invois (owner 28 Dec 2026): same bill and link, the WhatsApp invoice goes out again.
  function billResend() {
    var d = state.famData, b = d && d.bills.filter(function (x) { return x.inv && x.status !== 'paid'; })[0]; if (!b) return;
    var to = (d.phones || []).map(function (p) { return esc(p.label) + ' …' + esc(String(p.phone).slice(-4)); }).join(', ');
    sheet('Hantar semula invois?', '<div class="sf-muted" style="margin:0 0 8px">' + esc(d.parent) + ' · ' + esc(monthName(b.month)) + ' · ' + rm(b.amount) + '</div>' +
      '<div class="sf-muted" style="margin:0 0 4px">Invois WhatsApp dengan pautan bayaran yang sama dihantar ke ' + (to || 'nombor parent') + '. Bil tak berubah.</div>',
      [['Kembali', closeSheet, 'sec'], ['Hantar invois', function () { busy('Menghantar…'); billRun(b.inv, 'resend').then(function (r) {
        closeSheet(); toast(r.ok ? 'Invois dihantar ke ' + r.sent + (r.of > 1 ? ' daripada ' + r.of : '') + ' nombor' : billMsg(r)); openFamily(state.fam); }); }, 'main']]);
  }
  function billNew() {
    var d = state.famData, cid = state.fam; if (!d || !cid) return;
    var after = function () { openFamily(cid); load(true); };
    sheet('Bil susulan', '<div class="sf-muted" data-billbody>Menyemak anak Active dan yuran…</div>', [['Kembali', closeSheet, 'sec']]);
    billRun('', 'susulan_semak', cid).then(function (r) {
      if (!document.querySelector('[data-billbody]')) return;
      if (!r.ok) return sheet('Bil susulan', '<div class="sf-muted">' + esc(r.error === 'NO_ACTIVE' ? 'Tiada anak Active dengan yuran dalam keluarga ni. Semak yuran di tab Pelajar dulu.' : billMsg(r)) + '</div>', [['Tutup', closeSheet, 'sec']]);
      sheet('Betul ke?', '<div class="sf-muted" style="margin:0 0 8px">' + esc(r.parent) + ' · ' + esc(monthName(r.year + '-' + String(r.month).padStart(2, '0'))) + '</div><div class="sf-group card">' +
        '<div class="sf-item tall"><span class="k"><span class="sf-small">Jumlah bil</span><span class="sf-name">' + rm(r.newAmount) + '</span><span class="sf-small" style="white-space:normal">' + esc(r.newKids.replace(/\n/g, ', ')) + '</span></span></div></div>' +
        '<div class="sf-muted" style="margin:10px 4px 0">Bil baru dibuat dengan nombor invois baru, pautan bayaran Billplz dibuat, dan invois dihantar ke WhatsApp parent.</div>',
        [['Kembali', closeSheet, 'sec'], ['Buat bil & hantar invois', function () { busy('Membuat bil…'); billRun('', 'susulan', cid).then(function (x) {
          closeSheet(); toast(x.ok ? 'Bil ' + (x.invoice || '') + ' ' + rm(x.newAmount) + (x.invoiceSent ? ', invois dihantar' : ', invois GAGAL dihantar') : billMsg(x)); after(); }); }, 'main']]);
    });
  }
  function busy(t) { var bs = document.querySelectorAll('[data-sheet] [data-b]'); bs.forEach(function (x) { x.disabled = true; }); if (bs.length) bs[bs.length - 1].textContent = t; loadOn(t); }
  // Full-screen loading (owner 31 Dec 2026): while an approval, a save or a bill action runs, the page behind fades and a
  // ring spins in the middle, so it is clear the app is working. Taken away when the sheet closes or an error shows.
  function loadOn(t) {
    var el = document.querySelector('[data-load]');
    if (!el) { el = document.createElement('div'); el.className = 'ad-load'; el.setAttribute('data-load', ''); el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite');
      el.innerHTML = '<div class="ad-load-box"><svg viewBox="0 0 48 48" aria-hidden="true"><circle class="ad-load-bg" cx="24" cy="24" r="20"/><circle class="ad-load-arc" cx="24" cy="24" r="20"/></svg><div class="ad-load-t"></div></div>';
      document.body.appendChild(el); void el.offsetWidth; }
    el.querySelector('.ad-load-t').textContent = t || 'Sebentar…'; el.classList.add('on');
  }
  function loadOff() { var el = document.querySelector('[data-load]'); if (!el) return; el.classList.remove('on'); setTimeout(function () { if (!el.classList.contains('on')) el.remove(); }, 250); }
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
  // ---------- pelarasan (Tahap A) ----------
  var PEL_ERR = { BAD_MONTH: 'Pilih bulan 2027.', BAD_FEE: 'Masukkan amaun yang betul (contoh 20 atau 15.50).', NO_REASON: 'Tulis sebab pelarasan.', NO_FAMILY: 'Keluarga tak dijumpai.',
    CHANGED: 'Senarai pelarasan dah berubah. Buka keluarga ni semula dan cuba lagi.' };
  function pelMonths(d) {
    var made = d.bills.map(function (b) { return b.month; }).sort(), last = made[made.length - 1] || '2027-01', out = [];
    var y = +last.slice(0, 4), m = +last.slice(5, 7);
    for (var i = 0; i < 13; i++) { var k = y + '-' + ('0' + m).slice(-2); if (y === 2027) out.push(k); m++; if (m > 12) { m = 1; y++; } }
    return { list: out, made: made, next: out.filter(function (k) { return made.indexOf(k) < 0; })[0] || out[0] };
  }
  function pelAdd(set) {
    var d = state.famData, mo = pelMonths(d); set = set || { month: mo.next, sign: '+', rm: '', why: '' };
    sheet('Tambah pelarasan', '<div class="sf-muted" style="margin:0 0 10px">Ubah invois satu bulan sahaja. Yuran bulanan anak tak berubah.</div>' +
      '<div class="sf-field"><label for="pMonth">Bulan invois</label><select id="pMonth" class="sf-input">' + mo.list.map(function (k) {
        return '<option value="' + k + '"' + (k === set.month ? ' selected' : '') + '>' + esc(monthName(k)) + (mo.made.indexOf(k) >= 0 ? ' (bil dah dibuat)' : '') + '</option>'; }).join('') + '</select></div>' +
      '<div class="sf-field"><label for="pSign">Jenis</label><select id="pSign" class="sf-input"><option value="+"' + (set.sign === '+' ? ' selected' : '') + '>Tambah (parent kurang bayar)</option><option value="-"' + (set.sign === '-' ? ' selected' : '') + '>Tolak (parent lebih bayar)</option></select></div>' +
      '<div class="sf-field"><label for="pRm">Amaun (RM)</label><input id="pRm" class="sf-input" inputmode="decimal" placeholder="Contoh: 20" value="' + esc(set.rm) + '"></div>' +
      '<div class="sf-field"><label for="pWhy">Sebab</label><input id="pWhy" class="sf-input" maxlength="200" placeholder="Contoh: Januari terlebih bayar RM15" value="' + esc(set.why) + '"></div><div class="sf-error" data-perr hidden></div>',
      [['Batal', closeSheet, 'sec'], ['Semak', function () {
        var s2 = { month: val('pMonth'), sign: val('pSign'), rm: val('pRm').replace(/[^0-9.]/g, ''), why: val('pWhy').trim() }, n = Number(s2.rm), e = document.querySelector('[data-perr]');
        var bad = !(n > 0) || n > 2000 || Math.round(n * 100) !== +(n * 100).toFixed(6) ? PEL_ERR.BAD_FEE : !s2.why ? PEL_ERR.NO_REASON : '';
        if (bad) { e.textContent = bad; e.hidden = false; return; }
        pelReview(s2);
      }, 'main']]);
  }
  function pelReview(s2) {
    var d = state.famData, mo = pelMonths(d), n = Number(s2.rm), made = mo.made.indexOf(s2.month) >= 0;
    var cur = d.bills.filter(function (b) { return b.month === s2.month; })[0];
    sheet('Semak pelarasan', '<div class="sf-group card">' + infoRow('Keluarga', d.parent) + infoRow('Bulan invois', monthName(s2.month)) +
      infoRow('Pelarasan', (s2.sign === '+' ? 'Tambah ' : 'Tolak ') + rm(n)) + infoRow('Sebab', s2.why) + '</div>' +
      (made ? '<div class="sf-alert" style="margin-top:10px">' + I.warn + '<span>Bil ' + esc(monthName(s2.month)) + ' dah dibuat' + (cur && cur.status === 'paid' ? ' dan dah dibayar' : '') +
        '. Pelarasan hanya masuk invois bila awak tekan Betulkan bil' + (cur && cur.status === 'paid' ? ' (bil yang dah dibayar tak boleh dibetulkan: pilih bulan seterusnya)' : '') + '.</span></div>' :
        '<div class="sf-muted" style="margin:10px 2px 0">Akan masuk invois ' + esc(monthName(s2.month)) + ' bila bil dibuat pada 25hb. Parent tak dimaklumkan sekarang.</div>') + '<div class="sf-error" data-perr hidden></div>',
      [['Kembali', function () { pelAdd(s2); }, 'sec'], ['Simpan pelarasan', function () {
        busy('Menyimpan…');
        api('adm_pelarasan', { cid: d.cid, op: 'add', month: s2.month, rm: s2.sign === '-' ? -n : n, why: s2.why }).then(function (r) {
          if (r.ok) { d.pelarasan = r.pelarasan; closeSheet(); toast('Pelarasan disimpan'); render(); return; }
          if (r.error === 'AUTH' || r.error === 'NOT_BILL_ADMIN') { closeSheet(); return failed(r); }
          loadOff(); document.querySelectorAll('[data-sheet] [data-b]').forEach(function (x) { x.disabled = false; }); document.querySelectorAll('[data-sheet] [data-b]')[1].textContent = 'Simpan pelarasan';
          var e = document.querySelector('[data-perr]'); e.textContent = PEL_ERR[r.error] || ERR[r.error] || 'Tidak berjaya. Cuba lagi.'; e.hidden = false;
        });
      }, 'main']]);
  }
  function pelDel(i) {
    var d = state.famData, x = (d.pelarasan || [])[i]; if (!x) return;
    sheet('Padam pelarasan?', '<div class="sf-group card">' + infoRow('Bulan invois', monthName(x.month)) + infoRow('Pelarasan', (x.rm > 0 ? 'Tambah ' : 'Tolak ') + rm(Math.abs(x.rm))) + infoRow('Sebab', x.why) + '</div>' +
      '<div class="sf-muted" style="margin:10px 2px 0">Invois yang dah dibuat tak berubah sehingga awak tekan Betulkan bil.</div>',
      [['Kembali', closeSheet, 'sec'], ['Padam', function () {
        busy('Memadam…');
        api('adm_pelarasan', { cid: d.cid, op: 'del', row: x.row, month: x.month, rm: x.rm }).then(function (r) {
          closeSheet();
          if (r.ok) { d.pelarasan = r.pelarasan; toast('Pelarasan dipadam'); render(); return; }
          if (r.error === 'AUTH' || r.error === 'NOT_BILL_ADMIN') return failed(r);
          toast(PEL_ERR[r.error] || ERR[r.error] || 'Tidak berjaya. Cuba lagi.'); openFamily(d.cid);
        });
      }, 'danger']]);
  }
  function linkReset() {
    var d = state.famData;
    sheet('Tukar link ibu bapa?', '<div class="sf-muted" style="margin:0">Link lama keluarga ' + esc(d.parent) + ' akan berhenti berfungsi serta-merta. Guna bila link tersebar kepada orang lain. Hantar link baru kepada ibu bapa selepas ini.</div>',
      [['Kembali', closeSheet, 'sec'], ['Tukar link', function () {
        busy('Menukar…');
        api('adm_link_reset', { cid: d.cid }).then(function (r) { closeSheet(); if (!r.ok) return failed(r); d.parentLink = r.parentLink; toast('Link baru dibuat'); render(); });
      }, 'danger']]);
  }
  function bind() {
    app.querySelectorAll('[data-fam]').forEach(function (b) { b.onclick = function () { openFamily(b.dataset.fam); }; });
    app.querySelectorAll('[data-stufam]').forEach(function (b) { b.onclick = function () { state.stu = ''; openFamily(b.dataset.stufam); }; });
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
    app.querySelectorAll('[data-stu]').forEach(function (b) { b.onclick = function () { openStudent(b.dataset.stu); }; });
    app.querySelectorAll('[data-edit]').forEach(function (b) { b.onclick = function () { editSheet(b.dataset.edit, b.dataset.sid || state.stu); }; });
    app.querySelectorAll('[data-schip]').forEach(function (b) { b.onclick = function () { state.sf = b.dataset.schip; render(); }; });
    var pw = app.querySelector('[data-pending]'); if (pw) pw.onclick = function () { state.tab = 'stu'; state.sf = 'pending'; state.sq = ''; render('in'); app.scrollTop = 0; };
    app.querySelectorAll('[data-sgo]').forEach(function (b) { b.onclick = function () { state.tab = 'stu'; state.sf = b.dataset.sgo; state.sq = ''; render('in'); app.scrollTop = 0; }; });
    app.querySelectorAll('[data-wlist]').forEach(function (b) { b.onclick = function () { scrolls.push(app.scrollTop); state.list = b.dataset.wlist; state.page = 'list'; render('push'); app.scrollTop = 0; }; });
    var sq = app.querySelector('[data-sq]'), sc = app.querySelector('[data-sclear]');
    var sdraw = function () { var l = app.querySelector('[data-slist]'); l.innerHTML = stuListHtml(); l.querySelectorAll('[data-stu]').forEach(function (b) { b.onclick = function () { openStudent(b.dataset.stu); }; }); };
    if (sq) {
      sq.oninput = function () { state.sq = sq.value; sc.hidden = !sq.value; sdraw(); };
      sc.onpointerdown = function (e) { e.preventDefault(); };
      sc.onclick = function () { sq.value = ''; state.sq = ''; sc.hidden = true; sdraw(); sq.focus(); };
    }
    app.querySelectorAll('[data-mnote]').forEach(function (b) { b.onclick = function () { var x = state.msgs.items.filter(function (i) { return i.key === b.dataset.mnote; })[0]; if (x) noteSheet(x.cid, x.text, x.key); }; });
    app.querySelectorAll('[data-mseen]').forEach(function (b) { b.onclick = function () { var k = b.dataset.mseen; state.msgs.items = state.msgs.items.filter(function (i) { return i.key !== k; }); render();
      api('adm_seen', { key: k }).then(function (r) { if (!r.ok) failed(r); }); }; });
    var an = app.querySelector('[data-addnote]'); if (an) an.onclick = function () { noteSheet(state.fam); };
    var pa = app.querySelector('[data-padd]'); if (pa) pa.onclick = function () { pelAdd(); };
    var ph = app.querySelector('[data-photos]'); if (ph) ph.onclick = function () { scrolls.push(app.scrollTop); state.page = 'photos'; state.photoList = null; render('push'); app.scrollTop = 0; };
    app.querySelectorAll('[data-prev-ok]').forEach(function (b) { b.onclick = function () { photoReview(+b.dataset.prevOk, true); }; });
    app.querySelectorAll('[data-prev-no]').forEach(function (b) { b.onclick = function () { photoReview(+b.dataset.prevNo, false); }; });
    if (state.stu) photoFill();
    var pd = app.querySelector('[data-photodel]'); if (pd) pd.onclick = function () {
      var id = pd.dataset.photodel; if (!confirm('Padam gambar pelajar ini? Gambar akan hilang dari app driver.')) return;
      loadOn('Memadam…'); api('adm_photo_del', { id: id }).then(function (r) { loadOff(); if (!r.ok) return failed(r); PHOTO[id] = ''; toast('Gambar dipadam'); render(); });
    };
    var pl = app.querySelector('[data-plink]'); if (pl) pl.onclick = function () { var u = state.famData.parentLink; (navigator.clipboard ? navigator.clipboard.writeText(u) : Promise.reject()).then(function () { toast('Link disalin'); }, function () { prompt('Salin link ni:', u); }); };
    var pr = app.querySelector('[data-preset]'); if (pr) pr.onclick = linkReset;
    app.querySelectorAll('[data-pdel]').forEach(function (b) { b.onclick = function () { pelDel(+b.dataset.pdel); }; });
    app.querySelectorAll('[data-billfix]').forEach(function (x) { x.onclick = function () { billFix(x.dataset.billfix); }; });
    app.querySelectorAll('[data-billnew]').forEach(function (x) { x.onclick = billNew; });
    app.querySelectorAll('[data-billpaid]').forEach(function (x) { x.onclick = billPaid; });
    app.querySelectorAll('[data-billresend]').forEach(function (x) { x.onclick = billResend; });
    var cp = app.querySelector('[data-copy]'); if (cp) cp.onclick = function () { (navigator.clipboard ? navigator.clipboard.writeText(cp.dataset.copy) : Promise.reject()).then(function () { toast('Pautan disalin'); }, function () { prompt('Salin pautan:', cp.dataset.copy); }); };
    var st = app.querySelector('[data-settings]'); if (st) st.onclick = function () { scrolls.push(app.scrollTop); state.page = 'settings'; render('push'); app.scrollTop = 0; };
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
      if (k === 'payPush') {
        var on = !SET.payPush; el.classList.toggle('on', on); b.disabled = true;
        payPush(on).then(function () { SET.payPush = on; saveSet(); toast(on ? 'Notifikasi bayaran dihidupkan' : 'Notifikasi bayaran dimatikan'); }, function (e) {
          el.classList.toggle('on', !on); toast(e && e.message === 'DENIED' ? 'Notifikasi disekat. Benarkan dalam Settings telefon.' : 'Tidak berjaya. Cuba lagi.'); }).then(function () { b.disabled = false; });
        return;
      }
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
    if (action === 'adm_boot') return Promise.all(['adm_summary', 'adm_status', 'adm_messages', 'adm_students'].map(function (x) { return demoApi(x, data); }))
      .then(function (l) { return { ok: true, at: new Date(Date.now() + 288e5).toISOString().slice(0, 16), summary: l[0], status: l[1], messages: l[2], students: l[3] }; });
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
    } else if (action === 'adm_bill_start') { demoApi.billAct = data.action; res = { ok: true, key: 'demo-key-0000000000' };
    } else if (action === 'adm_bill_run') {
      res = { ok: true, key: 'demo-key-0000000000', result: demoApi.billAct === 'susulan_semak' ? { ok: true, action: 'susulan_semak', parent: 'Keluarga Contoh', year: 2027, month: 2, newAmount: 150, newKids: 'Umar Bin Contoh\nAli Bin Contoh' }
        : demoApi.billAct === 'resend' ? { ok: true, action: 'resend', sent: 2, of: 2 }
        : /^(tunai|bank)/.test(demoApi.billAct) ? { ok: true, action: demoApi.billAct, method: demoApi.billAct.indexOf('bank') === 0 ? 'BANK' : 'TUNAI', amount: 150, receiptSent: /resit/.test(demoApi.billAct) }
        : demoApi.billAct === 'susulan' ? { ok: true, action: 'susulan', invoice: 'INV-202702-0099', newAmount: 150, invoiceSent: true }
        : demoApi.billAct === 'semak' ? { ok: true, action: 'semak', oldAmount: 150, newAmount: 75, oldKids: 'Adam Bin Contoh\nAlya Bin Contoh', newKids: 'Adam Bin Contoh', same: false }
        : { ok: true, action: demoApi.billAct, newAmount: 75, invoiceSent: true } };
    } else if (action === 'adm_family') {
      var bs = db.bills.filter(function (b) { return b.cid === data.cid; }).sort(function (a, b) { return b.month.localeCompare(a.month); });
      res = bs.length ? { ok: true, cid: data.cid, parent: bs[0].parent, phones: [{ phone: '60100000001', label: 'Bapa' }, { phone: '60100000002', label: 'Ibu' }],
        kids: bs[0].kids.map(function (k, i) { return { id: 'STU-' + (Number(data.cid.slice(4)) * 2 + i), name: k + ' Bin Contoh', school: 'SK Jalan 3', session: 'Pagi', fee: 'RM ' + (bs[0].amount / bs[0].kids.length).toFixed(2), pergi: { van: 'WA 2438 U', time: '6:30 am' }, balik: i ? null : { van: 'WA 2438 U', time: '1:30 pm' } }; }),
        bills: bs.map(function (b, i) { return { key: b.key, month: b.month, amount: b.amount, status: b.status, late: b.late, due: b.month + '-05', paidAt: b.paidAt, url: b.url, invoice: b.invoice, inv: i === 0 && data.cid !== 'CUS-8' ? 'INV-202702-00' + String(10 + Number(data.cid.slice(4))) : '' }; }),   // CUS-8: no bill this month (bil susulan)
        address: 'No 12, Jalan 3/6K, Seksyen 3, 43650 Bandar Baru Bangi', email: 'contoh@example.com', parentLink: 'https://salut.my/anak/#k=' + data.cid + '.' + ((db.lv = db.lv || {})[data.cid] || 1) + '.demoDEMOdemoDEMOdemo12', pelarasan: (db.pel = db.pel || {})[data.cid] || [],
        sent: [{ month: '2027-02', type: 'MONTHLY_INVOICE', at: '2027-01-25T07:12', ok: data.cid !== 'CUS-6', to: 'Bapa …0001' }, { month: '2027-02', type: 'MONTHLY_INVOICE', at: '2027-01-25T07:12', ok: data.cid !== 'CUS-6', to: 'Ibu …0002' }, { month: '2027-02', type: 'DUE_DATE', at: '2027-02-05T09:00', ok: true, to: 'Bapa …0001' }, { month: '2027-02', type: 'ADMIN_PAID', at: '2027-02-05T09:01', ok: true, to: 'Admin …0277' }, { month: '2027-02', type: 'ADMIN_PAID', at: '2027-02-05T09:01', ok: true, to: 'Admin …3007' }], notes: db.notes[data.cid] || [] } : { ok: false, error: 'NO_FAMILY' };
    } else if (action === 'adm_feed') res = { ok: true, items: [{ at: '2027-02-08T09:41', kind: 'paid', text: 'Faridah Binti Contoh bayar RM80.00', cid: 'CUS-2' }, { at: '2027-02-07T14:30', kind: 'reg', text: 'Pendaftaran baru: Contoh' },
      { at: '2027-02-05T09:00', kind: 'sent', text: 'Peringatan 5hb dihantar: 6 mesej' }, { at: '2027-01-25T07:12', kind: 'warn', text: 'Invois dihantar: 15 mesej, 1 gagal' }] };
    else if (action === 'adm_messages') res = { ok: true, items: db.msgs };
    else if (action === 'adm_note') { (db.notes[data.cid] = db.notes[data.cid] || []).push({ at: new Date().toISOString().slice(0, 16), text: data.text }); db.msgs = db.msgs.filter(function (m) { return m.key !== data.src; }); res = { ok: true }; }
    else if (action === 'adm_pelarasan') { var L = (db.pel = db.pel || {})[data.cid] = db.pel[data.cid] || [];
      if (data.op === 'add') L.push({ row: Date.now(), month: data.month, rm: data.rm, why: data.why, by: 'Awe (app)', at: '31/12/2026' });
      else db.pel[data.cid] = L.filter(function (x) { return x.row !== data.row; });
      res = { ok: true, pelarasan: db.pel[data.cid].slice().sort(function (a, b) { return a.month.localeCompare(b.month); }) }; }
    else if (action === 'adm_link_reset') { (db.lv = db.lv || {})[data.cid] = (db.lv[data.cid] || 1) + 1; res = { ok: true, parentLink: 'https://salut.my/anak/#k=' + data.cid + '.' + db.lv[data.cid] + '.demoDEMOdemoDEMOdemo12' }; }
    else if (action === 'adm_photos') res = { ok: true, photos: (db.ph === undefined ? 1 : db.ph) ? [{ row: 2, id: 'STU-0', cid: 'CUS-0', img: '/assets/logo-128.png', at: '2027-02-08T09:00', name: 'Adam Bin Contoh', parent: 'Azman Bin Contoh' }] : [] };
    else if (action === 'adm_photo_review') { db.ph = 0; res = { ok: true, photos: [] }; }
    else if (action === 'adm_photo') res = { ok: true, img: '' };
    else if (action === 'adm_photo_del') res = { ok: true };
    else if (action === 'adm_seen') { db.msgs = db.msgs.filter(function (m) { return m.key !== data.key; }); res = { ok: true }; }
    else if (action === 'adm_push') res = { ok: true };
    else if (action === 'adm_status') res = { ok: true, today: '2027-02-08', month: '2027-02',
      reg: { active: 172, pending: 1, stop: 6, rejected: 2, hold: 0, fresh: [{ id: 'STU-90', name: 'Umar Bin Contoh Baru', parent: 'Hafiz Bin Contoh', at: '2027-02-07', status: 'Pending' }, { id: 'STU-2', name: 'Irfan Bin Contoh', parent: 'Rohana Binti Contoh', at: '2027-02-04', status: 'Active' }],
        fee: { paid: 158, exempt: 9, unpaid: 2, list: [{ parent: 'Hafiz Bin Contoh', kids: 'Umar', at: '2027-02-07' }, { parent: 'Zura Binti Contoh', kids: 'Aisyah, Adam', at: '2027-02-02' }] } },
      route: { vans: [{ van: 'BGL 6186', pergi: 18, balik: 34 }, { van: 'MCN 8413', pergi: 54, balik: 51 }, { van: 'WA 2438 U', pergi: 47, balik: 70 }, { van: 'WKB 2924', pergi: 17, balik: 31 }],
        noVan: [{ id: 'STU-4', name: 'Hana Binti Contoh', parent: 'Faridah Binti Contoh', leg: 'Pergi' }], noVanCount: 1, noAddr: [], noAddrCount: 0 },
      warn: { noFee: [], noBill: [{ id: 'STU-12', name: 'Sofea Binti Contoh', parent: 'Norma Binti Contoh', fee: 60 }], noBillCount: 1, mismatch: [{ cid: 'CUS-5', parent: 'Nizam Bin Contoh', amount: 100, now: 120 }],
        stopped: [], dup: [], batch: false }, photos: (db.ph = db.ph === undefined ? 1 : db.ph) };
    else if (action === 'adm_students' || action === 'adm_edit') {
      var S = db.stu = db.stu || db.bills.filter(function (b) { return b.month === '2027-02'; }).reduce(function (a, b) {
        b.kids.forEach(function (k, i) { a.push({ id: 'STU-' + (Number(b.cid.slice(4)) * 2 + i), name: k + ' Bin Contoh', kelas: 'Darjah ' + (a.length % 6 + 1), school: 'SK Jalan 3', session: 'Pagi', trip: 'PERGI DAN BALIK', from: 'Rumah → Sekolah', to: 'Sekolah → Rumah',
          parent: b.parent, father: b.parent, mother: 'Puan Contoh', cid: b.cid, phone: '60100000001', at: '2026-11-01T10:00', regFee: '', dup: '', status: 'Active', fee: b.amount / b.kids.length, vp: 'WA 2438 U', mp: '6:30 am', vb: i ? '' : 'BGL 6186', mb: '1:00 pm', start: '2027-01-04', sig: 'x' }); }); return a; }, [])
        .concat([{ id: 'STU-90', name: 'Umar Bin Contoh Baru', kelas: 'Darjah 1', school: 'SK Jalan 4', session: 'Petang', trip: 'PERGI SAHAJA', from: 'Rumah → Sekolah', to: '', parent: 'Hafiz Bin Contoh', phone: '60100000009', at: '2027-02-07T14:30', regFee: 'Dibayar', dup: '', status: 'Pending', fee: 0, vp: '', mp: '', vb: '', mb: '', start: '', sig: 'x' },
          { id: 'STU-92', name: 'Laila Binti Contoh Lama', kelas: 'Darjah 5', school: 'SRA Wardah Addin', session: 'Petang', trip: 'PERGI DAN BALIK', from: 'Sekolah → SRA', to: 'SRA → Rumah', parent: 'Nora Binti Contoh', phone: '60100000010', at: '2026-11-01T10:00', regFee: '', dup: '', status: 'Stop', fee: 60, vp: 'WAU', mp: '1:00 pm', vb: 'WAU', mb: '6:00 pm', start: '2027-01-04', sig: 'x' },
          { id: 'STU-91', name: 'Laila Binti Contoh Lama', kelas: 'Darjah 5', school: 'SK Jalan 3', session: 'Pagi', trip: 'BALIK SAHAJA', from: '', to: 'Sekolah → Rumah', parent: 'Nora Binti Contoh', phone: '60100000010', at: '2026-11-01T10:00', regFee: '', dup: '', status: 'Stop', fee: 90, vp: '', mp: '', vb: 'WKB 2924', mb: '1:30 pm', start: '2027-01-04', sig: 'x' }]);
      S.forEach(function (x, i) { if (x.address === undefined) { x.address = 'No ' + (i + 3) + ', Jalan 3/6K, Seksyen 3, 43650 Bandar Baru Bangi'; x.area = 'Seksyen 3'; x.email = 'contoh@example.com'; x.notes = i === 0 ? 'Anak alah kacang.' : ''; x.reqStart = '2027-01-04'; } });
      if (action === 'adm_students') res = { ok: true, students: S, vans: ['WA 2438 U', 'BGL 6186', 'WKB 2924', 'MCN 8413'], pergi: ['6:30 am', '7:00 am', '11:30 am', '12:00 pm'], balik: ['1:00 pm', '1:30 pm', '6:00 pm', '6:40 pm'], next: '2027-03',
        schools: ['SK Jalan 3', 'SK Jalan 4', 'SMK Jalan 4', 'Sri Ummah Bangi Perdana'], sessions: ['Pagi', 'Petang'], trips: ['PERGI SAHAJA', 'BALIK SAHAJA', 'PERGI DAN BALIK'],
        points: ['Rumah', 'SK Jalan 3', 'SK Jalan 4', 'SMK Jalan 4', 'Sri Ummah Bangi Perdana', 'Transit Bangi Perdana', 'Transit Abd Rahman Auf'] };
      else {
        var one = S.filter(function (x) { return x.id === data.id; })[0], v = data.set;
        if (data.kind === 'info') { Object.assign(one, { school: v.school, kelas: v.kelas, session: v.session, trip: v.trip, from: /PERGI/.test(v.trip) ? v.fa + ' → ' + v.fb : '', to: /BALIK/.test(v.trip) ? v.ba + ' → ' + v.bb : '' }); res = { ok: true, id: one.id, now: one }; }
        else if (data.sig !== one.sig) res = { ok: false, error: 'CHANGED' };
        else { ['fee', 'vp', 'mp', 'vb', 'mb', 'start'].forEach(function (k) { if (v[k] !== undefined) one[k] = v[k]; }); one.status = data.kind === 'approve' ? 'Active' : data.kind === 'reject' ? 'Rejected' : v.status || one.status; one.sig += 'x'; res = { ok: true, id: one.id, now: one }; }
      }
    }
    else if (action === 'pin') res = data.oldPin === '1234' ? { ok: true } : { ok: false, error: 'WRONG_PIN' };
    else res = { ok: false, error: 'BAD_REQUEST' };
    return new Promise(function (r) { setTimeout(function () { r(JSON.parse(JSON.stringify(res))); }, 120); });
  }

  // ---------- start ----------
  if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register(U ? U.sw[0] : '/admin/sw.js', { scope: U ? U.sw[1] : '/admin/' }).catch(function () {});
  applySet();
  if (state.token) { render(); load(true); if (!(U && U.switched)) showLock(); } else renderLogin();
})();

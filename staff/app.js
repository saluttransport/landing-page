// Salut Staff: app pemandu (PWA). Talks only to /api/staff (Netlify function -> Apps Script "Salut Staff API").
// Owner decisions 11 Dec 2026: phone + PIN log-in, driver orders the stops, two steps Naik then Sampai, a short note
// per trip, no notifications. Marks are saved on the phone first and sent in order, so a weak signal loses nothing.
(function () {
  'use strict';
  var KEY_TOKEN = 'salutStaff.token', KEY_DRIVER = 'salutStaff.driver', KEY_DATA = 'salutStaff.today', KEY_QUEUE = 'salutStaff.queue';
  var app = document.getElementById('app'), toastEl = document.querySelector('[data-toast]'), netEl = document.querySelector('[data-net]');
  var state = { token: localStorage.getItem(KEY_TOKEN) || '', driver: readJson(KEY_DRIVER), data: readJson(KEY_DATA), trip: '', sorting: null, busy: false };
  var DEMO = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && /[?&]demo\b/.test(location.search);

  function readJson(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function saveJson(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function today() { var d = new Date(), p = function (n) { return (n < 10 ? '0' : '') + n; }; return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()); }
  function toast(msg) { toastEl.textContent = msg; toastEl.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(function () { toastEl.hidden = true; }, 2600); }
  var DAYS = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'], MONTHS = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
  function niceDate(iso) { var p = String(iso || today()).split('-').map(Number), d = new Date(p[0], p[1] - 1, p[2]); return DAYS[d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
  function niceTime(t) { return String(t || '').replace(' am', ' pagi').replace(' pm', ' ptg'); }
  var ERR = { BAD_LOGIN: 'Nombor telefon atau PIN salah.', LOCKED: 'Terlalu banyak cubaan. Cuba lagi selepas 15 minit atau hubungi admin.',
    AUTH: 'Sila log masuk semula.', NO_TRIP: 'Perjalanan ini sudah berubah. Senarai dimuat semula.', NO_STUDENT: 'Pelajar ini sudah tiada dalam perjalanan ini. Senarai dimuat semula.',
    NOT_CONFIGURED: 'Sistem belum disediakan. Hubungi admin.', NETWORK: 'Tiada sambungan internet.' };

  // ---------- API ----------
  function api(action, data) {
    if (DEMO) return demoApi(action, data || {});
    return fetch('/api/staff', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: action, data: data || {}, token: state.token }) })
      .then(function (r) { return r.json().catch(function () { return { ok: false, error: 'UPSTREAM' }; }); },
            function () { return { ok: false, error: 'NETWORK' }; });
  }

  // ---------- offline queue: marks, order and notes are kept on the phone until the server has them ----------
  function queue() { return readJson(KEY_QUEUE) || []; }
  function enqueue(item) { var q = queue(); q.push(item); saveJson(KEY_QUEUE, q); flush(); }
  function flush() {
    if (flush.running) return; var q = queue(); if (!q.length) { netEl.hidden = true; return; }
    flush.running = true;
    api(q[0].action, q[0].data).then(function (res) {
      flush.running = false;
      if (res.error === 'NETWORK' || res.error === 'UPSTREAM') { netEl.hidden = false; setTimeout(flush, 8000); return; }
      var rest = queue().slice(1); saveJson(KEY_QUEUE, rest);
      if (!res.ok) { if (res.error === 'AUTH') return logout(true); toast(ERR[res.error] || 'Tidak berjaya disimpan.'); load(); }
      if (rest.length) flush(); else netEl.hidden = true;
    });
  }
  window.addEventListener('online', flush);

  // ---------- data ----------
  function load(silent) {
    if (!silent) state.busy = true;
    return api('today', { date: today() }).then(function (res) {
      state.busy = false;
      if (res.ok) { state.data = res; state.driver = res.driver; saveJson(KEY_DATA, res); saveJson(KEY_DRIVER, res.driver); applyQueue(); }
      else if (res.error === 'AUTH') return logout(true);
      else if (!state.data) toast(ERR[res.error] || 'Tidak dapat memuatkan senarai.');
      else toast('Guna senarai tersimpan (' + (ERR[res.error] || 'tiada sambungan') + ')');
      render();
    });
  }
  // Marks still waiting in the queue are shown as already done.
  function applyQueue() {
    queue().forEach(function (it) {
      if (it.action !== 'mark') return; var s = findStudent(it.data.trip, it.data.studentId); if (s) s.status = it.data.status;
    });
  }
  function findTrip(key) { return state.data && state.data.trips.filter(function (t) { return t.key === key; })[0]; }
  function findStudent(tripKey, id) { var t = findTrip(tripKey); return t && t.students.filter(function (s) { return s.id === id; })[0]; }
  function counts(t) { var c = { naik: 0, sampai: 0, tak: 0, all: t.students.length }; t.students.forEach(function (s) { if (s.status === 'Naik') c.naik++; if (s.status === 'Sampai') c.sampai++; if (s.status === 'Tak datang') c.tak++; }); return c; }

  // ---------- views ----------
  function render() {
    if (!state.token) return renderLogin();
    if (!state.data) { app.innerHTML = '<p class="sf-muted">Memuatkan senarai…</p>'; return; }
    if (state.sorting) return renderSort();
    if (state.trip && findTrip(state.trip)) return renderTrip(findTrip(state.trip));
    state.trip = ''; renderTrips();
  }

  function renderLogin(err) {
    app.innerHTML = '<div class="sf-card"><h1 class="sf-h">Log masuk pemandu</h1><p class="sf-muted">Guna nombor telefon dan PIN 4 digit daripada admin.</p>' +
      '<form data-login><label class="sf-label" for="ph">No. telefon</label><input class="sf-input" id="ph" name="phone" type="tel" inputmode="tel" autocomplete="tel" placeholder="012-345 6789" required>' +
      '<label class="sf-label" for="pin">PIN</label><input class="sf-input" id="pin" name="pin" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="current-password" placeholder="••••" required>' +
      '<button class="sf-btn sf-yellow" type="submit">Masuk</button>' + (err ? '<p class="sf-error">' + esc(err) + '</p>' : '') +
      '<p class="sf-muted">Terlupa PIN? Hubungi admin.</p></form></div>';
    app.querySelector('[data-login]').addEventListener('submit', function (e) {
      e.preventDefault(); var f = e.target, btn = f.querySelector('button'); btn.disabled = true; btn.textContent = 'Sedang semak…';
      api('login', { phone: f.phone.value, pin: f.pin.value }).then(function (res) {
        if (!res.ok) return renderLogin(ERR[res.error] || 'Tidak dapat log masuk. Cuba lagi.');
        state.token = res.token; state.driver = res.driver; localStorage.setItem(KEY_TOKEN, res.token); saveJson(KEY_DRIVER, res.driver);
        app.innerHTML = '<p class="sf-muted">Memuatkan senarai…</p>'; load();
      });
    });
  }

  function renderTrips() {
    var d = state.data, html = '<div class="sf-bar"><div><h1 class="sf-h">Hari ini · Van ' + esc(d.driver.van) + '</h1><div class="sf-muted">' + esc(niceDate(d.date)) + ' · ' + esc(d.driver.name) + '</div></div>' +
      '<button class="sf-link" data-refresh>↻ Muat semula</button></div>';
    if (!d.trips.length) html += '<div class="sf-card">Tiada pelajar untuk van ini dalam STUDENT_CONTROL. Hubungi admin jika ini salah.</div>';
    d.trips.forEach(function (t) {
      var c = counts(t), done = c.sampai + c.tak === c.all && c.all > 0;
      html += '<button class="sf-trip" data-trip="' + esc(t.key) + '"><b>' + esc(t.leg + ' ' + (t.time ? niceTime(t.time) : '(masa belum ditetapkan)')) + '</b>' +
        '<span class="sf-muted">' + c.all + ' pelajar' + (t.note ? ' · 📝 ada nota' : '') + '</span><span class="sf-counts">' +
        (done ? '<span class="sf-pill ok">✓ Selesai</span>' : '') + (c.naik ? '<span class="sf-pill ok">Naik ' + c.naik + '</span>' : '') +
        (c.sampai ? '<span class="sf-pill blue">Sampai ' + c.sampai + '</span>' : '') + (c.tak ? '<span class="sf-pill no">Tak datang ' + c.tak + '</span>' : '') + '</span></button>';
    });
    html += '<button class="sf-link" data-logout>Log keluar</button>';
    app.innerHTML = html;
    app.querySelector('[data-refresh]').onclick = function () { load(); toast('Memuat semula…'); };
    app.querySelector('[data-logout]').onclick = function () { if (confirm('Log keluar dari Salut Staff?')) logout(); };
    app.querySelectorAll('[data-trip]').forEach(function (b) { b.onclick = function () { state.trip = b.getAttribute('data-trip'); render(); window.scrollTo(0, 0); }; });
  }

  function renderTrip(t) {
    var c = counts(t), html = '<div class="sf-bar"><button class="sf-link" data-back>‹ Senarai</button><button class="sf-link" data-sort>⇅ Susun</button></div>' +
      '<h1 class="sf-h">' + esc(t.leg + ' ' + (t.time ? niceTime(t.time) : '(masa belum ditetapkan)')) + '</h1>' +
      '<div class="sf-summary">' + c.all + ' pelajar · Naik ' + (c.naik + c.sampai) + ' · Sampai ' + c.sampai + ' · Tak datang ' + c.tak + '</div>';
    if (!t.ordered && t.students.length > 1) html += '<p class="sf-muted">Susunan ikut kawasan. Tekan "Susun" untuk ikut jalan anda.</p>';
    t.students.forEach(function (s, i) {
      var cls = s.status === 'Tak datang' ? ' is-absent' : (s.status === 'Sampai' ? ' is-done' : '');
      var place = t.leg === 'Pergi' ? 'Ambil: ' + s.from + ' → ' + s.to : 'Dari ' + s.from + ' → Hantar: ' + s.to;
      html += '<div class="sf-kid' + cls + '"><div class="sf-name"><span class="sf-num">' + (i + 1) + '</span>' + esc(s.name) + (s.kelas ? ' · ' + esc(s.kelas) : '') +
        (s.baru ? ' <span class="sf-pill new">Baru</span>' : '') + '</div>' +
        '<div class="sf-sub">' + esc(place) + '</div>' + (s.address ? '<div class="sf-sub">📍 ' + esc(s.address) + '</div>' : '') +
        (s.notes ? '<div class="sf-note">⚠️ ' + esc(s.notes) + '</div>' : '') + actions(s) + contact(s) + '</div>';
    });
    html += '<div class="sf-card"><div class="sf-bar"><b>📝 Nota perjalanan</b><button class="sf-link" data-note>' + (t.note ? 'Ubah' : 'Tulis') + '</button></div>' +
      (t.note ? '<div class="sf-sub">' + esc(t.note) + '</div>' : '<div class="sf-muted">Contoh: hujan lebat, lambat 10 minit.</div>') + '</div>';
    app.innerHTML = html;
    app.querySelector('[data-back]').onclick = function () { state.trip = ''; render(); };
    app.querySelector('[data-sort]').onclick = function () { state.sorting = t.students.map(function (s) { return { id: s.id, name: s.name }; }); render(); };
    app.querySelector('[data-note]').onclick = function () { editNote(t); };
    app.querySelectorAll('[data-mark]').forEach(function (b) {
      b.onclick = function () {
        var id = b.getAttribute('data-id'), status = b.getAttribute('data-mark'), s = findStudent(t.key, id);
        if (status === '' && !confirm('Batalkan tanda untuk ' + s.name + '?')) return;
        s.status = status; enqueue({ action: 'mark', data: { date: state.data.date, trip: t.key, studentId: id, status: status } });
        saveJson(KEY_DATA, state.data); render();
      };
    });
  }

  function actions(s) {
    var id = esc(s.id);
    if (s.status === 'Naik') return '<div class="sf-state ok">✓ Sudah naik</div><div class="sf-acts"><button class="sf-act sampai" data-mark="Sampai" data-id="' + id + '">✓ Sampai</button><button class="sf-act batal" data-mark="" data-id="' + id + '">Batal</button></div>';
    if (s.status === 'Sampai') return '<div class="sf-state ok">✓ Sudah sampai</div><div class="sf-acts"><button class="sf-act batal full" data-mark="" data-id="' + id + '">Batal</button></div>';
    if (s.status === 'Tak datang') return '<div class="sf-state no">✗ Tak datang</div><div class="sf-acts"><button class="sf-act batal full" data-mark="" data-id="' + id + '">Batal</button></div>';
    return '<div class="sf-acts"><button class="sf-act naik" data-mark="Naik" data-id="' + id + '">✓ Naik</button><button class="sf-act tak" data-mark="Tak datang" data-id="' + id + '">✗ Tak datang</button></div>';
  }

  function contact(s) {
    if (!s.phones || !s.phones.length) return '';
    var p = s.phones[0], who = s.parent ? esc(s.parent) : 'Penjaga';
    return '<div class="sf-contact"><a href="tel:+' + esc(p) + '">📞 ' + who + '</a><a href="https://wa.me/' + esc(p) + '" target="_blank" rel="noopener">WhatsApp</a>' +
      (s.phones[1] ? '<a href="tel:+' + esc(s.phones[1]) + '">📞 No. 2</a>' : '') + '</div>';
  }

  function renderSort() {
    var list = state.sorting, html = '<h1 class="sf-h">Susun ikut jalan anda</h1><p class="sf-muted">Tekan ▲ ▼ untuk alih. Yang paling atas diambil dulu.</p>';
    list.forEach(function (s, i) {
      html += '<div class="sf-sort"><span class="sf-num" style="display:inline-block;min-width:26px;text-align:center;font-weight:700">' + (i + 1) + '</span><span class="sf-name">' + esc(s.name) + '</span>' +
        '<button aria-label="Naik" data-up="' + i + '"' + (i === 0 ? ' disabled' : '') + '>▲</button><button aria-label="Turun" data-down="' + i + '"' + (i === list.length - 1 ? ' disabled' : '') + '>▼</button></div>';
    });
    html += '<div class="sf-sticky"><button class="sf-btn sf-light" data-cancel>Batal</button><button class="sf-btn sf-yellow" data-save>Simpan susunan</button></div>';
    app.innerHTML = html;
    function move(i, j) { var x = list[i]; list[i] = list[j]; list[j] = x; renderSort(); }
    app.querySelectorAll('[data-up]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-up'); move(i, i - 1); }; });
    app.querySelectorAll('[data-down]').forEach(function (b) { b.onclick = function () { var i = +b.getAttribute('data-down'); move(i, i + 1); }; });
    app.querySelector('[data-cancel]').onclick = function () { state.sorting = null; render(); };
    app.querySelector('[data-save]').onclick = function () {
      var t = findTrip(state.trip), ids = list.map(function (s) { return s.id; }), pos = {};
      ids.forEach(function (id, i) { pos[id] = i; });
      t.students.sort(function (a, b) { return pos[a.id] - pos[b.id]; }); t.students.forEach(function (s) { s.baru = false; }); t.ordered = true;
      enqueue({ action: 'order', data: { trip: t.key, ids: ids } }); saveJson(KEY_DATA, state.data);
      state.sorting = null; toast('Susunan disimpan'); render();
    };
  }

  function editNote(t) {
    app.innerHTML = '<h1 class="sf-h">Nota perjalanan</h1><p class="sf-muted">' + esc(t.leg + ' ' + niceTime(t.time)) + '. Disimpan untuk admin, tiada mesej dihantar.</p>' +
      '<textarea class="sf-input" maxlength="300" data-text placeholder="Contoh: hujan lebat, lambat 10 minit">' + esc(t.note) + '</textarea>' +
      '<div class="sf-sticky"><button class="sf-btn sf-light" data-cancel>Batal</button><button class="sf-btn sf-yellow" data-save>Simpan nota</button></div>';
    app.querySelector('[data-cancel]').onclick = function () { render(); };
    app.querySelector('[data-save]').onclick = function () {
      t.note = app.querySelector('[data-text]').value.replace(/\s+/g, ' ').trim().slice(0, 300);
      enqueue({ action: 'note', data: { date: state.data.date, trip: t.key, text: t.note } }); saveJson(KEY_DATA, state.data);
      toast('Nota disimpan'); render();
    };
  }

  function logout(expired) {
    [KEY_TOKEN, KEY_DRIVER, KEY_DATA, KEY_QUEUE].forEach(function (k) { localStorage.removeItem(k); });
    state = { token: '', driver: null, data: null, trip: '', sorting: null, busy: false };
    renderLogin(expired ? ERR.AUTH : '');
  }

  // ---------- demo mode (localhost?demo only): fake data, nothing is sent anywhere ----------
  function demoApi(action, data) {
    var db = demoApi.db = demoApi.db || { trips: [
      { key: 'Pergi 6:30 am', leg: 'Pergi', time: '6:30 am', ordered: false, note: '', students: [
        { id: 'D1', name: 'Aiman Hakim', kelas: 'Darjah 3', school: 'SK Jalan 3', from: 'Rumah', to: 'SK Jalan 3', address: 'No 1, Jalan 3/51, Seksyen 3', parent: 'Puan Contoh', phones: ['60100000001'], notes: 'Tunggu depan pagar', status: '', baru: false },
        { id: 'D2', name: 'Siti Nur', kelas: 'Tingkatan 2', school: 'SMK Jalan 3', from: 'Transit Flat PKNS (Seksyen 3)', to: 'SMK Jalan 3', address: '', parent: 'Encik Contoh', phones: ['60100000002', '60100000003'], notes: 'Alahan kacang', status: '', baru: false },
        { id: 'D3', name: 'Danish', kelas: 'Darjah 1', school: 'SK Jalan 3', from: 'Rumah', to: 'SK Jalan 3', address: 'No 9, Jalan 3/6K, Seksyen 3', parent: 'Puan Demo', phones: ['60100000004'], notes: '', status: '', baru: false }] },
      { key: 'Balik 1:00 pm', leg: 'Balik', time: '1:00 pm', ordered: false, note: '', students: [
        { id: 'D1', name: 'Aiman Hakim', kelas: 'Darjah 3', school: 'SK Jalan 3', from: 'SK Jalan 3', to: 'Rumah', address: 'No 1, Jalan 3/51, Seksyen 3', parent: 'Puan Contoh', phones: ['60100000001'], notes: '', status: '', baru: false }] }] };
    var res;
    if (action === 'login') res = data.pin === '1234' ? { ok: true, token: 'demo', driver: { name: 'Demo', van: 'WA 2438 U' } } : { ok: false, error: 'BAD_LOGIN' };
    else if (action === 'today') res = { ok: true, date: today(), driver: { name: 'Demo', van: 'WA 2438 U' }, trips: JSON.parse(JSON.stringify(db.trips)) };
    else if (action === 'mark') { db.trips.forEach(function (t) { if (t.key === data.trip) t.students.forEach(function (s) { if (s.id === data.studentId) s.status = data.status; }); }); res = { ok: true }; }
    else if (action === 'order') { var t = db.trips.filter(function (x) { return x.key === data.trip; })[0], pos = {}; data.ids.forEach(function (id, i) { pos[id] = i; }); t.students.sort(function (a, b) { return pos[a.id] - pos[b.id]; }); t.ordered = true; res = { ok: true }; }
    else if (action === 'note') { db.trips.forEach(function (t) { if (t.key === data.trip) t.note = data.text; }); res = { ok: true, text: data.text }; }
    return new Promise(function (r) { setTimeout(function () { r(res); }, 150); });
  }

  // ---------- start ----------
  if ('serviceWorker' in navigator && !DEMO) navigator.serviceWorker.register('/staff/sw.js', { scope: '/staff/' }).catch(function () {});
  if (state.token) { render(); load(true); flush(); } else renderLogin();
})();

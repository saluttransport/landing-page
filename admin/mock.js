/* Salut Admin, Tahap 1 (Pantau): screen mock-up with invented data only. No network calls, nothing is saved. */
(function () {
  'use strict';
  var app = document.getElementById('app'), top = document.querySelector('[data-top]'), bar = document.querySelector('[data-tabbar]'), toastEl = document.querySelector('[data-toast]');
  function ic(p) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">' + p + '</svg>'; }
  var I = {
    home: ic('<path d="M4 11l8-6 8 6"/><path d="M6 10v9h12v-9"/><path d="M10 19v-5h4v5"/>'), bill: ic('<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>'),
    act: ic('<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>'), gear: ic('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    search: ic('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'), back: ic('<path d="M15 5l-7 7 7 7"/>'), chev: ic('<path d="M9 5l7 7-7 7"/>'),
    check: ic('<path d="M5 12.5l4.5 4.5L19 7.5"/>'), warn: ic('<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>'), user: ic('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
    phone: ic('<path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'), chat: ic('<path d="M4 20l1.4-4A8 8 0 1 1 8 18.6z"/><path d="M9 10h6M9 13h4"/>'),
    link: ic('<path d="M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.5 1.5"/><path d="M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.5-1.5"/>')
  };
  var MONTHS = ['Januari 2027', 'Februari 2027'];
  // name, children [name, school, van, fee], status per month: p paid, u unpaid, h hold; day paid
  var F = [
    ['Azman Bin Contoh', [['Adam', 'SK Jalan 3', 'MCN', 80], ['Alya', 'SK Jalan 3', 'MCN', 70]], 'pp', 2], ['Rohana Binti Contoh', [['Irfan', 'SMK Jalan 3', 'WAU', 100]], 'pu'],
    ['Faridah Binti Contoh', [['Hana', 'SK Jalan 4', 'BGL', 80]], 'pp', 8], ['Kamal Bin Contoh', [['Danish', 'SK Jalan 3', 'WAU', 120], ['Dania', 'SMK Jalan 3', 'WAU', 100]], 'uu'],
    ['Suhaila Binti Contoh', [['Zara', 'SK Jalan 4', 'WKB', 90]], 'pp', 7], ['Nizam Bin Contoh', [['Luqman', 'SMK Jalan 4', 'BGL', 100]], 'pp', 5],
    ['Hafiz Bin Contoh', [['Mikael', 'SK Jalan 3', 'MCN', 80], ['Maryam', 'SK Jalan 3', 'MCN', 60], ['Musa', 'Seri ABIM', 'MCN', 60]], 'pp', 5], ['Salmah Binti Contoh', [['Iman', 'SK Jalan 4', 'BGL', 80]], 'pu'],
    ['Rizal Bin Contoh', [['Aqil', 'SMK Jalan 3', 'WAU', 110]], 'ph'], ['Norma Binti Contoh', [['Sofea', 'SK Jalan 3', 'WKB', 100]], 'pp', 4],
    ['Zaki Bin Contoh', [['Umar', 'SK Jalan 4', 'BGL', 80], ['Uwais', 'SK Jalan 4', 'BGL', 70]], 'pp', 3], ['Latifah Binti Contoh', [['Batrisya', 'SMK Jalan 4', 'BGL', 120]], 'pp', 1],
    ['Shahrul Bin Contoh', [['Haziq', 'SK Jalan 3', 'WAU', 80]], 'pu'], ['Aminah Binti Contoh', [['Safiya', 'SK Jalan 3', 'MCN', 80]], 'pp', 1]
  ].map(function (x, i) { return { id: i, name: x[0], kids: x[1], st: x[2], day: x[3], fee: x[1].reduce(function (a, k) { return a + k[3]; }, 0), phone: '01X-XXX ' + (1000 + i * 637) }; });
  var s = { tab: 'home', m: 1, f: 'all', q: '', fam: null, lock: 1, on: { paid: true, err: true, reg: true, late: false } };

  function esc(v) { return String(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function rm(n) { return 'RM' + n.toLocaleString('en-MY'); }
  function stat(f) { var c = f.st[s.m]; return c === 'p' ? 'paid' : c === 'h' ? 'hold' : (s.m && f.st[0] === 'u') ? 'old' : 'due'; }
  function owed(f) { var n = 0; for (var i = 0; i <= s.m; i++) if (f.st[i] === 'u') n += f.fee; return n; }
  var P = { paid: ['ok', 'Dah bayar'], due: ['new', 'Belum bayar'], old: ['no', 'Tertunggak'], hold: ['', 'Hold'] };
  function pill(k) { return '<span class="sf-pill ' + P[k][0] + '">' + P[k][1] + '</span>'; }
  function sum(l) { return l.reduce(function (a, f) { return a + f.fee; }, 0); }
  function by(k) { return F.filter(function (f) { return stat(f) === k; }); }
  var tt; function toast(t) { toastEl.textContent = t; toastEl.hidden = false; clearTimeout(tt); tt = setTimeout(function () { toastEl.hidden = true; }, 2200); }

  function header() {
    top.innerHTML = s.fam !== null
      ? '<div class="sf-nav"><div class="l"><button class="sf-navbtn" data-back>' + I.back + 'Kembali</button></div><h1>Keluarga</h1><div class="r"></div></div>'
      : '<div class="sf-bar"><span class="sf-brandmark" aria-label="Salut Admin"><span class="sf-brand-icon"><img src="/assets/logo-128.png" alt="" width="38" height="38"></span><span class="sf-wordmark" aria-hidden="true"><b><span>S</span><span>A</span><span>L</span><span>U</span><span>T</span></b><small><span>A</span><span>D</span><span>M</span><span>I</span><span>N</span></small></span></span><span class="sf-vanchip">' + I.user + 'Awe</span></div>';
    var b = top.querySelector('[data-back]'); if (b) b.onclick = function () { s.fam = null; draw(); };
  }
  function tabs() {
    var T = [['home', I.home, 'Utama'], ['bills', I.bill, 'Bil'], ['feed', I.act, 'Aktiviti'], ['me', I.gear, 'Profil']], idx = T.map(function (x) { return x[0]; }).indexOf(s.tab);
    bar.hidden = s.fam !== null; app.classList.toggle('no-tabs', bar.hidden);
    bar.innerHTML = '<div class="in" style="--n:4"><span class="sf-glass" style="transform:translateX(' + idx * 100 + '%)"></span>' + T.map(function (x) { return '<button class="sf-tab' + (s.tab === x[0] ? ' on' : '') + '" data-tab="' + x[0] + '">' + x[1] + x[2] + '</button>'; }).join('') + '</div>';
    bar.querySelectorAll('[data-tab]').forEach(function (b) { b.onclick = function () { s.tab = b.dataset.tab; draw(); }; });
  }
  function head(t) { return '<div class="ad-head"><h1 class="sf-large">' + t + '</h1><select class="ad-month" data-month aria-label="Bulan">' + MONTHS.map(function (m, i) { return '<option value="' + i + '"' + (i === s.m ? ' selected' : '') + '>' + m + '</option>'; }).join('') + '</select></div>'; }
  function row(f) {
    var k = stat(f);
    return '<button class="sf-item tall press" data-fam="' + f.id + '"><span class="k"><span class="sf-name" style="display:block">' + esc(f.name) + '</span><span class="sf-small">' + f.kids.map(function (c) { return esc(c[0]); }).join(', ') + '</span></span><span class="ad-right"><span class="ad-rm">' + rm(k === 'old' ? owed(f) : f.fee) + '</span>' + pill(k) + '</span></button>';
  }
  function home() {
    var bill = F.filter(function (f) { return stat(f) !== 'hold'; }), paid = by('paid'), due = by('due'), old = by('old'), all = sum(bill), got = sum(paid), pct = Math.round(got / all * 100);
    var last = paid.slice().sort(function (a, b) { return b.day - a.day; }).slice(0, 4);
    return head('Utama') +
      '<div class="card ad-hero"><div class="lab">Dah terkumpul</div><div class="amt">' + rm(got) + '</div><div class="of">daripada ' + rm(all) + '</div><div class="sf-progress"><i style="width:' + pct + '%"></i></div><div class="ft"><span>' + pct + '%</span><span>Baki ' + rm(all - got) + '</span></div></div>' +
      '<div class="ad-tiles">' + [['paid', paid, 'Dah bayar', 'var(--ok)', sum(paid)], ['due', due, 'Belum bayar', '#b7791f', sum(due)], ['old', old, 'Tertunggak', 'var(--no)', old.reduce(function (a, f) { return a + owed(f); }, 0)]].map(function (x) { return '<button class="card ad-tile press" data-filter="' + x[0] + '"><b style="color:' + x[3] + '">' + x[1].length + '</b><span>' + x[2] + '</span><small>' + rm(x[4]) + '</small></button>'; }).join('') + '</div>' +
      (s.m ? '<div class="sf-section">Perlu perhatian</div><div class="sf-group card">' +
        '<button class="sf-item tall press" data-fam="7"><span class="ad-ic no">' + I.warn + '</span><span class="k"><span class="sf-name" style="display:block">Invois tak sampai</span><span class="sf-small">Salmah Binti Contoh, WhatsApp gagal</span></span><span class="chev">' + I.chev + '</span></button>' +
        '<button class="sf-item tall press" data-fam="3"><span class="ad-ic amber">' + I.bill + '</span><span class="k"><span class="sf-name" style="display:block">2 bulan belum bayar</span><span class="sf-small">Kamal Bin Contoh, RM440</span></span><span class="chev">' + I.chev + '</span></button></div>' : '') +
      '<div class="sf-section">Bayaran terkini</div><div class="sf-group card">' + last.map(function (f) { return '<button class="sf-item tall press" data-fam="' + f.id + '"><span class="ad-ic ok">' + I.check + '</span><span class="k"><span class="sf-name" style="display:block">' + esc(f.name) + '</span><span class="sf-small">' + f.day + ' ' + MONTHS[s.m].slice(0, 3) + '</span></span><span class="ad-rm">' + rm(f.fee) + '</span></button>'; }).join('') + '</div>';
  }
  function listHtml() {
    var q = s.q.toLowerCase(), l = F.filter(function (f) { return (s.f === 'all' || stat(f) === s.f) && (!q || (f.name + ' ' + f.kids.map(function (k) { return k[0]; }).join(' ')).toLowerCase().indexOf(q) >= 0); });
    return l.length ? '<div class="sf-muted" style="margin:0 4px 8px">' + l.length + ' keluarga</div><div class="sf-group card">' + l.map(row).join('') + '</div>' : '<div class="sf-empty card"><b>Tiada keluarga dijumpai</b>Cuba nama lain atau tukar tapisan.</div>';
  }
  function bills() {
    return head('Bil') + '<div class="sf-search">' + I.search + '<input class="sf-input" type="search" data-q placeholder="Nama penjaga atau anak" aria-label="Cari" value="' + esc(s.q) + '"></div>' +
      '<div class="ad-chips">' + [['all', 'Semua'], ['due', 'Belum bayar'], ['old', 'Tertunggak'], ['paid', 'Dah bayar'], ['hold', 'Hold']].map(function (c) { return '<button class="ad-chip' + (s.f === c[0] ? ' on' : '') + '" data-filter="' + c[0] + '">' + c[1] + ' ' + (c[0] === 'all' ? F.length : by(c[0]).length) + '</button>'; }).join('') + '</div><div data-list>' + listHtml() + '</div>';
  }
  function family(f) {
    var k = stat(f), mo = MONTHS[s.m], sh = mo.slice(0, 3), prev = s.m ? 'Jan' : 'Dis', fail = f.id === 7 && s.m;
    var tl = k === 'hold' ? [['', 'Bil ditahan (Hold)', 'Tiada peringatan dihantar']] : [[fail ? 'no' : 'ok', fail ? 'Invois WhatsApp gagal' : 'Invois dihantar', '25 ' + prev + ', 7:12 pagi']];
    if (k === 'paid') tl.push(['ok', 'Bayaran diterima', f.day + ' ' + sh + ', melalui Billplz'], ['ok', 'Resit dihantar', f.day + ' ' + sh]); else if (k !== 'hold') tl.push(['', 'Peringatan dihantar', '5 ' + sh + ', 9:00 pagi']);
    return '<h1 class="sf-large" style="font-size:24px;margin-bottom:12px">' + esc(f.name) + '</h1><div class="card ad-bill"><div class="top"><div><div class="sf-muted">' + mo + '</div><div class="amt">' + rm(f.fee) + '</div></div>' + pill(k) + '</div>' +
      (k === 'old' ? '<div class="sf-alert" style="margin-top:12px">' + I.warn + '<span>Januari juga belum dibayar. Jumlah tunggakan ' + rm(owed(f)) + '.</span></div>' : '') + '</div>' +
      '<div class="ad-acts"><button class="ad-act press" data-toast-msg="Dalam app sebenar: buka chat WhatsApp">' + I.chat + 'WhatsApp</button><button class="ad-act press" data-toast-msg="Dalam app sebenar: telefon penjaga">' + I.phone + 'Telefon</button><button class="ad-act press" data-toast-msg="Dalam app sebenar: pautan bayaran disalin">' + I.link + 'Salin pautan</button></div>' +
      '<div class="sf-section">Anak</div><div class="sf-group card">' + f.kids.map(function (c) { return '<div class="sf-item tall" style="cursor:default"><span class="k"><span class="sf-name" style="display:block">' + esc(c[0]) + '</span><span class="sf-small">' + c[1] + ' · Van ' + c[2] + '</span></span><span class="ad-rm">' + rm(c[3]) + '</span></div>'; }).join('') + '</div>' +
      '<div class="sf-section">Perjalanan bil</div><div class="card ad-tl">' + tl.map(function (t) { return '<div class="t ' + t[0] + '"><b>' + t[1] + '</b><div class="sf-small">' + t[2] + '</div></div>'; }).join('') + '</div>' +
      '<div class="sf-section">Bulan lain</div><div class="sf-group card">' + MONTHS.map(function (m, i) { if (i === s.m) return ''; var c = f.st[i]; return '<div class="sf-item" style="cursor:default"><span class="k">' + m + '</span><span class="ad-rm">' + rm(f.fee) + '</span>' + pill(c === 'p' ? 'paid' : c === 'h' ? 'hold' : 'due') + '</div>'; }).join('') + '</div>';
  }
  function feed() {
    var A = [['Hari ini', [['ok', I.check, 'Faridah Binti Contoh bayar RM80', '9:41 pagi', 2]]], ['Semalam', [['ok', I.check, 'Suhaila Binti Contoh bayar RM90', '8:15 malam', 4], ['blue', I.user, 'Pendaftaran baru: Contoh Binti Rekaan', '2:30 petang, tunggu kelulusan']]],
      ['5 Februari', [['', I.chat, 'Peringatan dihantar kepada 6 keluarga', '9:00 pagi'], ['no', I.warn, 'Invois Salmah Binti Contoh gagal', '25 Jan, belum selesai', 7]]]];
    return '<h1 class="sf-large" style="margin-bottom:4px">Aktiviti</h1>' + A.map(function (g) { return '<div class="sf-section">' + g[0] + '</div><div class="sf-group card">' + g[1].map(function (x) { var t = x[4] === undefined ? 'div' : 'button'; return '<' + t + ' class="sf-item tall"' + (t === 'button' ? ' data-fam="' + x[4] + '"' : ' style="cursor:default"') + '><span class="ad-ic ' + x[0] + '">' + x[1] + '</span><span class="k"><span class="sf-name" style="display:block;white-space:normal">' + x[2] + '</span><span class="sf-small">' + x[3] + '</span></span></' + t + '>'; }).join('') + '</div>'; }).join('');
  }
  function me() {
    return '<h1 class="sf-large">Profil</h1><div class="sf-sub">Awe · Admin</div><div class="sf-section">Notifikasi</div><div class="sf-group card">' + [['paid', 'Bayaran masuk'], ['err', 'Invois gagal atau ralat sistem'], ['reg', 'Pendaftaran baru'], ['late', 'Ringkasan belum bayar, setiap pagi Isnin']].map(function (x) { return '<button class="sf-item" role="switch" aria-checked="' + s.on[x[0]] + '" data-sw="' + x[0] + '"><span class="k">' + x[1] + '</span><span class="sf-switch' + (s.on[x[0]] ? ' on' : '') + '"><i></i></span></button>'; }).join('') + '</div>' +
      '<div class="sf-section">Keselamatan</div><div class="sf-group card"><div class="sf-item" style="cursor:default"><span class="k">Kunci Face ID</span><span class="v">Hidup</span></div><div class="sf-setrow"><div class="k">Kunci semula selepas keluar app</div><div class="sf-seg" style="--n:3"><span class="sf-glass" style="transform:translateX(' + s.lock * 100 + '%)"></span>' + ['Serta-merta', '1 minit', '5 minit'].map(function (t, i) { return '<button data-lock="' + i + '"' + (s.lock === i ? ' class="on" aria-pressed="true"' : ' aria-pressed="false"') + '>' + t + '</button>'; }).join('') + '</div></div></div>';
  }
  function bind(root) {
    root.querySelectorAll('[data-fam]').forEach(function (b) { b.onclick = function () { s.fam = +b.dataset.fam; draw(); }; });
    root.querySelectorAll('[data-filter]').forEach(function (b) { b.onclick = function () { s.f = b.dataset.filter; s.q = ''; s.tab = 'bills'; draw(); }; });
    root.querySelectorAll('[data-toast-msg]').forEach(function (b) { b.onclick = function () { toast(b.dataset.toastMsg); }; });
    root.querySelectorAll('[data-sw]').forEach(function (b) { b.onclick = function () { var k = b.dataset.sw; s.on[k] = !s.on[k]; b.setAttribute('aria-checked', s.on[k]); b.querySelector('.sf-switch').classList.toggle('on', s.on[k]); }; });
    root.querySelectorAll('[data-lock]').forEach(function (b) { b.onclick = function () { s.lock = +b.dataset.lock; draw(); }; });
    var m = root.querySelector('[data-month]'); if (m) m.onchange = function () { s.m = +m.value; draw(); };
    var q = root.querySelector('[data-q]'); if (q) q.oninput = function () { s.q = q.value; var l = root.querySelector('[data-list]'); l.innerHTML = listHtml(); bind(l); };
  }
  function draw() {
    header(); tabs();
    app.innerHTML = '<div class="view-in">' + (s.fam !== null ? family(F[s.fam]) : { home: home, bills: bills, feed: feed, me: me }[s.tab]()) + '</div>';
    app.scrollTop = 0; bind(app);
  }
  draw();
})();

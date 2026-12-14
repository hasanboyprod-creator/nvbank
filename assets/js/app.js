/* NV Bank — Telegram Mini App
 * Bank amallarini avtomatlashtirish: rejalashtirilgan to'lovlar, yaxlitlash jamg'armasi,
 * maoshdan avtomatik jamg'arish, balans va limit nazorati.
 */
(() => {
  'use strict';

  // ---------- Telegram ----------
  const tg = window.Telegram && window.Telegram.WebApp;
  const inTg = !!(tg && tg.initData);
  const tgUser = (inTg && tg.initDataUnsafe && tg.initDataUnsafe.user) || null;
  if (tg) {
    try {
      tg.ready();
      tg.expand();
      if (tg.isVersionAtLeast && tg.isVersionAtLeast('6.1')) {
        tg.setHeaderColor('#070b16');
        tg.setBackgroundColor('#070b16');
      }
      if (tg.isVersionAtLeast && tg.isVersionAtLeast('7.7') && tg.disableVerticalSwipes) tg.disableVerticalSwipes();
      if (tg.isVersionAtLeast && tg.isVersionAtLeast('7.10') && tg.setBottomBarColor) tg.setBottomBarColor('#070b16');
    } catch (e) { /* eski versiya */ }
  }

  // ---------- Bayram davri (1-dekabr — 15-yanvar) ----------
  const isFestive = (d = new Date()) => d.getMonth() === 11 || (d.getMonth() === 0 && d.getDate() <= 15);
  const nyYear = () => { const d = new Date(); return d.getMonth() === 11 ? d.getFullYear() + 1 : d.getFullYear(); };
  const FESTIVE = isFestive();
  document.body.classList.toggle('festive', FESTIVE);

  // ---------- Yordamchilar ----------
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const KEY = 'nvbank:v1';
  const DAY = 864e5;
  const fmt = (n) => String(Math.round(Math.abs(n))).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const CUR = { UZS: { s: "so'm", n: "O'zbek so'mi", f: '🇺🇿' }, USD: { s: '$', n: 'AQSH dollari', f: '🇺🇸' }, EUR: { s: '€', n: 'Yevro', f: '🇪🇺' } };
  const fmt2 = (n) => { const [i, d] = Math.abs(n).toFixed(2).split('.'); return `${i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.${d}`; };
  const money = (n, cur = 'UZS') => (cur === 'UZS' ? `${fmt(n)} so'm` : `${CUR[cur].s}${fmt2(n)}`);
  const round2 = (n) => Math.round(n * 100) / 100;
  const NOEXP = ['savings', 'exchange'];
  const parseNum = (s) => Number(String(s || '').replace(/\D/g, '')) || 0;
  const uid = () => Math.random().toString(36).slice(2, 10);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const mask = (num) => `${num.slice(0, 4)} •••• •••• ${num.slice(-4)}`;
  const brandOf = (num) => {
    const d = String(num).replace(/\D/g, '');
    if (/^(8600|5614)/.test(d)) return 'UZCARD';
    if (/^9860/.test(d)) return 'HUMO';
    if (/^4/.test(d)) return 'VISA';
    if (/^5[1-5]/.test(d)) return 'MASTERCARD';
    return '';
  };
  const MONTHS = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
  const dateLabel = (ts) => {
    const d = new Date(ts), now = new Date();
    const t = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const sameDay = (a, b) => a.toDateString() === b.toDateString();
    if (sameDay(d, now)) return `Bugun, ${t}`;
    if (sameDay(d, new Date(Date.now() - DAY))) return `Kecha, ${t}`;
    return `${d.getDate()} ${MONTHS[d.getMonth()]}, ${t}`;
  };
  const haptic = (type = 'light') => {
    if (!state || !state.haptic) return;
    const h = tg && tg.HapticFeedback;
    if (!h) return navigator.vibrate && navigator.vibrate(type === 'error' ? [30, 40, 30] : 8);
    if (['success', 'error', 'warning'].includes(type)) h.notificationOccurred(type);
    else if (type === 'select') h.selectionChanged();
    else h.impactOccurred(type);
  };

  const CATS = {
    food: { n: 'Oziq-ovqat', i: '🛒', c: '#c9a45c' },
    cafe: { n: 'Kafe va restoran', i: '☕', c: '#c2622d' },
    transport: { n: 'Transport', i: '🚕', c: '#3a6ff0' },
    shop: { n: 'Xaridlar', i: '🛍', c: '#a3245a' },
    utility: { n: 'Kommunal', i: '💡', c: '#128a69' },
    mobile: { n: 'Aloqa va internet', i: '📱', c: '#6b4bc4' },
    transfer: { n: "O'tkazmalar", i: '↗', c: '#5b6b80' },
    gift: { n: "Sovg'alar", i: '🎁', c: '#b4233c' },
    exchange: { n: 'Ayirboshlash', i: '⇄', c: '#0e8fa8' },
    savings: { n: "Jamg'arma", i: '◎', c: '#b8923a' },
    income: { n: 'Kirim', i: '💰', c: '#1f9d6b' },
    other: { n: 'Boshqa', i: '◆', c: '#7d8796' },
  };

  const SERVICES = [
    { id: 'ucell', n: 'Ucell', i: '📶', cat: 'mobile', f: 'Telefon raqami', ph: '+998 94 000 00 00' },
    { id: 'beeline', n: 'Beeline', i: '🐝', cat: 'mobile', f: 'Telefon raqami', ph: '+998 90 000 00 00' },
    { id: 'uzmobile', n: 'Uzmobile', i: '📱', cat: 'mobile', f: 'Telefon raqami', ph: '+998 99 000 00 00' },
    { id: 'mobiuz', n: 'Mobiuz', i: '📲', cat: 'mobile', f: 'Telefon raqami', ph: '+998 97 000 00 00' },
    { id: 'elektr', n: 'Elektr energiya', i: '💡', cat: 'utility', f: 'Hisob raqami', ph: '0000000' },
    { id: 'gaz', n: 'Tabiiy gaz', i: '🔥', cat: 'utility', f: 'Abonent raqami', ph: '0000000' },
    { id: 'suv', n: 'Ichimlik suvi', i: '💧', cat: 'utility', f: 'Abonent raqami', ph: '0000000' },
    { id: 'internet', n: 'Uy interneti', i: '🌐', cat: 'mobile', f: 'Login', ph: 'login' },
    { id: 'tv', n: 'Televidenie', i: '📺', cat: 'mobile', f: 'Shartnoma raqami', ph: '000000' },
    { id: 'jarima', n: 'Jarimalar', i: '🚔', cat: 'other', f: 'Qaror raqami', ph: 'AA0000000' },
    { id: 'soliq', n: 'Soliqlar', i: '🏛', cat: 'other', f: 'STIR', ph: '000000000' },
    { id: 'talim', n: "Ta'lim", i: '🎓', cat: 'other', f: 'Shartnoma raqami', ph: '000000' },
  ];

  const RULE_KINDS = {
    schedule: { c: '#3a6ff0', i: '⏱', n: "Rejalashtirilgan to'lov", d: "Belgilangan vaqtda avtomatik to'lov" },
    roundup: { c: '#c9a45c', i: '🪙', n: 'Yaxlitlash jamg\'armasi', d: "Har xariddagi qoldiq jamg'armaga" },
    salary: { c: '#1f9d6b', i: '💼', n: 'Kirimdan jamg\'arish', d: "Har kirimning foizi jamg'armaga" },
    lowbal: { c: '#c2622d', i: '🔔', n: 'Balans nazorati', d: 'Balans kamayganda ogohlantirish' },
    limit: { c: '#b4233c', i: '🛡', n: 'Xarajat limiti', d: 'Oylik kategoriya limiti' },
  };
  const PERIODS = { daily: 'Har kuni', weekly: 'Har hafta', monthly: 'Har oy' };

  // ---------- Holat (state) ----------
  let state;

  function rng(seed) {
    return () => {
      seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seedState() {
    const r = rng(2026);
    const cards = [
      { id: 'c1', name: 'NV Gold', number: '4278310045125521', exp: '09/29', balance: 18450000, style: 'gold', frozen: false },
      { id: 'c2', name: 'NV Navy', number: '8600140098770912', exp: '03/28', balance: 6230000, style: 'navy', frozen: false },
      { id: 'c3', name: 'NV Onyx', number: '9860020011443307', exp: '12/27', balance: 2870000, style: 'onyx', frozen: false },
      ...foreignCards(),
    ];
    const M = {
      food: ['Korzinka', 'Makro', 'Havas', 'Dehqon bozori'],
      cafe: ['Safia', 'Evos', 'Chopar Pizza', 'Cafe Bon'],
      transport: ['Yandex Go', 'Metro', 'MyTaxi', 'AYOQSH'],
      shop: ['Uzum Market', 'Texnomart', 'Mediapark', 'Zara'],
      utility: ['Elektr energiya', 'Hududgaz', 'Suvsoz'],
      mobile: ['Ucell', 'Beeline', 'Uy interneti'],
    };
    const range = { food: [40, 600], cafe: [35, 320], transport: [12, 90], shop: [120, 2400], utility: [80, 400], mobile: [20, 150] };
    const keys = Object.keys(M);
    const tx = [];
    const now = Date.now();
    for (let d = 89; d >= 0; d--) {
      const base = now - d * DAY;
      const n = 1 + Math.floor(r() * 4);
      for (let k = 0; k < n; k++) {
        const cat = keys[Math.floor(r() * keys.length)];
        const [lo, hi] = range[cat];
        const amt = Math.round((lo + r() * (hi - lo))) * 1000;
        const ts = base - Math.floor(r() * 12 * 3600e3);
        if (ts > now) continue;
        tx.push({ id: uid(), ts, title: M[cat][Math.floor(r() * M[cat].length)], cat, amount: -amt, cardId: cards[Math.floor(r() * 3)].id });
      }
      if (d % 15 === 3) tx.push({ id: uid(), ts: base - 6 * 3600e3, title: 'Maosh — NV Group', cat: 'income', amount: 12000000, cardId: 'c1' });
      if (d % 11 === 5) tx.push({ id: uid(), ts: base - 3 * 3600e3, title: "Kiruvchi o'tkazma", cat: 'income', amount: (2 + Math.floor(r() * 8)) * 100000, cardId: 'c2' });
    }
    foreignTx(now).forEach((t) => tx.push(t));
    tx.sort((a, b) => b.ts - a.ts);

    const at9 = (days) => { const d = new Date(now + days * DAY); d.setHours(9, 0, 0, 0); return d.getTime(); };
    return {
      v: 1,
      pinHash: null,
      hide: false,
      haptic: true,
      mainCard: 'c1',
      cards,
      tx,
      rules: [
        { id: uid(), kind: 'schedule', on: true, title: 'Ucell — balans', service: 'ucell', account: '+998 94 123 45 67', amount: 20000, period: 'weekly', cardId: 'c2', nextRun: now + 75e3, runs: 3 },
        { id: uid(), kind: 'schedule', on: true, title: 'Uy interneti', service: 'internet', account: 'nv_home', amount: 150000, period: 'monthly', cardId: 'c1', nextRun: at9(6), runs: 5 },
        { id: uid(), kind: 'roundup', on: true, title: 'Yaxlitlash jamg\'armasi', step: 5000, runs: 41 },
        { id: uid(), kind: 'salary', on: true, title: 'Maoshning 10% i', percent: 10, runs: 6 },
        { id: uid(), kind: 'lowbal', on: true, title: 'Balans nazorati', threshold: 500000, runs: 0 },
        { id: uid(), kind: 'limit', on: true, title: 'Kafe limiti', cat: 'cafe', amount: 2500000, runs: 0 },
      ],
      savings: { name: 'Yangi avtomobil', target: 60000000, amount: 8400000 },
      rates: DEFAULT_RATES,
      autoSaved: 1270000,
      contacts: [
        { name: 'Aziza R.', number: '8600120034567788' },
        { name: 'Bobur T.', number: '9860010022334455' },
        { name: 'Dilnoza S.', number: '4278000011112222' },
        { name: 'Jasur M.', number: '5614000098765432' },
      ],
      notifs: [{ id: uid(), ts: now - 2 * 3600e3, icon: '✨', text: "NV Bank'ga xush kelibsiz! Avtomatlashtirish bo'limini sinab ko'ring.", read: false }],
      log: [
        { ts: now - DAY * 1.2, text: "Yaxlitlash: 3 200 so'm jamg'armaga o'tkazildi" },
        { ts: now - DAY * 3, text: "Maoshdan 1 200 000 so'm jamg'armaga ajratildi" },
        { ts: now - DAY * 7, text: "Ucell — balans: 20 000 so'm to'landi" },
      ],
    };
  }

  const DEFAULT_RATES = { USD: { cb: 12185.77, diff: 13.65 }, EUR: { cb: 13141.13, diff: -32.76 }, date: '13.12.2026', src: 'default' };
  function foreignCards() {
    return [
      { id: 'cu', name: 'NV Visa Dollar', number: '4278310077110047', exp: '11/30', balance: 2450, cur: 'USD', style: 'dollar', frozen: false },
      { id: 'ce', name: 'NV Visa Euro', number: '4278310055220193', exp: '11/30', balance: 1320.5, cur: 'EUR', style: 'euro', frozen: false },
    ];
  }
  function foreignTx(now) {
    const r = DEFAULT_RATES;
    return [
      ['cu', 'USD', 34.2, 'AliExpress', 'shop', 2.2], ['cu', 'USD', 15.49, 'Netflix', 'mobile', 6.4], ['cu', 'USD', 120, 'Booking.com', 'other', 11],
      ['ce', 'EUR', 210, 'Lufthansa', 'transport', 4.5], ['ce', 'EUR', 48.9, 'Amazon.de', 'shop', 9.1],
    ].map(([cardId, cur, orig, title, cat, d]) => ({ id: uid(), ts: now - d * DAY, title, cat, cardId, cur, orig: -orig, amount: -Math.round(orig * r[cur].cb) }));
  }

  function load() {
    try {
      const s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.v === 1) {
        // Migratsiya: valyuta kartalari va kurslar
        if (!s.cards.some((c) => c.cur === 'USD' || c.cur === 'EUR')) { s.cards.push(...foreignCards()); s.tx.push(...foreignTx(Date.now())); s.tx.sort((a, b) => b.ts - a.ts); }
        if (!s.rates) s.rates = DEFAULT_RATES;
        if (['aurora', 'ruby', 'sunset'].includes(s.theme)) s.theme = 'jewel';
        return s;
      }
    } catch (e) { /* */ }
    return seedState();
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* */ }
  }
  state = load();

  // ---------- Mavzular ----------
  const THEMES = {
    jewel: { n: 'Gavhar', c: ['#0a0c10', '#19b38a', '#3a6ff0', '#b4233c'] },
    bordo: { n: 'Bordo', c: ['#12070b', '#c0304f', '#d6b16a', '#2e8b6e'] },
    midnight: { n: 'Yarim tun', c: ['#070b16', '#e8c27a', '#3f6df6', '#2fbf8f'] },
    emerald: { n: 'Zumrad', c: ['#04120e', '#34d399', '#f2b8a2', '#fbbf24'] },
    graphite: { n: 'Grafit', c: ['#0c0d0f', '#d9dee5', '#2fa4a9', '#c0563b'] },
    arctic: { n: 'Arktika', c: ['#eef2f9', '#1f4fd1', '#0f8a6a', '#b4233c'] },
  };
  let T = {};
  const cssVar = (n) => getComputedStyle(document.documentElement).getPropertyValue(n).trim();
  function applyTheme(name) {
    if (!THEMES[name]) name = 'jewel';
    document.documentElement.dataset.theme = name;
    T = { bg: cssVar('--bg'), accent: cssVar('--accent'), accentHi: cssVar('--accent-hi'), accentLo: cssVar('--accent-lo'), accentRGB: cssVar('--accent-rgb'), second: cssVar('--second'), third: cssVar('--third'), snow: cssVar('--snow'), muted: cssVar('--muted'), track: cssVar('--track') };
    const meta = document.querySelector('meta[name="theme-color"]'); if (meta) meta.content = T.bg;
    if (tg && tg.isVersionAtLeast && tg.isVersionAtLeast('6.1')) {
      try { tg.setHeaderColor(T.bg); tg.setBackgroundColor(T.bg); if (tg.setBottomBarColor && tg.isVersionAtLeast('7.10')) tg.setBottomBarColor(T.bg); } catch (e) { /* */ }
    }
  }
  applyTheme(state.theme || 'jewel');

  async function hashPin(pin) {
    const salt = 'nvbank:' + ((tgUser && tgUser.id) || 'local') + ':';
    if (window.crypto && crypto.subtle) {
      const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + pin));
      return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
    }
    let h = 0; for (const ch of salt + pin) h = (h * 31 + ch.charCodeAt(0)) | 0; return 'x' + h;
  }

  // ---------- Fon: qor yog'ishi (bayramda) yoki tillo zarrachalar ----------
  (function snow() {
    const cv = $('#bg'), ctx = cv.getContext('2d');
    let W, H, dpr, ps = [];
    const make = (top) => ({
      x: Math.random() * W, y: top ? -10 : Math.random() * H,
      r: (Math.random() * (FESTIVE ? 2.2 : 1.4) + .5) * dpr,
      vy: (FESTIVE ? Math.random() * .7 + .35 : -(Math.random() * .25 + .05)) * dpr,
      sway: Math.random() * 1.2 + .3, p: Math.random() * Math.PI * 2,
      gold: !FESTIVE || Math.random() < .12,
    });
    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      W = cv.width = innerWidth * dpr; H = cv.height = innerHeight * dpr;
      cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
      ps = Array.from({ length: Math.min(FESTIVE ? 90 : 50, Math.floor(innerWidth / (FESTIVE ? 4.5 : 8))) }, () => make(false));
    };
    resize(); addEventListener('resize', resize);
    const loop = () => {
      if (!document.hidden) {
        ctx.clearRect(0, 0, W, H);
        for (const p of ps) {
          p.p += .015; p.y += p.vy; p.x += Math.sin(p.p) * p.sway * .4 * dpr;
          if (FESTIVE && p.y > H + 10) Object.assign(p, make(true));
          if (!FESTIVE && p.y < -10) { p.y = H + 10; p.x = Math.random() * W; }
          const a = p.gold ? .35 + Math.sin(p.p * 3) * .3 : .35 + (p.r / dpr) * .18;
          ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7);
          ctx.fillStyle = p.gold ? `rgba(${T.accentRGB},${a})` : `rgba(${T.snow},${Math.min(.9, a)})`;
          ctx.fill();
        }
      }
      requestAnimationFrame(loop);
    };
    loop();
  })();

  // Gulchambar chiroqlari
  if (FESTIVE) {
    const g = $('#garland'), n = Math.max(10, Math.round(innerWidth / 30));
    g.innerHTML = Array.from({ length: n }, (_, i) => {
      const t = i / (n - 1), y = Math.sin(t * Math.PI) * 10;
      return `<i style="--y:${y.toFixed(1)}px;--d:${(i % 4) * .45}s"></i>`;
    }).join('');
  }

  // Konfetti
  function confetti() {
    const cv = $('#confetti'), ctx = cv.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; cv.style.width = innerWidth + 'px'; cv.style.height = innerHeight + 'px';
    const cols = [T.accent, T.accentHi, T.second, T.third, '#c9a45c', '#b4233c', '#ffffff'];
    const parts = Array.from({ length: 140 }, () => ({
      x: innerWidth / 2 * dpr, y: innerHeight * .45 * dpr,
      vx: (Math.random() - .5) * 16 * dpr, vy: (-Math.random() * 14 - 4) * dpr,
      w: (Math.random() * 6 + 4) * dpr, h: (Math.random() * 4 + 3) * dpr,
      r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[Math.floor(Math.random() * cols.length)],
    }));
    const t0 = performance.now();
    const step = () => {
      const el = performance.now() - t0;
      ctx.clearRect(0, 0, cv.width, cv.height);
      for (const p of parts) {
        p.vy += .35 * dpr; p.vx *= .985; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r);
        ctx.globalAlpha = Math.max(0, 1 - el / 2600); ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); ctx.restore();
      }
      if (el < 2600) requestAnimationFrame(step); else ctx.clearRect(0, 0, cv.width, cv.height);
    };
    requestAnimationFrame(step);
  }

  // ---------- Ekranlar ----------
  const show = (id) => {
    $$('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
    const sp = $('#splash');
    if (sp && id !== 'splash') setTimeout(() => sp.remove(), 900);
  };

  // ---------- PIN / Kirish ----------
  let pinBuf = '', pinMode = 'enter', firstPin = '', attempts = 0, lockUntil = 0;
  $$('#keypad button').forEach((b, i) => b.style.setProperty('--i', i));

  function setupAuth() {
    const name = tgUser ? tgUser.first_name : '';
    paintAvatar($('#authAvatar'));
    pinBuf = ''; paintDots();
    $('#pinHint').textContent = '';
    if (!state.pinHash) {
      pinMode = 'create';
      $('#authTitle').textContent = name ? `Salom, ${name}!` : 'Xush kelibsiz';
      $('#authSub').textContent = "Xavfsizlik uchun 4 xonali PIN-kod yarating";
    } else {
      pinMode = 'enter';
      $('#authTitle').textContent = name ? `Xush kelibsiz, ${name}` : 'Xush kelibsiz';
      $('#authSub').textContent = 'Kirish uchun PIN-kodni kiriting';
    }
  }
  function paintDots(cls) {
    const dots = $('#pinDots');
    $$('i', dots).forEach((d, i) => d.classList.toggle('on', i < pinBuf.length));
    dots.classList.remove('shake', 'success');
    if (cls) { void dots.offsetWidth; dots.classList.add(cls); }
  }
  $('#keypad').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const k = b.dataset.k;
    if (Date.now() < lockUntil) { $('#pinHint').textContent = `Bloklangan: ${Math.ceil((lockUntil - Date.now()) / 1000)} soniya`; haptic('error'); return; }
    if (k === 'del') { pinBuf = pinBuf.slice(0, -1); haptic('select'); return paintDots(); }
    if (k === 'bio') return biometric();
    if (pinBuf.length >= 4) return;
    pinBuf += k; haptic('light'); paintDots();
    if (pinBuf.length === 4) setTimeout(submitPin, 160);
  });
  addEventListener('keydown', (e) => {
    if (!$('#auth').classList.contains('active')) return;
    if (/^\d$/.test(e.key)) $(`#keypad [data-k="${e.key}"]`).click();
    if (e.key === 'Backspace') $('#keypad [data-k="del"]').click();
  });

  async function submitPin() {
    const pin = pinBuf;
    if (pinMode === 'create') {
      firstPin = pin; pinMode = 'confirm'; pinBuf = ''; paintDots();
      $('#authSub').textContent = 'PIN-kodni yana bir bor kiriting';
      return;
    }
    if (pinMode === 'confirm' || pinMode === 'change2') {
      if (pin !== firstPin) {
        haptic('error'); paintDots('shake');
        $('#pinHint').textContent = 'PIN-kodlar mos kelmadi. Qaytadan urining';
        pinMode = pinMode === 'confirm' ? 'create' : 'change1';
        $('#authSub').textContent = 'Yangi 4 xonali PIN-kod kiriting';
        setTimeout(() => { pinBuf = ''; paintDots(); }, 450);
        return;
      }
      state.pinHash = await hashPin(pin); save();
      return unlock(pinMode === 'confirm' ? 'PIN-kod yaratildi ✓' : "PIN-kod o'zgartirildi ✓");
    }
    if (pinMode === 'old') {
      if ((await hashPin(pin)) !== state.pinHash) {
        haptic('error'); paintDots('shake'); $('#pinHint').textContent = "Joriy PIN-kod noto'g'ri";
        setTimeout(() => { pinBuf = ''; paintDots(); }, 450);
        return;
      }
      pinMode = 'change1'; pinBuf = ''; paintDots(); $('#pinHint').textContent = '';
      $('#authSub').textContent = 'Yangi 4 xonali PIN-kod kiriting';
      return;
    }
    if (pinMode === 'change1') {
      firstPin = pin; pinMode = 'change2'; pinBuf = ''; paintDots();
      $('#authSub').textContent = 'Yangi PIN-kodni tasdiqlang';
      return;
    }
    // enter
    if ((await hashPin(pin)) === state.pinHash) {
      attempts = 0;
      return unlock();
    }
    attempts++;
    haptic('error'); paintDots('shake');
    if (attempts >= 5) { lockUntil = Date.now() + 30e3; attempts = 0; $('#pinHint').textContent = "Ko'p urinish. 30 soniyaga bloklandi"; }
    else $('#pinHint').textContent = `Noto'g'ri PIN-kod. Qolgan urinishlar: ${5 - attempts}`;
    setTimeout(() => { pinBuf = ''; paintDots(); }, 450);
  }

  function unlock(msg) {
    haptic('success');
    pinBuf = '••••';
    paintDots('success');
    setTimeout(() => {
      show('app');
      enterApp();
      if (msg) toast(msg);
    }, 520);
  }

  function biometric() {
    const bm = tg && tg.BiometricManager;
    if (!state.pinHash) return toast('Avval PIN-kod yarating');
    if (!bm || !(tg.isVersionAtLeast && tg.isVersionAtLeast('7.2'))) return toast('Biometriya faqat Telegram ichida mavjud');
    const go = () => {
      if (!bm.isBiometricAvailable) return toast('Qurilmada biometriya mavjud emas');
      const auth = () => bm.authenticate({ reason: 'NV Bank ilovasiga kirish' }, (ok) => ok ? unlock() : haptic('error'));
      if (!bm.isAccessGranted) bm.requestAccess({ reason: 'Tezkor kirish uchun biometriyadan foydalanish' }, (ok) => ok ? auth() : toast('Ruxsat berilmadi'));
      else auth();
    };
    bm.isInited ? go() : bm.init(go);
  }

  $('#forgotPin').addEventListener('click', () => {
    confirmBox("PIN-kodni tiklash uchun ilova ma'lumotlari tozalanadi. Davom etasizmi?", () => {
      localStorage.removeItem(KEY); state = seedState(); save(); setupAuth(); toast('Yangi PIN-kod yarating');
    });
  });

  // ---------- Ilovaga kirish ----------
  let entered = false, autoTimer;
  function enterApp() {
    document.body.classList.toggle('hide-bal', !!state.hide);
    if (FESTIVE && state.nyGreeted !== nyYear()) {
      state.nyGreeted = nyYear();
      state.notifs.unshift({ id: uid(), ts: Date.now(), icon: '🎄', text: `Yangi ${nyYear()}-yil muborak! 15-yanvargacha xaridlarga 2% keshbek va bayramona «Qishki» karta.`, read: false });
      save();
      setTimeout(confetti, 700);
    }
    renderAll(true);
    switchTab('home', true);
    runAutomation();
    if (!entered) {
      entered = true;
      autoTimer = setInterval(runAutomation, 10e3);
      verifyTelegram();
      fetchRates();
    }
  }

  async function fetchRates() {
    try {
      const j = await (await fetch('/api/rates')).json();
      if (j.ok && j.USD && j.EUR) {
        state.rates = { USD: { cb: j.USD.cb, diff: j.USD.diff }, EUR: { cb: j.EUR.cb, diff: j.EUR.diff }, date: j.USD.date, src: 'CBU' };
        save(); renderTotal(); renderCards(); renderFx(); renderFromCards();
      }
    } catch (e) { /* oflayn — saqlangan kurs ishlatiladi */ }
  }

  async function verifyTelegram() {
    if (!inTg) return;
    try {
      const r = await fetch('/api/auth', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ initData: tg.initData }) });
      const j = await r.json();
      if (j.ok) $('#verifyBadge').hidden = false;
    } catch (e) { /* oflayn */ }
  }

  function paintAvatar(el) {
    const span = $('span', el);
    if (tgUser && tgUser.photo_url) { span.style.backgroundImage = `url("${tgUser.photo_url}")`; span.textContent = ''; }
    else {
      const n = tgUser ? `${tgUser.first_name || ''} ${tgUser.last_name || ''}`.trim() : '';
      span.textContent = (n && n.split(/\s+/).map((w) => w[0]).join('').slice(0, 2).toUpperCase()) || 'NV';
    }
  }
  const holderName = () => (tgUser ? `${tgUser.first_name || ''} ${tgUser.last_name || ''}`.trim() : 'NV BANK CLIENT').toUpperCase();
  const fullName = () => (tgUser ? `${tgUser.first_name || ''} ${tgUser.last_name || ''}`.trim() : 'Hurmatli mijoz');

  // ---------- Bank amallari ----------
  const card = (id) => state.cards.find((c) => c.id === id);
  // Kurslar: bank sotib olish (buy) va sotish (sell) — MB kursidan ±0.6%
  const rate = (cur) => { if (cur === 'UZS') return { cb: 1, buy: 1, sell: 1 }; const cb = (state.rates[cur] || DEFAULT_RATES[cur]).cb; return { cb, buy: round2(cb * 0.994), sell: round2(cb * 1.006) }; };
  const curOf = (c) => c.cur || 'UZS';
  const uzsOf = (c) => (curOf(c) === 'UZS' ? c.balance : c.balance * rate(curOf(c)).cb);
  // so'mdagi summani karta valyutasiga (bank kartadan sotib oladi)
  const fromUzs = (c, uzs) => (curOf(c) === 'UZS' ? uzs : round2(uzs / rate(curOf(c)).buy));
  // so'mni kartaga kiritish (bank valyutani sotadi)
  const creditUzs = (c, uzs) => { const v = curOf(c) === 'UZS' ? uzs : round2(uzs / rate(curOf(c)).sell); c.balance = round2(c.balance + v); return v; };
  const total = () => state.cards.reduce((s, c) => s + uzsOf(c), 0);
  const savingsRule = (kind) => state.rules.find((r) => r.kind === kind && r.on);

  function addLog(text) { state.log.unshift({ ts: Date.now(), text }); state.log = state.log.slice(0, 40); }
  function notify(icon, text) {
    state.notifs.unshift({ id: uid(), ts: Date.now(), icon, text, read: false });
    state.notifs = state.notifs.slice(0, 50);
    toast(`${icon} ${text}`);
  }

  function spend({ cardId, amount, title, cat, fee = 0, auto = false, meta }) {
    const c = card(cardId);
    if (!c) return { ok: false, err: 'Karta topilmadi' };
    if (c.frozen) return { ok: false, err: 'Karta muzlatilgan' };
    if (amount <= 0) return { ok: false, err: "Summa noto'g'ri" };
    const foreign = curOf(c) !== 'UZS';
    const debit = fromUzs(c, amount + fee);
    if (c.balance < debit) return { ok: false, err: "Kartada mablag' yetarli emas" };
    c.balance = round2(c.balance - debit);
    const t = { id: uid(), ts: Date.now(), title, cat, amount: -amount, fee, cardId, auto, meta };
    if (foreign) { t.cur = curOf(c); t.orig = -debit; }
    state.tx.unshift(t);
    // Yangi yil keshbeki: xaridlar uchun 2%
    if (FESTIVE && !auto && !foreign && ['shop', 'food', 'cafe', 'gift'].includes(cat)) {
      const cb = Math.round((amount * 0.02) / 100) * 100;
      if (cb > 0) {
        c.balance += cb;
        state.tx.unshift({ id: uid(), ts: Date.now(), title: '🎄 Yangi yil keshbeki 2%', cat: 'income', amount: cb, cardId, auto: true });
        addLog(`Yangi yil keshbeki: +${money(cb)}`);
      }
    }
    // Yaxlitlash qoidasi
    const ru = savingsRule('roundup');
    if (ru && !foreign && !NOEXP.includes(cat)) {
      const extra = Math.ceil(amount / ru.step) * ru.step - amount;
      if (extra > 0 && c.balance >= extra) {
        c.balance -= extra; state.savings.amount += extra; state.autoSaved += extra; ru.runs++;
        state.tx.unshift({ id: uid(), ts: Date.now(), title: 'Yaxlitlash jamg\'armasi', cat: 'savings', amount: -extra, cardId, auto: true });
        addLog(`Yaxlitlash: ${money(extra)} jamg'armaga o'tkazildi`);
      }
    }
    checkGuards();
    save();
    return { ok: true, tx: t };
  }

  function income({ cardId, amount, title, auto = false }) {
    const c = card(cardId), cur = curOf(c);
    c.balance = round2(c.balance + amount);
    const t = { id: uid(), ts: Date.now(), title, cat: 'income', amount: cur === 'UZS' ? amount : Math.round(amount * rate(cur).cb), cardId, auto };
    if (cur !== 'UZS') { t.cur = cur; t.orig = amount; }
    state.tx.unshift(t);
    const sr = savingsRule('salary');
    if (sr && cur === 'UZS') {
      const part = Math.round((amount * sr.percent) / 100 / 1000) * 1000;
      if (part > 0) {
        c.balance -= part; state.savings.amount += part; state.autoSaved += part; sr.runs++;
        state.tx.unshift({ id: uid(), ts: Date.now(), title: `Kirimdan ${sr.percent}% jamg'arma`, cat: 'savings', amount: -part, cardId, auto: true });
        addLog(`Kirimdan ${money(part)} jamg'armaga ajratildi`);
        notify('💼', `${money(part)} avtomatik jamg'armaga o'tkazildi`);
      }
    }
    save();
  }

  function nextFrom(ts, period) {
    const d = new Date(ts);
    if (period === 'daily') d.setDate(d.getDate() + 1);
    else if (period === 'weekly') d.setDate(d.getDate() + 7);
    else d.setMonth(d.getMonth() + 1);
    return d.getTime();
  }

  function checkGuards() {
    const now = new Date();
    const dayKey = now.toDateString();
    const monKey = `${now.getFullYear()}-${now.getMonth()}`;
    for (const r of state.rules) {
      if (!r.on) continue;
      if (r.kind === 'lowbal') {
        const low = state.cards.filter((c) => uzsOf(c) < r.threshold);
        if (low.length && r.lastAlert !== dayKey) {
          r.lastAlert = dayKey; r.runs++;
          notify('🔔', `${low.map((c) => c.name).join(', ')}: balans ${money(r.threshold)} dan kam`);
          addLog(`Balans nazorati: ogohlantirish yuborildi`);
        }
      }
      if (r.kind === 'limit') {
        const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
        const spent = state.tx.filter((t) => t.cat === r.cat && t.ts >= start && t.amount < 0).reduce((s, t) => s - t.amount, 0);
        r.spent = spent;
        if (spent > r.amount && r.lastAlert !== monKey) {
          r.lastAlert = monKey; r.runs++;
          notify('🛡', `${CATS[r.cat].n}: oylik limit oshdi (${money(spent)} / ${money(r.amount)})`);
          addLog(`Limit nazorati: ${CATS[r.cat].n} limiti oshdi`);
        }
      }
    }
  }

  function runAutomation() {
    const now = Date.now();
    let changed = false;
    for (const r of state.rules) {
      if (!r.on || r.kind !== 'schedule' || r.nextRun > now) continue;
      const res = spend({ cardId: r.cardId, amount: r.amount, title: r.title, cat: (SERVICES.find((s) => s.id === r.service) || {}).cat || 'transfer', auto: true, meta: r.account });
      if (res.ok) {
        r.runs++; r.lastRun = now;
        addLog(`${r.title}: ${money(r.amount)} avtomatik to'landi`);
        notify('⚡', `Avto-to'lov: ${r.title} — ${money(r.amount)}`);
        flashRule(r.id);
      } else {
        addLog(`${r.title}: bajarilmadi — ${res.err}`);
        notify('⚠️', `Avto-to'lov bajarilmadi: ${r.title} (${res.err})`);
      }
      let n = r.nextRun;
      while (n <= now) n = nextFrom(n, r.period);
      r.nextRun = n;
      changed = true;
    }
    checkGuards();
    save();
    if (changed) renderAll();
    else { renderRules(); renderBell(); }
  }

  // ---------- Render ----------
  function renderAll(anim) {
    renderHeader();
    renderTotal(anim);
    renderCards();
    renderSavings();
    renderFx();
    renderRecent();
    renderFromCards();
    renderContacts();
    renderRules();
    renderAutoStats();
    renderLog();
    renderHistory();
    renderBell();
    if (currentTab === 'analytics') renderAnalytics();
  }

  function renderHeader() {
    const h = new Date().getHours();
    $('#greet').textContent = h < 5 ? 'Xayrli tun' : h < 11 ? 'Xayrli tong' : h < 17 ? 'Xayrli kun' : h < 22 ? 'Xayrli kech' : 'Xayrli tun';
    $('#userName').textContent = tgUser ? tgUser.first_name : 'Mijoz';
    $('#profName').textContent = fullName();
    $('#profSub').textContent = tgUser && tgUser.username ? '@' + tgUser.username : 'Premium mijoz';
    paintAvatar($('#avatar')); paintAvatar($('#profAvatar'));
    $('#hideToggle').classList.toggle('on', !!state.hide);
    $('#hapticToggle').classList.toggle('on', !!state.haptic);
  }

  let shownTotal = 0;
  function renderTotal(anim) {
    const el = $('#totalBalance');
    const target = total();
    const from = anim ? 0 : shownTotal;
    const t0 = performance.now(), dur = anim ? 1400 : 600;
    el.classList.add('money');
    const step = (t) => {
      const k = Math.min(1, Math.max(0, performance.now() - t0) / dur), e = 1 - Math.pow(1 - k, 4);
      el.innerHTML = `${fmt(from + (target - from) * e)} <small>so'm</small>`;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    shownTotal = target;
    const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
    const net = state.tx.filter((t) => t.ts >= start.getTime() && !NOEXP.includes(t.cat)).reduce((s, t) => s + t.amount, 0);
    const fx = state.cards.filter((c) => curOf(c) !== 'UZS');
    let hold = $('#fxHold');
    if (!hold) { hold = document.createElement('div'); hold.id = 'fxHold'; hold.className = 'fx-hold'; $('.total').appendChild(hold); }
    const sums = {}; fx.forEach((c) => (sums[curOf(c)] = (sums[curOf(c)] || 0) + c.balance));
    hold.innerHTML = Object.entries(sums).map(([k, v]) => `<span class="money">${CUR[k].f} ${money(v, k)}</span>`).join('');
    const d = $('#monthDelta');
    d.textContent = `${net >= 0 ? '▲ +' : '▼ −'}${money(net)} shu oy`;
    d.classList.toggle('neg', net < 0);
  }

  function renderCards() {
    const sc = $('#cardsScroller');
    sc.innerHTML = state.cards.map((c) => `
      <div class="bcard ${c.style} ${c.frozen ? 'frozen' : ''}" data-card="${c.id}">
        ${c.style === 'winter' ? '<span class="flakes"></span><span class="ribbon"></span>' : ''}${curOf(c) !== 'UZS' ? `<span class="wm">${CUR[curOf(c)].s}</span>` : ''}
        <div class="row"><span class="bname">${esc(c.name)}${c.id === state.mainCard ? ' · Asosiy' : ''}${curOf(c) !== 'UZS' ? ` · <b class="curtag">${curOf(c)}</b>` : ''}</span><span class="net ${c.style === 'gold' ? '' : 'gold-text'}">${brandOf(c.number)}</span></div>
        <div class="row chip-row"><div class="chip"></div><svg class="nfc" viewBox="0 0 24 24"><path d="M6 9a4.5 4.5 0 0 1 0 6M9.5 6.5a8 8 0 0 1 0 11M13 4a11.5 11.5 0 0 1 0 16"/></svg></div>
        <div class="bal money">${curOf(c) === 'UZS' ? `${fmt(c.balance)} <small>so'm</small>` : `${CUR[curOf(c)].s}${fmt2(c.balance)} <small>${curOf(c)}</small>`}</div>
        <div class="row"><div><span class="num">${mask(c.number)}</span><span class="holder">${esc(holderName())}</span></div><span class="exp">${c.exp}</span></div>
      </div>`).join('') + `<div class="bcard add" data-card="new"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg><b>Yangi karta</b></div>`;
    $('#cardDots').innerHTML = [...state.cards, 0].map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('');
  }
  $('#cardsScroller').addEventListener('scroll', (e) => {
    const sc = e.target, w = sc.firstElementChild ? sc.firstElementChild.offsetWidth + 14 : 1;
    const i = Math.round(sc.scrollLeft / w);
    $$('#cardDots i').forEach((d, k) => d.classList.toggle('on', k === i));
  }, { passive: true });
  $('#cardsScroller').addEventListener('pointermove', (e) => {
    const el = e.target.closest('.bcard:not(.add)'); if (!el) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    el.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 14}deg)`;
  });
  $('#cardsScroller').addEventListener('pointerleave', () => $$('.bcard').forEach((c) => (c.style.transform = '')), true);
  $('#cardsScroller').addEventListener('click', (e) => {
    const el = e.target.closest('.bcard'); if (!el) return;
    haptic('light');
    el.dataset.card === 'new' ? newCardSheet() : cardSheet(el.dataset.card);
  });

  function renderSavings() {
    const s = state.savings, p = Math.min(100, (s.amount / s.target) * 100);
    $('#savingsPanel').innerHTML = `
      <div class="ring-prog"><svg viewBox="0 0 64 64"><circle class="bgc" cx="32" cy="32" r="28"/><circle class="fg" cx="32" cy="32" r="28" style="stroke-dashoffset:176"/></svg><b>${Math.round(p)}%</b></div>
      <div class="info"><small>Jamg'arma maqsadi</small><b>${esc(s.name)}</b><small class="money">${money(s.amount)} / ${money(s.target)}</small></div>
      <button class="icon-btn sm" data-tool="goal" aria-label="Maqsad">›</button>`;
    requestAnimationFrame(() => setTimeout(() => { const fg = $('#savingsPanel .fg'); if (fg) fg.style.strokeDashoffset = 176 - (176 * p) / 100; }, 80));
  }

  const txItem = (t) => {
    const c = CATS[t.cat] || CATS.other, cd = card(t.cardId);
    return `<li><div class="tx-ico" style="--c:${c.c}">${c.i}</div><div class="tx-main"><b>${esc(t.title)}</b><small>${dateLabel(t.ts)} · ${c.n}${cd ? ' · ' + cd.number.slice(-4) : ''}</small></div>
      <div class="tx-amt money ${t.amount > 0 ? 'in' : ''}">${t.amount > 0 ? '+' : '−'}${t.cur ? money(t.orig, t.cur) : fmt(t.amount)}${t.cur ? `<small class="sub">≈ ${fmt(t.amount)} so'm</small>` : ''}${t.auto ? '<small>⚡ avto</small>' : ''}</div></li>`;
  };
  function renderRecent() {
    $('#recentTx').innerHTML = state.tx.slice(0, 6).map(txItem).join('') || '<li class="empty">Amallar yo\'q</li>';
  }
  function renderHistory() {
    const q = ($('#txSearch').value || '').toLowerCase().trim();
    const list = state.tx.filter((t) => !q || t.title.toLowerCase().includes(q) || (CATS[t.cat] || CATS.other).n.toLowerCase().includes(q)).slice(0, 80);
    $('#allTx').innerHTML = list.map(txItem).join('') || '<li class="empty">Hech narsa topilmadi</li>';
  }
  $('#txSearch').addEventListener('input', renderHistory);

  function renderBell() { $('#bellDot').hidden = !state.notifs.some((n) => !n.read); }

  // ---------- Tablar ----------
  let currentTab = 'home';
  function switchTab(tab, silent) {
    currentTab = tab;
    $$('.view').forEach((v) => v.classList.toggle('active', v.dataset.view === tab));
    $$('#tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
    const btn = $(`#tabbar [data-tab="${tab}"]`), glow = $('#tabGlow');
    glow.style.opacity = tab === 'auto' ? 0 : 1;
    glow.style.left = btn.offsetLeft + btn.offsetWidth / 2 - 11 + 'px';
    $(`.view[data-view="${tab}"]`).scrollTop = 0;
    if (tab === 'analytics') renderAnalytics();
    if (!silent) haptic('select');
    syncBackButton();
  }
  $('#tabbar').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) switchTab(b.dataset.tab); });
  document.addEventListener('click', (e) => {
    const g = e.target.closest('[data-goto]');
    if (g) { switchTab('analytics'); setTimeout(() => $('#txSearch').scrollIntoView({ behavior: 'smooth' }), 300); }
  });

  // Tezkor tugmalar
  $('.quick').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const a = b.dataset.action;
    if (a === 'transfer') { switchTab('payments'); setSeg('transfer'); }
    if (a === 'pay') { switchTab('payments'); setSeg('services'); }
    if (a === 'topup') topupSheet();
    if (a === 'auto') switchTab('auto');
    if (a === 'gift') giftSheet();
  });
  $('#nyBanner').addEventListener('click', () => { haptic('light'); giftSheet(); });

  // ---------- Yangi yil countdown ----------
  function tickCountdown() {
    if (!FESTIVE) return;
    const target = new Date(nyYear(), 0, 1).getTime(), left = target - Date.now();
    if (left <= 0) {
      $('#nyTitle').textContent = `Yangi ${nyYear()}-yil muborak! 🎉`;
      $('#countdown').innerHTML = `<div style="padding:8px 12px"><span>Bayram keshbeki 2% — 15-yanvargacha</span></div>`;
      return;
    }
    const d = Math.floor(left / DAY), h = Math.floor((left % DAY) / 3600e3), m = Math.floor((left % 3600e3) / 6e4), sec = Math.floor((left % 6e4) / 1e3);
    $('#nyTitle').textContent = `${nyYear()}-yilgacha qoldi`;
    $('#countdown').innerHTML = [[d, 'kun'], [h, 'soat'], [m, 'daq'], [sec, 'son']].map(([v, l]) => `<div><b>${String(v).padStart(2, '0')}</b><span>${l}</span></div>`).join('');
  }
  if (FESTIVE) { tickCountdown(); setInterval(() => { if (currentTab === 'home') tickCountdown(); }, 1000); }

  // ---------- Sovg'a yuborish ----------
  function giftSheet() {
    let pick = fromCard, ico = '🎁';
    const wishes = ['Yangi yilingiz bilan! Baxt va omad tilayman ✨', "Yangi yil quvonch va to'kinlik olib kelsin 🎄", 'Barcha orzularingiz ushalsin! 🥂'];
    openSheet(`
      <h3>🎁 Yangi yil sovg'asi</h3><p class="muted">Pul sovg'asini tabrik bilan yuboring</p>
      <div class="gift-preview"><div class="g-ico" id="gIco">🎁</div><p id="gPrev">${esc(wishes[0])}</p></div>
      <div class="chips" id="gIcons"><button type="button" data-v="🎁" class="on">🎁</button><button type="button" data-v="🎄">🎄</button><button type="button" data-v="⛄">⛄</button><button type="button" data-v="🥂">🥂</button><button type="button" data-v="✨">✨</button></div>
      <div class="form" style="margin-top:16px">
        <label>Qabul qiluvchi karta raqami</label>
        <div class="input-wrap"><input id="gCard" inputmode="numeric" placeholder="8600 0000 0000 0000" maxlength="19" /><span class="card-brand" id="gBrand"></span></div>
        <div class="contacts" id="gContacts" style="margin-top:10px">${state.contacts.slice(0, 5).map((c, i) => `<button type="button" data-i="${i}"><i>${esc(c.name.split(' ').map((w) => w[0]).join(''))}</i>${esc(c.name)}</button>`).join('')}</div>
        <label>Summa</label>
        <div class="input-wrap amount"><input id="gAmt" inputmode="numeric" placeholder="0" /><span>so'm</span></div>
        <div class="chips" id="gChips"><button type="button" data-v="100000">100 000</button><button type="button" data-v="202700">202 700</button><button type="button" data-v="500000">500 000</button><button type="button" data-v="1000000">1 mln</button></div>
        <label>Tabrik</label>
        <div class="input-wrap"><input id="gMsg" maxlength="80" value="${esc(wishes[0])}" /></div>
        <div class="chips" id="gWishes">${wishes.map((w, i) => `<button type="button" data-i="${i}">${['Baxt', "To'kinlik", 'Orzular'][i]}</button>`).join('')}</div>
        <label>Qaysi kartadan</label><div class="select" id="gCards"></div>
      </div><br>
      <button class="btn-gold" id="gSend"><span>Sovg'ani yuborish</span></button>`, (root) => {
      const card$ = $('#gCard', root), msg$ = $('#gMsg', root);
      cardPicker($('#gCards', root), pick, (id) => (pick = id));
      card$.oninput = () => { const d = formatCardInput(card$); $('#gBrand', root).textContent = brandOf(d); };
      $('#gAmt', root).oninput = (e) => formatMoneyInput(e.target);
      msg$.oninput = () => ($('#gPrev', root).textContent = msg$.value);
      $('#gIcons', root).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; ico = b.dataset.v; $('#gIco', root).textContent = ico; $$('#gIcons button', root).forEach((x) => x.classList.toggle('on', x === b)); haptic('select'); };
      $('#gChips', root).onclick = (e) => { const b = e.target.closest('button'); if (b) { $('#gAmt', root).value = fmt(+b.dataset.v); haptic('select'); } };
      $('#gWishes', root).onclick = (e) => { const b = e.target.closest('button'); if (b) { msg$.value = wishes[+b.dataset.i]; msg$.oninput(); } };
      $('#gContacts', root).onclick = (e) => { const b = e.target.closest('button'); if (b) { card$.value = state.contacts[+b.dataset.i].number; card$.oninput(); } };
      $('#gSend', root).onclick = () => {
        const num = card$.value.replace(/\D/g, ''), amt = parseNum($('#gAmt', root).value);
        if (num.length !== 16) return fail("Karta raqami 16 ta raqamdan iborat bo'lishi kerak");
        if (num === card(pick).number) return fail("Bir xil kartaga yuborib bo'lmaydi");
        if (amt < 1000) return fail("Minimal summa 1 000 so'm");
        const own = ownCard(num), name = own ? own.name : fakeName(num), fee = feeFor(num, amt);
        const res = spend({ cardId: pick, amount: amt, fee, title: `${ico} Sovg'a: ${name}`, cat: 'gift', meta: msg$.value });
        if (!res.ok) return fail(res.err);
        if (own) { creditUzs(own, amt); save(); }
        confetti();
        successSheet("Sovg'a yuborildi!", amt, [['Kimga', name], ['Karta', mask(num)], ['Tabrik', msg$.value || '—'], ['Komissiya', money(fee)]], '🎄 Yangi yil keshbeki 2% hisoblandi');
        renderAll();
      };
    });
  }

  // ---------- O'tkazma ----------
  let fromCard = state.mainCard;
  function setSeg(seg) {
    $$('#paySeg button').forEach((b) => b.classList.toggle('on', b.dataset.seg === seg));
    $$('.seg-pane').forEach((p) => p.classList.toggle('on', p.dataset.pane === seg));
  }
  $('#paySeg').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { haptic('select'); setSeg(b.dataset.seg); } });

  function cardPicker(el, selected, onPick) {
    el.innerHTML = state.cards.map((c) => `<button type="button" data-id="${c.id}" class="${c.id === selected ? 'on' : ''}"><small>${esc(c.name)} · ${c.number.slice(-4)}</small><b class="money">${money(c.balance, curOf(c))}</b></button>`).join('');
    requestAnimationFrame(() => { const on = $('.on', el); if (on) el.scrollLeft = on.offsetLeft - el.offsetLeft - 4; });
    el.onclick = (e) => {
      const b = e.target.closest('button'); if (!b) return;
      $$('button', el).forEach((x) => x.classList.toggle('on', x === b));
      haptic('select'); onPick(b.dataset.id);
    };
  }
  function renderFromCards() {
    if (!card(fromCard)) fromCard = state.cards[0].id;
    cardPicker($('#fromCardSel'), fromCard, (id) => { fromCard = id; updateFee(); });
  }

  const fakeName = (num) => {
    const first = ['Aziz', 'Malika', 'Sardor', 'Nodira', 'Javohir', 'Kamola', 'Otabek', 'Shahlo', 'Rustam', 'Gulnoza'];
    const last = ['A', 'B', 'D', 'E', 'K', 'M', 'N', 'R', 'S', 'T', 'X', 'Y'];
    let h = 0; for (const ch of num) h = (h * 17 + +ch) % 9973;
    return `${first[h % first.length]} ${last[h % last.length]}.`;
  };
  const ownCard = (num) => state.cards.find((c) => c.number === num);
  const feeFor = (num, amt) => (ownCard(num) ? 0 : Math.round(amt * 0.005));

  function formatCardInput(inp) {
    const d = inp.value.replace(/\D/g, '').slice(0, 16);
    inp.value = d.replace(/(.{4})/g, '$1 ').trim();
    return d;
  }
  function formatMoneyInput(inp) {
    const n = parseNum(inp.value);
    inp.value = n ? fmt(n) : '';
    return n;
  }
  $('#toCard').addEventListener('input', (e) => {
    const d = formatCardInput(e.target);
    $('#toBrand').textContent = brandOf(d);
    const rc = $('#recipient');
    if (d.length === 16) {
      const own = ownCard(d);
      rc.hidden = false;
      rc.textContent = own ? `✓ O'z kartangiz: ${own.name}` : `✓ Qabul qiluvchi: ${fakeName(d)}`;
      haptic('light');
    } else rc.hidden = true;
    updateFee();
  });
  $('#trAmount').addEventListener('input', (e) => { formatMoneyInput(e.target); updateFee(); });
  $('#amountChips').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    $('#trAmount').value = fmt(+b.dataset.v); haptic('select'); updateFee();
  });
  function updateFee() {
    const num = $('#toCard').value.replace(/\D/g, ''), amt = parseNum($('#trAmount').value);
    const fee = feeFor(num, amt);
    const fc = card(fromCard), fxNote = fc && curOf(fc) !== 'UZS' && amt ? ` · Kartadan: ${money(fromUzs(fc, amt + fee), curOf(fc))}` : '';
    $('#trFee').textContent = `Komissiya: ${money(fee)}${fee ? ' (0,5%)' : ''} · Jami: ${money(amt + fee)}${fxNote}`;
  }
  $('#transferForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const num = $('#toCard').value.replace(/\D/g, ''), amt = parseNum($('#trAmount').value);
    if (num.length !== 16) return fail("Karta raqami 16 ta raqamdan iborat bo'lishi kerak");
    if (num === card(fromCard).number) return fail("Bir xil kartaga o'tkazib bo'lmaydi");
    if (amt < 1000) return fail("Minimal summa 1 000 so'm");
    const fee = feeFor(num, amt), own = ownCard(num), name = own ? own.name : fakeName(num);
    openSheet(`
      <h3>O'tkazmani tasdiqlang</h3>
      <div class="result">
        <div><span>Kimga</span><b>${esc(name)}</b></div>
        <div><span>Karta</span><b>${mask(num)}</b></div>
        <div><span>Qayerdan</span><b>${esc(card(fromCard).name)} · ${card(fromCard).number.slice(-4)}</b></div>
        <div><span>Komissiya</span><b>${money(fee)}</b></div>
        <div><span>Jami</span><b class="big">${money(amt + fee)}</b></div>
      </div>
      <button class="btn-gold" id="doTransfer"><span>Tasdiqlash</span></button>
      <button class="btn-ghost" data-close>Bekor qilish</button>`, (root) => {
      $('#doTransfer', root).onclick = () => {
        const res = spend({ cardId: fromCard, amount: amt, fee, title: `O'tkazma: ${name}`, cat: own ? 'savings' : 'transfer', meta: num });
        if (!res.ok) return fail(res.err);
        if (own) { creditUzs(own, amt); save(); }
        if (!own && !state.contacts.some((c) => c.number === num)) { state.contacts.unshift({ name, number: num }); state.contacts = state.contacts.slice(0, 10); save(); }
        successSheet("O'tkazma bajarildi", amt, [['Qabul qiluvchi', name], ['Karta', mask(num)], ['Komissiya', money(fee)], ['Tranzaksiya ID', res.tx.id.toUpperCase()]]);
        $('#transferForm').reset(); $('#recipient').hidden = true; $('#toBrand').textContent = ''; updateFee();
        renderAll();
      };
    });
  });

  function renderContacts() {
    $('#contacts').innerHTML = state.contacts.map((c, i) => `<button data-i="${i}"><i>${esc(c.name.split(' ').map((w) => w[0]).join(''))}</i>${esc(c.name)}</button>`).join('');
  }
  $('#contacts').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    const c = state.contacts[+b.dataset.i];
    const inp = $('#toCard'); inp.value = c.number; inp.dispatchEvent(new Event('input'));
    $('#trAmount').focus();
  });

  // ---------- Xizmatlar ----------
  $('#services').innerHTML = SERVICES.map((s) => `<button data-s="${s.id}"><i class="ic" style="--c:${CATS[s.cat].c}">${s.i}</i>${esc(s.n)}<small>${CATS[s.cat].n}</small></button>`).join('');
  $('#services').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    haptic('light'); serviceSheet(SERVICES.find((s) => s.id === b.dataset.s));
  });
  function serviceSheet(s) {
    let pick = fromCard;
    openSheet(`
      <h3>${s.i} ${esc(s.n)}</h3>
      <p class="muted">${CATS[s.cat].n}</p>
      <div class="form">
        <label>${esc(s.f)}</label>
        <div class="input-wrap"><input id="svAcc" placeholder="${esc(s.ph)}" /></div>
        <label>Summa</label>
        <div class="input-wrap amount"><input id="svAmt" inputmode="numeric" placeholder="0" /><span>so'm</span></div>
        <label>Karta</label>
        <div class="select" id="svCards"></div>
        <label class="row-check"><input type="checkbox" id="svAuto" /> Har oy avtomatik to'lash</label>
      </div>
      <br><button class="btn-gold" id="svPay"><span>To'lash</span></button>`, (root) => {
      cardPicker($('#svCards', root), pick, (id) => (pick = id));
      $('#svAmt', root).addEventListener('input', (e) => formatMoneyInput(e.target));
      $('#svPay', root).onclick = () => {
        const acc = $('#svAcc', root).value.trim(), amt = parseNum($('#svAmt', root).value);
        if (acc.length < 3) return fail(`${s.f}ni kiriting`);
        if (amt < 1000) return fail("Minimal summa 1 000 so'm");
        const res = spend({ cardId: pick, amount: amt, title: s.n, cat: s.cat, meta: acc });
        if (!res.ok) return fail(res.err);
        let extra = '';
        if ($('#svAuto', root).checked) {
          state.rules.unshift({ id: uid(), kind: 'schedule', on: true, title: s.n, service: s.id, account: acc, amount: amt, period: 'monthly', cardId: pick, nextRun: nextFrom(Date.now(), 'monthly'), runs: 0 });
          addLog(`Yangi avto-to'lov: ${s.n}`); save(); extra = "⚡ Har oyga avto-to'lov yoqildi";
        }
        successSheet("To'lov bajarildi", amt, [['Xizmat', s.n], [s.f, acc], ['Karta', card(pick).name]], extra);
        renderAll();
      };
    });
  }

  // ---------- Avtomatlashtirish ----------
  function ruleDesc(r) {
    switch (r.kind) {
      case 'schedule': return `${money(r.amount)} · ${PERIODS[r.period]} · ${(card(r.cardId) || {}).name || '—'}`;
      case 'roundup': return `Har xarid ${fmt(r.step)} so'mgacha yaxlitlanadi`;
      case 'salary': return `Har kirimning ${r.percent}% i jamg'armaga`;
      case 'lowbal': return `Balans ${money(r.threshold)} dan kam bo'lsa`;
      case 'limit': return `${CATS[r.cat].n}: ${money(r.spent || 0)} / ${money(r.amount)}`;
    }
    return '';
  }
  function ruleMeta(r) {
    if (r.kind === 'schedule') {
      const left = r.nextRun - Date.now();
      const when = left < 60e3 ? 'bir daqiqadan kam' : left < 3600e3 ? `${Math.round(left / 60e3)} daqiqa` : left < DAY ? `${Math.round(left / 3600e3)} soat` : `${Math.round(left / DAY)} kun`;
      return `Keyingisi: ${when}dan so'ng · ${r.runs} marta bajarildi`;
    }
    return `${r.runs} marta ishladi`;
  }
  function renderRules() {
    $('#rules').innerHTML = state.rules.map((r) => `
      <div class="rule ${r.on ? '' : 'off'}" data-id="${r.id}">
        <div class="r-ico" style="--c:${RULE_KINDS[r.kind].c}">${RULE_KINDS[r.kind].i}</div>
        <div class="r-main"><b>${esc(r.title)}</b><small>${ruleDesc(r)}</small><em>${ruleMeta(r)}</em></div>
        <span class="toggle ${r.on ? 'on' : ''}" data-act="toggle"></span>
        <button class="r-del" data-act="del" aria-label="O'chirish">×</button>
      </div>`).join('') || '<p class="empty">Qoidalar yo\'q. Shablondan qo\'shing</p>';
  }
  function flashRule(id) {
    setTimeout(() => { const el = $(`.rule[data-id="${id}"]`); if (el) { el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); } }, 50);
  }
  $('#rules').addEventListener('click', (e) => {
    const el = e.target.closest('.rule'); if (!el) return;
    const r = state.rules.find((x) => x.id === el.dataset.id);
    const act = e.target.closest('[data-act]');
    if (act && act.dataset.act === 'toggle') {
      r.on = !r.on; haptic('medium'); addLog(`${r.title}: ${r.on ? 'yoqildi' : "o'chirildi"}`);
      save(); renderRules(); renderAutoStats(); renderLog();
    } else if (act && act.dataset.act === 'del') {
      confirmBox(`«${r.title}» qoidasini o'chirasizmi?`, () => {
        state.rules = state.rules.filter((x) => x !== r); addLog(`Qoida o'chirildi: ${r.title}`);
        save(); renderRules(); renderAutoStats(); renderLog();
      });
    } else ruleSheet(r.kind, r);
  });

  function renderAutoStats() {
    const active = state.rules.filter((r) => r.on).length;
    $('#autoStats').innerHTML = `
      <div><b>${active}</b><small>Faol qoida</small></div>
      <div><b>${state.rules.reduce((s, r) => s + r.runs, 0)}</b><small>Avto amallar</small></div>
      <div><b class="money">${fmt(state.autoSaved / 1000)}k</b><small>Avto jamg'arildi</small></div>`;
  }
  function renderLog() {
    $('#autoLog').innerHTML = state.log.slice(0, 12).map((l) => `<li>${esc(l.text)}<small>${dateLabel(l.ts)}</small></li>`).join('') || '<li>Hali hech narsa yo\'q</li>';
  }
  $('#templates').innerHTML = Object.entries(RULE_KINDS).map(([k, v]) => `<button data-k="${k}"><i class="ic" style="--c:${v.c}">${v.i}</i><b>${v.n}</b><small>${v.d}</small></button>`).join('');
  $('#templates').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { haptic('light'); ruleSheet(b.dataset.k); } });
  $('#addRuleBtn').addEventListener('click', () => {
    openSheet(`<h3>Yangi qoida</h3><p class="muted">Avtomatlashtirish turini tanlang</p><div class="templates" id="pickKind">${$('#templates').innerHTML}</div>`, (root) => {
      $('#pickKind', root).onclick = (e) => { const b = e.target.closest('button'); if (b) ruleSheet(b.dataset.k); };
    });
  });

  function ruleSheet(kind, existing) {
    const r = existing || {};
    const K = RULE_KINDS[kind];
    let pick = r.cardId || fromCard;
    const dtLocal = (ts) => { const d = new Date(ts - new Date().getTimezoneOffset() * 6e4); return d.toISOString().slice(0, 16); };
    let fields = '';
    if (kind === 'schedule') {
      fields = `
        <label>Xizmat</label>
        <div class="input-wrap"><select id="rfSvc">${SERVICES.map((s) => `<option value="${s.id}" ${r.service === s.id ? 'selected' : ''}>${s.i} ${esc(s.n)}</option>`).join('')}<option value="p2p" ${r.service === 'p2p' ? 'selected' : ''}>↗ Kartaga o'tkazma</option></select></div>
        <label>Hisob / telefon / karta raqami</label>
        <div class="input-wrap"><input id="rfAcc" value="${esc(r.account || '')}" placeholder="Rekvizit" /></div>
        <label>Summa</label>
        <div class="input-wrap amount"><input id="rfAmt" inputmode="numeric" value="${r.amount ? fmt(r.amount) : ''}" placeholder="0" /><span>so'm</span></div>
        <label>Davriylik</label>
        <div class="chips" id="rfPer">${Object.entries(PERIODS).map(([k, v]) => `<button type="button" data-v="${k}" class="${(r.period || 'monthly') === k ? 'on' : ''}">${v}</button>`).join('')}</div>
        <label>Birinchi to'lov vaqti</label>
        <div class="input-wrap"><input type="datetime-local" id="rfAt" value="${dtLocal(r.nextRun || Date.now() + 60e3)}" /></div>
        <label>Karta</label><div class="select" id="rfCards"></div>`;
    } else if (kind === 'roundup') {
      fields = `<label>Yaxlitlash qadami</label><div class="chips" id="rfStep">${[1000, 5000, 10000].map((v) => `<button type="button" data-v="${v}" class="${(r.step || 5000) === v ? 'on' : ''}">${fmt(v)} so'm</button>`).join('')}</div>
        <p class="muted" style="margin-top:12px">Misol: 37 400 so'mlik xarid → 40 000 gacha yaxlitlanadi, 2 600 so'm jamg'armaga tushadi.</p>`;
    } else if (kind === 'salary') {
      fields = `<label>Foiz: <b id="rfPctV">${r.percent || 10}%</b></label><input type="range" class="range" id="rfPct" min="1" max="50" value="${r.percent || 10}" />`;
    } else if (kind === 'lowbal') {
      fields = `<label>Chegara summasi</label><div class="input-wrap amount"><input id="rfThr" inputmode="numeric" value="${fmt(r.threshold || 500000)}" /><span>so'm</span></div>`;
    } else if (kind === 'limit') {
      fields = `<label>Kategoriya</label><div class="input-wrap"><select id="rfCat">${['food', 'cafe', 'transport', 'shop', 'utility', 'mobile', 'transfer'].map((c) => `<option value="${c}" ${r.cat === c ? 'selected' : ''}>${CATS[c].i} ${CATS[c].n}</option>`).join('')}</select></div>
        <label>Oylik limit</label><div class="input-wrap amount"><input id="rfLim" inputmode="numeric" value="${fmt(r.amount || 2000000)}" /><span>so'm</span></div>`;
    }
    openSheet(`
      <h3>${K.i} ${K.n}</h3><p class="muted">${K.d}</p>
      <div class="form">
        <label>Nomi</label><div class="input-wrap"><input id="rfTitle" value="${esc(r.title || K.n)}" /></div>
        ${fields}
      </div><br>
      <button class="btn-gold" id="rfSave"><span>${existing ? 'Saqlash' : 'Qoidani yoqish'}</span></button>
      ${kind === 'schedule' && existing ? '<button class="btn-ghost" id="rfRunNow">Hozir bajarish</button>' : ''}`, (root) => {
      $$('.input-wrap.amount input', root).forEach((i) => i.addEventListener('input', () => formatMoneyInput(i)));
      $$('.chips', root).forEach((ch) => ch.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; $$('button', ch).forEach((x) => x.classList.toggle('on', x === b)); haptic('select'); }));
      if ($('#rfCards', root)) cardPicker($('#rfCards', root), pick, (id) => (pick = id));
      if ($('#rfPct', root)) $('#rfPct', root).oninput = (e) => ($('#rfPctV', root).textContent = e.target.value + '%');
      if ($('#rfRunNow', root)) $('#rfRunNow', root).onclick = () => { existing.nextRun = Date.now() - 1; closeSheet(); runAutomation(); };
      $('#rfSave', root).onclick = () => {
        const o = existing || { id: uid(), kind, on: true, runs: 0 };
        o.title = $('#rfTitle', root).value.trim() || K.n;
        if (kind === 'schedule') {
          o.service = $('#rfSvc', root).value; o.account = $('#rfAcc', root).value.trim();
          o.amount = parseNum($('#rfAmt', root).value); o.period = ($('#rfPer .on', root) || {}).dataset?.v || 'monthly';
          o.cardId = pick; o.nextRun = new Date($('#rfAt', root).value).getTime() || Date.now() + 60e3;
          if (o.amount < 1000) return fail("Minimal summa 1 000 so'm");
          if (!o.account) return fail('Rekvizitni kiriting');
        }
        if (kind === 'roundup') o.step = +$('#rfStep .on', root).dataset.v;
        if (kind === 'salary') o.percent = +$('#rfPct', root).value;
        if (kind === 'lowbal') { o.threshold = parseNum($('#rfThr', root).value); o.lastAlert = null; }
        if (kind === 'limit') { o.cat = $('#rfCat', root).value; o.amount = parseNum($('#rfLim', root).value); o.lastAlert = null; }
        if (!existing) {
          if (['roundup', 'salary'].includes(kind)) state.rules.forEach((x) => { if (x.kind === kind) x.on = false; });
          state.rules.unshift(o);
        }
        addLog(`${existing ? 'Qoida yangilandi' : 'Yangi qoida'}: ${o.title}`);
        save(); closeSheet(); haptic('success'); toast(existing ? 'Saqlandi ✓' : 'Qoida yoqildi ⚡');
        switchTab('auto'); renderAll(); flashRule(o.id);
      };
    });
  }

  // ---------- Tahlil ----------
  let period = 7;
  $('#periodSeg').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    period = +b.dataset.p; haptic('select');
    $$('#periodSeg button').forEach((x) => x.classList.toggle('on', x === b));
    renderAnalytics();
  });

  function setupCanvas(cv, h) {
    const dpr = Math.min(devicePixelRatio || 1, 2), w = cv.clientWidth || 300;
    cv.width = w * dpr; cv.height = h * dpr; cv.style.height = h + 'px';
    const ctx = cv.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return { ctx, w, h };
  }

  function renderAnalytics() {
    const now = Date.now(), from = now - period * DAY;
    const list = state.tx.filter((t) => t.ts >= from);
    const inc = list.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
    const out = list.filter((t) => t.amount < 0 && !NOEXP.includes(t.cat)).reduce((s, t) => s - t.amount, 0);
    const saved = list.filter((t) => t.cat === 'savings').reduce((s, t) => s - t.amount, 0);
    $('#kpis').innerHTML = `
      <div><small>Kirim</small><b class="in money">+${fmt(inc)}</b></div>
      <div><small>Chiqim</small><b class="out money">−${fmt(out)}</b></div>
      <div><small>Kunlik o'rtacha</small><b class="money">${fmt(out / period)}</b></div>
      <div><small>Jamg'arildi</small><b class="money" style="color:var(--gold)">${fmt(saved)}</b></div>`;

    // Ustunli grafik
    const buckets = period === 90 ? 13 : period;
    const size = (period * DAY) / buckets;
    const vals = Array(buckets).fill(0);
    list.forEach((t) => { if (t.amount < 0 && !NOEXP.includes(t.cat)) { const i = Math.min(buckets - 1, Math.floor((t.ts - from) / size)); vals[i] -= t.amount; } });
    const labels = vals.map((_, i) => {
      const d = new Date(from + (i + 1) * size - 1);
      return period === 7 ? ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'][d.getDay()] : period === 30 ? (i % 5 === 4 ? d.getDate() : '') : `${d.getDate()}.${d.getMonth() + 1}`;
    });
    const { ctx, w, h } = setupCanvas($('#barChart'), 180);
    const max = Math.max(...vals, 1), pad = 22, bw = (w - 8) / buckets;
    const t0 = performance.now();
    const drawBars = (t) => {
      const k = Math.min(1, Math.max(0, performance.now() - t0) / 900), e = 1 - Math.pow(1 - k, 3);
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = T.track; ctx.lineWidth = 1;
      for (let g = 0; g < 4; g++) { const y = 6 + ((h - pad - 6) / 3) * g; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      const peak = vals.indexOf(max);
      vals.forEach((v, i) => {
        const bh = ((h - pad - 10) * v * e) / max, x = 4 + i * bw + bw * .18, y = h - pad - bh, ww = bw * .64;
        const gr = ctx.createLinearGradient(0, y, 0, h - pad);
        if (i === peak) { gr.addColorStop(0, T.accentHi); gr.addColorStop(1, T.accentLo); }
        else { gr.addColorStop(0, T.second); gr.addColorStop(1, T.second + '26'); }
        ctx.fillStyle = gr;
        const rr = Math.min(6, ww / 2);
        ctx.beginPath();
        if (ctx.roundRect) ctx.roundRect(x, y, ww, bh, [rr, rr, 2, 2]); else ctx.rect(x, y, ww, bh);
        ctx.fill();
        ctx.fillStyle = T.muted; ctx.font = '600 10px Manrope, sans-serif'; ctx.textAlign = 'center';
        ctx.fillText(labels[i], x + ww / 2, h - 6);
      });
      if (k === 1 && max > 1) {
        const i = peak, x = 4 + i * bw + bw / 2, y = h - pad - (h - pad - 10) - 2;
        ctx.fillStyle = T.accent; ctx.font = '700 11px Manrope, sans-serif'; ctx.textAlign = i > buckets * .7 ? 'right' : i < buckets * .3 ? 'left' : 'center';
        ctx.fillText(`${fmt(max / 1000)}k`, x, Math.max(12, y + 4));
      }
      if (k < 1) requestAnimationFrame(drawBars);
    };
    requestAnimationFrame(drawBars);

    // Donut
    const byCat = {};
    list.forEach((t) => { if (t.amount < 0 && !NOEXP.includes(t.cat)) byCat[t.cat] = (byCat[t.cat] || 0) - t.amount; });
    const entries = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const sum = entries.reduce((s, [, v]) => s + v, 0) || 1;
    const dc = $('#donut'), dctx = dc.getContext('2d'), dpr = Math.min(devicePixelRatio || 1, 2);
    dc.width = 180 * dpr; dc.height = 180 * dpr; dc.style.width = '180px'; dc.style.height = '180px'; dctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    $('#donutCenter').innerHTML = `<div>Jami chiqim<b class="money">${fmt(out)}</b>so'm</div>`;
    const d0 = performance.now();
    const drawDonut = (t) => {
      const k = Math.min(1, Math.max(0, performance.now() - d0) / 1100), e = 1 - Math.pow(1 - k, 3);
      dctx.clearRect(0, 0, 180, 180);
      let a = -Math.PI / 2;
      dctx.lineWidth = 18; dctx.lineCap = 'butt';
      dctx.beginPath(); dctx.arc(90, 90, 72, 0, 7); dctx.strokeStyle = T.track; dctx.stroke();
      entries.forEach(([c, v]) => {
        const sweep = (v / sum) * Math.PI * 2 * e;
        dctx.beginPath(); dctx.arc(90, 90, 72, a + .02, a + sweep - .02);
        dctx.strokeStyle = CATS[c].c; dctx.stroke(); a += sweep;
      });
      if (k < 1) requestAnimationFrame(drawDonut);
    };
    requestAnimationFrame(drawDonut);
    $('#legend').innerHTML = entries.map(([c, v]) => `<li><i style="background:${CATS[c].c}"></i><span>${CATS[c].i} ${CATS[c].n}</span><b class="money">${fmt(v)}</b><em>${Math.round((v / sum) * 100)}%</em></li>`).join('') || '<li class="empty">Bu davrda xarajat yo\'q</li>';
    renderHistory();
  }

  // ---------- Profil va vositalar ----------
  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-tool]'); if (!t) return;
    haptic('light');
    ({ credit: creditSheet, deposit: depositSheet, newcard: newCardSheet, goal: goalSheet, exchange: exchangeSheet, rates: ratesSheet, ai: aiSheet })[t.dataset.tool]();
  });

  function creditSheet() {
    openSheet(`
      <h3>% Kredit kalkulyatori</h3><p class="muted">Annuitet usulida oylik to'lov</p>
      <div class="form">
        <label>Summa: <b id="cA">50 000 000 so'm</b></label><input type="range" class="range" id="cAmt" min="5" max="500" value="50" step="5" />
        <label>Muddat: <b id="cM">24 oy</b></label><input type="range" class="range" id="cMon" min="3" max="84" value="24" step="3" />
        <label>Yillik foiz: <b id="cR">24%</b></label><input type="range" class="range" id="cRate" min="10" max="40" value="24" step="0.5" />
      </div>
      <div class="result" id="cRes"></div>
      <button class="btn-gold" id="cApply"><span>Ariza qoldirish</span></button>`, (root) => {
      const calc = () => {
        const P = +$('#cAmt', root).value * 1e6, n = +$('#cMon', root).value, y = +$('#cRate', root).value, i = y / 1200;
        const m = (P * i) / (1 - Math.pow(1 + i, -n));
        $('#cA', root).textContent = money(P); $('#cM', root).textContent = `${n} oy`; $('#cR', root).textContent = `${y}%`;
        $('#cRes', root).innerHTML = `<div><span>Oylik to'lov</span><b class="big">${money(m)}</b></div><div><span>Jami to'lov</span><b>${money(m * n)}</b></div><div><span>Ortiqcha to'lov</span><b>${money(m * n - P)}</b></div>`;
      };
      $$('input', root).forEach((x) => (x.oninput = () => { calc(); haptic('select'); }));
      calc();
      $('#cApply', root).onclick = () => { closeSheet(); notify('📨', "Kredit arizangiz qabul qilindi. Tez orada menejer bog'lanadi"); renderBell(); };
    });
  }

  function depositSheet() {
    let pick = fromCard;
    openSheet(`
      <h3>◈ Depozit</h3><p class="muted">Oylik kapitalizatsiya bilan</p>
      <div class="form">
        <label>Summa: <b id="dA">10 000 000 so'm</b></label><input type="range" class="range" id="dAmt" min="1" max="200" value="10" />
        <label>Muddat: <b id="dM">12 oy</b></label><input type="range" class="range" id="dMon" min="3" max="36" value="12" step="3" />
        <label>Yillik foiz</label><div class="chips" id="dRate"><button type="button" data-v="18">18%</button><button type="button" data-v="20" class="on">20%</button><button type="button" data-v="22">22% (36 oy)</button></div>
        <label>Karta</label><div class="select" id="dCards"></div>
      </div>
      <div class="result" id="dRes"></div>
      <button class="btn-gold" id="dOpen"><span>Depozit ochish</span></button>`, (root) => {
      let rate = 20;
      const calc = () => {
        const P = +$('#dAmt', root).value * 1e6, n = +$('#dMon', root).value;
        const F = P * Math.pow(1 + rate / 1200, n);
        $('#dA', root).textContent = money(P); $('#dM', root).textContent = `${n} oy`;
        $('#dRes', root).innerHTML = `<div><span>Daromad</span><b class="big">+${money(F - P)}</b></div><div><span>Muddat oxirida</span><b>${money(F)}</b></div>`;
        return P;
      };
      $$('.range', root).forEach((x) => (x.oninput = () => { calc(); haptic('select'); }));
      $('#dRate', root).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; rate = +b.dataset.v; $$('#dRate button', root).forEach((x) => x.classList.toggle('on', x === b)); calc(); };
      cardPicker($('#dCards', root), pick, (id) => (pick = id));
      calc();
      $('#dOpen', root).onclick = () => {
        const P = calc();
        const res = spend({ cardId: pick, amount: P, title: `Depozit ochildi (${rate}%)`, cat: 'savings' });
        if (!res.ok) return fail(res.err);
        addLog(`Depozit ochildi: ${money(P)}`); save();
        successSheet('Depozit ochildi', P, [['Foiz', `${rate}% yillik`], ['Muddat', `${$('#dMon', root).value} oy`]]);
        renderAll();
      };
    });
  }

  function newCardSheet() {
    let style = 'navy', net = '8600', cur = 'UZS';
    openSheet(`
      <h3>▣ Yangi virtual karta</h3><p class="muted">Bir zumda bepul chiqariladi</p>
      <div class="form">
        <label>Karta nomi</label><div class="input-wrap"><input id="ncName" value="NV Virtual" maxlength="20" /></div>
        <label>Valyuta</label><div class="chips" id="ncCur"><button type="button" data-v="UZS" class="on">🇺🇿 UZS</button><button type="button" data-v="USD">🇺🇸 USD</button><button type="button" data-v="EUR">🇪🇺 EUR</button></div>
        <label>To'lov tizimi</label><div class="chips" id="ncNet"><button type="button" data-v="8600" class="on">UZCARD</button><button type="button" data-v="9860">HUMO</button><button type="button" data-v="4278">VISA</button></div>
        <label>Dizayn</label><div class="chips" id="ncStyle"><button type="button" data-v="navy" class="on">Sapfir</button><button type="button" data-v="gold">Shampan</button><button type="button" data-v="onyx">Obsidian</button><button type="button" data-v="winter">❄ Qishki</button><button type="button" data-v="dollar">Dollar</button><button type="button" data-v="euro">Euro</button></div>
      </div><br>
      <button class="btn-gold" id="ncGo"><span>Karta ochish</span></button>`, (root) => {
      const pickChip = (box, v) => $$(`${box} button`, root).forEach((x) => x.classList.toggle('on', x.dataset.v === v));
      $('#ncNet', root).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if (cur !== 'UZS' && b.dataset.v !== '4278') return toast('Valyuta kartalari faqat VISA'); net = b.dataset.v; pickChip('#ncNet', net); };
      $('#ncCur', root).onclick = (e) => {
        const b = e.target.closest('button'); if (!b) return; cur = b.dataset.v; pickChip('#ncCur', cur); haptic('select');
        if (cur !== 'UZS') { net = '4278'; pickChip('#ncNet', net); style = cur === 'USD' ? 'dollar' : 'euro'; pickChip('#ncStyle', style); $('#ncName', root).value = cur === 'USD' ? 'NV Visa Dollar' : 'NV Visa Euro'; }
      };
      $('#ncStyle', root).onclick = (e) => { const b = e.target.closest('button'); if (!b) return; style = b.dataset.v; $$('#ncStyle button', root).forEach((x) => x.classList.toggle('on', x === b)); };
      $('#ncGo', root).onclick = () => {
        if (state.cards.length >= 8) return fail('Maksimal 8 ta karta');
        let number = net; while (number.length < 16) number += Math.floor(Math.random() * 10);
        const d = new Date(); const exp = `${String(d.getMonth() + 1).padStart(2, '0')}/${String((d.getFullYear() + 4) % 100)}`;
        const c = { id: uid(), name: $('#ncName', root).value.trim() || 'NV Virtual', number, exp, balance: 0, style, frozen: false, cur };
        state.cards.push(c); addLog(`Yangi karta ochildi: ${c.name}`); save();
        closeSheet(); haptic('success'); toast('Karta tayyor ✓'); renderAll();
        setTimeout(() => $('#cardsScroller').scrollTo({ left: $('#cardsScroller').scrollWidth, behavior: 'smooth' }), 200);
      };
    });
  }

  function goalSheet() {
    const s = state.savings;
    openSheet(`
      <h3>◎ Jamg'arma maqsadi</h3><p class="muted">Avtomatik qoidalar shu maqsadga yig'adi</p>
      <div class="result"><div><span>Yig'ilgan</span><b class="big">${money(s.amount)}</b></div></div>
      <div class="form">
        <label>Maqsad nomi</label><div class="input-wrap"><input id="gName" value="${esc(s.name)}" maxlength="30" /></div>
        <label>Maqsad summasi</label><div class="input-wrap amount"><input id="gT" inputmode="numeric" value="${fmt(s.target)}" /><span>so'm</span></div>
      </div><br>
      <button class="btn-gold" id="gSave"><span>Saqlash</span></button>
      <button class="btn-ghost" id="gOut">Jamg'armani asosiy kartaga yechish</button>`, (root) => {
      $('#gT', root).oninput = (e) => formatMoneyInput(e.target);
      $('#gSave', root).onclick = () => {
        s.name = $('#gName', root).value.trim() || s.name; s.target = parseNum($('#gT', root).value) || s.target;
        save(); closeSheet(); renderSavings(); toast('Saqlandi ✓');
      };
      $('#gOut', root).onclick = () => {
        if (!s.amount) return fail("Jamg'arma bo'sh");
        const amt = s.amount; s.amount = 0;
        const c = card(state.mainCard) || state.cards[0];
        creditUzs(c, amt); state.tx.unshift({ id: uid(), ts: Date.now(), title: "Jamg'armadan yechildi", cat: 'income', amount: amt, cardId: c.id });
        save(); successSheet("Mablag' kartaga o'tkazildi", amt, [['Karta', c.name]]); renderAll();
      };
    });
  }

  function topupSheet() {
    let pick = fromCard;
    openSheet(`
      <h3>＋ Kartani to'ldirish</h3><p class="muted">Boshqa bank kartasidan yoki kassadan</p>
      <div class="form">
        <label>Qaysi kartaga</label><div class="select" id="tuCards"></div>
        <label>Summa</label><div class="input-wrap amount"><input id="tuAmt" inputmode="decimal" placeholder="0" /><span id="tuCur">so'm</span></div>
        <div class="chips" id="tuChips"></div>
      </div><br>
      <button class="btn-gold" id="tuGo"><span>To'ldirish</span></button>`, (root) => {
      const setCur = () => {
        const cur = curOf(card(pick));
        $('#tuCur', root).textContent = cur === 'UZS' ? "so'm" : cur;
        const vals = cur === 'UZS' ? [200000, 1000000, 5000000] : [50, 100, 500];
        $('#tuChips', root).innerHTML = vals.map((v) => `<button type="button" data-v="${v}">${cur === 'UZS' ? fmt(v) : CUR[cur].s + v}</button>`).join('');
        $('#tuAmt', root).value = '';
      };
      cardPicker($('#tuCards', root), pick, (id) => { pick = id; setCur(); });
      setCur();
      $('#tuAmt', root).oninput = (e) => { if (curOf(card(pick)) === 'UZS') formatMoneyInput(e.target); };
      $('#tuChips', root).onclick = (e) => { const b = e.target.closest('button'); if (b) $('#tuAmt', root).value = curOf(card(pick)) === 'UZS' ? fmt(+b.dataset.v) : b.dataset.v; };
      $('#tuGo', root).onclick = () => {
        const cur = curOf(card(pick));
        const amt = cur === 'UZS' ? parseNum($('#tuAmt', root).value) : round2(parseFloat(String($('#tuAmt', root).value).replace(',', '.')) || 0);
        if (cur === 'UZS' ? amt < 1000 : amt < 1) return fail(cur === 'UZS' ? "Minimal summa 1 000 so'm" : `Minimal summa ${CUR[cur].s}1`);
        income({ cardId: pick, amount: amt, title: "Kartani to'ldirish" });
        successSheet('Karta to\'ldirildi', 0, [['Karta', card(pick).name], ['Summa', money(amt, cur)]]);
        $('#sheetBody .amt').textContent = money(amt, cur); renderAll();
      };
    });
  }

  function cardSheet(id) {
    const c = card(id);
    const spentM = state.tx.filter((t) => t.cardId === id && t.amount < 0 && t.ts > Date.now() - 30 * DAY).reduce((s, t) => s - t.amount, 0);
    openSheet(`
      <h3>${esc(c.name)}</h3><p class="muted">${brandOf(c.number)} · ${c.exp}</p>
      <div class="result">
        <div><span>Balans</span><b class="big money">${money(c.balance, curOf(c))}</b></div>
        ${curOf(c) !== 'UZS' ? `<div><span>So'mda</span><b class="money">≈ ${money(uzsOf(c))}</b></div><div><span>Kurs (MB)</span><b>1 ${curOf(c)} = ${fmt2(rate(curOf(c)).cb)} so'm</b></div>` : ''}
        <div><span>Karta raqami</span><b id="csNum">${mask(c.number)}</b></div>
        <div><span>30 kunlik xarajat</span><b class="money">${money(spentM)}</b></div>
      </div>
      <div class="panel list">
        <button id="csShow"><span>Rekvizitlarni ko'rsatish</span><em>›</em></button>
        <button id="csCopy"><span>Raqamni nusxalash</span><em>⧉</em></button>
        <button id="csMain"><span>Asosiy karta qilish</span><em class="toggle ${state.mainCard === id ? 'on' : ''}"></em></button>
        <button id="csFreeze"><span>Kartani muzlatish</span><em class="toggle ${c.frozen ? 'on' : ''}"></em></button>
      </div>`, (root) => {
      $('#csShow', root).onclick = () => { $('#csNum', root).textContent = c.number.replace(/(.{4})/g, '$1 ').trim(); haptic('light'); };
      $('#csCopy', root).onclick = () => { navigator.clipboard && navigator.clipboard.writeText(c.number); toast('Nusxalandi ✓'); haptic('success'); };
      $('#csMain', root).onclick = (e) => { state.mainCard = id; fromCard = id; $('em', e.currentTarget).classList.add('on'); save(); renderAll(); };
      $('#csFreeze', root).onclick = (e) => {
        c.frozen = !c.frozen; $('em', e.currentTarget).classList.toggle('on', c.frozen);
        addLog(`${c.name}: ${c.frozen ? 'muzlatildi' : 'faollashtirildi'}`); save(); renderAll(); haptic('medium');
        toast(c.frozen ? '❄ Karta muzlatildi' : 'Karta faollashtirildi ✓');
      };
    });
  }

  // ---------- Valyuta ----------
  function fxRow(cur) {
    const r = rate(cur), d = (state.rates[cur] || {}).diff || 0;
    return `<div class="fx-row"><span class="fx-flag">${CUR[cur].f}</span><div class="fx-name"><b>${cur}</b><small>${CUR[cur].n}</small></div>
      <div class="fx-cb"><b>${fmt2(r.cb)}</b><small class="${d >= 0 ? 'up' : 'down'}">${d >= 0 ? '▲' : '▼'} ${fmt2(d)}</small></div>
      <div class="fx-bs"><small>Olish ${fmt(r.sell)}</small><small>Sotish ${fmt(r.buy)}</small></div></div>`;
  }
  function renderFx() {
    const el = $('#fxPanel'); if (!el) return;
    el.innerHTML = `<div class="panel-head"><b>Valyuta kurslari</b><small class="muted">${state.rates.src === 'CBU' ? 'Markaziy bank' : 'MB'} · ${esc(state.rates.date || '')}</small></div>
      ${fxRow('USD')}${fxRow('EUR')}
      <button class="btn-ghost" data-tool="exchange">⇄ Valyuta ayirboshlash</button>`;
  }
  function ratesSheet() {
    openSheet(`<h3>$ Valyuta kurslari</h3><p class="muted">O'zbekiston Respublikasi Markaziy banki kursi · ${esc(state.rates.date || '')}</p>
      <div class="panel fx" style="margin-top:12px">${fxRow('USD')}${fxRow('EUR')}</div>
      <p class="muted" style="font-size:12px">«Olish» — siz valyuta sotib oladigan narx, «Sotish» — bank sizdan sotib oladigan narx.</p>
      <button class="btn-gold" id="rtEx"><span>Ayirboshlash</span></button>`, (root) => { $('#rtEx', root).onclick = exchangeSheet; });
  }
  function exchangeSheet() {
    const uzs = state.cards.find((c) => curOf(c) === 'UZS' && !c.frozen) || state.cards[0];
    const usd = state.cards.find((c) => curOf(c) === 'USD') || state.cards[1];
    let from = uzs.id, to = usd.id;
    openSheet(`
      <h3>⇄ Valyuta ayirboshlash</h3><p class="muted">O'z kartalaringiz orasida, bir zumda</p>
      <div class="form">
        <label>Qaysi kartadan</label><div class="select" id="exFrom"></div>
        <label>Summa</label><div class="input-wrap amount"><input id="exAmt" inputmode="decimal" placeholder="0" /><span id="exCur"></span></div>
        <label>Qaysi kartaga</label><div class="select" id="exTo"></div>
      </div>
      <div class="result" id="exRes"></div>
      <button class="btn-gold" id="exGo"><span>Ayirboshlash</span></button>`, (root) => {
      const amt$ = $('#exAmt', root);
      const parseAmt = () => parseFloat(String(amt$.value).replace(/\s/g, '').replace(',', '.')) || 0;
      const calc = () => {
        const f = card(from), t = card(to), a = parseAmt();
        $('#exCur', root).textContent = curOf(f) === 'UZS' ? "so'm" : curOf(f);
        const uz = curOf(f) === 'UZS' ? a : a * rate(curOf(f)).buy;
        const got = curOf(t) === 'UZS' ? Math.round(uz) : round2(uz / rate(curOf(t)).sell);
        const same = curOf(f) === curOf(t);
        const rt = curOf(f) === 'UZS' ? `1 ${curOf(t)} = ${fmt2(rate(curOf(t)).sell)} so'm` : curOf(t) === 'UZS' ? `1 ${curOf(f)} = ${fmt2(rate(curOf(f)).buy)} so'm` : `1 ${curOf(f)} = ${(rate(curOf(f)).buy / rate(curOf(t)).sell).toFixed(4)} ${curOf(t)}`;
        $('#exRes', root).innerHTML = same ? `<div><span>Bir xil valyutadagi kartalar</span><b>Kurs kerak emas</b></div>` :
          `<div><span>Kurs</span><b>${rt}</b></div><div><span>Siz olasiz</span><b class="big">${money(got, curOf(t))}</b></div>`;
        return { f, t, a, got, same };
      };
      cardPicker($('#exFrom', root), from, (id) => { from = id; calc(); });
      cardPicker($('#exTo', root), to, (id) => { to = id; calc(); });
      amt$.oninput = calc; calc();
      $('#exGo', root).onclick = () => {
        const { f, t, a, got, same } = calc();
        if (from === to) return fail('Turli kartalarni tanlang');
        if (same) return fail("Bir xil valyuta — oddiy o'tkazmadan foydalaning");
        if (a <= 0) return fail('Summani kiriting');
        if (f.frozen || t.frozen) return fail('Karta muzlatilgan');
        if (f.balance < a) return fail("Kartada mablag' yetarli emas");
        f.balance = round2(f.balance - a); t.balance = round2(t.balance + got);
        const uz = curOf(f) === 'UZS' ? a : Math.round(a * rate(curOf(f)).buy);
        const tx = { id: uid(), ts: Date.now(), title: `${curOf(f)} → ${curOf(t)}: +${money(got, curOf(t))}`, cat: 'exchange', amount: -uz, cardId: f.id };
        if (curOf(f) !== 'UZS') { tx.cur = curOf(f); tx.orig = -a; }
        state.tx.unshift(tx); addLog(`Ayirboshlash: ${money(a, curOf(f))} → ${money(got, curOf(t))}`); save();
        successSheet('Ayirboshlandi', 0, [['Berildi', money(a, curOf(f))], ['Olindi', money(got, curOf(t))], ['Kartaga', t.name]]);
        $('#sheetBody .amt').textContent = money(got, curOf(t));
        renderAll();
      };
    });
  }

  // ---------- AI yordamchi ----------
  const AI_SUGGEST = ['Balansim qancha?', "Bu oy nimaga ko'p sarfladim?", "Avto-to'lovni qanday yoqaman?", 'Dollar kursi qancha?', "Dollarni so'mga qanday almashtiraman?", 'Kredit kalkulyatori qanday ishlaydi?'];
  let aiBusy = false;

  function aiCtx() {
    const start = new Date(); start.setDate(1); start.setHours(0, 0, 0, 0);
    const month = state.tx.filter((t) => t.ts >= start.getTime());
    const byCat = {};
    let kirim = 0, chiqim = 0;
    month.forEach((t) => {
      if (NOEXP.includes(t.cat)) return;
      if (t.amount > 0) kirim += t.amount;
      else { chiqim -= t.amount; const n = (CATS[t.cat] || CATS.other).n; byCat[n] = (byCat[n] || 0) - t.amount; }
    });
    return {
      bugun: new Date().toISOString().slice(0, 10),
      mijoz: fullName(),
      kartalar: state.cards.map((c) => ({ nomi: c.name, valyuta: curOf(c), balans: c.balance, somda: Math.round(uzsOf(c)), oxirgi_4: c.number.slice(-4), tizim: brandOf(c.number), muzlatilgan: !!c.frozen, asosiy: c.id === state.mainCard })),
      umumiy_balans_som: Math.round(total()),
      kurslar: { USD: rate('USD'), EUR: rate('EUR'), sana: state.rates.date, manba: state.rates.src === 'CBU' ? 'Markaziy bank' : 'saqlangan' },
      shu_oy_som: { kirim, chiqim, kategoriyalar: byCat },
      jamgarma: { maqsad: state.savings.name, yigilgan: state.savings.amount, kerak: state.savings.target, avto_jamgarilgan: state.autoSaved },
      qoidalar: state.rules.map((r) => ({ nomi: r.title, turi: RULE_KINDS[r.kind].n, yoqilgan: r.on, tavsif: ruleDesc(r) })),
      songgi_amallar: state.tx.slice(0, 15).map((t) => ({ nomi: t.title, summa_som: t.amount, valyutada: t.cur ? money(t.orig, t.cur) : undefined, kategoriya: (CATS[t.cat] || CATS.other).n, vaqt: dateLabel(t.ts), avto: !!t.auto })),
      bayram_rejimi: FESTIVE,
    };
  }

  // AI ishlamay qolsa — ilova ma'lumotlaridan oddiy javob
  function aiLocal(q) {
    const s = q.toLowerCase().replace(/[ʻʼ’`]/g, "'");
    const has = (...w) => w.some((x) => s.includes(x));
    if (has('balans', 'qancha pul', 'pulim', 'hisobim')) return `**Kartalaringiz:**\n${state.cards.map((c) => `- ${c.name} (${c.number.slice(-4)}): ${money(c.balance, curOf(c))}`).join('\n')}\n\nJami: **${money(total())}**`;
    if (has('kurs', 'dollar', 'yevro', 'evro', 'euro', 'usd', 'eur', 'valyuta', 'almasht', 'ayirbosh')) return `**Markaziy bank kursi** (${state.rates.date || ''}):\n- 1 USD = ${fmt2(rate('USD').cb)} so'm\n- 1 EUR = ${fmt2(rate('EUR').cb)} so'm\n\nAyirboshlash: **Profil → Valyuta ayirboshlash** yoki bosh sahifadagi kurslar panelidagi tugma.`;
    if (has('xarajat', 'sarf', 'tahlil', 'harajat')) {
      const c = aiCtx().shu_oy_som, top = Object.entries(c.kategoriyalar).sort((a, b) => b[1] - a[1]).slice(0, 4);
      return `**Shu oy:** chiqim ${money(c.chiqim)}, kirim ${money(c.kirim)}.\n${top.map(([k, v]) => `- ${k}: ${money(v)}`).join('\n')}\n\nBatafsil: pastdagi **Tahlil** bo'limi.`;
    }
    if (has('avto', 'qoida', 'avtomat', 'rejalashtir')) return `Pastdagi markaziy **⚡** tugma → **+ Qoida** yoki shablonni tanlang → summa, davriylik va kartani kiriting → **Qoidani yoqish**.\n\nHozir ${state.rules.filter((r) => r.on).length} ta qoida faol.`;
    if (has("o'tkaz", 'otkaz', 'pul yubor', 'perevod')) return "**To'lovlar → O'tkazma**: kartani tanlang, qabul qiluvchi karta raqamini va summani kiriting → **O'tkazish** → tasdiqlang. Boshqa kartaga komissiya 0,5%, o'z kartalaringiz orasida 0%.";
    if (has('kredit')) return "**Profil → Kredit kalkulyatori**: summa, muddat va foizni surgichlar bilan tanlang — oylik to'lov annuitet usulida darhol hisoblanadi.";
    if (has('depozit', 'omonat')) return "**Profil → Depozit**: summa, muddat va foizni tanlang (oylik kapitalizatsiya), keyin **Depozit ochish**.";
    if (has('pin', 'parol')) return "**Profil → Sozlamalar → PIN-kodni o'zgartirish**: avval joriy PIN, keyin yangisini ikki marta kiriting.";
    if (has('muzlat', 'blok')) return "Bosh sahifada kartani bosing → **Kartani muzlatish** tugmasini yoqing. Qayta bosilsa karta faollashadi.";
    if (has('yangi karta', 'karta och', 'visa')) return "**Profil → Yangi karta** (yoki kartalar oxiridagi «+»): valyuta (UZS/USD/EUR), to'lov tizimi va dizaynni tanlang. USD va EUR kartalari VISA bo'ladi.";
    if (has("sovg'a", 'sovga', 'yangi yil', 'keshbek')) return "Bosh sahifadagi **🎁 Sovg'a** tugmasi: karta raqami, summa va tabrikni kiriting. Bayram davrida so'm kartasidagi xaridlar va sovg'alarga 2% keshbek.";
    if (has('mavzu', 'rang', 'dizayn')) return "**Profil → Mavzu**: Gavhar, Bordo, Yarim tun, Zumrad, Grafit yoki yorug' Arktika mavzusini tanlang.";
    if (has('salom', 'assalom', 'hello', 'привет')) return "Assalomu alaykum! Men NV Bank yordamchisiman. Balans, o'tkazma, avto-to'lovlar, valyuta yoki xarajatlaringiz haqida so'rang.";
    return null;
  }

  function aiMd(t) {
    return esc(t)
      .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
      .replace(/^\s*[-*•]\s+(.*)$/gm, '<span class="li">$1</span>')
      .replace(/\n/g, '<br>')
      .replace(/<\/span><br>/g, '</span>');
  }

  function aiRender(scroll = true) {
    const list = $('#aiList'); if (!list) return;
    const msgs = state.aiChat || [];
    const hello = { role: 'model', text: `Assalomu alaykum${tgUser ? ', ' + tgUser.first_name : ''}! Men **NV Yordamchi** — faqat NV Bank ilovasi va hisoblaringiz bo'yicha yordam beraman. Savolingizni yozing yoki pastdagilardan tanlang.` };
    list.innerHTML = [hello, ...msgs].map((m) => `<div class="msg ${m.role === 'user' ? 'me' : 'ai'}"><div class="bubble">${aiMd(m.text)}${m.local ? '<small class="note">ⓘ oflayn javob</small>' : ''}</div></div>`).join('')
      + (aiBusy ? '<div class="msg ai"><div class="bubble typing"><i></i><i></i><i></i></div></div>' : '');
    $('#aiSugg').style.display = msgs.length ? 'none' : '';
    if (scroll) requestAnimationFrame(() => (list.scrollTop = list.scrollHeight));
  }

  async function aiAsk(q) {
    q = q.trim(); if (!q || aiBusy) return;
    state.aiChat = state.aiChat || [];
    state.aiChat.push({ role: 'user', text: q.slice(0, 500), ts: Date.now() });
    aiBusy = true; aiRender(); haptic('light');
    $('#aiStatus').textContent = 'yozmoqda…';
    let reply = null, local = false;
    try {
      const r = await fetch('/api/ai', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: state.aiChat.slice(-12).map((m) => ({ role: m.role, text: m.text })), ctx: aiCtx(), initData: inTg ? tg.initData : '' }),
      });
      const j = await r.json().catch(() => ({}));
      if (j.ok && j.text) reply = j.text;
      else if (j.error === 'no_key') reply = aiLocal(q) || "AI hali sozlanmagan (server kaliti yo'q). Hozircha balans, kurs, xarajatlar, o'tkazma va avto-to'lovlar haqida oddiy javob bera olaman.", local = true;
    } catch (e) { /* tarmoq xatosi */ }
    if (!reply) { reply = aiLocal(q) || "AI hozir band, birozdan so'ng qayta urinib ko'ring. Shu orada balans, kurs, xarajatlar yoki avto-to'lovlar haqida so'rashingiz mumkin."; local = true; }
    state.aiChat.push({ role: 'model', text: reply, ts: Date.now(), local });
    state.aiChat = state.aiChat.slice(-40);
    aiBusy = false; save(); aiRender(); haptic('success');
    const st = $('#aiStatus'); if (st) st.textContent = "AI · faqat NV Bank bo'yicha";
  }

  function aiSheet() {
    haptic('light');
    openSheet(`
      <div class="chat-head">
        <div class="ai-ava">✦</div>
        <div class="ai-title"><b>NV Yordamchi</b><small id="aiStatus">AI · faqat NV Bank bo'yicha</small></div>
        <button class="icon-btn sm" id="aiClear" aria-label="Tozalash" title="Suhbatni tozalash"><svg viewBox="0 0 24 24"><path d="M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14"/></svg></button>
      </div>
      <div class="chat-list" id="aiList"></div>
      <div class="chips ai-sugg" id="aiSugg">${AI_SUGGEST.map((x) => `<button type="button">${esc(x)}</button>`).join('')}</div>
      <form class="chat-input" id="aiForm" autocomplete="off">
        <input id="aiInput" placeholder="Savolingizni yozing…" maxlength="500" enterkeyhint="send" />
        <button type="submit" aria-label="Yuborish"><svg viewBox="0 0 24 24"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
      </form>`, (root) => {
      sheet.classList.add('chat');
      aiRender();
      $('#aiSugg', root).onclick = (e) => { const b = e.target.closest('button'); if (b) aiAsk(b.textContent); };
      $('#aiForm', root).onsubmit = (e) => { e.preventDefault(); const i = $('#aiInput', root); const v = i.value; i.value = ''; aiAsk(v); };
      $('#aiClear', root).onclick = () => { state.aiChat = []; save(); aiRender(); haptic('medium'); };
    });
  }
  $('#aiBtn').addEventListener('click', aiSheet);
  $('#aiFab').addEventListener('click', aiSheet);

  // Mavzu tanlash
  function renderThemes() {
    const cur = document.documentElement.dataset.theme;
    $('#themes').innerHTML = Object.entries(THEMES).map(([k, t]) => `
      <button data-theme-pick="${k}" class="${k === cur ? 'on' : ''}">
        <span class="sw" style="background:linear-gradient(135deg, ${t.c[0]} 30%, ${t.c[1]}55 100%)"><i style="background:${t.c[1]}"></i><i style="background:${t.c[2]}"></i><i style="background:${t.c[3]}"></i></span>${t.n}
      </button>`).join('');
    $('#themeName').textContent = THEMES[cur].n;
  }
  $('#themes').addEventListener('click', (e) => {
    const b = e.target.closest('[data-theme-pick]'); if (!b) return;
    const name = b.dataset.themePick;
    if (name === document.documentElement.dataset.theme) return;
    haptic('medium');
    let done = false;
    const go = () => { if (done) return; done = true; state.theme = name; save(); applyTheme(name); renderThemes(); if (currentTab === 'analytics') renderAnalytics(); };
    try { if (document.startViewTransition) document.startViewTransition(go); } catch (err) { /* */ }
    setTimeout(go, 250); // animatsiya ishlamasa ham mavzu albatta qo'llanadi
    toast(`Mavzu: ${THEMES[name].n} ✓`);
  });
  renderThemes();

  // Bildirishnomalar
  $('#bellBtn').addEventListener('click', () => {
    haptic('light');
    openSheet(`<h3>Bildirishnomalar</h3>${state.notifs.map((n) => `<div class="notif"><i>${n.icon}</i><div>${esc(n.text)}<small>${dateLabel(n.ts)}</small></div></div>`).join('') || '<p class="empty">Bildirishnomalar yo\'q</p>'}`);
    state.notifs.forEach((n) => (n.read = true)); save(); renderBell();
  });
  $('#eyeBtn').addEventListener('click', () => { state.hide = !state.hide; document.body.classList.toggle('hide-bal', state.hide); save(); renderHeader(); haptic('light'); });

  // Sozlamalar
  $$('[data-set]').forEach((b) => b.addEventListener('click', () => {
    const k = b.dataset.set; haptic('light');
    if (k === 'hide') $('#eyeBtn').click();
    if (k === 'haptic') { state.haptic = !state.haptic; save(); renderHeader(); }
    if (k === 'pin') { show('auth'); setupAuth(); pinMode = 'old'; $('#authTitle').textContent = "PIN-kodni o'zgartirish"; $('#authSub').textContent = 'Joriy PIN-kodni kiriting'; }
    if (k === 'reset') confirmBox("Barcha demo ma'lumotlar boshlang'ich holatga qaytariladi. PIN-kod saqlanadi.", () => {
      const pin = state.pinHash; state = seedState(); state.pinHash = pin; save(); fromCard = state.mainCard; renderAll(true); toast('Tiklandi ✓');
    });
    if (k === 'logout') { closeSheet(); show('auth'); setupAuth(); }
  }));

  // ---------- Sheet / toast / dialog ----------
  const sheet = $('#sheet'), backdrop = $('#sheetBackdrop');
  function openSheet(html, mount) {
    sheet.classList.remove('chat');
    $('#sheetBody').innerHTML = html;
    sheet.scrollTop = 0;
    sheet.classList.add('on'); backdrop.classList.add('on');
    $$('[data-close]', sheet).forEach((b) => (b.onclick = closeSheet));
    if (mount) mount(sheet);
    syncBackButton();
  }
  function closeSheet() { const ai = $('#aiInput'); if (ai) ai.blur(); sheet.classList.remove('on'); backdrop.classList.remove('on'); syncBackButton(); }
  backdrop.addEventListener('click', closeSheet);
  // Pastga surib yopish
  let sy = null;
  sheet.addEventListener('touchstart', (e) => { if (sheet.scrollTop <= 0 && !e.target.closest('.chat-list, .chat-input, .ai-sugg')) sy = e.touches[0].clientY; }, { passive: true });
  sheet.addEventListener('touchmove', (e) => { if (sy === null) return; const dy = e.touches[0].clientY - sy; if (dy > 0) sheet.style.transform = `translateY(${dy}px)`; }, { passive: true });
  sheet.addEventListener('touchend', (e) => {
    if (sy === null) return;
    const dy = e.changedTouches[0].clientY - sy; sy = null; sheet.style.transform = '';
    if (dy > 110) closeSheet();
  });

  function successSheet(title, amount, rows, extra) {
    haptic('success');
    openSheet(`
      <div class="success">
        <svg class="check" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/><path d="M30 52l13 13 27-29"/></svg>
        <h3>${esc(title)}</h3>
        <div class="amt">${money(amount)}</div>
        <p class="muted">${dateLabel(Date.now())}</p>
        <div class="receipt">${rows.map(([a, b]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b></div>`).join('')}</div>
        ${extra ? `<p style="color:var(--gold);font-weight:700;margin-bottom:12px">${esc(extra)}</p>` : ''}
        <button class="btn-gold" data-close><span>Tayyor</span></button>
      </div>`);
  }

  function confirmBox(text, ok) {
    if (tg && tg.showConfirm && inTg) return tg.showConfirm(text, (y) => y && ok());
    openSheet(`<h3>Tasdiqlang</h3><p class="muted">${esc(text)}</p><br><button class="btn-gold" id="cfYes"><span>Ha, davom etish</span></button><button class="btn-ghost" data-close>Bekor qilish</button>`, (root) => {
      $('#cfYes', root).onclick = () => { closeSheet(); ok(); };
    });
  }

  let toastT;
  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2800);
  }
  function fail(msg) { haptic('error'); toast('⚠️ ' + msg); }

  // Telegram orqaga tugmasi
  function syncBackButton() {
    if (!tg || !tg.BackButton || !inTg) return;
    const need = sheet.classList.contains('on') || ($('#app').classList.contains('active') && currentTab !== 'home');
    need ? tg.BackButton.show() : tg.BackButton.hide();
  }
  if (tg && tg.BackButton) tg.BackButton.onClick(() => { sheet.classList.contains('on') ? closeSheet() : switchTab('home'); });

  // Ilovaga qaytganda avtomatikani tekshirish
  document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#app').classList.contains('active')) runAutomation(); });

  // ---------- Start ----------
  setupAuth();
  setTimeout(() => show('auth'), 3400);
})();

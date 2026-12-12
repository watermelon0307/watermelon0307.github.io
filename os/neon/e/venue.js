/* 新霓市・可以走進去的場所（場所引擎）
   讀 window.NEON_PACKS（os/neon/e/p-*.js），畫出像素室內、讓角色走動、點物件做事、結算時間金錢數值物品、存在 life.vs。
   和 NeonEntry.html 只透過 window.NNC 溝通。規格見 docs/neon-city/entry-venues.md */
(() => {
  'use strict';
  const SPR = window.NEON_SPR, MINI = window.NEON_MINI;
  const N = () => window.NNC;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const money = v => 'N¥ ' + Math.round(v).toLocaleString('en-US');
  const H = 270, WALL_Y = 214, BASE = 228, FOOT = 258, NFOOT = 250;
  const VIEW = { w: 76, h: 130, T: { s: 0.5, cx: 64, cy: 128, ox: 38, oy: 65 } }, VFOOT = 128;
  const STAT = { energy: '體力', hunger: '飽足', mood: '心情', hygiene: '清潔' };
  const SKILL = { music: '音樂', dance: '舞蹈', act: '演技', cook: '料理', art: '美術', photo: '攝影', code: '程式', biz: '商業', read: '學識', garden: '園藝', craft: '手作', work: '工作', style: '時尚', sport: '運動' };
  const DCODE = { center: 'CENTER', alley: 'OLD ALLEY', academy: 'ACADEMY', harbor: 'HARBOR', green: 'GREENBELT', seawall: 'SEAWALL' };
  const ITEMS = { snack: { n: '零食', eat: { hunger: 12 } }, ingredient: { n: '食材' }, ticket: { n: '咖啡館招待券' }, drink: { n: '飲料', eat: { mood: 4, hunger: 3 } } };

  /* ---------- 資料 ---------- */
  const BY = {};
  let built = false;
  function build() {
    if (built) return; built = true;
    for (const p of window.NEON_PACKS || []) {
      if (!p || !p.did) continue;
      Object.assign(ITEMS, p.items || {});
      const arr = BY[p.did] || (BY[p.did] = []);
      for (const v of p.venues || []) { v.did = p.did; v.w = clamp(v.w || 640, 480, 1000); v.theme = v.theme || {};
        for (const o of v.objs || []) { const sz = SPR.size(o.k); o.wall = SPR.wall(o.k); o.w = o.w || sz[0]; o.h = o.h || sz[1]; if (o.wall && o.y == null) o.y = sz[2]; }
        arr.push(v); }
    }
    const nn = N(); if (nn && nn.item) for (const k of Object.keys(ITEMS)) nn.item(k, ITEMS[k].n);
  }
  const L = () => N().life();
  const VS = () => { const l = L(); if (!l.vs || typeof l.vs !== 'object') l.vs = {}; const s = l.vs; for (const k of ['o', 'a', 'b', 'f', 'v', 'fr', 'ft', 'fee']) if (!s[k] || typeof s[k] !== 'object') s[k] = {}; return s; };
  const okey = (v, o) => v.did + '/' + v.id + '/' + o.id;
  function ost(v, o) { const s = VS().o, k = okey(v, o); return s[k] || (s[k] = { s: 0, d: 0, u: 0 }); }
  function dailyUsed(v, o, i) { const a = VS().a[okey(v, o) + '/' + i]; return a && a[0] === L().day ? a[1] : 0; }
  const hour = () => L().min / 60;
  function within(r) { if (!r) return true; const hr = hour(), [a, b] = r; if (a === 0 && b >= 24) return true; return a <= b ? (hr >= a && hr < Math.min(24, b)) || (b > 24 && hr < b - 24) : (hr >= a || hr < b); }
  const isOpen = v => within(v.open || [0, 24]);
  const hh = x => (x >= 24 ? x - 24 : x) + ':00';
  const itemName = k => { build(); return ITEMS[k] ? ITEMS[k].n : k; };

  /* ---------- 條件與結算 ---------- */
  function blocked(v, o, a, i) {
    const l = L(), st = ost(v, o), nd = a.need || {};
    if (!isOpen(v)) return '已經打烊了';
    if (a.daily && dailyUsed(v, o, i) >= a.daily) return '今天已經做過了，明天再來';
    const grow = a.set != null && nd.state != null && a.daily;
    if (grow && st.sd === l.day) return '今天已經照顧過了，明天再來看看';
    if (nd.state != null && st.s !== nd.state) return '要先「' + ((o.states || [])[nd.state] || '切換狀態') + '」';
    if (nd.hour && !within(nd.hour)) return hh(nd.hour[0]) + '～' + hh(nd.hour[1]) + ' 才能做';
    if (nd.st) for (const k of Object.keys(nd.st)) if ((l.st[k] || 0) < nd.st[k]) return STAT[k] + '要 ' + nd.st[k] + ' 以上';
    if (nd.skill) for (const k of Object.keys(nd.skill)) if (((l.skill || {})[k] || 0) < nd.skill[k]) return SKILL[k] + ' Lv' + nd.skill[k] + ' 以上才能做';
    if (nd.item) for (const k of Object.keys(nd.item)) if ((l.inv[k] || 0) < nd.item[k]) return '需要「' + itemName(k) + '」×' + nd.item[k];
    if (nd.flag && !VS().f[nd.flag]) return nd.hint || '還沒解鎖（先在城市裡完成前面的事）';
    if (nd.noflag && VS().f[nd.noflag]) return '已經完成了';
    if (a.cost && l.money < a.cost) return '錢不夠（要 ' + money(a.cost) + '）';
    if (a.fx && a.fx.energy < 0 && l.st.energy + a.fx.energy < 0) return '體力不夠，先休息一下';
    return '';
  }
  function meta(v, o, a, i) {
    const p = [];
    if (a.m > 0) p.push(a.m >= 60 ? (a.m / 60 | 0) + ' 小時' + (a.m % 60 ? ' ' + a.m % 60 + ' 分' : '') : a.m + ' 分');
    if (a.cost) p.push('−' + money(a.cost)); if (a.earn) p.push('+' + money(a.earn));
    if (a.game) p.push('小遊戲'); if (a.give) p.push('得 ' + Object.keys(a.give).map(itemName).join('、'));
    if (a.go) p.push({ wear: '開衣櫃', photo: '進攝影棚', starlight: '開星途', estate: '看房產', transit: '叫車' }[a.go] || '');
    if (a.daily) p.push('今日 ' + dailyUsed(v, o, i) + '/' + a.daily);
    return p.filter(Boolean).join('・');
  }
  async function run(v, o, a, i) {
    const why = blocked(v, o, a, i); if (why) { N().sfx('error'); return { err: why }; }
    let score = null, got = null, factor = 1;
    if (a.game) {
      N().sfx('click');
      const r = await MINI.play(a.game, { host: UI.root, title: a.game.title || a.game.label || a.t });
      if (!r) return { err: '中途離開了，什麼都沒有扣。', soft: 1 };
      score = r.score; got = r.got || null; factor = Math.max(0.4, score / 100);
      const bk = okey(v, o) + '/' + i, b = VS().b; b[bk] = Math.max(b[bk] || 0, score);
      const why2 = blocked(v, o, a, i); if (why2) return { err: why2 };
    }
    const l = L(), st = ost(v, o), vs = VS(), pass = score == null || score >= ((a.game && a.game.pass) || 60), out = [];
    if (a.cost) { l.money -= a.cost; out.push(['−' + money(a.cost), 'bad']); }
    if (a.earn) { const e = Math.round(a.earn * factor); l.money += e; out.push(['+' + money(e), 'good']); }
    if (a.m > 0) N().pass(a.m, { sleep: a.sleep });
    const dirty = o.dirt && st.d >= 80 && !a.clean;
    if (a.fx) for (const k of Object.keys(a.fx)) { if (!STAT[k]) continue; let d = a.fx[k];
      if (d >= 100) { const before = l.st[k]; l.st[k] = 100; out.push([STAT[k] + ' 回滿', 'good']); if (before >= 100) continue; continue; }
      if (d > 0) { d = Math.round(d * factor * (dirty && k === 'mood' ? 0.5 : 1)); }
      const before = l.st[k]; l.st[k] = clamp(before + d, 0, 100); const real = Math.round(l.st[k] - before); if (real) out.push([STAT[k] + (real > 0 ? ' +' : ' ') + real, real > 0 ? 'good' : 'bad']); }
    if (a.take) for (const k of Object.keys(a.take)) { l.inv[k] = Math.max(0, (l.inv[k] || 0) - a.take[k]); out.push(['用掉 ' + itemName(k) + '×' + a.take[k], '']); }
    if (a.give && pass) for (const k of Object.keys(a.give)) { l.inv[k] = (l.inv[k] || 0) + a.give[k]; out.push(['得到 ' + itemName(k) + '×' + a.give[k], 'item']); }
    if (a.skill) { l.skill = l.skill || {}; for (const k of Object.keys(a.skill)) { const g = score == null ? a.skill[k] : Math.max(1, Math.round(a.skill[k] * factor)); l.skill[k] = (l.skill[k] || 0) + g; out.push([SKILL[k] + ' 經驗 +' + g + '（Lv' + l.skill[k] + '）', 'good']); } }
    if (a.flag && pass) for (const k of Object.keys(a.flag)) vs.f[k] = a.flag[k];
    if (a.set != null && a.need && a.need.state != null && a.daily) st.sd = l.day;
    if (a.set != null) { const n = (o.states || []).length || 2; st.s = a.set === 'toggle' ? (st.s + 1) % n : clamp(a.set, 0, n - 1); }
    if (a.clean) { st.d = 0; out.push(['清潔度 100%', 'good']); } else if (o.dirt) st.d = clamp(st.d + 8, 0, 100);
    st.u++; if (a.daily) { const ak = okey(v, o) + '/' + i, cur = vs.a[ak]; vs.a[ak] = [l.day, (cur && cur[0] === l.day ? cur[1] : 0) + 1]; }
    let msg = Array.isArray(a.msg) ? a.msg[(Math.random() * a.msg.length) | 0] : a.msg || '';
    if (score != null) msg = '小遊戲 ' + score + ' 分' + (pass ? '' : '（沒過關）') + (got && got.length ? '，夾到了' + got.join('、') : '') + (msg ? '。' + msg : '');
    if (dirty) msg += '（' + o.n + '有點髒，心情加成打折）';
    N().log(v.n + '・' + o.n + '：' + a.t + (score != null ? '（' + score + ' 分）' : ''));
    N().save(); N().hud();
    if (a.ex) UI.expr(a.ex);
    N().sfx(a.earn ? 'coin' : a.m > 0 ? 'time' : 'confirm');
    return { msg, out, go: a.go, score };
  }

  /* ---------- 背景（牆、地板、窗外） ---------- */
  const P = (g, x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
  const sh = (c, f) => SPR.shade(c, f);
  function skyColors(hr, wx) {
    const k = hr < 5 ? 'n' : hr < 7 ? 'd' : hr < 16.5 ? 'y' : hr < 19 ? 's' : 'n';
    const C = { n: ['#0E0B2E', '#2A1F5A', '#4A3A7A'], d: ['#4A5AA8', '#C79AC8', '#FFD2A8'], y: ['#5AA8F0', '#9FD0F4', '#DCF0FF'], s: ['#3A3A8A', '#E87AA0', '#FFC08A'] }[k];
    return wx === 'rain' ? C.map(c => SPR.mix(c, '#5A6078', 0.45)) : wx === 'fog' ? C.map(c => SPR.mix(c, '#B8B8C8', 0.4)) : C;
  }
  function drawSky(g, x, y, w, h, hr, wx, seed) {
    const [a, b, c] = skyColors(hr, wx), gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, a); gr.addColorStop(0.65, b); gr.addColorStop(1, c); g.fillStyle = gr; g.fillRect(x, y, w, h);
    const night = hr < 5.5 || hr >= 19;
    if (night && wx === 'clear') for (let i = 0; i < w / 9; i++) P(g, x + ((i * 97 + seed) % w), y + ((i * 53) % (h * 0.6)), 1, 1, i % 5 ? '#FFFFFF' : '#FFE2AC');
    if (!night && wx === 'clear') { g.fillStyle = 'rgba(255,255,255,.7)'; for (let i = 0; i < 3; i++) { const cx = x + ((i * 211 + seed * 3) % w), cy = y + 12 + i * 9; g.fillRect(cx, cy, 30, 5); g.fillRect(cx + 6, cy - 4, 16, 5); } }
    /* 遠景大樓 */
    let bx = x - 10; const r = (n => () => (n = (n * 9301 + 49297) % 233280) / 233280)(seed + 7);
    while (bx < x + w) { const bw = 18 + r() * 34, bh = h * (0.25 + r() * 0.5), by = y + h - bh; P(g, bx, by, bw, bh, night ? '#1C1840' : SPR.mix(b, '#3A3A6A', 0.55));
      for (let wy = by + 4; wy < y + h - 4; wy += 6) for (let wxx = bx + 3; wxx < bx + bw - 3; wxx += 5) if (r() < (night ? 0.35 : 0.12)) P(g, wxx, wy, 2, 3, night ? (r() < 0.3 ? '#FF8CC6' : '#FFE2AC') : 'rgba(255,255,255,.45)');
      bx += bw + 2 + r() * 6; }
  }
  function drawFloor(g, w, th) {
    const fc = th.floor === 'grass' ? th.fc || '#5FAF6A' : th.floor === 'sand' ? th.fc || '#E8D4A0' : th.floor === 'water' ? th.fc || '#3A8AC8' : th.fc || '#9A765C', y0 = WALL_Y, hgt = H - WALL_Y;
    P(g, 0, y0, w, hgt, fc);
    const d1 = sh(fc, -0.18), d2 = sh(fc, 0.14);
    switch (th.floor) {
      case 'wood': for (let y = y0 + 6, k = 0; y < H; y += 9, k++) { P(g, 0, y, w, 1, d1); for (let x = (k % 2) * 60; x < w; x += 120) P(g, x, y, 1, 9, d1); } break;
      case 'tile': for (let y = y0; y < H; y += 14) P(g, 0, y, w, 1, d1); for (let x = 0, k = 0; x < w; x += 28, k++) P(g, x, y0, 1, hgt, d1); for (let y = y0 + 1; y < H; y += 14) for (let x = 1; x < w; x += 28) P(g, x, y, 10, 1, d2); break;
      case 'carpet': for (let y = y0; y < H; y += 3) for (let x = (y % 2) * 2; x < w; x += 6) P(g, x, y, 1, 1, d1); P(g, 0, y0 + 4, w, 2, sh(fc, -0.3)); break;
      case 'concrete': for (let i = 0; i < w * 0.25; i++) P(g, (i * 131) % w, y0 + ((i * 37) % hgt), 2, 1, i % 3 ? d1 : d2); for (let x = 90; x < w; x += 180) P(g, x, y0, 1, hgt, d1); break;
      case 'stone': for (let y = y0, k = 0; y < H; y += 12, k++) { P(g, 0, y, w, 1, d1); for (let x = (k % 2) * 16; x < w; x += 32) P(g, x, y, 1, 12, d1); } break;
      case 'grass': for (let i = 0; i < w * 0.6; i++) { const x = (i * 71) % w, y = y0 + ((i * 29) % hgt); P(g, x, y, 1, 3, i % 4 ? d1 : d2); } P(g, 0, y0, w, 2, sh(fc, -0.25)); break;
      case 'sand': for (let i = 0; i < w * 0.4; i++) P(g, (i * 89) % w, y0 + ((i * 23) % hgt), 1, 1, i % 2 ? d1 : d2); break;
      case 'metal': for (let y = y0; y < H; y += 16) P(g, 0, y, w, 1, d1); for (let x = 0; x < w; x += 40) for (let y = y0 + 4; y < H; y += 16) { P(g, x + 4, y, 2, 2, d2); P(g, x + 34, y, 2, 2, d2); } break;
      case 'water': break;
      default: for (let y = y0 + 6; y < H; y += 9) P(g, 0, y, w, 1, d1);
    }
    P(g, 0, y0, w, 1, sh(fc, -0.35));
  }
  function drawWall(g, w, th, v) {
    const wall = th.wall || '#C7BCE0', wall2 = th.wall2 || sh(wall, -0.12), trim = th.trim || sh(wall, -0.35);
    P(g, 0, 0, w, WALL_Y, wall); const d = sh(wall, -0.07), lt = sh(wall, 0.08);
    switch (th.deco) {
      case 'stripe': for (let x = 0; x < w; x += 16) P(g, x, 0, 6, WALL_Y, d); break;
      case 'brick': for (let y = 12, k = 0; y < 150; y += 8, k++) { P(g, 0, y, w, 1, d); for (let x = (k % 2) * 12; x < w; x += 24) P(g, x, y, 1, 8, d); } break;
      case 'panel': for (let x = 10; x < w - 40; x += 64) { P(g, x, 24, 54, 110, d); P(g, x + 1, 25, 52, 108, lt); P(g, x + 3, 27, 48, 104, wall); } break;
      case 'tile': for (let y = 10; y < WALL_Y; y += 12) P(g, 0, y, w, 1, d); for (let x = 0; x < w; x += 12) P(g, x, 10, 1, WALL_Y, d); break;
      case 'wood': for (let x = 0; x < w; x += 10) { P(g, x, 0, 1, WALL_Y, d); if ((x / 10) % 7 === 3) P(g, x + 4, 40 + (x % 60), 2, 3, d); } break;
      case 'glass': { const hr = hour(); for (let x = 30; x < w - 60; x += 140) { P(g, x - 3, 18, 126, 116, trim); drawSky(g, x, 21, 120, 110, hr, L().weather, x); P(g, x + 59, 21, 2, 110, trim); P(g, x + 4, 24, 3, 40, 'rgba(255,255,255,.3)'); } break; }
      default: for (let x = 0; x < w; x += 14) P(g, x, 0, 1, WALL_Y, d);
    }
    P(g, 0, 0, w, 10, sh(wall, -0.2)); P(g, 0, 10, w, 1, sh(wall, -0.3));
    P(g, 0, 150, w, WALL_Y - 150, wall2); P(g, 0, 148, w, 3, trim); for (let x = 0; x < w; x += 40) P(g, x, 151, 1, WALL_Y - 151, sh(wall2, -0.12));
    P(g, 0, WALL_Y - 6, w, 6, trim); P(g, 0, WALL_Y - 6, w, 1, sh(trim, 0.3));
    /* 天花板燈 */
    const lc = { warm: '#FFE2AC', cool: '#DCF0FF', neon: th.c || '#FF8CC6', dim: '#FFC88A' }[th.light || 'warm'];
    for (let x = 80; x < w; x += 160) { P(g, x, 10, 1, 8, '#3B3556'); P(g, x - 8, 18, 17, 5, '#3B3556'); P(g, x - 6, 22, 13, 2, lc); }
  }
  function drawOutdoor(g, w, th, v) {
    const hr = hour(); drawSky(g, 0, 0, w, WALL_Y, hr, L().weather, (v.id.length * 31) % 200);
    if (th.floor === 'sand' || th.floor === 'water') { const sea = th.wall2 || '#3A7AC0'; P(g, 0, 176, w, WALL_Y - 176, sea); for (let x = 0; x < w; x += 22) P(g, x + ((hr * 7) | 0) % 22, 184 + (x % 3) * 8, 10, 1, 'rgba(255,255,255,.5)'); P(g, 0, 176, w, 1, sh(sea, 0.3)); }
    else { const hc = th.wall2 || '#4FA36B'; for (let x = 0; x < w; x += 2) { const hgt = 8 + Math.sin(x / 37) * 5 + Math.sin(x / 11) * 2; P(g, x, WALL_Y - hgt, 2, hgt, hc); } }
    if (th.trim) { P(g, 0, WALL_Y - 4, w, 4, th.trim); }
  }
  function drawSign(g, v, t) {
    if (!v.sign) return; const s = String(v.sign).slice(0, 12), tw = SPR.textW(s, 2) + 24, x = Math.round(v.w / 2 - tw / 2), y = v.theme.outdoor ? 14 : 16;
    SPR.draw(g, 'neon', x, y, tw, 20, { txt: s, c: v.theme.c || '#FF5CA8' }, t);
  }
  function drawDoor(g, v) {
    if (v.theme.outdoor) { P(g, 18, 166, 3, 48, '#3B3556'); P(g, 6, 160, 30, 14, '#241B3A'); P(g, 7, 161, 28, 12, '#6FE3C9'); SPR.prim.text(g, 'EXIT', 9, 164, '#241B3A'); return; }
    const c = sh(v.theme.trim || '#6E5A88', 0.1); P(g, 8, 116, 44, 98, '#241B3A'); P(g, 10, 118, 40, 96, c); P(g, 14, 124, 32, 40, sh(c, -0.15)); P(g, 14, 168, 32, 40, sh(c, -0.15)); P(g, 42, 166, 4, 4, '#FFD27F');
    P(g, 14, 104, 32, 10, '#241B3A'); P(g, 15, 105, 30, 8, '#2EB872'); SPR.prim.text(g, 'EXIT', 19, 107, '#E8FFF0');
  }
  function baseCanvas(v) {
    const c = document.createElement('canvas'); c.width = v.w; c.height = H; const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
    const th = v.theme; if (th.outdoor) drawOutdoor(g, v.w, th, v); else drawWall(g, v.w, th, v); drawFloor(g, v.w, th); drawDoor(g, v);
    return c;
  }
  function objBox(o) { return o.wall ? [o.x, o.y, o.w, o.h] : [o.x, BASE - o.h, o.w, o.h]; }
  function drawObjs(g, v, t, sel) {
    const env = { min: L().min, sky: (g2, x, y, w, h) => drawSky(g2, x, y, w, h, hour(), L().weather, x) };
    const list = v.objs.slice().sort((a, b) => (b.wall - a.wall) || (b.h - a.h));
    for (const o of list) { const [x, y, w, h] = objBox(o), st = ost(v, o);
      if (!o.wall) { g.fillStyle = 'rgba(20,12,40,.22)'; g.fillRect(x + 2, BASE - 1, w - 4, 4); }
      SPR.draw(g, o.k, x, y, w, h, { c: o.c, c2: o.c2, txt: o.txt, s: o.states ? st.s : undefined, dirt: o.dirt ? st.d : null }, t, env);
      if (sel === o) { const k = (Math.sin(t / 180) + 1) / 2; g.strokeStyle = 'rgba(255,196,107,' + (0.55 + 0.45 * k) + ')'; g.lineWidth = 2; g.strokeRect(x - 3, y - 3, w + 6, h + 6); }
      else if (!st.u) { const k = (Math.sin(t / 400 + o.x) + 1) / 2; P(g, x + w / 2 - 2, y - 9 - k * 3, 4, 4, '#241B3A'); P(g, x + w / 2 - 1, y - 8 - k * 3, 2, 2, '#FFC46B'); }
    }
  }
  function lightOverlay(g, v, t) {
    const hr = hour(), th = v.theme, wx = L().weather;
    if (th.outdoor) { const night = hr < 5 || hr >= 19.5 ? 0.42 : hr < 6.5 ? 0.22 : hr >= 18 ? 0.16 : 0; const a = night + (wx === 'rain' ? 0.1 : 0);
      if (a > 0) { g.fillStyle = 'rgba(16,10,44,' + a + ')'; g.fillRect(0, 0, v.w, H); }
      if (wx === 'rain') { g.fillStyle = 'rgba(200,220,255,.45)'; for (let i = 0; i < v.w / 7; i++) { const x = (i * 53 + t / 4) % v.w, y = (i * 97 + t / 2.2) % H; g.fillRect(x, y, 1, 6); } }
      if (wx === 'fog') { g.fillStyle = 'rgba(230,230,240,.18)'; g.fillRect(0, 120, v.w, 150); }
      return; }
    const m = { warm: ['rgba(255,170,90,.07)', 0], cool: ['rgba(120,170,255,.06)', 0], neon: ['rgba(40,10,80,.28)', 1], dim: ['rgba(20,10,30,.32)', 0] }[th.light || 'warm'] || ['rgba(0,0,0,0)', 0];
    g.fillStyle = m[0]; g.fillRect(0, 0, v.w, H);
    if (m[1]) { g.save(); g.globalCompositeOperation = 'lighter'; const c = th.c || '#FF5CA8'; for (let x = 80; x < v.w; x += 160) { const gr = g.createRadialGradient(x, 40, 2, x, 120, 130); gr.addColorStop(0, 'rgba(255,255,255,.10)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - 140, 0, 280, H); } g.restore(); }
  }

  /* ---------- 角色素材 ---------- */
  const SPC = new Map(); let spcKey = '';
  function playerSprite(walking, dir, f, ex) {
    const n = N(), k0 = JSON.stringify(n.look()); if (k0 !== spcKey) { SPC.clear(); spcKey = k0; }
    let k, mk;
    if (walking && n.frame) { k = 'w' + dir + (f & 7); mk = () => n.frame('walk', VIEW, f & 7, dir); }
    else if (ex) { k = 'e' + ex; mk = () => n.doll(null, VIEW, ex); }
    else if (n.frame && !n.reduced()) { const fi = Math.floor(performance.now() / (n.idleMs || 120)) % (n.idleN || 24); k = 'i' + fi; mk = () => n.frame('idle', VIEW, fi, 'S', 'smile'); }
    else { k = 'd'; mk = () => n.doll(null, VIEW, 'smile'); }
    if (!SPC.has(k)) { let c = null; try { c = mk(); } catch (e) { c = null; } if (!c) { try { c = n.doll(null, VIEW, 'smile'); } catch (e) { c = null; } } SPC.set(k, c); }
    return SPC.get(k);
  }
  const NPCC = new Map();
  function npcSprite(p) {
    if (NPCC.has(p.n)) return NPCC.get(p.n);
    let c = null; const n = N();
    try { let seed = 0; for (const ch of p.n) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0; const r0 = Math.random; let s = seed || 1; Math.random = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
      let a; try { a = n.randLook(); } finally { Math.random = r0; } if (/奶奶|爺爺|阿嬤|阿公|伯$|伯・|婆|老爺|阿姨婆/.test(p.n)) { a.hair = '#CFCBD4'; a.brow = '#BDB8C4'; } c = n.doll(a, VIEW, 'smile'); } catch (e) { c = null; }
    NPCC.set(p.n, c); return c;
  }
  const npcHere = v => (v.npc || []).filter(p => within(p.hours));

  /* ---------- 介面 ---------- */
  const UI = { root: null, v: null, cv: null, g: null, base: null, baseKey: '', px: 70, walk: null, sel: null, selNpc: null, raf: 0, last: 0, k: 1, exT: 0, ex: '', float: [], res: null };
  UI.expr = ex => { UI.ex = ex; clearTimeout(UI.exT); UI.exT = setTimeout(() => { UI.ex = ''; }, 2600); };
  function h(tag, attrs, kids) { const e = document.createElement(tag); if (attrs) for (const k of Object.keys(attrs)) { const val = attrs[k]; if (val == null || val === false) continue; if (k === 'text') e.textContent = val; else if (k === 'html') e.innerHTML = val; else if (k.startsWith('on')) e.addEventListener(k.slice(2), val); else e.setAttribute(k, val === true ? '' : val); } for (const c of [].concat(kids || [])) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); return e; }

  function open(did, id) {
    build(); const v = (BY[did] || []).find(x => x.id === id); if (!v) return false;
    const l = L(), vs = VS(), n = N();
    if (!isOpen(v)) { n.sfx('error'); n.toast(v.n + '現在休息中，' + hh(v.open[0]) + ' 開門'); return true; }
    const vk = did + '/' + id;
    if (v.fee && vs.fee[vk] !== l.day) { if (l.money < v.fee) { n.sfx('error'); n.toast('入場要 ' + money(v.fee) + '，錢不夠'); return true; } l.money -= v.fee; vs.fee[vk] = l.day; n.toast('買了今天的入場券 ' + money(v.fee) + '（今天可以自由進出）'); }
    vs.v[vk] = (vs.v[vk] || 0) + 1; n.pass(5); n.log('走進' + v.n); n.save(); n.hud();
    UI.v = v; UI.px = 70; UI.walk = null; UI.sel = null; UI.selNpc = null; UI.res = null; UI.float = []; UI.baseKey = '';
    mount(); n.sfx('door');
    return true;
  }
  function close() {
    if (!UI.root) return; cancelAnimationFrame(UI.raf); UI.raf = 0; window.removeEventListener('resize', layout); document.removeEventListener('keydown', onKey);
    UI.root.remove(); UI.root = null; UI.v = null; N().sfx('back'); if (N().refresh) N().refresh();
  }
  function mount() {
    if (UI.root) UI.root.remove();
    const v = UI.v, host = document.getElementById('s-city') || document.body;
    UI.root = h('section', { class: 'nv', role: 'dialog', 'aria-modal': 'true', 'aria-label': v.n, 'data-light': v.theme.light || 'warm' });
    UI.root.innerHTML = `<header class="nv-top"><button class="nv-back btn-s px" aria-label="離開${esc(v.n)}">離開</button><div class="nv-title"><small>${esc(DCODE[v.did] || '')} / ${esc(v.en || '')}</small><b>${esc(v.n)}</b></div><div class="nv-clock"><b></b><small></small></div><div class="nv-money"></div><div class="nv-stats"></div></header>
      <div class="nv-main"><div class="nv-stage"><div class="nv-room"><canvas></canvas><div class="nv-hot"></div></div></div><aside class="nv-card px" aria-live="polite"></aside></div>`;
    host.append(UI.root);
    UI.cv = UI.root.querySelector('canvas'); UI.cv.width = v.w; UI.cv.height = H; UI.g = UI.cv.getContext('2d'); UI.g.imageSmoothingEnabled = false;
    UI.root.querySelector('.nv-back').addEventListener('click', close);
    UI.cv.addEventListener('click', e => { const r = UI.cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * v.w; walkTo(x); UI.sel = null; UI.selNpc = null; card(); });
    hotspots(); window.addEventListener('resize', layout); document.addEventListener('keydown', onKey);
    top(); card(); layout(); loop(performance.now());
    setTimeout(() => { const b = UI.root && UI.root.querySelector('.nv-back'); if (b) b.focus({ preventScroll: true }); }, 30);
  }
  function onKey(e) {
    if (!UI.root || document.querySelector('.nm-game')) return;
    if (e.key === 'Escape') { if (UI.sel || UI.selNpc) { UI.sel = null; UI.selNpc = null; card(); } else close(); }
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { if (/INPUT|TEXTAREA/.test(document.activeElement.tagName)) return; walkTo(UI.px + (e.key === 'ArrowLeft' ? -60 : 60)); }
  }
  function layout() {
    if (!UI.root) return; const st = UI.root.querySelector('.nv-stage'), room = UI.root.querySelector('.nv-room'), d = window.devicePixelRatio || 1;
    const avail = st.clientHeight - 8; let k = Math.max(1, Math.floor(avail * d / H)) / d; if (H * k > avail + 1) k = avail / H; UI.k = k;
    room.style.width = UI.v.w * k + 'px'; room.style.height = H * k + 'px';
    for (const b of UI.root.querySelectorAll('.nv-h')) { const r = JSON.parse(b.dataset.r); Object.assign(b.style, { left: r[0] * k + 'px', top: r[1] * k + 'px', width: r[2] * k + 'px', height: r[3] * k + 'px' }); }
    st.scrollLeft = Math.max(0, UI.px * k - st.clientWidth / 2);
  }
  function hotspots() {
    const v = UI.v, box = UI.root.querySelector('.nv-hot'); box.textContent = '';
    const add = (r, label, fn, cls) => box.append(h('button', { class: 'nv-h' + (cls ? ' ' + cls : ''), 'data-r': JSON.stringify(r), 'aria-label': label, onclick: e => { e.stopPropagation(); fn(); } }, [h('span', { text: label })]));
    add(v.theme.outdoor ? [4, 156, 36, 58] : [8, 102, 44, 112], '離開', close, 'door');
    for (const o of v.objs) add(objBox(o), o.n, () => pick(o));
    npcHere(v).forEach((p, i) => { add([p.x - 20, NFOOT - 120, 40, 120], p.n, () => pickNpc(p), 'npc'); box.lastChild.append(h('i', { class: 'nv-name', text: p.n.split('・')[0] })); });
    if (UI.k) layout();
  }
  function pick(o) { N().sfx('click'); UI.sel = o; UI.selNpc = null; UI.res = null; const [x, , w] = objBox(o); walkTo(x + w / 2 + (UI.px < x + w / 2 ? -Math.min(30, w / 2) : Math.min(30, w / 2))); card(); }
  function pickNpc(p) { N().sfx('click'); UI.selNpc = p; UI.sel = null; UI.res = null; walkTo(p.x + (UI.px < p.x ? -36 : 36)); card(); }
  function walkTo(x) { x = clamp(x, 26, UI.v.w - 26); if (Math.abs(x - UI.px) < 4) return; UI.walk = { from: UI.px, to: x, t0: performance.now() }; }

  function top() {
    if (!UI.root) return; const l = L(), n = N();
    UI.root.querySelector('.nv-clock b').textContent = n.fmtMin(l.min); UI.root.querySelector('.nv-clock small').textContent = '第 ' + l.day + ' 天・' + ({ clear: '晴', rain: '雨', fog: '霧' }[l.weather] || '');
    UI.root.querySelector('.nv-money').textContent = money(l.money);
    UI.root.querySelector('.nv-stats').innerHTML = Object.keys(STAT).map(k => { const v = Math.round(l.st[k]); return `<span class="${v < 25 ? 'low' : ''}" title="${STAT[k]} ${v}"><em>${STAT[k]}</em><i style="--v:${v}%"></i><small>${v}</small></span>`; }).join('');
  }
  function progress(v) { const done = v.objs.filter(o => ost(v, o).u > 0).length; return [done, v.objs.length]; }
  function card() {
    if (!UI.root) return; const box = UI.root.querySelector('.nv-card'), v = UI.v, l = L(); box.textContent = '';
    const closed = !isOpen(v);
    if (UI.sel) {
      const o = UI.sel, st = ost(v, o), bestAll = o.acts.map((a, i) => VS().b[okey(v, o) + '/' + i]).filter(x => x != null);
      box.append(h('div', { class: 'nv-code', text: (DCODE[v.did] || '') + ' / OBJECT ' + (o.code || o.id.toUpperCase()) }),
        h('div', { class: 'nv-cn' }, [h('b', { text: o.n }), h('button', { class: 'nv-x', 'aria-label': '關閉', text: '×', onclick: () => { UI.sel = null; card(); } })]),
        o.desc ? h('p', { class: 'nv-desc', text: o.desc }) : null,
        h('div', { class: 'nv-chips' }, [o.states ? h('span', null, ['狀態 ', h('b', { text: o.states[st.s] || o.states[0] })]) : null, o.dirt ? h('span', { class: st.d >= 70 ? 'warn' : '' }, ['清潔度 ', h('b', { text: (100 - st.d) + '%' })]) : null, h('span', null, ['使用 ', h('b', { text: st.u }), ' 次']), bestAll.length ? h('span', null, ['最佳 ', h('b', { text: Math.max(...bestAll) }), ' 分']) : null]));
      const grid = h('div', { class: 'nv-acts' });
      o.acts.forEach((a, i) => { const why = blocked(v, o, a, i);
        grid.append(h('button', { class: 'nv-act px', 'aria-disabled': why ? 'true' : 'false', onclick: async e => { if (why) { N().sfx('error'); UI.res = { err: why }; card(); return; } const btns = box.querySelectorAll('.nv-act'); btns.forEach(b => b.disabled = true);
            const r = await run(v, o, a, i); UI.res = r; if (r.out) floaters(r.out); top(); card(); hotspots();
            if (r.go) setTimeout(() => goScreen(r.go), 650); } },
          [h('b', { text: a.t }), h('small', { text: meta(v, o, a, i) || '立即' }), why ? h('em', { text: why }) : null])); });
      box.append(grid);
    } else if (UI.selNpc) {
      const p = UI.selNpc, vs = VS(), fr = vs.fr[p.n] || 0, talked = vs.ft[p.n] === l.day;
      const line = p.lines[(fr + (talked ? 1 : 0)) % p.lines.length];
      box.append(h('div', { class: 'nv-code', text: (DCODE[v.did] || '') + ' / PERSON' }), h('div', { class: 'nv-cn' }, [h('b', { text: p.n }), h('button', { class: 'nv-x', 'aria-label': '關閉', text: '×', onclick: () => { UI.selNpc = null; card(); } })]),
        h('p', { class: 'nv-say', text: '「' + line + '」' }),
        h('div', { class: 'nv-chips' }, [h('span', null, ['熟悉度 ', h('b', { text: Math.min(100, fr * 10) })]), h('span', null, [talked ? '今天聊過了' : '今天還沒聊'])]),
        h('div', { class: 'nv-acts' }, [h('button', { class: 'nv-act px', 'aria-disabled': talked ? 'true' : 'false', onclick: () => {
          if (talked) { UI.res = { msg: '「' + p.lines[(fr + 2) % p.lines.length] + '」' }; N().sfx('click'); card(); return; }
          vs.fr[p.n] = fr + 1; vs.ft[p.n] = l.day; N().pass(10); l.st.mood = clamp(l.st.mood + 3, 0, 100); N().log('和' + p.n + '聊天'); N().save(); N().hud(); N().sfx('confirm');
          UI.res = { msg: '聊了一會兒。', out: [['心情 +3', 'good'], ['熟悉度 +10', 'good']] }; floaters(UI.res.out); top(); card(); } }, [h('b', { text: '聊天' }), h('small', { text: talked ? '再聽一句' : '10 分・每天一次' })])]));
    } else {
      const [d, t] = progress(v), here = npcHere(v);
      box.append(h('div', { class: 'nv-code', text: (DCODE[v.did] || '') + ' / ' + (v.en || 'VENUE') }), h('div', { class: 'nv-cn' }, [h('b', { text: v.n })]),
        h('p', { class: 'nv-desc', text: v.desc || v.sub || '' }),
        h('div', { class: 'nv-chips' }, [h('span', { class: closed ? 'warn' : '' }, [closed ? '已打烊' : '營業中', ' ', h('b', { text: v.open && !(v.open[0] === 0 && v.open[1] >= 24) ? hh(v.open[0]) + '～' + hh(v.open[1]) : '全天' })]), h('span', null, ['探索 ', h('b', { text: d + '/' + t })]), v.fee ? h('span', null, ['入場 ', h('b', { text: money(v.fee) })]) : null]),
        h('p', { class: 'nv-tip', text: '點物件看能做什麼，點地板走過去。有黃色小點的是還沒碰過的東西。' }),
        here.length ? h('div', { class: 'nv-people' }, here.map(p => h('button', { class: 'btn-s px', onclick: () => pickNpc(p), text: '和' + p.n.split('・')[0] + '聊天' }))) : null,
        h('div', { class: 'nv-objlist' }, v.objs.map(o => h('button', { class: 'nv-chip' + (ost(v, o).u ? ' done' : ''), onclick: () => pick(o), text: o.n }))));
    }
    if (UI.res) { const r = UI.res; box.append(h('div', { class: 'nv-res' + (r.err ? ' err' : ''), role: 'status' }, [h('p', { text: r.err || r.msg || '完成了。' }), r.out && r.out.length ? h('div', { class: 'nv-delta' }, r.out.map(([t, k]) => h('span', { class: k, text: t }))) : null])); }
    if (closed && (UI.sel || UI.selNpc)) box.append(h('p', { class: 'nv-tip warn', text: '已經過了營業時間，可以慢慢離開。' }));
  }
  function floaters(out) {
    const room = UI.root && UI.root.querySelector('.nv-room'); if (!room) return;
    out.slice(0, 3).forEach(([t, k], i) => { const el = h('span', { class: 'nv-float ' + (k || ''), text: t.replace(/（.*）/, ''), 'aria-hidden': 'true' }); el.style.left = UI.px * UI.k + 'px'; el.style.top = (FOOT - VFOOT - 6) * UI.k + 'px'; el.style.animationDelay = i * 0.18 + 's'; room.append(el); setTimeout(() => el.remove(), 1700 + i * 180); });
  }
  function goScreen(k) {
    const n = N(); close();
    if (k === 'wear') n.go('editor', { step: 'wear' }); else if (k === 'photo') n.go('photo', { from: 'city' });
    else if (k === 'starlight' && window.STARLIGHT) window.STARLIGHT.open(); else if (k === 'estate' && n.estate) n.estate(); else if (k === 'transit' && n.transit) n.transit();
  }

  function loop(now) {
    if (!UI.root) return; UI.raf = requestAnimationFrame(loop);
    const moving = !!UI.walk, fl = 0;
    if (!moving && !fl && now - UI.last < 110) return; const dt = Math.min(0.05, (now - (UI.lastT || now)) / 1000); UI.lastT = now; UI.last = now;
    const v = UI.v, g = UI.g, n = N();
    if (UI.walk) { const w = UI.walk, dir = Math.sign(w.to - UI.px); UI.px += dir * Math.min(Math.abs(w.to - UI.px), 150 * Math.max(dt, 0.016)); if (Math.abs(UI.px - w.to) < 1) { UI.px = w.to; UI.walk = null; } follow(); }
    const bk = v.id + ':' + Math.floor(L().min / 30) + L().weather; if (bk !== UI.baseKey) { UI.base = baseCanvas(v); UI.baseKey = bk; }
    g.drawImage(UI.base, 0, 0); drawSign(g, v, now); drawObjs(g, v, now, UI.sel);
    const people = npcHere(v).map(p => ({ p, x: p.x, foot: NFOOT })).concat([{ me: 1, x: UI.px, foot: FOOT }]).sort((a, b) => a.foot - b.foot);
    for (const q of people) { g.fillStyle = 'rgba(20,12,40,.28)'; g.beginPath(); g.ellipse(q.x, q.foot + 1, 14, 3, 0, 0, 7); g.fill();
      let sp; if (q.me) { const w = UI.walk; sp = playerSprite(!!w, w && w.to < w.from ? 'W' : 'E', w ? Math.floor(Math.abs(UI.px - w.from) / 8) : 0, UI.ex); }
      else { sp = npcSprite(q.p); if (UI.selNpc === q.p) { P(g, q.x - 2, q.foot - VFOOT - 10, 4, 4, '#FFC46B'); } }
      if (sp) g.drawImage(sp, Math.round(q.x - VIEW.w / 2), q.foot - VFOOT);
 }
    lightOverlay(g, v, now);

  }
  function follow() { const st = UI.root.querySelector('.nv-stage'), x = UI.px * UI.k, l = st.scrollLeft, w = st.clientWidth; if (x < l + w * 0.25) st.scrollLeft = x - w * 0.25; else if (x > l + w * 0.75) st.scrollLeft = x - w * 0.75; }

  /* ---------- 行政區畫面用的場所列表 ---------- */
  const THUMB = new Map();
  function thumb(v) {
    const k = v.did + '/' + v.id + ':' + Math.floor(L().min / 120); if (THUMB.has(k)) return THUMB.get(k);
    const c = baseCanvas(v), g = c.getContext('2d'); drawSign(g, v, 0); drawObjs(g, v, 0, null); lightOverlay(g, v, 0);
    const t = document.createElement('canvas'); t.width = Math.round(v.w / 2); t.height = H / 2; const tg = t.getContext('2d'); tg.imageSmoothingEnabled = false; tg.drawImage(c, 0, 0, t.width, t.height);
    THUMB.set(k, t); return t;
  }
  function listEls(did) {
    build(); const out = [];
    for (const v of BY[did] || []) { const open = isOpen(v), [d, t] = progress(v), tc = thumb(v), img = document.createElement('canvas'); img.width = tc.width; img.height = tc.height; img.getContext('2d').drawImage(tc, 0, 0); img.className = 'pl-thumb'; img.setAttribute('aria-hidden', 'true');
      out.push(h('button', { class: 'pl-card pl-v px' + (open ? '' : ' shut'), onclick: () => open ? openV(did, v.id) : (N().sfx('error'), N().toast(v.n + '現在休息中，' + hh(v.open[0]) + ' 開門')) },
        [img, h('span', { class: 'pl-en', text: v.en || '' }), h('b', { text: v.n }), h('small', { text: v.sub || '' }),
          h('span', { class: 'pl-row' }, [h('span', { class: 'pl-tag' + (open ? ' on' : ''), text: open ? '營業中' : '休息中・' + hh(v.open[0]) + ' 開' }), h('span', { class: 'pl-prog', text: d ? '探索 ' + d + '/' + t : '還沒去過' }), v.fee ? h('span', { class: 'pl-prog', text: '入場 ' + money(v.fee) }) : null])])); }
    return out;
  }
  const openV = (did, id) => open(did, id);

  /* ---------- 背包 ---------- */
  function use(k) {
    build(); const it = ITEMS[k], l = L(); if (!it || !it.eat || !(l.inv[k] > 0)) return '';
    l.inv[k]--; const parts = [];
    for (const s of Object.keys(it.eat)) { if (!STAT[s]) continue; const b = l.st[s]; l.st[s] = clamp(it.eat[s] >= 100 ? 100 : b + it.eat[s], 0, 100); const d = Math.round(l.st[s] - b); if (d) parts.push(STAT[s] + (d > 0 ? ' +' : ' ') + d); }
    N().pass(5); N().log('用了' + it.n); N().save(); N().hud(); N().sfx('confirm');
    return '用了' + it.n + (parts.length ? '：' + parts.join('、') : '');
  }

  window.NEON_VENUES = {
    has: did => { build(); return !!(BY[did] && BY[did].length); },
    list: did => { build(); return (BY[did] || []).slice(); },
    all: () => { build(); return Object.assign({}, BY); },
    listEls, open, close, isOpen, use,
    itemName, canUse: k => { build(); return !!(ITEMS[k] && ITEMS[k].eat); }, items: () => ITEMS,
    active: () => !!UI.root,
    _run: run, _blocked: blocked
  };
})();

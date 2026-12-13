/* 新霓市・共用小遊戲（10 種）
   NEON_MINI.play(game, { host, title, sfx }) → Promise：分數 0～100；中途離開是 null。
   規格見 docs/neon-city/entry-venues.md「小遊戲」。 */
(() => {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NAMES = { rhythm: '節奏', timing: '時機', claw: '夾娃娃', cashier: '收銀', quiz: '問答', simon: '記憶順序', memory: '翻牌配對', sort: '分類', craft: '照單製作', puzzle: '拼圖' };

  /* 小小的合成音：給節奏、按鍵 */
  let AC = null;
  function tone(f, d, type, vol) {
    try { AC = AC || new (window.AudioContext || window.webkitAudioContext)(); if (AC.state === 'suspended') AC.resume();
      const o = AC.createOscillator(), g = AC.createGain(); o.type = type || 'square'; o.frequency.value = f; g.gain.value = (vol || 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, AC.currentTime + (d || 0.12)); o.connect(g); g.connect(AC.destination); o.start(); o.stop(AC.currentTime + (d || 0.12)); } catch (e) { }
  }
  const PADC = ['#FF6FA8', '#FFC46B', '#6FE3C9', '#7FA8FF'], PADF = [392, 494, 587, 698];

  function shell(o, game) {
    const el = document.createElement('div'); el.className = 'nm-game'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="nm-card px"><div class="nm-hd"><span class="nm-tag">MINI GAME / ${esc(String(game.id).toUpperCase())}</span><b>${esc(o.title || game.title || game.label || NAMES[game.id] || '小遊戲')}</b><button class="nm-x" aria-label="離開小遊戲">離開</button></div><div class="nm-body"></div><div class="nm-ft"><span class="nm-hint"></span><span class="nm-score"></span></div></div>`;
    (o.host || document.body).appendChild(el); return el;
  }

  const G = {};

  /* ---------- 節奏 ---------- */
  G.rhythm = (g, body, api) => {
    const lanes = g.lanes === 4 ? 4 : 3, bpm = clamp(g.bpm || 110, 80, 150), len = clamp(g.len || 20, 15, 40), beat = 60 / bpm;
    const notes = []; let t = 2;
    while (t < len + 1.5) { const r = Math.random(); if (r < 0.82) notes.push({ t, l: (Math.random() * lanes) | 0, s: 0 }); if (r > 0.9 && t > 4) notes.push({ t, l: ((notes.length ? notes[notes.length - 1].l : 0) + 1 + ((Math.random() * (lanes - 1)) | 0)) % lanes, s: 0 }); t += beat * (Math.random() < 0.25 ? 0.5 : 1); }
    body.innerHTML = `<canvas class="nm-cv" width="300" height="300"></canvas><div class="nm-pads" style="grid-template-columns:repeat(${lanes},1fr)">${Array.from({ length: lanes }, (_, i) => `<button class="nm-pad" data-l="${i}" style="--pc:${PADC[i]}">${['D', 'F', 'J', 'K'][i]}</button>`).join('')}</div>`;
    const cv = body.querySelector('canvas'), x = cv.getContext('2d'), LW = 300 / lanes, HIT = 262, SPD = 150;
    let t0 = 0, raf = 0, hits = 0, perf = 0, combo = 0, best = 0, flash = Array(lanes).fill(0), judge = '', jt = 0;
    const now = () => (performance.now() - t0) / 1000;
    function press(l) {
      if (!t0) return; const n = now(); let bestN = null, bd = 9;
      for (const nt of notes) if (!nt.s && nt.l === l) { const d = Math.abs(nt.t - n); if (d < bd) { bd = d; bestN = nt; } }
      flash[l] = 1;
      if (bestN && bd < 0.2) { bestN.s = 1; hits++; combo++; best = Math.max(best, combo); if (bd < 0.08) { perf++; judge = 'PERFECT'; } else judge = 'GOOD'; tone(PADF[l] * (bd < 0.08 ? 2 : 1), 0.09, 'square', 0.04); }
      else { combo = 0; judge = 'MISS'; } jt = n;
    }
    body.querySelectorAll('.nm-pad').forEach(b => b.addEventListener('pointerdown', e => { e.preventDefault(); press(+b.dataset.l); }));
    api.key = k => { const i = 'dfjk'.indexOf(k); if (i >= 0 && i < lanes) press(i); };
    api.peek = () => ({ on: !!t0, t: t0 ? now() : 0, notes: notes.filter(q => !q.s).map(q => [q.t, q.l]), total: notes.length, hits });
    function draw() {
      const n = now(); x.fillStyle = '#120E26'; x.fillRect(0, 0, 300, 300);
      for (let i = 0; i < lanes; i++) { x.fillStyle = i % 2 ? '#1A1535' : '#17122F'; x.fillRect(i * LW, 0, LW, 300); if (flash[i] > 0) { x.fillStyle = `rgba(255,255,255,${flash[i] * 0.18})`; x.fillRect(i * LW, 0, LW, 300); flash[i] = Math.max(0, flash[i] - 0.08); } }
      x.fillStyle = '#F4F1F8'; x.fillRect(0, HIT, 300, 2);
      for (const nt of notes) { if (nt.s) continue; const y = HIT - (nt.t - n) * SPD; if (y < -10) continue; if (y > 310) { nt.s = 2; combo = 0; continue; }
        x.fillStyle = '#241B3A'; x.fillRect(nt.l * LW + 8, y - 6, LW - 16, 12); x.fillStyle = PADC[nt.l]; x.fillRect(nt.l * LW + 9, y - 5, LW - 18, 10); x.fillStyle = 'rgba(255,255,255,.6)'; x.fillRect(nt.l * LW + 10, y - 4, LW - 20, 2); }
      x.fillStyle = '#F4F1F8'; x.font = 'bold 12px monospace'; x.fillText('COMBO ' + combo, 8, 18);
      x.fillStyle = '#8A84B0'; x.fillRect(8, 26, 284, 3); x.fillStyle = '#FFC46B'; x.fillRect(8, 26, 284 * clamp(n / (len + 1.5), 0, 1), 3);
      if (judge && n - jt < 0.5) { x.fillStyle = judge === 'MISS' ? '#FF5A6E' : judge === 'PERFECT' ? '#FFC46B' : '#6FE3C9'; x.font = 'bold 18px monospace'; x.textAlign = 'center'; x.fillText(judge, 150, 150); x.textAlign = 'left'; }
      api.score(`${hits}/${notes.length}`);
      if (n > len + 2.2) return api.done(Math.round(clamp((hits + perf * 0.25) / notes.length / 1.1 * 100, 0, 100)));
      raf = requestAnimationFrame(draw);
    }
    api.hint(`音符落到白線時點對應的軌道（鍵盤 ${'DFJK'.slice(0, lanes)}）`);
    api.start('開始演奏', () => { t0 = performance.now(); draw(); });
    return () => cancelAnimationFrame(raf);
  };

  /* ---------- 時機 ---------- */
  G.timing = (g, body, api) => {
    const rounds = clamp(g.rounds || 3, 3, 5), zone = clamp(g.zone || 0.15, 0.08, 0.25), spd = clamp(g.speed || 1, 0.6, 1.6);
    body.innerHTML = `<div class="nm-tm"><div class="nm-lbl">${esc(g.label || '時機')}・第 <b class="r">1</b> / ${rounds} 次</div><div class="nm-bar"><i class="z"></i><i class="cur"></i></div><div class="nm-res"></div><button class="nm-big btn primary">${esc(g.verb || '就是現在')}</button></div>`;
    const bar = body.querySelector('.nm-bar'), z = bar.querySelector('.z'), cur = bar.querySelector('.cur'), res = body.querySelector('.nm-res'), rb = body.querySelector('.r');
    let r = 0, pos = 0, dir = 1, zc = 0.5, raf = 0, last = 0, total = 0, wait = false;
    const newZone = () => { zc = zone / 2 + Math.random() * (1 - zone); z.style.left = (zc - zone / 2) * 100 + '%'; z.style.width = zone * 100 + '%'; };
    newZone();
    function loop(ts) { const dt = last ? (ts - last) / 1000 : 0; last = ts; if (!wait) { pos += dir * dt * (0.7 + 0.45 * r) * spd; if (pos > 1) { pos = 1; dir = -1; } if (pos < 0) { pos = 0; dir = 1; } cur.style.left = pos * 100 + '%'; } raf = requestAnimationFrame(loop); }
    raf = requestAnimationFrame(loop);
    const stop = () => { if (wait) return; wait = true; const d = Math.abs(pos - zc), s = d <= zone / 2 ? 100 - (d / (zone / 2)) * 25 : Math.max(0, 70 - (d - zone / 2) * 260);
      total += s; res.textContent = s >= 92 ? '完美！' : s >= 75 ? '很好' : s >= 40 ? '差一點' : '偏掉了'; res.dataset.k = s >= 75 ? 'ok' : 'no'; tone(s >= 75 ? 880 : 220, 0.12); r++; api.score(`${Math.round(total / r)} 分`);
      setTimeout(() => { if (r >= rounds) return api.done(Math.round(total / rounds)); rb.textContent = r + 1; res.textContent = ''; newZone(); wait = false; }, 650); };
    body.querySelector('.nm-big').addEventListener('click', stop); api.key = k => { if (k === ' ' || k === 'enter') stop(); };
    api.peek = () => ({ pos, zc, zone, wait, r });
    api.hint('游標進到亮區時按下去，越靠中間越好');
    return () => cancelAnimationFrame(raf);
  };

  /* ---------- 夾娃娃 ---------- */
  G.claw = (g, body, api) => {
    const names = (g.prizes && g.prizes.length ? g.prizes : ['小熊', '兔兔', '星星']).slice(0, 6), tries = clamp(g.tries || 3, 2, 4);
    const prizes = names.map((n, i) => ({ n, x: 24 + i * (252 / names.length) + Math.random() * 14, w: 26, c: PADC[i % 4], got: false }));
    body.innerHTML = `<canvas class="nm-cv" width="300" height="240"></canvas><div class="nm-row"><button class="btn nm-l" aria-label="往左">◀</button><button class="btn primary nm-drop">放下爪子</button><button class="btn nm-r" aria-label="往右">▶</button></div>`;
    const cv = body.querySelector('canvas'), x = cv.getContext('2d'); let cx = 150, cy = 20, mode = 'move', left = tries, got = [], hold = null, raf = 0, mv = 0, best = 0;
    const press = (el, d) => { el.addEventListener('pointerdown', e => { e.preventDefault(); mv = d; }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(t => el.addEventListener(t, () => { mv = 0; })); };
    press(body.querySelector('.nm-l'), -1); press(body.querySelector('.nm-r'), 1);
    const drop = () => { if (mode === 'move' && left > 0) { mode = 'down'; tone(330, 0.1); } };
    body.querySelector('.nm-drop').addEventListener('click', drop);
    api.peek = () => ({ cx, mode, left, got: got.length, prizes: prizes.filter(q => !q.got).map(q => q.x + 13) });
    api.key = (k, up) => { if (k === 'arrowleft') mv = up ? 0 : -1; else if (k === 'arrowright') mv = up ? 0 : 1; else if (!up && (k === ' ' || k === 'enter')) drop(); };
    function draw() {
      if (mode === 'move') cx = clamp(cx + mv * 2.2, 16, 284);
      else if (mode === 'down') { cy += 3; if (cy >= 176) { mode = 'up'; const p = prizes.filter(p => !p.got).sort((a, b) => Math.abs(a.x + 13 - cx) - Math.abs(b.x + 13 - cx))[0]; const off = p ? Math.abs(p.x + 13 - cx) : 99;
          if (p && off < 13 && Math.random() < 1 - off / 22) { hold = p; p.got = true; best = Math.max(best, 1 - off / 13); } } }
      else if (mode === 'up') { cy -= 3; if (hold && cy < 120 && Math.random() < 0.006) { hold.got = false; hold = null; tone(180, 0.2); } if (cy <= 20) { mode = 'move'; left--; if (hold) { got.push(hold); tone(988, 0.18); hold.out = true; hold = null; }
          api.score(`剩 ${left} 次・夾到 ${got.length}`); if (left <= 0) { setTimeout(() => api.done(got.length ? Math.round(clamp(62 + best * 30 + (got.length - 1) * 8, 0, 100)) : 0, { got: got.map(p => p.n) }), 500); mode = 'end'; } } }
      x.fillStyle = '#2B2050'; x.fillRect(0, 0, 300, 240); x.fillStyle = '#3B2E6A'; for (let i = 0; i < 300; i += 20) x.fillRect(i, 0, 1, 200);
      x.fillStyle = '#5A4A8C'; x.fillRect(0, 200, 300, 40); x.fillStyle = '#241B3A'; x.fillRect(0, 200, 300, 2); x.fillRect(250, 186, 50, 54); x.fillStyle = '#120E26'; x.fillRect(254, 190, 42, 46);
      for (const p of prizes) { if (p.got && !p.out && p !== hold) continue; if (p.out) continue; const py = p === hold ? cy + 18 : 178; x.fillStyle = '#241B3A'; x.fillRect(p.x, py, 26, 22); x.fillStyle = p.c; x.fillRect(p.x + 1, py + 1, 24, 20); x.fillRect(p.x + 3, py - 4, 6, 6); x.fillRect(p.x + 17, py - 4, 6, 6);
        x.fillStyle = '#241B3A'; x.fillRect(p.x + 7, py + 7, 2, 2); x.fillRect(p.x + 17, py + 7, 2, 2); x.fillRect(p.x + 11, py + 12, 4, 1); }
      x.fillStyle = '#C9CEDC'; x.fillRect(cx - 1, 0, 2, cy); x.fillRect(cx - 12, cy, 24, 4); const op = mode === 'down' ? 4 : 0; x.fillRect(cx - 12 - op, cy + 4, 3, 12); x.fillRect(cx + 9 + op, cy + 4, 3, 12); x.fillStyle = '#FF6FA8'; x.fillRect(cx - 5, cy - 6, 10, 6);
      x.fillStyle = 'rgba(255,255,255,.12)'; x.fillRect(6, 6, 3, 188);
      raf = requestAnimationFrame(draw);
    }
    api.hint('按住 ◀ ▶ 移動爪子，對準正上方再放下（爪子有時會鬆手）'); api.score(`剩 ${left} 次`); draw();
    return () => cancelAnimationFrame(raf);
  };

  /* ---------- 收銀 ---------- */
  G.cashier = (g, body, api) => {
    const goods = (g.goods || [['飯糰', 35], ['茶', 25], ['麵包', 40], ['布丁', 30]]).slice(0, 8), n = clamp(g.customers || 3, 2, 4);
    let i = 0, ok = 0, sum = 0, typed = '', order = [], t0 = performance.now(), slow = 0;
    body.innerHTML = `<div class="nm-cash"><div class="nm-rcpt"></div><div class="nm-disp">N¥ <b>0</b></div><div class="nm-keys">${[7, 8, 9, 4, 5, 6, 1, 2, 3, 'C', 0, '結帳'].map(k => `<button class="btn${k === '結帳' ? ' primary' : ''}" data-k="${k}">${k}</button>`).join('')}</div></div>`;
    const rc = body.querySelector('.nm-rcpt'), disp = body.querySelector('.nm-disp b');
    function next() { const k = 2 + ((Math.random() * 3) | 0); order = shuffle(goods).slice(0, k).map(gd => [gd[0], gd[1], 1 + (Math.random() < 0.3 ? 1 : 0)]); sum = order.reduce((a, o) => a + o[1] * o[2], 0); typed = ''; disp.textContent = '0'; t0 = performance.now();
      rc.innerHTML = `<div class="nm-lbl">第 ${i + 1} / ${n} 位客人</div>` + order.map(o => `<div class="ln"><span>${esc(o[0])}${o[2] > 1 ? ' ×' + o[2] : ''}</span><span>${o[1] * o[2]}</span></div>`).join('') + '<div class="ln tot"><span>合計</span><span>？</span></div>'; }
    function key(k) { if (k === 'C') typed = ''; else if (k === '結帳') { const right = +typed === sum; if (right) ok++; if ((performance.now() - t0) > 15000) slow++; tone(right ? 988 : 196, 0.15); rc.querySelector('.tot span:last-child').textContent = sum; rc.dataset.k = right ? 'ok' : 'no';
        api.score(`${ok}/${i + 1} 正確`); i++; setTimeout(() => { rc.dataset.k = ''; if (i >= n) api.done(Math.round(clamp(ok / n * 100 - slow * 6, 0, 100))); else next(); }, 700); return; }
      else if (typed.length < 6) typed = (typed + k).replace(/^0+(?=\d)/, ''); disp.textContent = typed || '0'; tone(660, 0.04); }
    body.querySelectorAll('.nm-keys button').forEach(b => b.addEventListener('click', () => key(b.dataset.k)));
    api.key = k => { if (/^[0-9]$/.test(k)) key(k); else if (k === 'enter') key('結帳'); else if (k === 'backspace' || k === 'c') key('C'); };
    api.hint('把客人的商品加總，輸入金額再按「結帳」'); next();
  };

  /* ---------- 問答 ---------- */
  G.quiz = (g, body, api) => {
    const qs = shuffle(g.qs || []).slice(0, clamp(g.pick || 3, 3, 5)); let i = 0, ok = 0;
    if (!qs.length) return api.done(0);
    function show() { const q = qs[i]; const opts = q[1].map((o, k) => [o, k]); body.innerHTML = `<div class="nm-quiz"><div class="nm-lbl">第 ${i + 1} / ${qs.length} 題</div><p class="nm-q">${esc(q[0])}</p><div class="nm-opts">${opts.map(([o, k]) => `<button class="btn" data-k="${k}">${esc(o)}</button>`).join('')}</div></div>`;
      body.querySelectorAll('.nm-opts button').forEach(b => b.addEventListener('click', () => { if (body.dataset.lock) return; body.dataset.lock = 1; const right = +b.dataset.k === q[2]; if (right) ok++; b.dataset.k2 = right ? 'ok' : 'no'; body.querySelector(`[data-k="${q[2]}"]`).dataset.k2 = 'ok'; tone(right ? 988 : 196, 0.15); api.score(`${ok}/${i + 1}`);
        setTimeout(() => { delete body.dataset.lock; i++; if (i >= qs.length) api.done(Math.round(ok / qs.length * 100)); else show(); }, 800); })); }
    api.key = k => { const b = body.querySelectorAll('.nm-opts button')[+k - 1]; if (b) b.click(); };
    api.hint('選一個答案'); show();
  };

  /* ---------- 記憶順序 ---------- */
  G.simon = (g, body, api) => {
    const pads = (g.pads && g.pads.length === 4 ? g.pads : ['紅', '黃', '綠', '藍']), rounds = clamp(g.rounds || 5, 3, 7); let seq = [], inp = 0, lock = true, cleared = 0, tm = [];
    body.innerHTML = `<div class="nm-simon"><div class="nm-lbl">第 <b class="r">1</b> / ${rounds} 回</div><div class="nm-sp">${pads.map((p, i) => `<button class="nm-spad" data-i="${i}" style="--pc:${PADC[i]}">${esc(p)}</button>`).join('')}</div><div class="nm-res"></div></div>`;
    const bs = [...body.querySelectorAll('.nm-spad')], res = body.querySelector('.nm-res'), rb = body.querySelector('.r');
    const lit = (i, ms) => { bs[i].classList.add('on'); tone(PADF[i], ms / 1000 * 0.9, 'triangle', 0.06); tm.push(setTimeout(() => bs[i].classList.remove('on'), ms)); };
    function play() { lock = true; inp = 0; res.textContent = '看清楚順序…'; seq.push((Math.random() * 4) | 0); rb.textContent = seq.length; const gap = Math.max(320, 620 - seq.length * 40);
      seq.forEach((s, k) => tm.push(setTimeout(() => lit(s, gap * 0.7), 500 + k * gap))); tm.push(setTimeout(() => { lock = false; res.textContent = '換你'; }, 500 + seq.length * gap)); }
    function tap(i) { if (lock) return; lit(i, 180); if (i !== seq[inp]) { lock = true; res.textContent = '順序錯了'; return tm.push(setTimeout(() => api.done(Math.round(cleared / rounds * 100)), 700)); }
      inp++; if (inp >= seq.length) { cleared++; api.score(`${cleared}/${rounds}`); lock = true; res.textContent = '正確！'; if (cleared >= rounds) return tm.push(setTimeout(() => api.done(100), 600)); tm.push(setTimeout(play, 700)); } }
    bs.forEach((b, i) => b.addEventListener('pointerdown', e => { e.preventDefault(); tap(i); }));
    api.key = k => { const i = '1234'.indexOf(k); if (i >= 0) tap(i); };
    api.peek = () => ({ seq: seq.slice(), inp, lock, cleared });
    api.hint('看按鈕亮起的順序，再照同樣順序按'); api.start('開始', play);
    return () => tm.forEach(clearTimeout);
  };

  /* ---------- 翻牌配對 ---------- */
  const GLYPH = ['★', '♥', '♪', '☂', '✿', '☾', '◆', '☀'];
  G.memory = (g, body, api) => {
    const pairs = clamp(g.pairs || 6, 4, 8), deck = shuffle([...Array(pairs).keys(), ...Array(pairs).keys()]); let open = [], done = 0, miss = 0, lock = false;
    const cols = pairs <= 4 ? 4 : pairs <= 6 ? 4 : 4;
    body.innerHTML = `<div class="nm-mem" style="grid-template-columns:repeat(${cols},1fr)">${deck.map((v, i) => `<button class="nm-mc" data-i="${i}" aria-label="翻牌"><span style="color:${PADC[v % 4]}">${GLYPH[v]}</span></button>`).join('')}</div>`;
    const cs = [...body.querySelectorAll('.nm-mc')];
    cs.forEach((c, i) => c.addEventListener('click', () => { if (lock || c.classList.contains('up')) return; c.classList.add('up'); tone(523, 0.05); open.push(i);
      if (open.length === 2) { const [a, b] = open; open = []; if (deck[a] === deck[b]) { done++; cs[a].classList.add('ok'); cs[b].classList.add('ok'); tone(988, 0.12); api.score(`${done}/${pairs} 對・失誤 ${miss}`); if (done === pairs) setTimeout(() => api.done(Math.round(clamp(100 - Math.max(0, miss - pairs * 0.5) * 7, 20, 100))), 500); }
        else { miss++; lock = true; api.score(`${done}/${pairs} 對・失誤 ${miss}`); setTimeout(() => { cs[a].classList.remove('up'); cs[b].classList.remove('up'); lock = false; }, 650); } } }));
    api.hint('翻開兩張一樣的就配對成功，失誤越少分數越高'); api.score(`0/${pairs} 對`);
  };

  /* ---------- 分類 ---------- */
  G.sort = (g, body, api) => {
    const bins = (g.bins || ['甲', '乙']).slice(0, 4), items = shuffle(g.items || []).slice(0, clamp(g.n || 8, 6, 12)); let i = 0, ok = 0;
    if (!items.length) return api.done(0);
    body.innerHTML = `<div class="nm-sort"><div class="nm-lbl">第 <b class="r">1</b> / ${items.length} 件</div><div class="nm-item px"></div><div class="nm-bins" style="grid-template-columns:repeat(${Math.min(bins.length, 2)},1fr)">${bins.map((b, k) => `<button class="btn" data-k="${k}">${esc(b)}</button>`).join('')}</div><div class="nm-res"></div></div>`;
    const it = body.querySelector('.nm-item'), rb = body.querySelector('.r'), res = body.querySelector('.nm-res');
    const show = () => { it.textContent = items[i][0]; rb.textContent = i + 1; it.classList.remove('fly'); };
    const pick = k => { if (body.dataset.lock) return; body.dataset.lock = 1; const right = k === items[i][1]; if (right) ok++; res.textContent = right ? '對了' : '應該放「' + bins[items[i][1]] + '」'; res.dataset.k = right ? 'ok' : 'no'; tone(right ? 880 : 196, 0.1); it.classList.add('fly'); api.score(`${ok}/${i + 1}`);
      setTimeout(() => { delete body.dataset.lock; res.textContent = ''; i++; if (i >= items.length) api.done(Math.round(ok / items.length * 100)); else show(); }, right ? 380 : 900); };
    body.querySelectorAll('.nm-bins button').forEach(b => b.addEventListener('click', () => pick(+b.dataset.k)));
    api.key = k => { const n = +k - 1; if (n >= 0 && n < bins.length) pick(n); };
    api.hint('把每一件放進對的分類'); show();
  };

  /* ---------- 照單製作 ---------- */
  G.craft = (g, body, api) => {
    const steps = (g.steps || []).slice(0, 5); const orders = clamp(g.orders || 2, 1, 3); let o = 0, total = 0, want = [], s = 0, got = [];
    if (!steps.length) return api.done(0);
    function newOrder() { want = steps.map(st => (Math.random() * st[1].length) | 0); s = 0; got = []; render(); }
    function render() { body.innerHTML = `<div class="nm-craft"><div class="nm-ticket px"><div class="nm-lbl">${esc(g.name || '訂單')}・第 ${o + 1} / ${orders} 張單</div>${steps.map((st, k) => `<div class="ln${k < s ? (got[k] === want[k] ? ' ok' : ' no') : k === s ? ' now' : ''}"><span>${esc(st[0])}</span><span>${esc(st[1][want[k]])}</span></div>`).join('')}</div>
      ${s < steps.length ? `<div class="nm-lbl">選擇${esc(steps[s][0])}</div><div class="nm-opts">${steps[s][1].map((op, k) => `<button class="btn" data-k="${k}">${esc(op)}</button>`).join('')}</div>` : ''}</div>`;
      body.querySelectorAll('.nm-opts button').forEach(b => b.addEventListener('click', () => pick(+b.dataset.k))); }
    function pick(k) { got[s] = k; tone(k === want[s] ? 784 : 262, 0.08); s++; render(); if (s >= steps.length) { const r = got.filter((v, i) => v === want[i]).length / steps.length; total += r; o++; api.score(`${Math.round(total / o * 100)} 分`);
        setTimeout(() => { if (o >= orders) api.done(Math.round(total / orders * 100)); else newOrder(); }, 800); } }
    api.key = k => { const n = +k - 1; if (s < steps.length && n >= 0 && n < steps[s][1].length) pick(n); };
    api.hint('照單子上寫的一步步做，每一步選對才算'); newOrder();
  };

  /* ---------- 拼圖 ---------- */
  G.puzzle = (g, body, api) => {
    let b = [0, 1, 2, 3, 4, 5, 6, 7, 8]; const nb = i => [i - 3, i + 3, i % 3 ? i - 1 : -1, i % 3 < 2 ? i + 1 : -1].filter(j => j >= 0 && j < 9);
    for (let k = 0, e = 8; k < 60; k++) { const n = nb(e), j = n[(Math.random() * n.length) | 0];[b[e], b[j]] = [b[j], b[e]]; e = j; }
    if (b.every((v, i) => v === i)) [b[7], b[8], b[5]] = [b[8], b[5], b[7]];
    let moves = 0; const t0 = performance.now();
    const hue = ['#FF6FA8', '#FF8C6B', '#FFC46B', '#C792FF', '#F4F1F8', '#9CE06B', '#7FA8FF', '#6FE3C9', ''];
    function render() { body.innerHTML = `<div class="nm-lbl">${esc(g.title || '拼回原本的圖')}・步數 ${moves}</div><div class="nm-pz">${b.map((v, i) => v === 8 ? '<i class="e"></i>' : `<button data-i="${i}" style="--pc:${hue[v]}"><span>${v + 1}</span></button>`).join('')}</div>`;
      body.querySelectorAll('.nm-pz button').forEach(el => el.addEventListener('click', () => { const i = +el.dataset.i, e = b.indexOf(8); if (!nb(i).includes(e)) return tone(160, 0.05);[b[i], b[e]] = [b[e], b[i]]; moves++; tone(600, 0.04); render();
        if (b.every((v, k) => v === k)) { const sec = (performance.now() - t0) / 1000; setTimeout(() => api.done(Math.round(clamp(100 - Math.max(0, moves - 20) * 1.2 - Math.max(0, sec - 60) * 0.3, 40, 100))), 400); } })); }
    api.hint('點空格旁邊的方塊滑過去，排成 1～8'); render();
  };

  let CUR = null;                                      // 目前這一局（給自動測試看內部狀態用）
  function play(game, o) {
    o = o || {};
    return new Promise(resolve => {
      const f = G[game && game.id]; if (!f) return resolve(null);
      const el = shell(o, game), body = el.querySelector('.nm-body'), hint = el.querySelector('.nm-hint'), sc = el.querySelector('.nm-score');
      let cleanup = null, finished = false; CUR = null;
      const keyH = e => { if (e.key === 'Escape') return quit(); if (api.key) { const k = e.key.toLowerCase(); if (['arrowleft', 'arrowright', ' ', 'enter'].includes(k)) e.preventDefault(); api.key(k, false); } };
      const keyU = e => { if (api.key) api.key(e.key.toLowerCase(), true); };
      function close() { document.removeEventListener('keydown', keyH); document.removeEventListener('keyup', keyU); if (cleanup) try { cleanup(); } catch (e) { } el.remove(); }
      function quit() { if (finished) return; finished = true; close(); resolve(null); }
      const api = {
        key: null, hint: t => { hint.textContent = t; }, score: t => { sc.textContent = t; },
        start(label, fn) { const ov = document.createElement('div'); ov.className = 'nm-start'; ov.innerHTML = `<button class="btn primary">${esc(label)}</button>`; body.appendChild(ov); ov.querySelector('button').addEventListener('click', () => { ov.remove(); fn(); }, { once: true }); setTimeout(() => { const b = ov.querySelector('button'); if (b) b.focus(); }, 50); },
        done(score, extra) { if (finished) return; finished = true; score = clamp(Math.round(score || 0), 0, 100);
          const pass = game.pass || 60, card = el.querySelector('.nm-card');
          const r = document.createElement('div'); r.className = 'nm-result'; r.innerHTML = `<div class="nm-tag">RESULT</div><div class="nm-big-s" data-k="${score >= pass ? 'ok' : 'no'}">${score}</div><div class="nm-lbl">${score >= 90 ? '漂亮！' : score >= pass ? '過關' : '再練練就好'}</div><button class="btn primary">確定</button>`;
          card.appendChild(r); tone(score >= pass ? 1175 : 247, 0.25, 'triangle', 0.06);
          r.querySelector('button').addEventListener('click', () => { close(); resolve(Object.assign({ score }, extra || {})); }, { once: true }); setTimeout(() => r.querySelector('button').focus(), 60); }
      };
      el.querySelector('.nm-x').addEventListener('click', quit);
      document.addEventListener('keydown', keyH); document.addEventListener('keyup', keyU);
      CUR = api;
      try { cleanup = f(game, body, api) || null; } catch (e) { console.error(e); quit(); }
    });
  }

  window.NEON_MINI = { play, games: Object.keys(G), names: NAMES, _peek: () => (CUR && CUR.peek ? CUR.peek() : null) };
})();

/* STARLIGHT 星途：新霓市的娛樂圈人生模擬（引擎＋介面）
   和新霓市共用：錢包（N¥）、角色外觀（像素立繪）、手機訊息、人生紀錄。存檔：localStorage 'nnc.starlight.v1'。 */
(() => {
  'use strict';
  const KEY = 'nnc.starlight.v1', D0 = window.SL_DATA, N = () => window.NNC;
  const SKN = Object.fromEntries(D0.SK);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rnd = (a, b) => a + Math.random() * (b - a), pick = a => a[(Math.random() * a.length) | 0];
  const fmt = v => Math.round(v).toLocaleString('en-US');
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  function el(tag, attrs, kids) {
    const e = document.createElement(tag);
    if (attrs) for (const k in attrs) { const v = attrs[k]; if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v); else e.setAttribute(k, v === true ? '' : v); }
    if (kids != null) for (const c of [].concat(kids)) if (c != null && c !== false) e.append(c);
    return e;
  }
  const money = () => (N() ? N().life().money : 0);
  const pay = v => { if (!N()) return; const l = N().life(); l.money = Math.max(0, Math.round(l.money + v)); N().save(); N().hud(); };
  const sfx = k => { try { N() && N().sfx(k); } catch (e) { /* 沒有音效也沒關係 */ } };
  const toast = t => { const n = N(); if (n) n.toast(t); };

  /* ---------- 存檔 ---------- */
  const NEW = () => ({ v: 1, started: false, name: '', route: '', dir: '', talent: '', agency: '', diff: 'standard', sens: 'std', off: {}, start: 'trainee',
    sk: { vo: 8, da: 8, ra: 8, ac: 8, va: 8, la: 8, cr: 8, st: 8 }, en: 80, mood: 70, stress: 20, insp: 50, team: 30, trust: 50, priv: 50,
    fans: 0, core: 10, aware: 2, like: 50, pro: 20, global: 0, brand: 5, network: 5, media: 10, privacyRisk: 10, harassRisk: 8,
    protect: { filter: 1, review: 1, private: 1, comments: 1, agency: 1 }, week: 1, phase: 'trainee', debutWeek: 0, evals: [], ch: -1, chAt: {}, flags: {}, pending: [],
    group: null, sched: [], works: 0, albums: [], cb: null, wins: 0, awards: [], letters: [], replied: 0, posted: 0, trend: [], diffs: [], evq: [], cool: {}, sec: [], seen: [], ends: [],
    ppl: { manager: { fam: 30, trust: 40, mem: 0 }, friend: { fam: 60, trust: 60, mem: 10 }, ritsu: { fam: 5, trust: 20, mem: 0 }, chika: { fam: 15, trust: 25, mem: 0 } }, free: 0, theme: 'strawberry', typing: true, mon: 0 });
  let S = null;
  function load() { try { S = Object.assign(NEW(), JSON.parse(localStorage.getItem(KEY) || 'null') || {}); } catch (e) { S = NEW(); } }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S, (k, v) => (k === '_c' ? undefined : v))); } catch (e) { /* 空間不足時略過 */ } }
  const T = id => D0.TALENTS.find(t => t[0] === id), AG = () => D0.AGENCIES.find(a => a[0] === S.agency) || D0.AGENCIES[0];
  const tmul = k => { const t = T(S.talent); return t && t[3][k] ? t[3][k] : 1; };

  /* ---------- 數值變化（每一筆都記下原因，給 DIFF 面板） ---------- */
  let REASONS = [];
  const STAT = { en: '體力', mood: '心情', stress: '工作壓力', team: '團隊默契', trust: '公司信任', priv: '私人生活滿意度', fans: '總粉絲數', core: '核心粉絲', aware: '大眾認知度', like: '路人好感', pro: '專業口碑', global: '國際知名度', brand: '品牌價值', network: '業界人脈', media: '媒體關注度', privacyRisk: '隱私暴露風險', harassRisk: '私生騷擾風險', insp: '創作靈感' };
  function fx(o, why, who) {
    if (!o) return; const out = [];
    for (const [k, v0] of Object.entries(o)) { let v = v0;
      if (SKN[k]) { const g = v > 0 ? v * tmul(k) * (1 - S.sk[k] / 130) : v; const b = S.sk[k]; S.sk[k] = clamp(b + g, 0, 100); out.push([SKN[k], S.sk[k] - b]); continue; }
      if (k === 'pay') { pay(v); out.push(['N¥', v]); continue; }
      if (k === 'works') { S.works += v; out.push(['創作庫', v]); continue; }
      if (k === 'fans') { const g = Math.round(v * 800 * (1 + S.aware / 45) * tmul('fans') * (S.diff === 'dream' ? 1.3 : S.diff === 'hard' ? 0.75 : 1)); S.fans = Math.max(0, S.fans + g); out.push(['總粉絲數', g]); continue; }
      if (k === 'aff') { const m = who != null && S.group ? S.group.members[who] : null; if (m) m.aff = clamp(m.aff + v, 0, 100); else if (S.group) for (const q of S.group.members) q.aff = clamp(q.aff + v / 2, 0, 100); S.ppl.friend.fam = clamp(S.ppl.friend.fam + (who === 'friend' ? v : 0), 0, 100); out.push(['隊友好感', v]); continue; }
      if (k === 'career' || k === 'risk') { S.flags[k] = (S.flags[k] || 0) + v; continue; }
      if (k === 'en' && v < 0) v *= tmul('stamina'); if (k === 'stress' && v > 0) v *= tmul('stress');
      if (STAT[k]) { const b = S[k]; S[k] = k === 'fans' ? Math.max(0, b + v) : clamp(b + v, 0, 100); out.push([STAT[k], S[k] - b]); }
    }
    if (why) REASONS.push([why, out.filter(x => Math.abs(x[1]) >= 0.5)]);
  }

  /* ---------- 團體與成員（成員是新霓市的像素角色，不是火柴人） ---------- */
  function makeGroup(name) {
    const members = D0.MEMBERS.map((m, i) => { const a = N() ? N().randLook() : null; if (a) { a.name = m[0]; a.age = m[3]; } return { n: m[0], pos: m[1], main: m[2], age: m[3], mbti: m[4], desc: m[5], aff: 40 + i * 3, sat: 60, pop: 14 + Math.round(rnd(0, 8)), a }; });
    return { name: name || 'LUCID', fan: 'LUMI', color: '#F2607E', members, lines: null };
  }
  const popShare = () => { const g = S.group; if (!g) return []; const me = 12 + S.sk.st / 6 + S.core / 8; const arr = [['你', me]].concat(g.members.map(m => [m.n, m.pop])); const t = arr.reduce((a, b) => a + b[1], 0); return arr.map(x => [x[0], x[1] / t * 100]).sort((a, b) => b[1] - a[1]); };

  /* ---------- 章節條件 ---------- */
  const actCount = id => S.flags['act_' + id] || 0;
  const CHC = [
    () => true,
    () => S.evals.length >= 1 && S.week >= 5,
    () => S.week >= (S.chAt[1] || 0) + 2,
    () => S.week >= (S.chAt[1] || 0) + 4,
    () => S.phase === 'debut' && S.week >= (S.chAt[3] || 0) + 2 && actCount('show') >= 2,
    () => S.fans >= 30000 || S.wins >= 1,
    () => S.fans >= 60000,
    () => S.week >= (S.chAt[6] || 0) + 3 && (S.albums.length >= 1),
    () => S.week >= (S.chAt[7] || 0) + 3,
    () => S.week >= (S.chAt[8] || 0) + 3,
    () => S.albums.length >= 2,
    () => S.global >= 20 || S.fans >= 150000,
    () => S.week >= 52,
    () => S.week >= (S.chAt[12] || 0) + 4,
    () => S.week >= 90,
    () => S.week >= (S.chAt[14] || 0) + 2
  ];
  function nextChapter() {
    const i = S.ch + 1; if (i >= D0.CH.length || !CHC[i]()) return null;
    if (D0.CH[i].sensitive && S.sens === 'off') { S.ch = i; S.chAt[i] = S.week; S.flags.skip8 = 1; REASONS.push(['第八章依設定略過（危機事件已關閉）', []]); return nextChapter(); }
    return i;
  }

  /* ---------- 每週結算 ---------- */
  const SNAP = ['fans', 'aware', 'brand', 'team', 'stress', 'en', 'mood', 'core', 'global', 'privacyRisk'];
  function snap() { const o = { money: money() }; for (const k of SNAP) o[k] = S[k]; o.sk = Object.assign({}, S.sk); return o; }
  function endWeek() {
    REASONS = []; const before = snap(), wk = S.week, keyEv = [];
    let used = 0; const acts = S.sched.slice(); S.sched = [];
    for (const id of acts) { const A = D0.ACTS.find(a => a[0] === id); if (!A) continue; used += A[2];
      if (A[3] > money()) { REASONS.push(['「' + A[1] + '」錢不夠，取消', []]); continue; }
      if (A[3]) pay(-A[3]);
      const e = Object.assign({}, A[4]); if (S.cb && S.cb.promo > 0 && (id === 'show' || id === 'vari')) { e.fans = (e.fans || 0) + 1; e.aware = (e.aware || 0) + 1; }
      fx(e, A[1]); S.flags['act_' + id] = (S.flags['act_' + id] || 0) + 1; if (id === 'live') S.pending.push({ k: 'live' }); }
    if (used < 5) fx({ en: (5 - used) * 4, stress: -(5 - used) }, '空檔自由時間');
    if (S.phase === 'debut') fx({ stress: 3 }, '通告與曝光的壓力');
    /* 成員自主生活：練習、發文、接通告、休息 */
    if (S.group) for (const m of S.group.members) { const r = Math.random(); if (r < 0.35) m.pop += rnd(0, 1.2); else if (r < 0.55 && S.phase === 'debut') { m.pop += rnd(0.5, 2); keyEv.push(m.n + ' 接了個人通告'); } else if (r < 0.7) m.aff = clamp(m.aff + 1, 0, 100); m.pop = clamp(m.pop, 5, 60); }
    /* 粉絲自然成長與流失 */
    if (S.phase === 'debut') { const g = (S.aware * 0.06 + S.sk.st * 0.03 + S.core * 0.04 + (S.cb && S.cb.promo > 0 ? 1.5 : 0)) * rnd(0.7, 1.2); fx({ fans: g }, '粉絲自然成長'); if (S.stress > 80) fx({ fans: -0.5, like: -2 }, '過度疲勞，表現不穩'); }
    else fx({ fans: 0.08 * (S.sk.st / 20) }, '練習室花絮的少量關注');
    /* 回歸進度 */
    if (S.cb) cbTick(keyEv);
    /* 月末評估（練習生階段，每 4 週） */
    if (S.phase === 'trainee' && wk % 4 === 0) { const sc = Object.values(S.sk).reduce((a, b) => a + b, 0) / 8 + S.team / 5; const g = sc > 42 ? 'A' : sc > 32 ? 'B' : sc > 24 ? 'C' : sc > 18 ? 'D' : 'F'; S.evals.push(g); keyEv.push('月末評估：' + g); fx({ trust: g <= 'B' ? 4 : g === 'C' ? 1 : -3, stress: 3 }, '月末評估（' + g + '）'); }
    /* 狀態自然回復 */
    fx({ en: 3, mood: (60 - S.mood) * 0.15, privacyRisk: (S.fans / 40000) - protectLevel() * 0.8, harassRisk: (S.fans / 60000) - protectLevel() * 0.6, media: (10 - S.media) * 0.1 }, '每週自然變化');
    /* 隨機事件與安全事件 */
    rollEvents(); rollSecurity();
    /* 粉絲來信 */
    if (S.phase === 'debut' && S.letters.filter(x => !x.r).length < 3 && Math.random() < 0.7) S.letters.push(letter());
    S.week++; S.free = 0;
    const ci = nextChapter(); if (ci != null) S.pending.unshift({ k: 'ch', i: ci });
    if (S.ch >= 15 && !S.flags.endShown) S.pending.push({ k: 'end' });
    trends();
    const after = snap(), d = { w: wk, before, after, reasons: REASONS, key: keyEv }; S.diffs.unshift(d); S.diffs = S.diffs.slice(0, 12); save();
    return d;
  }
  const protectLevel = () => D0.PROTECT.filter(p => S.protect[p[0]]).length;

  /* ---------- 回歸（專輯）流程：企劃 → D-21 → D-14 → D-7 → 發行 → 四週打歌 → 結算 ---------- */
  function cbTick(keyEv) {
    const c = S.cb;
    if (c.left > 0) { c.left--; const msg = ['', '預告與 MV 預告公開', '概念照公開、預購開跑', '公布回歸日期與宣傳行程'][c.left] || ''; if (msg) { keyEv.push('回歸 D-' + (c.left * 7) + '：' + msg); fx({ aware: 1, core: 1 }, msg); } if (c.left > 0) return; release(keyEv); return; }
    if (c.promo > 0) { showWeek(keyEv); c.promo--; if (!c.promo) settle(keyEv); }
  }
  function songQuality(c) {
    const g = S.group, lines = c.lines || {}, ks = Object.keys(lines), tot = ks.reduce((a, k) => a + lines[k], 0) || 1;
    let vocal = 0; for (const k of ks) { const sk = k === '你' ? S.sk.vo : (g.members.find(m => m.n === k) || { main: 'va' }).main === 'vo' ? 75 : 50; vocal += sk * lines[k] / tot; }
    const mean = tot / Math.max(1, ks.length), sd = Math.sqrt(ks.reduce((a, k) => a + (lines[k] - mean) ** 2, 0) / Math.max(1, ks.length)), fair = clamp(1 - sd / mean, 0, 1);
    return { q: clamp(vocal * 0.35 + S.sk.cr * 0.25 + S.sk.da * 0.15 + c.budget * 8 + (c.match ? 6 : 0) + rnd(-4, 4), 0, 100), fair };
  }
  function release(keyEv) {
    const c = S.cb, { q, fair } = songQuality(c), fan = S.fans, sales = Math.round(fan * rnd(0.18, 0.3) * (0.6 + q / 100) * (1 + c.budget * 0.15) + 800), rank = clamp(Math.round(101 - q * 0.7 - Math.log10(fan + 10) * 9 + rnd(-6, 6)), 1, 100), views = Math.round((fan * 6 + S.aware * 9000) * (0.5 + q / 100));
    Object.assign(c, { q, fair, sales, rank, views, promo: 4, wins: 0 });
    keyEv.push('《' + c.title + '》發行：NEON MUSIC 100 #' + rank + '、首週銷量 ' + fmt(sales));
    fx({ fans: q / 22 + 2, aware: 4, pro: q / 25 }, '新作品發行');
    if (S.group) for (const m of S.group.members) { const share = (c.lines && c.lines[m.n]) || 30; m.sat = clamp(m.sat + (share >= 26 ? 4 : -6), 0, 100); }
    fx({ team: (fair - 0.75) * 30 }, fair > 0.8 ? '段落分配公平，成員滿意' : '段落分配不均，有人不滿');
    S.trend.unshift([S.group.name + '《' + c.title + '》首日登上 NEON MUSIC 100 #' + rank, 400 + q * 8]);
  }
  function showWeek(keyEv) {
    const c = S.cb, sh = D0.SHOWS[(S.week + S.albums.length) % D0.SHOWS.length], w = sh[2], showN = S.flags['act_show_w' + S.week] || 0;
    const me = [c.q * 0.6 + Math.log10(S.fans + 10) * 9, Math.log10(c.sales + 10) * 18, Math.log10(c.views + 10) * 14, S.sk.st * 0.7 + S.sk.da * 0.3 + (S.sched.length ? 0 : 0) + actCount('show') * 0.4, S.core * 0.9];
    const rv = D0.RIVALS[S.albums.length % D0.RIVALS.length], base = me.reduce((a, b) => a + b, 0) / 5, them = me.map(() => clamp(base * rnd(0.82, 1.18), 5, 100));
    const sc = a => Math.round(a.reduce((s, v, i) => s + v * w[i], 0)), A = sc(me), B = sc(them);
    const win = A > B; c.last = { show: sh[0], me: me.map(Math.round), them: them.map(Math.round), A, B, rival: rv[0] + '《' + rv[1] + '》', win };
    if (win) { c.wins++; S.wins++; keyEv.push(sh[0] + ' 一位！（' + fmt(A) + ' : ' + fmt(B) + '）'); fx({ fans: 3, core: 3, mood: 8, team: 3 }, sh[0] + ' 拿下一位'); S.trend.unshift([S.group.name + ' 拿下 ' + sh[0] + ' 一位', 600]); }
    else { keyEv.push(sh[0] + '：一位候補（' + fmt(A) + ' : ' + fmt(B) + '），一位是 ' + rv[0]); fx({ mood: -2 }, sh[0] + ' 一位候補'); }
    void showN;
  }
  function settle(keyEv) {
    const c = S.cb, rev = Math.round(c.sales * 9 * AG()[5] / 100);
    S.albums.push({ n: c.title, genre: c.genre, week: S.week, sales: c.sales, rank: c.rank, views: c.views, wins: c.wins, q: Math.round(c.q) });
    keyEv.push('回歸結算：' + c.wins + ' 個一位、分潤 N¥ ' + fmt(rev)); pay(rev); REASONS.push(['回歸結算（合約分成 ' + AG()[5] + '%）', [['N¥', rev]]]);
    S.cb = null; S.pending.push({ k: 'report', a: S.albums[S.albums.length - 1] });
  }
  function startDebut() { S.phase = 'debut'; S.debutWeek = S.week; if (!S.group) S.group = makeGroup(); S.cb = { title: S.group.name === 'LUCID' ? 'Crystal Signal' : 'First Light', genre: 'Dream Pop', budget: 1, lines: defLines(), left: 0, match: true }; const ke = []; release(ke); REASONS.push([ke[0] || '出道曲發行', []]); }
  function defLines() { const o = { 你: 34 }; for (const m of S.group.members) o[m.n] = m.main === 'vo' ? 36 : m.main === 'da' ? 26 : 28; return o; }

  /* ---------- 隨機事件 ---------- */
  function rollEvents() {
    const chain = S.evq.shift(); if (chain) { S.pending.push({ k: 'ev', id: chain }); return; }
    const pool = D0.EV.filter(e => e[5] !== 'chain' && (e[5] === 'a' || (e[5] === 'd') === (S.phase === 'debut')) && !(S.cool[e[0]] > S.week));
    const n = Math.random() < 0.55 ? 1 : Math.random() < 0.5 ? 2 : 0;
    for (let i = 0; i < n && pool.length; i++) { const tot = pool.reduce((a, e) => a + e[6], 0); let r = Math.random() * tot, e = pool[0]; for (const q of pool) { r -= q[6]; if (r <= 0) { e = q; break; } }
      pool.splice(pool.indexOf(e), 1); S.cool[e[0]] = S.week + e[7]; S.pending.push({ k: 'ev', id: e[0] }); }
  }
  function rollSecurity() {
    if (S.sens === 'off' || S.phase !== 'debut') return;
    const fame = clamp(Math.log10(S.fans + 10) / 5, 0.2, 1.4), mode = S.sens === 'light' ? 0.5 : 1;
    for (const e of D0.SEC) { if (S.off[e[0]] || (S.sens === 'light' && e[3] >= 3) || S.cool['sec_' + e[0]] > S.week) continue;
      let p = e[4] / 100 * fame * mode * (0.6 + (e[3] >= 3 ? S.privacyRisk : S.harassRisk) / 60);
      if (e[0] === 'call' && S.protect.filter) p *= 0.4; if ((e[0] === 'friendreq' || e[0] === 'fake') && S.protect.review) p *= 0.5; if (e[0] === 'dm' && S.protect.private) p *= 0.5;
      if (e[3] >= 3 && S.protect.schedule) p *= 0.6; if (e[0] === 'home' && S.protect.homecam) p *= 0.5; if (S.protect.agency) p *= 0.85;
      if (Math.random() < p) { S.cool['sec_' + e[0]] = S.week + e[5]; S.pending.push({ k: 'sec', id: e[0] }); return; } }
  }
  function letter() {
    const from = pick(D0.NICKS), t = pick(['今天的直拍我看了二十遍，謝謝你一直這麼努力。', '考試前一晚聽你們的歌，結果考得很好！', '從練習生時期就在看你，終於等到出道了。', '我也在學唱歌，你的高音是我的目標。', '最近工作好累，但看到你們的直播就笑了。', '請一定要好好吃飯、好好睡覺。']);
    return { id: 'L' + Date.now().toString(36) + ((Math.random() * 99) | 0), from, t, r: 0 };
  }
  function trends() {
    const g = S.group ? S.group.name : '新人團體', rv = D0.RIVALS[(S.week >> 2) % D0.RIVALS.length][0], me = S.name || '你';
    const base = D0.TREND.map(t => t.replace('{g}', g).replace('{p}', me).replace('{r}', rv));
    const list = S.trend.slice(0, 4).map(x => [x[0], x[1]]); for (let i = 0; list.length < 10; i++) list.push([base[(i * 5 + S.week) % base.length], 120 + Math.random() * 380]);
    S.trend = S.trend.slice(0, 6).map(x => [x[0], x[1] * 0.6]).filter(x => x[1] > 60);
    S.hot = list.sort((a, b) => b[1] - a[1]).slice(0, 10).map((x, i) => [x[0], Math.round(x[1] * 10 + 300 - i * 20) / 10, i < 2 ? '新' : i < 5 ? '熱' : Math.random() < 0.3 ? '升' : '']);
  }
  window.SL_ENGINE = { get S() { return S; }, load, save, fx, endWeek, startDebut, makeGroup, nextChapter, popShare, songQuality, protectLevel, letter, trends, money, pay, AG, T, el, esc, fmt, clamp, rnd, pick, sfx, toast, NEW, STAT, reasons: () => REASONS, resetReasons: () => { REASONS = []; } };
})();
(() => {
  'use strict';
  const E = window.SL_ENGINE, D0 = window.SL_DATA, { el, fmt, clamp, sfx, toast } = E;
  const N = () => window.NNC, S = () => E.S;
  let root = null, body = null, tab = 'home', page = '', setupStep = 0, setupTmp = {};
  const VIEWS = { bust: { w: 256, h: 384, T: { s: 2, cx: 64, cy: 0, ox: 128, oy: 16 } }, face: { w: 128, h: 128, T: { s: 1.8, cx: 64, cy: 33.5, ox: 64, oy: 66 } }, full: { w: 320, h: 640, T: { s: 2.4, cx: 64, cy: 0, ox: 160, oy: 12 } }, walk: { w: 128, h: 192, T: { s: 0.72, cx: 64, cy: 0, ox: 64, oy: 4 } } };
  const SPK = { 姜書允: 'manager', 林星妍: 'friend', 白川律: 'ritsu', 千夏: 'chika' };
  /* ---------- 像素立繪（同一套捏臉引擎，快取後複製） ---------- */
  const PC = new Map();
  function lookOf(who) {
    const s = S(); if (who === 'me') return N().look();
    if (typeof who === 'number') return s.group && s.group.members[who] ? s.group.members[who].a : null;
    if (who === 'ritsu' || who === 'chika') return N().npcLook ? N().npcLook(who) : null;
    s.looks = s.looks || {}; if (!s.looks[who]) { s.looks[who] = N().randLook(); E.save(); } return s.looks[who];
  }
  function portrait(who, view, expr, cls) {
    const c = el('canvas', { class: 'sl-pix ' + (cls || ''), role: 'img', 'aria-label': '像素立繪' }), V = VIEWS[view]; c.width = V.w; c.height = V.h;
    const a = lookOf(who); if (!a) return c;
    const k = who + '|' + view + '|' + (expr || '') + '|' + (who === 'me' ? JSON.stringify(a).length + (a.hair || '') : '');
    const draw = () => { let src = PC.get(k); if (!src) { src = N().doll(a, V, expr || 'smile'); PC.set(k, src); if (PC.size > 60) PC.delete(PC.keys().next().value); } const g = c.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(src, 0, 0); };
    if (PC.has(k)) draw(); else setTimeout(draw, 0);
    return c;
  }
  window.SL_PORTRAIT = portrait;
  /* ---------- 外框 ---------- */
  function ensure() {
    if (root) return;
    root = el('div', { id: 'sl', class: 'sl', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'STARLIGHT 星途', hidden: true });
    body = el('div', { class: 'sl-body' }); root.append(body); document.body.append(root);
    root.addEventListener('keydown', e => { if (e.key === 'Escape' && !root.querySelector('.sl-modal')) close(); });
  }
  function theme() { const t = D0.THEMES.find(x => x[0] === S().theme) || D0.THEMES[0]; const st = root.style; [['--bg', 2], ['--card', 3], ['--ink', 4], ['--sub', 5], ['--acc', 6], ['--acc2', 7], ['--line', 8]].forEach(([k, i]) => st.setProperty(k, t[i])); st.setProperty('--pat', t[9]); root.dataset.dark = /^#(0|1|2)/.test(t[2]) ? '1' : ''; }
  function open() { if (!N()) return; ensure(); E.load(); theme(); root.hidden = false; document.body.classList.add('sl-on'); render(); sfx('click'); setTimeout(() => { const f = root.querySelector('button'); if (f) f.focus({ preventScroll: true }); }, 30); if (S().started) pump(); }
  function close() { if (!root) return; root.hidden = true; document.body.classList.remove('sl-on'); clearInterval(liveT); setTimeout(() => window.dispatchEvent(new Event('resize')), 0); }
  const head = (title, right) => el('div', { class: 'sl-head' }, [el('div', { class: 'sl-brand' }, [el('b', { text: 'STARLIGHT' }), el('span', { text: title || '星途' })]), right || null, el('button', { class: 'sl-x', 'aria-label': '關閉 STARLIGHT', onclick: close, text: '×' })]);
  const card = (kids, cls) => el('div', { class: 'sl-card ' + (cls || '') }, kids);
  const btn = (t, fn, cls, dis) => el('button', { class: 'sl-btn ' + (cls || ''), text: t, onclick: fn, disabled: dis || null });
  const bar = (n, v, max, c) => el('div', { class: 'sl-bar' }, [el('span', { text: n }), el('i', { style: '--v:' + clamp(v / (max || 100) * 100, 0, 100) + '%;' + (c ? '--c:' + c : '') }), el('b', { text: typeof v === 'number' ? (max && max > 100 ? fmt(v) : String(Math.round(v))) : v })]);
  const chip = (t, on, fn) => el('button', { class: 'sl-chip', 'aria-pressed': String(!!on), text: t, onclick: fn });
  function render() {
    const s = S(); theme(); body.textContent = '';
    if (!s.started) { body.append(setupView()); return; }
    const top = head(page ? PAGES[page][0] : TABS.find(t => t[0] === tab)[1], el('div', { class: 'sl-wk' }, [el('b', { text: 'W' + String(s.week).padStart(3, '0') }), el('span', { text: 'N¥ ' + fmt(E.money()) })]));
    const main = el('div', { class: 'sl-main' }); body.append(top, main);
    if (page) { main.append(btn('‹ 返回', () => { page = ''; render(); }, 'sl-back ghost')); PAGES[page][1](main); }
    else ({ home: homeView, sched: schedView, story: storyView, fans: fansView, more: moreView })[tab](main);
    body.append(el('nav', { class: 'sl-tabs', 'aria-label': 'STARLIGHT 分頁' }, TABS.map(([k, n, ic]) => el('button', { class: 'sl-tab', 'aria-current': !page && tab === k ? 'page' : null, onclick: () => { tab = k; page = ''; render(); } }, [el('i', { text: ic, 'aria-hidden': 'true' }), el('span', { text: n })]))));
    main.scrollTop = 0;
  }
  const TABS = [['home', '首頁', '✦'], ['sched', '行程', '▦'], ['story', '劇情', '❖'], ['fans', '粉絲', '♥'], ['more', '更多', '⋯']];
  const go = p => { page = p; render(); };

  /* ---------- 開局設定 ---------- */
  function setupView() {
    const s = S(), t = setupTmp, w = el('div', { class: 'sl-setup' });
    w.append(head('建立藝人身份'));
    const next = () => { setupStep++; render(); }, back = () => { setupStep = Math.max(0, setupStep - 1); render(); };
    const nav = (ok, label) => el('div', { class: 'sl-row' }, [setupStep ? btn('上一步', back, 'ghost') : null, btn(label || '下一步', ok, 'primary')]);
    const steps = ['起點', '路線', '方向', '屬性', '天賦', '經紀公司', '世界', '藝名'];
    w.append(el('ol', { class: 'sl-steps' }, steps.map((n, i) => el('li', { class: i === setupStep ? 'on' : i < setupStep ? 'done' : '', text: n }))));
    const m = el('div', { class: 'sl-main' }); w.append(m);
    if (setupStep === 0) {
      m.append(card([el('h2', { class: 'sl-logo', text: 'STARLIGHT 星途' }), el('p', { class: 'sl-lead', text: '從無名素人，到站在萬人舞台中央的明星。' }),
        el('p', { class: 'sl-note', text: '在新霓市展開娛樂圈人生：練習生、出道、回歸、打歌、直播、粉絲社群、年度大賞，還有成名之後的隱私與職業安全。錢包、角色外觀和手機訊息都和新霓市共用。' }),
        el('div', { class: 'sl-pv' }, [portrait('me', 'bust', 'smile', 'sl-big')]), nav(next, '開始')]));
    } else if (setupStep === 1) {
      m.append(el('p', { class: 'sl-lead', text: '選擇你的出道路線（沒有絕對優劣，會解鎖不同劇情）' }), el('div', { class: 'sl-grid' }, D0.ROUTES.map(r => el('button', { class: 'sl-opt', 'aria-pressed': String(t.route === r[0]), onclick: () => { t.route = r[0]; render(); } }, [el('b', { text: r[1] }), el('small', { text: r[2] + '・' + r[3] })]))), nav(() => t.route ? next() : toast('先選一條路線')));
    } else if (setupStep === 2) {
      m.append(el('p', { class: 'sl-lead', text: '主要發展方向（只影響成長傾向，之後都能轉型）' }), el('div', { class: 'sl-grid' }, D0.DIRS.map(r => el('button', { class: 'sl-opt', 'aria-pressed': String(t.dir === r[0]), onclick: () => { t.dir = r[0]; render(); } }, [el('b', { text: r[1] }), el('small', { text: r[2] })]))), nav(() => t.dir ? next() : toast('先選一個方向')));
    } else if (setupStep === 3) {
      t.pts = t.pts || { vo: 1, da: 1, ra: 1, ac: 1, va: 1, la: 1, cr: 1, st: 1 }; const used = Object.values(t.pts).reduce((a, b) => a + b, 0) - 8, left = 20 - used;
      m.append(el('p', { class: 'sl-lead', text: '分配屬性點：剩餘 ' + left + ' 點' }), el('div', { class: 'sl-alloc' }, D0.SK.map(([k, n]) => el('div', { class: 'sl-al' }, [el('b', { text: n }), btn('−', () => { if (t.pts[k] > 1) { t.pts[k]--; render(); } }, 'mini ghost'), el('span', { class: 'sl-num', text: String(t.pts[k]) }), btn('＋', () => { if (left > 0 && t.pts[k] < 10) { t.pts[k]++; render(); } }, 'mini')]))),
        el('div', { class: 'sl-row' }, [btn('隨機分配', () => { const ks = Object.keys(t.pts); for (const k of ks) t.pts[k] = 1; for (let i = 0; i < 20; i++) { const k = E.pick(ks); if (t.pts[k] < 10) t.pts[k]++; else i--; } render(); }, 'ghost'), btn('重置', () => { t.pts = null; render(); }, 'ghost')]),
        el('p', { class: 'sl-note', text: '造型系統獨立於技能數值；外貌、體重不是成功的條件。' }), nav(() => left === 0 ? next() : toast('還有 ' + left + ' 點沒分配')));
    } else if (setupStep === 4) {
      if (!t.draw) t.draw = shuffle(D0.TALENTS.slice()).slice(0, 3);
      m.append(el('p', { class: 'sl-lead', text: '抽取初始天賦：選一個' }), el('div', { class: 'sl-grid one' }, t.draw.map(x => el('button', { class: 'sl-opt', 'aria-pressed': String(t.talent === x[0]), onclick: () => { t.talent = x[0]; render(); } }, [el('b', { text: x[1] }), el('small', { text: x[2] })]))),
        el('div', { class: 'sl-row' }, [btn(t.redraw ? '已重抽過' : '重抽一次', () => { if (t.redraw) return; t.redraw = 1; t.draw = shuffle(D0.TALENTS.slice()).slice(0, 3); t.talent = ''; render(); }, 'ghost', !!t.redraw)]), nav(() => t.talent ? next() : toast('先選一個天賦')));
    } else if (setupStep === 5) {
      if (!t.offers) t.offers = shuffle(D0.AGENCIES.slice()).slice(0, 3);
      m.append(el('p', { class: 'sl-lead', text: '試鏡結束，有三間公司提出合約。你可以拒絕不合理的條款。' }), ...t.offers.map(a => card([el('div', { class: 'sl-row sp' }, [el('b', { text: a[1] }), el('small', { text: a[2] })]), el('p', { class: 'sl-note', text: a[3] }),
        el('dl', { class: 'sl-dl' }, [['簽約年限', a[4] + ' 年'], ['收入分成', '藝人 ' + a[5] + '%'], ['培訓費', a[6] ? 'N¥ ' + fmt(a[6]) : '公司負擔'], ['休息保障', a[7]], ['隱私保護', a[8] + '/100'], ['宣傳資源', a[9] + '/100']].flatMap(([k, v]) => [el('dt', { text: k }), el('dd', { text: v })])),
        el('div', { class: 'sl-row' }, [btn(t.agency === a[0] ? '已選擇' : '簽約', () => { t.agency = a[0]; render(); }, t.agency === a[0] ? 'primary' : ''), btn('拒絕', () => { t.offers = t.offers.filter(x => x !== a); if (!t.offers.length) t.offers = [D0.AGENCIES.find(x => x[0] === 'bluehour'), D0.AGENCIES.find(x => x[0] === 'mono')]; if (t.agency === a[0]) t.agency = ''; render(); }, 'ghost')])], t.agency === a[0] ? 'on' : '')), nav(() => t.agency ? next() : toast('先選一間公司')));
    } else if (setupStep === 6) {
      t.diff = t.diff || 'standard'; t.sens = t.sens || 'std'; t.start = t.start || 'trainee';
      const D = [['dream', '夢幻星途', '資源充足、較少危機'], ['standard', '標準人生', '事業、生活與劇情兼顧'], ['real', '寫實韓娛', '資源競爭、合約限制、輿論'], ['hard', '逆風成長', '有限資源，更有挑戰']];
      m.append(el('p', { class: 'sl-lead', text: '選擇你的娛樂圈世界' }), el('div', { class: 'sl-grid' }, D.map(d => el('button', { class: 'sl-opt', 'aria-pressed': String(t.diff === d[0]), onclick: () => { t.diff = d[0]; render(); } }, [el('b', { text: d[1] }), el('small', { text: d[2] })]))),
        el('p', { class: 'sl-lead', text: '危機事件（私生飯、隱私、騷擾）' }), el('div', { class: 'sl-chips' }, [['off', '關閉'], ['light', '輕度（不出現嚴重事件）'], ['std', '標準寫實']].map(([k, n]) => chip(n, t.sens === k, () => { t.sens = k; render(); }))),
        el('p', { class: 'sl-note', text: '嚴重事件預設低頻、有冷卻期；所有事件都能跳過，跳過或求助不會扣人氣或成就。隨時可以在「安全中心」調整。' }),
        el('p', { class: 'sl-lead', text: '從哪裡開始' }), el('div', { class: 'sl-chips' }, [['trainee', '完整練習生人生'], ['predebut', '直接從出道前 30 天開始']].map(([k, n]) => chip(n, t.start === k, () => { t.start = k; render(); }))), nav(next));
    } else {
      const nm = el('input', { class: 'sl-in', maxlength: 10, value: t.name || (N().look().name || ''), placeholder: '藝名', 'aria-label': '藝名' }), gn = el('input', { class: 'sl-in', maxlength: 12, value: t.group || 'LUCID', 'aria-label': '團名' }), fn = el('input', { class: 'sl-in', maxlength: 10, value: t.fan || 'LUMI', 'aria-label': '粉絲名' });
      const cols = ['#F2607E', '#9C84E8', '#3AB8E8', '#FFB03A', '#6FCB8A', '#2A2636'];
      m.append(card([el('div', { class: 'sl-pv' }, [portrait('me', 'bust', 'happy', 'sl-big')]), el('label', { class: 'sl-lab' }, ['藝名', nm]), el('label', { class: 'sl-lab' }, ['團名', gn]), el('label', { class: 'sl-lab' }, ['粉絲名', fn]),
        el('div', { class: 'sl-chips', role: 'group', 'aria-label': '應援色' }, cols.map(c => { const b = chip('', t.color === c, () => { t.color = c; render(); }); b.style.background = c; b.setAttribute('aria-label', '應援色 ' + c); return b; })),
        el('p', { class: 'sl-note', text: '外觀沿用你在新霓市捏的角色；想換造型就回到衣櫃。' }), nav(() => { if (!nm.value.trim()) { toast('取一個藝名'); return; } t.name = nm.value.trim(); t.group = gn.value.trim() || 'LUCID'; t.fan = fn.value.trim() || 'LUMI'; begin(); }, '出發！')]));
    }
    return w;
  }
  const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [a[i], a[j]] = [a[j], a[i]]; } return a; };
  function begin() {
    const t = setupTmp, s = Object.assign(E.NEW(), { started: true, name: t.name, route: t.route, dir: t.dir, talent: t.talent, agency: t.agency, diff: t.diff, sens: t.sens, start: t.start });
    for (const k of Object.keys(s.sk)) s.sk[k] = 6 + t.pts[k] * 3;
    const R = D0.ROUTES.find(r => r[0] === t.route), Dd = D0.DIRS.find(d => d[0] === t.dir); for (const [k, v] of Object.entries(R[4])) s.sk[k] += v * 2; s.sk[Dd[3]] += 4;
    const b = R[5]; if (b.fans) s.fans = b.fans; if (b.aware) s.aware += b.aware; if (b.works) s.works = b.works; if (b.global) s.global = b.global;
    if (b.money && N()) { const l = N().life(); l.money += b.money; N().save(); }
    const A = D0.AGENCIES.find(a => a[0] === t.agency); if (A[6] && N()) { const l = N().life(); l.money = Math.max(0, l.money - A[6]); N().save(); }
    s.group = E.makeGroup(t.group); s.group.fan = t.fan; s.group.color = t.color || '#F2607E';
    if (t.start === 'predebut') { s.week = 5; s.evals = ['B']; s.ch = 0; s.chAt[0] = 1; }
    s.pending = [{ k: 'ch', i: t.start === 'predebut' ? 1 : 0 }];
    localStorage.setItem('nnc.starlight.v1', JSON.stringify(s)); E.load(); setupTmp = {}; setupStep = 0;
    if (N()) N().log('加入 ' + A[1] + '，以「' + t.name + '」展開 STARLIGHT 星途。');
    render(); pump();
  }
  window.SL_UI = { open, close, render, portrait, el: E.el, card, btn, bar, chip, go, S, setTab: k => { tab = k; page = ''; }, get root() { return root; } };
  const PAGES = {};
  window.SL_PAGES = PAGES;
  let liveT = 0;
  window.SL_LIVE_T = v => { if (v != null) liveT = v; return liveT; };
  /* 下面幾個由 sl_3 補上 */
  function homeView(m) { window.SL_VIEWS.home(m); }
  function schedView(m) { window.SL_VIEWS.sched(m); }
  function storyView(m) { window.SL_VIEWS.story(m); }
  function fansView(m) { window.SL_VIEWS.fans(m); }
  function moreView(m) { window.SL_VIEWS.more(m); }
  function pump() { window.SL_VIEWS.pump(); }
  window.STARLIGHT = { open, close };
})();
(() => {
  'use strict';
  const E = window.SL_ENGINE, D0 = window.SL_DATA, U = window.SL_UI, P = window.SL_PAGES, { el, fmt, clamp, sfx, toast, pick } = E;
  const N = () => window.NNC, S = () => E.S, { card, btn, bar, chip, portrait } = U;
  const SPK = { 姜書允: 'manager', 林星妍: 'friend', 白川律: 'ritsu', 千夏: 'chika' };
  const MEM = n => { const g = S().group; return g ? g.members.findIndex(m => m.n === n) : -1; };
  const fxText = o => Object.entries(o || {}).map(([k, v]) => { const n = E.STAT[k] || (D0.SK.find(x => x[0] === k) || [0, k === 'pay' ? 'N¥' : k === 'aff' ? '好感' : k === 'works' ? '創作庫' : ''])[1]; return n ? n + (v > 0 ? ' +' : ' ') + (k === 'pay' ? fmt(v) : v) : ''; }).filter(Boolean).join('、');
  const chName = i => D0.CH[i] ? D0.CH[i].n + '・' + D0.CH[i].t : '';

  /* ---------- 彈窗與待處理佇列 ---------- */
  let busy = false;
  function modal(kids, cls, onClose) {
    const bg = el('div', { class: 'sl-modal ' + (cls || '').split(' ').filter(Boolean).map(c => 'slm-' + c).join(' '), role: 'dialog', 'aria-modal': 'true' }), box = el('div', { class: 'sl-mbox' }, kids); bg.append(box); U.root.append(bg);
    const f = box.querySelector('button'); if (f) setTimeout(() => f.focus({ preventScroll: true }), 30);
    return { bg, box, close: () => { bg.remove(); if (onClose) onClose(); } };
  }
  function pump() {
    const s = S(); if (busy || !s || !s.pending.length || !U.root || U.root.hidden) return; const p = s.pending.shift(); E.save(); busy = true;
    const done = () => { busy = false; U.render(); setTimeout(pump, 120); };
    if (p.k === 'ch') return story(p.i, done);
    if (p.k === 'ev') return eventPop(p.id, done);
    if (p.k === 'sec') return secPop(p.id, done);
    if (p.k === 'live') return liveUI(done);
    if (p.k === 'report') return reportPop(p.a, done);
    if (p.k === 'end') return endingPop(done);
    busy = false;
  }
  /* ---------- DIFF 面板 ---------- */
  function diffPop(d, after) {
    const b = d.before, a = d.after, rows = [['總粉絲數', b.fans, a.fans, 1], ['大眾認知度', b.aware, a.aware], ['品牌價值', b.brand, a.brand], ['團隊默契', b.team, a.team], ['工作壓力', b.stress, a.stress, 0, 1], ['體力', b.en, a.en], ['心情', b.mood, a.mood], ['帳戶餘額', b.money, a.money, 1]];
    const list = el('div', { class: 'sl-diff' }, rows.map(([n, x, y, big, inv]) => { const dv = y - x, good = inv ? dv < 0 : dv > 0; return el('div', { class: 'sl-dr' }, [el('span', { text: n }), el('b', { text: big ? fmt(y) : String(Math.round(y)) }), el('em', { class: Math.abs(dv) < 0.5 ? '' : good ? 'sl-up' : 'sl-down', text: Math.abs(dv) < 0.5 ? '—' : (dv > 0 ? '+' : '−') + (big ? fmt(Math.abs(dv)) : Math.round(Math.abs(dv))) })]); }));
    const why = el('details', { class: 'sl-why' }, [el('summary', { text: '變化原因（' + d.reasons.length + '）' }), ...d.reasons.map(([w, o]) => el('p', { text: w + (o.length ? '：' + o.map(([k, v]) => k + (v > 0 ? ' +' : ' ') + (Math.abs(v) >= 100 ? fmt(v) : Math.round(v * 10) / 10)).join('、') : '') }))]);
    const m = modal([el('p', { class: 'sl-kick', text: 'DAY REPORT' }), el('h3', { text: 'W' + String(d.w).padStart(3, '0') + ' → W' + String(d.w + 1).padStart(3, '0') + '　本週藝人數據報告' }), list,
      el('h4', { text: '本週關鍵事件' }), el('p', { class: 'sl-note', text: d.key.length ? d.key.join('；') : '平穩的一週。' }), why, btn('繼續', () => { m.close(); }, 'primary wide')], 'diff', after);
  }
  /* ---------- 隨機事件 ---------- */
  function eventPop(id, done) {
    const e = D0.EV.find(x => x[0] === id); if (!e) { done(); return; } sfx('ring');
    const m = modal([el('p', { class: 'sl-kick', text: e[1] }), el('h3', { text: e[2] }), el('p', { class: 'sl-lead', text: e[3] }),
      el('div', { class: 'sl-choices' }, e[4].map(c => el('button', { class: 'sl-choice', onclick: () => { E.resetReasons(); E.fx(c[1], e[2], e[0] === 'member_secret' ? MEM('SERA') : e[0] === 'night_practice' ? MEM('MIO') : null); if (c[2]) S().evq.push(c[2]); E.save(); m.box.textContent = ''; m.box.append(el('p', { class: 'sl-kick', text: e[1] }), el('h3', { text: c[0] }), el('p', { class: 'sl-lead', text: c[3] }), el('p', { class: 'sl-fx', text: fxText(c[1]) || '沒有數值變化' }), btn('好', () => m.close(), 'primary wide')); sfx('confirm'); } }, [el('b', { text: c[0] }), el('small', { text: fxText(c[1]) || '保留原本行程' })])))], 'ev', done);
  }
  /* ---------- 安全事件（藝人視角；封鎖、通報、公司支援；可跳過、不扣人氣） ---------- */
  function secPop(id, done) {
    const e = D0.SEC.find(x => x[0] === id); if (!e) { done(); return; } const s = S(), when = 'W' + s.week + (N() ? '・' + N().fmtMin(N().life().min) : '');
    const finish = (c, skipped) => { const rec = { w: s.week, id, n: e[1], c: skipped ? '略過' : c[0], st: '已處理' }; s.sec.unshift(rec); s.sec = s.sec.slice(0, 30);
      if (!skipped) { E.resetReasons(); E.fx(c[1], e[1]); if (c[2] === 'dmfilter') s.protect.private = 1; }
      if (N() && !skipped) N().msg('經紀人・姜書允', e[3] >= 3 ? '「' + e[1] + '」公司已經在處理了：安全團隊會調整接下來的行程。先照顧好自己，有任何不舒服隨時跟我說。' : '收到你的通報，已經處理「' + e[1] + '」。之後有類似狀況直接交給公司。');
      if (e[3] >= 3) { s.follow = (s.follow || []).concat([[s.week + 1, '經紀公司召開安全會議'], [s.week + 1, '官方發布隱私保護公告'], [s.week + 2, '粉絲社群發起「只在公開行程見面」倡議'], [s.week + 3, '安全措施升級完成，評估恢復公開活動']]); }
      E.save(); m.close(); };
    const opts = el('div', { class: 'sl-choices' }, e[7].map(c => el('button', { class: 'sl-choice', onclick: () => { sfx('confirm'); finish(c); } }, [el('b', { text: c[0] }), el('small', { text: fxText(c[1]) })])));
    const skip = btn('略過這個事件（不影響人氣與成就）', () => finish(null, true), 'ghost wide');
    let kids;
    if (e[2] === 'call') kids = [el('div', { class: 'sl-call' }, [el('p', { class: 'sl-kick', text: when }), el('div', { class: 'sl-avatar q', text: '?' }), el('h3', { text: '未知號碼' }), el('p', { class: 'sl-note', text: '來電中……' })]), opts, skip];
    else if (e[2] === 'friend' || e[2] === 'dm' || e[2] === 'mail') kids = [el('p', { class: 'sl-kick', text: (e[2] === 'mail' ? '電子郵件' : e[2] === 'dm' ? '私人訊息' : '新的好友申請') + '・' + when }), el('div', { class: 'sl-req' }, [el('div', { class: 'sl-avatar q', text: '?' }), el('div', {}, [el('b', { text: '未知使用者' }), el('small', { text: '無共同好友・未驗證帳號' })])]), el('p', { class: 'sl-lead', text: e[6] }), opts, skip];
    else kids = [el('p', { class: 'sl-kick ' + (e[3] >= 4 ? 'alert' : ''), text: (e[2] === 'home' ? 'NEON HOME・住宅安全警報' : '藝人安全與公關中心') + '・' + when }), el('h3', { text: e[1] }), el('p', { class: 'sl-lead', text: e[6] }),
      e[2] === 'home' ? el('ol', { class: 'sl-proc' }, ['優先確認藝人及同住成員的安全', '通知住宅管理員、安全團隊與相關單位', '由專業人員處理現場並保存紀錄', '安排臨時住所、休息與後續支援', '評估是否恢復公開活動'].map(t => el('li', { text: t }))) : el('div', { class: 'sl-mgr' }, [portrait('manager', 'face', 'calm', 'sl-av'), el('p', { text: '姜書允：「我們已經注意到了。你有什麼希望公司優先處理的嗎？」' })]), opts, skip];
    sfx(e[2] === 'call' ? 'ring' : 'scan');
    const m = modal(kids, 'sec ' + e[2], done);
  }
  /* ---------- 章節劇情（逐字播放、立繪、選項） ---------- */
  function story(i, done) {
    const c = D0.CH[i], s = S(); let li = 0, typing = 0, full = '';
    const name = el('b', { class: 'sl-spk' }), text = el('p', { class: 'sl-line' }), pv = el('div', { class: 'sl-vn-pv' }), box = el('div', { class: 'sl-vn-box' }, [name, text]), ch = el('div', { class: 'sl-choices' }), hint = el('p', { class: 'sl-tap', text: '點一下繼續' });
    const head = el('div', { class: 'sl-vn-head' }, [el('p', { class: 'sl-kick', text: 'CHAPTER ' + String(i).padStart(2, '0') }), el('h3', { text: c.n + '・' + c.t }), el('small', { text: c.core })]);
    const skipB = btn(c.sensitive ? '跳過這一章（不影響人氣與成就）' : '跳到選項', () => { if (c.sensitive) { finish(null); } else { li = c.lines.length; showChoices(); } }, 'ghost mini');
    const m = modal([head, pv, box, hint, ch, el('div', { class: 'sl-row' }, [skipB])], 'vn', done);
    const show = () => { const q = c.lines[li]; if (!q) { showChoices(); return; } pv.textContent = ''; const who = q[0] === '旁白' ? null : SPK[q[0]] || (MEM(q[0]) >= 0 ? MEM(q[0]) : null);
      if (who != null) pv.append(portrait(who, 'bust', /哭|對不起|好累/.test(q[1]) ? 'sad' : /！/.test(q[1]) ? 'happy' : 'smile', 'sl-vn-img')); else pv.append(el('div', { class: 'sl-vn-scene', text: '♪' }));
      name.textContent = q[0] === '旁白' ? '' : q[0]; full = q[1]; clearInterval(typing);
      if (!s.typing || (N() && N().reduced())) { text.textContent = full; return; } let k = 0; text.textContent = ''; typing = setInterval(() => { k += 2; text.textContent = full.slice(0, k); if (k >= full.length) clearInterval(typing); }, 28); };
    const adv = () => { if (text.textContent.length < full.length) { clearInterval(typing); text.textContent = full; return; } li++; show(); };
    box.addEventListener('click', adv); pv.addEventListener('click', adv); hint.addEventListener('click', adv);
    function showChoices() { clearInterval(typing); hint.hidden = true; ch.textContent = ''; ch.append(...c.ch.map(x => el('button', { class: 'sl-choice', onclick: () => finish(x) }, [el('b', { text: x[0] }), el('small', { text: fxText(x[1]) })]))); }
    function finish(x) {
      E.resetReasons(); if (x) { E.fx(x[1], c.n + '：' + x[0], c.n === '第九章' ? 'friend' : null); s.flags[x[2]] = 1; }
      s.ch = Math.max(s.ch, i); s.chAt[i] = s.week;
      if (i === 1 && !s.group) s.group = E.makeGroup();
      if (i === 3 && s.phase !== 'debut') E.startDebut();
      if (i === 12) awards();
      E.save(); ch.textContent = ''; skipB.hidden = true; pv.textContent = '';
      text.textContent = x ? x[3] : '這一章已略過。之後也可以在「劇情」分頁重看。'; name.textContent = x ? '' : '';
      box.append(el('p', { class: 'sl-fx', text: x ? fxText(x[1]) : '' }), btn(i === 3 ? '出道！' : '繼續', () => m.close(), 'primary wide'));
      if (N()) N().log('STARLIGHT ' + c.n + '「' + c.t + '」' + (x ? '：' + x[0] : '（略過）')); sfx('confirm');
    }
    show();
  }
  function awards() { const s = S(), got = []; const best = s.albums.reduce((a, b) => (b.sales > (a ? a.sales : 0) ? b : a), null);
    if (s.wins >= 3) got.push('年度藝人'); if (best && best.rank <= 10) got.push('年度歌曲'); if (best && best.sales > 50000) got.push('年度專輯'); if (s.debutWeek && s.week - s.debutWeek < 60) got.push('最佳新人'); if (s.sk.st >= 60) got.push('最佳舞台'); if (s.global >= 20) got.push('全球人氣獎');
    s.awards = s.awards.concat(got.map(n => [n, s.week])); s.pending.push({ k: 'report', aw: got }); }
  function reportPop(a, done) {
    const s = S();
    if (a) modal([el('p', { class: 'sl-kick', text: 'COMEBACK REPORT' }), el('h3', { text: '《' + a.n + '》回歸結算' }), el('div', { class: 'sl-kv' }, [['曲風', a.genre], ['首週銷量', fmt(a.sales)], ['NEON MUSIC 100 最高', '#' + a.rank], ['MV 觀看', fmt(a.views)], ['音樂節目一位', a.wins + ' 次'], ['作品評價', a.q + '/100']].flatMap(([k, v]) => [el('span', { text: k }), el('b', { text: String(v) })])), btn('好', function () { this.closest('.sl-modal').remove(); done(); }, 'primary wide')], 'ev');
    else { const aw = s.pending.find(x => x.aw); void aw; const got = s.awards.filter(x => x[1] === s.week || x[1] === s.week - 1).map(x => x[0]); modal([el('p', { class: 'sl-kick', text: 'STAR AWARDS' }), el('h3', { text: '星港年度音樂大賞' }), el('p', { class: 'sl-lead', text: got.length ? '你們拿下了：' + got.join('、') : '這次沒有得獎，但站上紅毯本身就是一年的證明。' }), btn('好', function () { this.closest('.sl-modal').remove(); done(); }, 'primary wide')], 'ev'); }
  }
  function endingOf() { const s = S(), f = s.flags;
    if (f.next_plain) return 'plain'; if (f.take_break && s.stress > 60) return 'rest'; if (f.next_behind) return 'behind'; if (f.leave && E.money() > 100000) return 'label'; if (f.leave) return 'again';
    if (s.global >= 50) return 'tour'; if (s.sk.ac >= 70 && s.dir === 'actor') return 'screen'; if (s.works >= 10 && s.sk.cr >= 65) return 'musician'; if (f.renew) return 'seven'; if (f.move_all) return 'reunion'; if (s.fans >= 250000) return 'spot'; return 'last'; }
  function endingPop(done) { const s = S(), id = endingOf(), e = D0.ENDINGS.find(x => x[0] === id); if (!s.ends.includes(id)) s.ends.push(id); if (s.ends.length >= 5 && !s.ends.includes('legend')) s.ends.push('legend'); s.flags.endShown = 1; E.save();
    modal([el('p', { class: 'sl-kick', text: 'ENDING' }), portrait('me', 'bust', 'happy', 'sl-vn-img'), el('h3', { text: e[1] }), el('p', { class: 'sl-lead', text: e[2] + '。' }), el('p', { class: 'sl-note', text: '人生不會在這裡結束：可以繼續自由生活、發行新作品，或在「結局」頁面看看其他可能。第 ' + s.week + ' 週・粉絲 ' + fmt(s.fans) + '・一位 ' + s.wins + ' 次・作品 ' + s.albums.length + ' 張。' }), btn('繼續星途', function () { this.closest('.sl-modal').remove(); done(); }, 'primary wide')], 'ev'); }

  /* ---------- 首頁 ---------- */
  function home(m) {
    const s = S(), g = s.group, A = E.AG(), c = D0.CH[s.ch + 1], cur = D0.CH[s.ch];
    m.append(card([el('div', { class: 'sl-hero' }, [portrait('me', 'bust', s.stress > 70 ? 'sleepy' : 'smile', 'sl-hero-img'), el('div', {}, [el('p', { class: 'sl-kick', text: A[1] }), el('h2', { text: s.name }), el('p', { class: 'sl-note', text: (g ? g.name + '・' : '') + (s.phase === 'debut' ? '出道第 ' + (s.week - s.debutWeek + 1) + ' 週' : '練習生第 ' + s.week + ' 週') + (N() ? '・新霓市第 ' + N().life().day + ' 天' : '') }),
      el('div', { class: 'sl-mini' }, [['粉絲', fmt(s.fans)], ['一位', s.wins], ['作品', s.albums.length]].map(([k, v]) => el('span', {}, [el('b', { text: String(v) }), k])))])])], 'hero'));
    m.append(card([el('h4', { text: '藝人狀態' }), bar('體力', s.en, 100, '#FFB03A'), bar('心情', s.mood, 100, '#F2607E'), bar('工作壓力', s.stress, 100, '#8A82AA'), bar('團隊默契', s.team, 100, '#6FCB8A'), bar('大眾認知度', s.aware, 100, '#3AB8E8'), bar('品牌價值', s.brand, 100, '#D9B36C')]));
    m.append(card([el('p', { class: 'sl-kick', text: 'STORY' }), el('h4', { text: c ? '下一章：' + c.n + '・' + c.t : '主線完成：自由星途' }), el('p', { class: 'sl-note', text: (cur ? '目前：' + cur.n + '「' + cur.t + '」。' : '') + (c ? '條件：' + (D0.CH[s.ch] ? D0.CH[s.ch].goal : '') : '可以繼續發行作品、巡演、轉型。') })]));
    if (s.cb) m.append(card([el('p', { class: 'sl-kick', text: 'COMEBACK' }), el('h4', { text: '《' + s.cb.title + '》' + (s.cb.left > 0 ? ' D-' + s.cb.left * 7 : s.cb.promo > 0 ? ' 打歌期・剩 ' + s.cb.promo + ' 週' : '') }), s.cb.last ? showBars(s.cb.last) : el('p', { class: 'sl-note', text: '排「音樂節目打歌」「綜藝錄製」可以衝一位。' })]));
    const tr = (s.hot || []).slice(0, 3);
    if (tr.length) m.append(card([el('p', { class: 'sl-kick', text: 'NEON TREND' }), ...tr.map((x, i) => el('div', { class: 'sl-trend' }, [el('b', { text: String(i + 1) }), el('span', { text: x[0] }), el('small', { text: x[1] + '萬' })]))]));
    m.append(el('div', { class: 'sl-row' }, [btn('排本週行程', () => { U.setTab('sched'); U.render(); }, 'primary'), btn('開直播', () => liveUI(() => U.render())), btn('局勢摘要', () => U.go('summary'), 'ghost')]));
  }
  function showBars(r) { const L = ['音源', '專輯', '影音', '舞台', '投票']; return el('div', { class: 'sl-vs' }, [el('p', { class: 'sl-note', text: r.show + '・' + S().group.name + ' vs ' + r.rival }), ...L.map((n, i) => el('div', { class: 'sl-vsr' }, [el('span', { text: n }), el('i', { style: '--a:' + r.me[i] + '%;--b:' + r.them[i] + '%' })])), el('p', { class: 'sl-fx', text: (r.win ? '一位！' : '一位候補') + '　' + fmt(r.A) + ' : ' + fmt(r.B) })]); }
  /* ---------- 行程 ---------- */
  function sched(m) {
    const s = S(), used = s.sched.reduce((a, id) => a + D0.ACTS.find(x => x[0] === id)[2], 0), cost = s.sched.reduce((a, id) => a + D0.ACTS.find(x => x[0] === id)[3], 0);
    const slots = el('div', { class: 'sl-slots' }); let k = 0; for (const id of s.sched) { const A = D0.ACTS.find(x => x[0] === id); for (let j = 0; j < A[2]; j++) { const idx = s.sched.indexOf(id); slots.append(el('button', { class: 'sl-slot on', title: '點一下取消', onclick: () => { s.sched.splice(idx, 1); E.save(); U.render(); } }, [el('small', { text: ['MON', 'TUE', 'WED', 'THU', 'FRI'][k] }), el('b', { text: A[1] })])); k++; } }
    for (; k < 5; k++) slots.append(el('div', { class: 'sl-slot' }, [el('small', { text: ['MON', 'TUE', 'WED', 'THU', 'FRI'][k] }), el('b', { text: '空' })]));
    m.append(card([el('div', { class: 'sl-row sp' }, [el('h4', { text: '第 ' + s.week + ' 週・剩餘檔期 ' + (5 - used) + '/5' }), el('small', { text: '預計支出 N¥ ' + fmt(cost) })]), slots, el('div', { class: 'sl-row' }, [btn('清空', () => { s.sched = []; E.save(); U.render(); }, 'ghost'), btn('結束本週', () => endWeekUI(), 'primary')])]));
    const avail = D0.ACTS.filter(a => a[5] === 'a' || (a[5] === 'd') === (s.phase === 'debut'));
    m.append(el('div', { class: 'sl-acts' }, avail.map(a => el('button', { class: 'sl-act', disabled: used + a[2] > 5 || null, onclick: () => { if (used + a[2] > 5) return; s.sched.push(a[0]); E.save(); sfx('click'); U.render(); } }, [el('b', { text: a[1] }), el('small', { text: a[2] + ' 格・' + (a[3] ? 'N¥ ' + fmt(a[3]) : '免費') + '・' + a[6] }), el('em', { text: fxText(a[4]) })]))));
    m.append(el('p', { class: 'sl-note', text: (s.phase === 'debut' ? '出道後可以排打歌、綜藝、簽售、拍攝、直播等通告；回歸期打歌加成更多。' : '練習生每 4 週一次月末評估，影響出道企劃。') + '心理諮商與休息沒有任何懲罰。' }));
  }
  function endWeekUI() {
    const s = S(); if (!s.sched.length && !confirm('本週沒有排任何行程，直接休息一週？')) return;
    const d = E.endWeek(); const due = (s.follow || []).filter(f => f[0] <= s.week); if (due.length) { d.key = d.key.concat(due.map(f => f[1])); s.follow = s.follow.filter(f => f[0] > s.week); E.save(); }
    sfx('time'); U.render(); busy = true; diffPop(d, () => { busy = false; U.render(); pump(); });
  }
  /* ---------- 劇情 ---------- */
  function storyV(m) {
    const s = S();
    m.append(...D0.CH.map((c, i) => card([el('div', { class: 'sl-row sp' }, [el('div', {}, [el('p', { class: 'sl-kick', text: c.n }), el('b', { text: c.t }), el('small', { class: 'sl-sub', text: '・' + c.core })]), i <= s.ch ? btn('重看', () => { busy = true; story(i, () => { busy = false; U.render(); }); }, 'ghost mini') : el('small', { class: 'sl-sub', text: i === s.ch + 1 ? '下一章' : '未解鎖' })]), i === s.ch + 1 ? el('p', { class: 'sl-note', text: '條件：' + (D0.CH[s.ch] ? D0.CH[s.ch].goal : '完成開局') }) : null], i <= s.ch ? 'done' : '')));
  }
  /* ---------- 粉絲：STAR LETTER＋NEON TREND ---------- */
  function fans(m) {
    const s = S(), share = E.popShare(), mine = (share.find(x => x[0] === '你') || [0, 15])[1];
    const comp = { group: 18 + s.team / 5, solo: mine, music: 8 + s.works * 1.5 + s.sk.cr / 10, stage: 8 + s.sk.st / 5, work: 4 + s.sk.ac / 10, casual: 6 + s.aware / 4, global: 2 + s.global / 2 }, tot = Object.values(comp).reduce((a, b) => a + b, 0);
    m.append(card([el('p', { class: 'sl-kick', text: 'FANDOM ANALYTICS' }), el('h4', { text: '總粉絲 ' + fmt(s.fans) + '・核心粉絲指數 ' + Math.round(s.core) }), ...D0.FANTYPE.map(([k, n, c]) => bar(n, comp[k] / tot * 100, 100, c)), el('p', { class: 'sl-note', text: '私生飯不屬於正常應援活動，由安全中心另外處理，不計入粉絲。' })]));
    const pend = s.letters.filter(x => !x.r);
    m.append(card([el('p', { class: 'sl-kick', text: 'STAR LETTER' }), el('h4', { text: '粉絲來信（已回覆 ' + s.replied + ' 封）' }), ...(pend.length ? pend.map(L => el('div', { class: 'sl-letter' }, [el('b', { text: L.from }), el('p', { text: L.t }), el('div', { class: 'sl-row' }, [['溫暖回覆', { core: 2, mood: 3 }], ['分享近況', { core: 1, fans: 0.5 }], ['簡短感謝', { core: 1 }]].map(([t, o]) => btn(t, () => { L.r = 1; s.replied++; E.resetReasons(); E.fx(o, '回覆粉絲來信'); E.save(); toast('已回覆 ' + L.from); U.render(); }, 'mini')))])) : [el('p', { class: 'sl-note', text: s.phase === 'debut' ? '目前沒有新的來信。' : '出道後會開始收到粉絲來信。' })]),
      el('div', { class: 'sl-row' }, [btn(s.posted === s.week ? '本週已發過動態' : '發一篇動態', () => { if (s.posted === s.week) return; s.posted = s.week; E.resetReasons(); E.fx({ core: 1, fans: s.phase === 'debut' ? 0.6 : 0.1 }, '發動態'); E.save(); toast('動態發出去了：' + pick(['練習室自拍', '便當照', '工作花絮', '給粉絲的晚安'])); U.render(); }, 'ghost', s.posted === s.week)])]));
    m.append(card([el('p', { class: 'sl-kick', text: 'NEON TREND・即時熱搜' }), ...(s.hot || []).map((x, i) => el('div', { class: 'sl-trend' }, [el('b', { text: String(i + 1) }), el('span', { text: x[0] }), el('small', { text: x[1] + '萬' + (x[2] ? '・' + x[2] : '') })])), el('p', { class: 'sl-note', text: '虛構娛樂圈即時資訊；熱搜由舞台、發文、作品與事件觸發。' })]));
  }
  /* ---------- 更多 ---------- */
  function more(m) {
    const items = [['live', '直播', '即時觀眾、彈幕與話題'], ['comeback', '回歸企劃', '專輯、段落分配、打歌'], ['group', '團體', '成員、定位、關係'], ['private', '私人生活', '自由時間與重要的人'], ['brands', '品牌合作', '代言與時尚影響力'], ['security', '安全中心', '隱私、防護與危機設定'],
      ['summary', '局勢摘要', '本週機遇與風險'], ['diffs', 'DIFF 紀錄', '每週數據變化'], ['agency', '經紀公司', '合約與公司信任'], ['endings', '結局', '多分支職業結局'], ['sprites', '像素立繪', '320×640 等規格輸出'], ['themes', '手機主題', '12 種韓系主題'], ['settings', '設定', '劇情播放、重來']];
    m.append(el('div', { class: 'sl-menu' }, items.map(([k, n, d]) => el('button', { class: 'sl-mi', onclick: () => (k === 'live' ? liveUI(() => U.render()) : U.go(k)) }, [el('b', { text: n }), el('small', { text: d })]))));
  }
  /* ---------- 直播模擬器 ---------- */
  function liveUI(done) {
    const s = S(); if (s.phase !== 'debut') { toast('出道後才能開官方直播'); done && done(); return; } if (s.en < 12) { toast('體力不足，先休息再直播'); done && done(); return; }
    let topic = 'chat', t = 0, viewers = Math.round(80 + s.fans * 0.04), peak = viewers, hearts = 0, hidden = 0, ended = false; const list = el('div', { class: 'sl-chat', 'aria-live': 'polite' });
    const vw = el('b', { text: fmt(viewers) }), tm = el('span', { text: '00:00' });
    const add = (txt, troll) => { const row = el('div', { class: 'sl-cl' + (troll ? ' troll' : '') }, [el('b', { text: pick(D0.NICKS) + '：' }), el('span', { text: txt })]); if (troll) row.append(btn('隱藏', () => { row.remove(); hidden++; }, 'mini ghost')); list.append(row); while (list.children.length > 9) list.firstChild.remove(); };
    const tick = () => { if (ended) return; t += 1; tm.textContent = '00:' + String(t).padStart(2, '0'); viewers = Math.round(viewers * (1 + (topic === 'sing' ? 0.04 : 0.02) * Math.random()) + Math.random() * 12); peak = Math.max(peak, viewers); vw.textContent = fmt(viewers);
      const pool = D0.LIVE[topic] || D0.LIVE.chat; add(pick(pool)); if (Math.random() < 0.35) add(pick(D0.LIVE.chat)); if (Math.random() < (s.protect.comments ? 0.04 : 0.12)) add(pick(D0.LIVE.troll), true); if (Math.random() < 0.3) hearts += Math.round(viewers / 50);
      if (t >= 40) end(); };
    const end = () => { if (ended) return; ended = true; clearInterval(iv); const gain = peak / 12000; E.resetReasons(); E.fx({ fans: gain + 0.3, core: 2 + (topic === 'sing' ? 1 : 0), mood: 4, en: -8, stress: hidden ? -1 : 1, pay: Math.round(hearts * 2) }, '直播（' + ({ chat: '聊天', sing: '唱歌', game: '遊戲', cook: '料理' })[topic] + '）');
      S().trend.unshift([(s.name || '你') + ' 直播' + ({ chat: '聊天', sing: '清唱', game: '打遊戲', cook: '做料理' })[topic] + '名場面', 200 + peak / 50]); E.save();
      lv.box.textContent = ''; lv.box.append(el('p', { class: 'sl-kick', text: 'LIVE REPORT' }), el('h3', { text: '直播結束' }), el('div', { class: 'sl-kv' }, [['最高同時觀看', fmt(peak)], ['虛擬愛心（遊戲貨幣）', fmt(hearts)], ['折合 N¥', fmt(hearts * 2)], ['隱藏的不友善留言', hidden]].flatMap(([k, v]) => [el('span', { text: k }), el('b', { text: String(v) })])), el('p', { class: 'sl-note', text: '直播收入與禮物都是虛構遊戲貨幣，不涉及現實付費。' }), btn('好', () => lv.close(), 'primary wide')); sfx('confirm'); };
    const lv = modal([el('div', { class: 'sl-live-top' }, [el('span', { class: 'sl-live', text: 'LIVE' }), tm, el('span', {}, ['👁 ', vw])]), el('div', { class: 'sl-live-pv' }, [portrait('me', 'bust', 'smile', 'sl-live-img'), el('p', { class: 'sl-live-cap', text: '今天來聊聊天！' })]), list,
      el('div', { class: 'sl-row' }, [['chat', '聊天'], ['sing', '唱歌'], ['game', '遊戲'], ['cook', '料理']].map(([k, n]) => chip(n, topic === k, e => { topic = k; for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); lv.box.querySelector('.sl-live-cap').textContent = { chat: '今天來聊聊天！', sing: '唱一小段新歌給大家聽', game: '挑戰 NEON BEAT 最難的那首', cook: '直播做蛋包飯' }[k]; }))), btn('結束直播', end, 'primary wide')], 'live', done);
    const iv = setInterval(tick, 750); window.SL_LIVE_T(iv); add('直播開始了！'); sfx('whoosh');
  }
  /* ---------- 回歸企劃 ---------- */
  P.comeback = ['回歸企劃', m => {
    const s = S();
    if (s.phase !== 'debut') { m.append(card([el('p', { class: 'sl-note', text: '出道後才能企劃回歸。' })])); return; }
    if (s.cb) { m.append(card([el('h4', { text: '《' + s.cb.title + '》・' + s.cb.genre }), el('p', { class: 'sl-note', text: s.cb.left > 0 ? '距離發行 D-' + s.cb.left * 7 + '：每週會公開概念照、預購、MV 預告。' : '打歌期：還有 ' + s.cb.promo + ' 週。排「音樂節目打歌」累積舞台評價。' }), s.cb.last ? showBars(s.cb.last) : null])); return; }
    const g = s.group, c = { title: '', genre: '', budget: 1, lines: Object.assign({}, g.lines || (() => { const o = { 你: 34 }; for (const q of g.members) o[q.n] = q.main === 'vo' ? 36 : 28; return o; })()), mv: '' };
    const ti = el('input', { class: 'sl-in', maxlength: 20, placeholder: '專輯／主打歌名稱', 'aria-label': '專輯名稱' }), tot = el('b'), fair = el('small');
    const upd = () => { const ks = Object.keys(c.lines), t = ks.reduce((a, k) => a + c.lines[k], 0), mean = t / ks.length, sd = Math.sqrt(ks.reduce((a, k) => a + (c.lines[k] - mean) ** 2, 0) / ks.length); tot.textContent = '演唱段落總長 ' + t + ' 秒（目標 180）'; fair.textContent = '公平度 ' + Math.round(clamp(1 - sd / mean, 0, 1) * 100) + '%'; };
    const rows = Object.keys(c.lines).map(k => { const v = el('span', { class: 'sl-num', text: c.lines[k] + 's' }), r = el('input', { type: 'range', min: 6, max: 60, value: c.lines[k], 'aria-label': k + ' 段落秒數' }); r.addEventListener('input', () => { c.lines[k] = +r.value; v.textContent = r.value + 's'; upd(); }); return el('div', { class: 'sl-line-r' }, [el('b', { text: k }), r, v]); });
    const MV = [['roof', '新霓市天台一鏡到底'], ['dream', '夢幻舞台'], ['film', '復古膠片'], ['holo', '全息演唱會']];
    m.append(card([el('h4', { text: '回歸企劃（D-60 → D+30）' }), ti, el('p', { class: 'sl-lead', text: '曲風' }), el('div', { class: 'sl-chips' }, D0.GENRES.map(n => chip(n, false, e => { c.genre = n; for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); }))),
      el('p', { class: 'sl-lead', text: '製作預算' }), el('div', { class: 'sl-chips' }, [[0, '低（N¥ 5,000）'], [1, '中（N¥ 15,000）'], [2, '高（N¥ 30,000）']].map(([k, n]) => chip(n, k === 1, e => { c.budget = k; for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); }))),
      el('p', { class: 'sl-lead', text: 'MV 概念' }), el('div', { class: 'sl-chips' }, MV.map(([k, n]) => chip(n, false, e => { c.mv = k; for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); }))),
      el('p', { class: 'sl-lead', text: 'LINE DISTRIBUTION・歌曲段落分配' }), ...rows, el('div', { class: 'sl-row sp' }, [tot, fair]), btn('平均分配', () => { for (const k of Object.keys(c.lines)) c.lines[k] = 30; U.render(); }, 'ghost mini'),
      el('p', { class: 'sl-note', text: '段落分配會影響歌曲品質、成員滿意度與粉絲討論。發行前三週會依序公開概念照、預購、MV 預告；發行後打歌四週。' }),
      btn('確認企劃，開始回歸倒數', () => { c.title = ti.value.trim(); if (!c.title || !c.genre || !c.mv) { toast('名稱、曲風和 MV 概念都要選'); return; } const cost = [5000, 15000, 30000][c.budget]; if (E.money() < cost) { toast('預算不夠'); return; } E.pay(-cost); g.lines = c.lines;
        c.match = (c.mv === 'holo' && /Cyber|Future|Synth|Hyper/.test(c.genre)) || (c.mv === 'film' && /City|Lo-fi|Disco|Funk|Jazz/.test(c.genre)) || (c.mv === 'dream' && /Dream|Fantasy|清純|Orchestral|Ballad/.test(c.genre)) || (c.mv === 'roof' && /Hip|Trap|Girl|Pop Rock|House|Garage/.test(c.genre));
        s.cb = { title: c.title, genre: c.genre, budget: c.budget, lines: c.lines, left: 3, match: c.match }; E.save(); toast('回歸 D-21：' + c.title + (c.match ? '（概念和曲風很搭！）' : '')); U.render(); }, 'primary wide')]));
    upd();
  }];
  /* ---------- 團體 ---------- */
  P.group = ['團體', m => {
    const s = S(), g = s.group; if (!g) { m.append(card([el('p', { class: 'sl-note', text: '出道名單確定後就會組成團體。' })])); return; }
    m.append(card([el('div', { class: 'sl-row sp' }, [el('h4', { text: g.name }), el('small', { text: '粉絲名 ' + g.fan })]), el('div', { class: 'sl-row' }, [el('i', { class: 'sl-dot', style: 'background:' + g.color }), el('small', { text: '應援色・團隊默契 ' + Math.round(s.team) })])]));
    const share = E.popShare(); m.append(card([el('p', { class: 'sl-kick', text: '團內人氣分布（市場觀察，不等於能力與價值）' }), ...share.map(([n, v]) => bar(n, v, 100, n === '你' ? g.color : '#9C84E8'))]));
    g.members.forEach((q, i) => m.append(card([el('div', { class: 'sl-mem' }, [portrait(i, 'face', 'smile', 'sl-av'), el('div', {}, [el('b', { text: q.n }), el('small', { class: 'sl-sub', text: '　' + q.pos + '・' + q.age + ' 歲・' + q.mbti }), el('p', { class: 'sl-note', text: q.desc }), bar('好感', q.aff), bar('滿意度', q.sat)])])])));
  }];
  /* ---------- 私人生活 ---------- */
  P.private = ['私人生活', m => {
    const s = S(), used = s.free === s.week;
    m.append(card([el('p', { class: 'sl-kick', text: 'PRIVATE LIFE' }), el('h4', { text: '今天的自由時間' + (used ? '（本週已安排）' : '') }), el('div', { class: 'sl-grid' }, D0.PLACES.map(p => el('button', { class: 'sl-opt', disabled: used || null, onclick: () => { s.free = s.week; E.resetReasons(); E.fx(p[2], '私人時間：' + p[1]); E.fx({ priv: 6 }, ''); E.save(); toast(p[3]); U.render(); } }, [el('b', { text: p[1] }), el('small', { text: p[3] })])))]));
    m.append(card([el('h4', { text: '重要的人' }), ...D0.PEOPLE.map(([k, n, r, d]) => { const v = s.ppl[k]; return el('div', { class: 'sl-mem' }, [portrait(k, 'face', 'smile', 'sl-av'), el('div', {}, [el('b', { text: n }), el('small', { class: 'sl-sub', text: '　' + r }), el('p', { class: 'sl-note', text: d }), bar('熟悉度', v.fam), bar('信任度', v.trust), bar('共同回憶', v.mem), btn(used ? '本週沒有空檔' : '約見面', () => { if (used) return; s.free = s.week; v.fam = clamp(v.fam + 6, 0, 100); v.trust = clamp(v.trust + 4, 0, 100); v.mem = clamp(v.mem + 8, 0, 100); E.resetReasons(); E.fx({ mood: 6, stress: -6, priv: 8 }, '和' + n + '見面'); E.save(); toast(pick(['聊了很久，回家路上一直在笑。', '一起吃了消夜。', '對方說：「你看起來比上次放鬆。」'])); U.render(); }, 'mini', used)])]); }),
      el('p', { class: 'sl-note', text: '關係包含友情、家人、隊友與業界友誼；好感高不代表自動成為戀人，任何關係都需要雙方同意。' })]));
  }];
  /* ---------- 品牌合作 ---------- */
  P.brands = ['品牌合作', m => {
    const s = S();
    m.append(card([el('p', { class: 'sl-kick', text: 'FASHIONVERSE' }), el('h4', { text: '品牌價值 ' + Math.round(s.brand) + '・媒體關注 ' + Math.round(s.media) })]));
    m.append(...D0.BRANDS.map(([n, cat, need]) => { const cd = s.cool['brand_' + n] > s.week, ok = s.phase === 'debut' && s.brand >= need * 0.6 && !cd; return card([el('div', { class: 'sl-row sp' }, [el('div', {}, [el('b', { text: n }), el('small', { class: 'sl-sub', text: '　' + cat })]), el('small', { text: '需要品牌價值 ' + Math.round(need * 0.6) })]),
      btn(cd ? '合作中' : ok ? '接下代言（N¥ ' + fmt(2000 + need * 120) + '）' : '條件未達', () => { if (!ok) return; s.cool['brand_' + n] = s.week + 8; E.resetReasons(); E.fx({ brand: 3 + need / 25, pay: 2000 + need * 120, en: -6, aware: 1 }, n + ' 代言'); E.save(); toast('簽下 ' + n + ' 的代言'); U.render(); }, ok ? 'mini' : 'mini ghost', !ok)], ok ? '' : 'sl-dim'); }));
  }];
  /* ---------- 安全中心 ---------- */
  P.security = ['安全中心', m => {
    const s = S(), A = E.AG(), prot = Math.round(A[8] * 0.6 + E.protectLevel() * 5), conflict = clamp(30 - s.team / 3 + s.media / 4, 0, 100);
    m.append(card([el('p', { class: 'sl-kick', text: 'ARTIST PROTECTION' }), el('h4', { text: '藝人安全與公關中心' }), bar('隱私暴露風險', s.privacyRisk, 100, '#F2607E'), bar('私生騷擾風險', s.harassRisk, 100, '#C8406A'), bar('媒體爭議程度', s.media, 100, '#FFB03A'), bar('粉圈衝突程度', conflict, 100, '#9C84E8'), bar('工作壓力', s.stress, 100, '#8A82AA'), bar('公司保護能力', clamp(prot, 0, 100), 100, '#6FCB8A'), bar('公眾信任', s.like, 100, '#3AB8E8')]));
    m.append(card([el('h4', { text: '防護設定（已啟用 ' + E.protectLevel() + '/8）' }), ...D0.PROTECT.map(([k, n]) => el('button', { class: 'sl-tg', role: 'switch', 'aria-checked': String(!!s.protect[k]), onclick: () => { s.protect[k] = s.protect[k] ? 0 : 1; E.save(); U.render(); } }, [el('span', { text: n }), el('b', { text: s.protect[k] ? '已啟用' : '未啟用' })]))]));
    m.append(card([el('h4', { text: '危機事件設定' }), el('div', { class: 'sl-chips' }, [['off', '關閉'], ['light', '輕度'], ['std', '標準寫實']].map(([k, n]) => chip(n, s.sens === k, () => { s.sens = k; E.save(); U.render(); }))),
      el('p', { class: 'sl-lead', text: '自訂事件類型' }), ...D0.SEC.map(e => el('button', { class: 'sl-tg', role: 'switch', 'aria-checked': String(!s.off[e[0]]), onclick: () => { s.off[e[0]] = s.off[e[0]] ? 0 : 1; E.save(); U.render(); } }, [el('span', { text: e[1] + (e[3] >= 3 ? '（嚴重・低頻）' : '') }), el('b', { text: s.off[e[0]] ? '關閉' : '開啟' })])),
      el('p', { class: 'sl-note', text: '所有事件都可以跳過；跳過、休息或求助都不會扣人氣與成就。事件只描述藝人視角與處理流程。' })]));
    m.append(card([el('h4', { text: '需要支援嗎？' }), el('div', { class: 'sl-row' }, [btn('申請休假一週', () => { s.sched = ['rest', 'rest', 'rest', 'rest', 'rest']; E.save(); toast('經紀人已經清空這週行程，好好休息。'); U.setTab('sched'); U.render(); }), btn('預約心理諮商', () => { if (!s.sched.includes('counsel')) s.sched.unshift('counsel'); s.sched = s.sched.slice(0, 5); E.save(); toast('已排入本週行程'); }), btn('請公司法務協助', () => { E.resetReasons(); E.fx({ harassRisk: -6, privacyRisk: -4, trust: 2 }, '法務協助'); E.save(); toast('法務已接手處理相關帳號與內容'); U.render(); })])]));
    m.append(card([el('h4', { text: '事件紀錄' }), ...(s.sec.length ? s.sec.map(r => el('p', { class: 'sl-note', text: 'W' + r.w + '・' + r.n + '・' + r.c + '・' + r.st })) : [el('p', { class: 'sl-note', text: '目前沒有事件。' })])]));
  }];
  /* ---------- 局勢摘要 ---------- */
  P.summary = ['局勢摘要', m => {
    const s = S(), share = E.popShare(), op = [], risk = [], dir = [];
    if (s.cb && s.cb.left > 0) op.push('回歸倒數中，預購與概念照正在累積熱度'); if (s.aware > 30) op.push('綜藝節目正在安排新人特輯'); if (s.brand > 30) op.push('有品牌在詢問代言檔期'); if (s.works >= 3) op.push('創作庫裡有 ' + s.works + ' 首歌可以用在下次回歸'); if (!op.length) op.push('穩定累積實力的時期');
    if (s.stress > 65) risk.push('工作壓力偏高，建議安排休息'); if (s.team < 40) risk.push('團隊默契偏低，成員之間可能有分歧'); if (s.media > 40) risk.push('媒體關注度高，發言要更小心'); if (s.privacyRisk > 40) risk.push('隱私暴露風險升高，建議開啟更多防護'); risk.push('同期回歸團體：' + D0.RIVALS[(s.week >> 2) % D0.RIVALS.length][0]);
    dir.push('加強團體合作', '投入歌曲創作', '協調宣傳行程', '安排休息或接受新通告');
    m.append(card([el('p', { class: 'sl-kick', text: 'WEEK ' + String(s.week).padStart(2, '0') }), el('h4', { text: '本週局勢摘要' }), ...share.map(([n, v]) => bar(n, v, 100)), el('p', { class: 'sl-note', text: '團內人氣僅作為市場觀察資料，不直接等同於成員的能力與價值。' })]));
    m.append(card([el('h4', { text: '目前機遇' }), el('p', { class: 'sl-note', text: op.join('；') + '。' }), el('h4', { text: '潛在風險' }), el('p', { class: 'sl-note', text: risk.join('；') + '。' }), el('h4', { text: '可選發展方向' }), el('p', { class: 'sl-note', text: dir.join('、') + '。' })]));
  }];
  P.diffs = ['DIFF 紀錄', m => { const s = S(); m.append(...(s.diffs.length ? s.diffs.map(d => el('button', { class: 'sl-mi', onclick: () => diffPop(d) }, [el('b', { text: 'W' + d.w + ' → W' + (d.w + 1) }), el('small', { text: '粉絲 ' + (d.after.fans - d.before.fans >= 0 ? '+' : '') + fmt(d.after.fans - d.before.fans) + '・' + (d.key[0] || '平穩的一週') })])) : [card([el('p', { class: 'sl-note', text: '結束第一週後就會有紀錄。' })])])); }];
  P.agency = ['經紀公司', m => { const s = S(), A = E.AG(); m.append(card([el('p', { class: 'sl-kick', text: A[2] }), el('h4', { text: A[1] }), el('p', { class: 'sl-note', text: A[3] }), el('div', { class: 'sl-kv' }, [['簽約年限', A[4] + ' 年'], ['收入分成', '藝人 ' + A[5] + '%'], ['休息保障', A[7]], ['隱私保護', A[8] + '/100'], ['宣傳資源', A[9] + '/100'], ['公司信任', Math.round(s.trust)]].flatMap(([k, v]) => [el('span', { text: k }), el('b', { text: String(v) })])), el('p', { class: 'sl-note', text: '第十四章「七年之約」會面臨續約、獨立或轉投新公司的選擇。' })])); }];
  P.endings = ['結局', m => { const s = S(); m.append(card([el('p', { class: 'sl-note', text: '已解鎖 ' + s.ends.length + '/' + D0.ENDINGS.length + '。主線第十五章後依你的選擇與數值決定；結局後仍可繼續遊玩。' })]), ...D0.ENDINGS.map(e => card([el('b', { text: s.ends.includes(e[0]) ? e[1] : '？？？' }), el('p', { class: 'sl-note', text: s.ends.includes(e[0]) ? e[2] : '尚未解鎖' })], s.ends.includes(e[0]) ? 'done' : 'sl-dim'))); }];
  P.sprites = ['像素立繪', m => {
    const V = [['full', '全身立繪 320×640'], ['bust', '聊天立繪 256×384'], ['face', '頭像 128×128'], ['walk', '小人 128×192']];
    m.append(card([el('p', { class: 'sl-note', text: '用新霓市的捏臉引擎輸出高精細度像素角色：RGBA 透明背景、1px 描邊、賽璐璐陰影與棋盤抖色；放大一律最近鄰（2×／3×／4×），不會糊。' })]));
    for (const [k, n] of V) { const c = portrait('me', k, 'smile', 'sl-spr'); m.append(card([el('div', { class: 'sl-row sp' }, [el('b', { text: n }), el('div', { class: 'sl-row' }, [1, 2, 3, 4].map(x => btn(x + '×', () => { const o = document.createElement('canvas'); o.width = c.width * x; o.height = c.height * x; const g = o.getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, o.width, o.height); o.toBlob(b => { const a = el('a', { href: URL.createObjectURL(b), download: 'starlight-' + k + '-' + c.width + 'x' + c.height + '@' + x + 'x.png' }); document.body.append(a); a.click(); a.remove(); }, 'image/png'); }, 'mini ghost')))]), el('div', { class: 'sl-sprbox' }, [c])])); }
  }];
  P.themes = ['手機主題', m => { const s = S(); m.append(el('div', { class: 'sl-grid' }, D0.THEMES.map(t => { const b = el('button', { class: 'sl-opt sl-th', 'aria-pressed': String(s.theme === t[0]), onclick: () => { s.theme = t[0]; E.save(); U.render(); } }, [el('i', { style: 'background:' + t[2] + ';box-shadow: inset 0 -12px ' + t[6] + ', inset -16px 0 ' + t[7] }), el('b', { text: t[1] })]); return b; }))); }];
  P.settings = ['設定', m => { const s = S(); m.append(card([el('button', { class: 'sl-tg', role: 'switch', 'aria-checked': String(s.typing), onclick: () => { s.typing = !s.typing; E.save(); U.render(); } }, [el('span', { text: '劇情逐字播放' }), el('b', { text: s.typing ? '開啟' : '關閉' })]),
    btn('重新開始 STARLIGHT（不影響新霓市其他存檔）', () => { if (!confirm('確定要清除 STARLIGHT 的進度嗎？')) return; localStorage.removeItem('nnc.starlight.v1'); E.load(); U.setTab('home'); U.render(); }, 'ghost wide')])); }];

  window.SL_VIEWS = { home, sched, story: storyV, fans, more, pump };
})();

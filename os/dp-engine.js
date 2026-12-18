/* 傳話遊戲・規則核心（os/dp-engine.js）
 * 一般 <script> 載入後是 window.DPEngine；Node 可以 require（tools/drawparty-test/engine.test.mjs）。不碰 DOM、不碰網路、不叫模型。
 *
 * 兩種玩法家族：
 *   chain 傳話接龍：每個人同時有一本畫冊，每一回合所有畫冊往下一個座位傳；每個人每回合都有事做，不用等一個人畫完。
 *         你只看得到傳到你手上那本的「上一頁」（依樣畫葫蘆只看幾秒），看不到整本，也看不到別人手上的。
 *   guess 你畫我猜：輪流當畫家，畫家從三個詞挑一個畫，其他人在聊天裡搶答；判答、提示、計分都在這裡。
 * 聯機時由伺服器照同一套規則算（supabase/migrations/20270117_warmth_link_party.sql）；本機和 AI 角色玩時用這裡。
 *
 * 座位：seats＝[{ id, name, ai, … }]，順序就是傳遞順序（AI 異想世界會先排成真人、AI 交錯）。
 * 畫冊：第 b 本由第 b 個位置的人開頭；第 s 回合由位置 (b+s) mod N 的人接手。
 * 一頁：{ step, seat, kind, text?, draw?, img?, auto?, at }
 *   kind：write 出題｜draw 畫圖｜guess 看圖猜｜copy 憑記憶重畫｜frame 動畫的一幀｜story 接著寫故事｜panel 漫畫的一格（圖＋對白）
 *   draw 是 dp-canvas.js 的向量畫作 JSON；img 是縮圖（data:image/webp），回放和給 AI 看圖用。
 */
(function (root) {
  'use strict';

  // ───────── 模式 ─────────
  // secs：每一種步驟的秒數預設值（房主可以改）；min／max：人數（含 AI）
  var CHAIN = [
    { id: 'classic', zh: '經典傳話', en: 'CLASSIC', min: 4, max: 16, flow: 'alt', secs: { text: 40, draw: 90 }, desc: '文字→繪畫→文字，循環接力' },
    { id: 'rush', zh: '極速傳話', en: 'RUSH', min: 4, max: 16, flow: 'alt', secs: { text: 15, draw: 25 }, desc: '每回合只有 15～30 秒' },
    { id: 'copy', zh: '依樣畫葫蘆', en: 'COPYCAT', min: 3, max: 16, flow: 'copy', secs: { draw: 60, peek: 8 }, desc: '看上一張圖幾秒，憑記憶重畫' },
    { id: 'endless', zh: '無限接龍', en: 'ENDLESS', min: 3, max: 16, flow: 'alt', endless: true, secs: { text: 40, draw: 90 }, desc: '不限回合，房主決定何時結束' },
    { id: 'anim', zh: '動畫接龍', en: 'FLIPBOOK', min: 2, max: 16, flow: 'frames', secs: { frame: 60 }, desc: '每人畫下一幀，最後播成動畫' },
    { id: 'story', zh: '故事接龍', en: 'STORYBOOK', min: 3, max: 16, flow: 'story', secs: { text: 50, draw: 90 }, desc: '一句故事一張插圖，合寫一本圖文書' },
    { id: 'comic', zh: '漫畫接龍', en: 'COMIC', min: 2, max: 12, flow: 'panels', secs: { panel: 100 }, desc: '每人負責一格漫畫' },
    { id: 'mystery', zh: '神秘畫布', en: 'MYSTERY', min: 3, max: 12, flow: 'alt', rule: { fade: true }, secs: { text: 40, draw: 80 }, desc: '畫著畫著，筆跡會慢慢消失' },
    { id: 'palette', zh: '缺色挑戰', en: 'LIMITED INK', min: 2, max: 12, flow: 'alt', rule: { palette: 3 }, secs: { text: 40, draw: 90 }, desc: '每人只能用指定的三個顏色' },
    { id: 'oneline', zh: '一筆到底', en: 'ONE LINE', min: 2, max: 12, flow: 'alt', rule: { oneStroke: true }, secs: { text: 40, draw: 60 }, desc: '筆不能離開畫布，一筆畫完' },
    { id: 'aiworld', zh: 'AI 異想世界', en: 'AI WONDER', min: 2, max: 16, flow: 'alt', rule: { interleave: true }, needAI: true, secs: { text: 40, draw: 90 }, desc: '真人和 AI 角色交替接龍' }
  ];
  // 你畫我猜的玩法（家族 guess）。rule.pair：兩位畫家一起畫；rule.relay：兩位畫家每 N 秒輪流接手；blind：畫家看不到自己的筆跡
  var GUESS = [
    { id: 'guess', zh: '經典你畫我猜', en: 'DRAW & GUESS', min: 2, max: 16, secs: { choose: 10, draw: 80, reveal: 5 }, desc: '一人畫，其餘玩家搶答' },
    { id: 'quick', zh: '極速猜畫', en: 'QUICK DRAW', min: 2, max: 16, secs: { choose: 6, draw: 35, reveal: 4 }, desc: '35 秒內畫完、猜完' },
    { id: 'coop', zh: '雙人共畫', en: 'DUET', min: 3, max: 16, rule: { pair: true }, secs: { choose: 10, draw: 80, reveal: 5 }, desc: '兩位畫家在同一張畫布上合作' },
    { id: 'relay', zh: '接力繪畫', en: 'RELAY', min: 3, max: 16, rule: { pair: true, relay: 15 }, secs: { choose: 10, draw: 90, reveal: 5 }, desc: '兩位畫家每 15 秒輪流接手' },
    { id: 'blind', zh: '盲畫', en: 'BLIND', min: 2, max: 16, rule: { blind: true }, secs: { choose: 10, draw: 70, reveal: 5 }, desc: '畫家看不到自己畫了什麼' },
    { id: 'gline', zh: '一筆畫', en: 'ONE STROKE', min: 2, max: 16, rule: { oneStroke: true }, secs: { choose: 10, draw: 50, reveal: 5 }, desc: '畫家只能畫一筆' },
    { id: 'aiguess', zh: 'AI 猜題', en: 'YOU DRAW', min: 2, max: 16, rule: { solo: true }, secs: { choose: 10, draw: 80, reveal: 5 }, desc: '你一直當畫家，大家來猜' }
  ];
  // 你畫我猜的玩法（家族 guess）。rule.solo：只有房主（座位順序第一位）當畫家，rounds＝畫幾張
  var MODES = {};
  CHAIN.forEach(function (m) { m.fam = 'chain'; MODES[m.id] = m; });
  GUESS.forEach(function (m) { m.fam = 'guess'; MODES[m.id] = m; });
  // 計分表（你畫我猜）
  var SCORE = { first: 300, second: 250, third: 200, other: 100, drawerEach: 50, allBonus: 200, streak: 100, streakEvery: 3 };
  var LIMITS = { seats: 16, steps: 99, text: 60, caption: 40, chat: 60, rounds: 10 };
  // 缺色挑戰的色盤（每人每回合抽三個，盡量不重複）
  var PALETTE = ['#2B2B33', '#E8536B', '#F4A23C', '#F6D04D', '#6BBF59', '#3FA7A3', '#4D8FE0', '#8A6BD6', '#E97FB4', '#9B6B4A', '#FFFFFF', '#7FC8F0'];
  // 動畫接龍、漫畫接龍第一格的題目（後面的人看不到題目，只看得到上一幀／上一格）
  var ANIM_THEMES = ['一顆球彈起來又落下', '小貓跳上紙箱', '一朵花慢慢開', '火箭從地面升空', '雨滴落進水窪', '太陽下山月亮升起', '一隻鳥拍翅膀飛走', '蛋殼裂開小雞出來',
    '氣球越吹越大', '小人在跳繩', '魚從水裡跳出來', '蝸牛慢慢爬過葉子', '蠟燭被吹熄', '紙飛機飛過天空', '雪人慢慢融化', '小狗搖尾巴', '時鐘的指針轉一圈', '泡泡破掉',
    '星星一閃一閃', '鬆餅被翻面', '樹葉從樹上飄下來', '兔子跳過草叢', '車子從左邊開到右邊', '心跳撲通撲通'];
  var COMIC_THEMES = ['一隻貓想偷吃桌上的魚', '上學快遲到的早晨', '外星人第一次吃泡麵', '兩個人搶最後一塊蛋糕', '小狗想加入鴿子的聚會', '下雨天忘了帶傘',
    '機器人想學跳舞', '超級英雄找不到停車位', '小熊開了一家咖啡店', '魔法師的咒語念錯了', '企鵝去海邊度假', '期末考前一晚', '幽靈想交朋友', '恐龍去看牙醫'];

  // ───────── 小工具 ─────────
  function rngOf(seed) {
    var a = (seed >>> 0) || 1;
    return function () { a |= 0; a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function seedOf(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function shuffle(a, rng) { a = a.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rng() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function clamp(v, lo, hi) { v = Number(v); return isFinite(v) ? Math.max(lo, Math.min(hi, v)) : lo; }
  function chars(s) { return Array.from(String(s || '')); }
  function clip(s, n) { return chars(String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, n).join(''); }

  // ───────── 設定 ─────────
  function mode(id) { return MODES[id] || null; }
  /** 某個模式的預設設定（房主在建房畫面改） */
  function defaults(id) {
    var m = mode(id) || MODES.classic, secs = {};
    Object.keys(m.secs).forEach(function (k) { secs[k] = m.secs[k]; });
    return {
      mode: m.id, seats: Math.max(m.min, Math.min(m.max, 6)), secs: secs,
      rounds: m.fam === 'guess' ? (m.rule && m.rule.solo ? 5 : 2) : 0,   // 你畫我猜：每人當幾次畫家（AI 猜題：房主畫幾張）
      steps: 0,                                     // 傳話：0＝每本畫冊傳一圈（座位數）；動畫接龍可以設到 24 幀
      cats: [], lv: 'mix', custom: true, ai: true,  // custom：允許自訂題目；ai：允許 AI 角色補位
      words: [],                                    // 你畫我猜加進來的自訂詞（題庫工坊）
      fps: 8, peek: m.secs.peek || 8,
      limit: { brushes: null, colors: 0, layers: true }   // 房主限制：可用筆刷（null＝全部）、顏色數量（0＝不限）、圖層
    };
  }
  /** 把外面來的設定整理成合法的（聯機時伺服器也會再檢查一次） */
  function cleanCfg(c) {
    c = c || {};
    var m = mode(c.mode) || MODES.classic, d = defaults(m.id), out = d;
    out.seats = Math.round(clamp(c.seats == null ? d.seats : c.seats, m.min, m.max));
    Object.keys(d.secs).forEach(function (k) {
      var lo = k === 'peek' ? 3 : k === 'reveal' ? 3 : k === 'choose' ? 5 : 10, hi = k === 'peek' ? 20 : k === 'reveal' ? 10 : k === 'choose' ? 20 : 240;
      if (c.secs && c.secs[k] != null) d.secs[k] = Math.round(clamp(c.secs[k], lo, hi));
    });
    if (m.fam === 'guess') out.rounds = Math.round(clamp(c.rounds == null ? d.rounds : c.rounds, 1, LIMITS.rounds));
    out.steps = m.flow === 'frames' ? Math.round(clamp(c.steps || 0, 0, 24)) : 0;
    out.cats = Array.isArray(c.cats) ? c.cats.filter(function (x) { return /^[a-z]{2,12}$/.test(x); }).slice(0, 20) : [];
    out.lv = c.lv === 1 || c.lv === 2 || c.lv === 3 ? c.lv : 'mix';
    out.custom = c.custom !== false; out.ai = c.ai !== false;
    out.words = Array.isArray(c.words) ? c.words.map(function (w) { return clip(w, 12); }).filter(Boolean).slice(0, 300) : [];
    out.fps = Math.round(clamp(c.fps == null ? 8 : c.fps, 2, 24));
    out.peek = m.flow === 'copy' ? Math.round(clamp(c.peek == null ? d.peek : c.peek, 3, 20)) : d.peek;
    var L = c.limit || {};
    out.limit = { brushes: Array.isArray(L.brushes) && L.brushes.length ? L.brushes.filter(function (x) { return /^[a-z]{2,12}$/.test(x); }).slice(0, 16) : null,
      colors: Math.round(clamp(L.colors || 0, 0, 12)), layers: L.layers !== false };
    return out;
  }

  // ───────── 傳話接龍 ─────────
  var FLOW_KIND = {
    alt: function (s) { return s === 0 ? 'write' : s % 2 ? 'draw' : 'guess'; },
    copy: function (s) { return s === 0 ? 'draw' : 'copy'; },
    frames: function () { return 'frame'; },
    story: function (s) { return s === 0 ? 'write' : s % 2 ? 'draw' : 'story'; },
    panels: function () { return 'panel'; }
  };
  function kindAt(modeId, s) { var m = mode(modeId) || MODES.classic; return (FLOW_KIND[m.flow] || FLOW_KIND.alt)(s); }
  function isDrawKind(k) { return k === 'draw' || k === 'copy' || k === 'frame' || k === 'panel'; }
  function secsFor(cfg, kind) {
    var s = cfg.secs || {};
    if (kind === 'write' || kind === 'guess' || kind === 'story') return s.text || 40;
    if (kind === 'frame') return s.frame || 60;
    if (kind === 'panel') return s.panel || 100;
    return s.draw || 90;
  }
  /** 傳遞順序：AI 異想世界把真人和 AI 交錯排（真人、AI、真人、AI…），其他模式照座位順序 */
  function passOrder(seats, m) {
    var idx = seats.map(function (_, i) { return i; });
    if (!(m.rule && m.rule.interleave)) return idx;
    var hu = idx.filter(function (i) { return !seats[i].ai; }), ai = idx.filter(function (i) { return seats[i].ai; });
    // 人數少的那一邊平均插進人數多的那一邊：4 真人 2 AI → 真 真 AI 真 真 AI；一樣多就一個一個交替
    var major = hu.length >= ai.length ? hu : ai, minor = major === hu ? ai : hu, out = [], mi = 0, ma = 0, n = idx.length;
    for (var k = 0; k < n; k++) {
      if (mi < minor.length && Math.floor((k + 1) * minor.length / n) > mi) out.push(minor[mi++]); else out.push(major[ma++]);
    }
    return out;
  }
  function totalSteps(g) {
    var m = mode(g.mode);
    if (m.endless) return LIMITS.steps;
    if (m.flow === 'frames' && g.cfg.steps) return Math.max(g.N, g.cfg.steps);
    return g.N;
  }
  /**
   * 開一局傳話。opt：{ cfg, seats, seed, now, words（DPWords，給依樣畫葫蘆的秘密題目用，可省略）, minor }
   * 回傳的 g 只放可以存檔的資料（JSON 安全）。
   */
  function chainNew(opt) {
    var cfg = cleanCfg(opt.cfg), m = mode(cfg.mode);
    if (m.fam !== 'chain') throw new Error('不是傳話模式');
    var seats = (opt.seats || []).slice(0, LIMITS.seats);
    if (seats.length < m.min) throw new Error(m.zh + '至少要 ' + m.min + ' 人');
    if (m.needAI && !seats.some(function (s) { return s.ai; })) throw new Error(m.zh + '要有 AI 角色一起玩');
    var seed = (opt.seed >>> 0) || seedOf(Date.now() + ':' + Math.random()), rng = rngOf(seed);
    var g = { v: 1, fam: 'chain', mode: m.id, cfg: cfg, seed: seed, seats: seats, N: seats.length, order: passOrder(seats, m),
      step: 0, phase: 'play', books: [], subs: {}, startedAt: opt.now || Date.now(), deadline: 0, extra: {}, reveal: { book: 0, page: 0 } };
    for (var b = 0; b < g.N; b++) g.books.push({ id: b, owner: g.order[b], title: '', pages: [] });
    // 依樣畫葫蘆：開頭的人拿到一個秘密題目；動畫接龍、漫畫接龍：第一格的題目
    g.extra.secret = {};
    for (b = 0; b < g.N; b++) {
      if (m.flow === 'copy') g.extra.secret[b] = opt.words && opt.words.pick ? opt.words.pick(1, { rng: rng, minor: opt.minor, cats: cfg.cats.length ? cfg.cats : null })[0].w : ANIM_THEMES[b % ANIM_THEMES.length];
      if (m.flow === 'frames') g.extra.secret[b] = ANIM_THEMES[Math.floor(rng() * ANIM_THEMES.length)];
      if (m.flow === 'panels') g.extra.secret[b] = COMIC_THEMES[Math.floor(rng() * COMIC_THEMES.length)];
    }
    g.S = totalSteps(g);
    g.deadline = g.startedAt + secsFor(cfg, kindAt(m.id, 0)) * 1000;
    paletteRoll(g, rng);
    return g;
  }
  // 缺色挑戰：這一回合每個人抽三個顏色（同一回合盡量不同人拿到一樣的組合）
  function paletteRoll(g, rng) {
    var m = mode(g.mode), n = m.rule && m.rule.palette;
    g.extra.pal = {};
    if (!n) return;
    rng = rng || rngOf(g.seed + g.step * 977);
    for (var i = 0; i < g.N; i++) g.extra.pal[i] = shuffle(PALETTE, rng).slice(0, n);
  }
  function bookAt(g, seat, step) {
    var p = g.order.indexOf(seat); if (p < 0) return -1;
    return ((p - step) % g.N + g.N) % g.N;
  }
  function seatFor(g, book, step) { return g.order[(book + step) % g.N]; }
  /**
   * 某個座位這一回合要做什麼（只給「上一頁」；依樣畫葫蘆另外標 peek 秒數）
   * → { step, book, kind, secs, prev, secret?, rules:{ palette?, oneStroke?, fade?, peek? }, done }
   */
  function task(g, seat) {
    if (g.phase !== 'play') return null;
    var b = bookAt(g, seat, g.step); if (b < 0) return null;
    var m = mode(g.mode), kind = kindAt(g.mode, g.step), book = g.books[b], prev = g.step > 0 ? book.pages[g.step - 1] || null : null;
    var rules = {};
    if (m.rule && m.rule.fade && isDrawKind(kind)) rules.fade = true;
    if (m.rule && m.rule.oneStroke && isDrawKind(kind)) rules.oneStroke = true;
    if (m.rule && m.rule.palette && isDrawKind(kind)) rules.palette = (g.extra.pal || {})[seat] || PALETTE.slice(0, 3);
    if (kind === 'copy') rules.peek = g.cfg.peek;
    if (kind === 'frame' && prev) rules.onion = true;
    var t = { step: g.step, steps: g.S, book: b, kind: kind, secs: secsFor(g.cfg, kind), deadline: g.deadline, prev: prev ? pub(prev) : null, rules: rules, done: !!g.subs[seat] };
    if (g.step === 0 && g.extra.secret && g.extra.secret[b] != null) t.secret = g.extra.secret[b];
    return t;
  }
  function pub(p) { var o = { step: p.step, kind: p.kind }; if (p.text != null) o.text = p.text; if (p.draw) o.draw = p.draw; if (p.img) o.img = p.img; if (p.auto) o.auto = true; return o; }
  /** 交這一回合的作品：payload＝{ text?, draw?, img?, auto? }。回傳 true／false（重複交或格式不對） */
  function submit(g, seat, payload, now) {
    if (g.phase !== 'play' || g.subs[seat]) return false;
    var b = bookAt(g, seat, g.step); if (b < 0) return false;
    var kind = kindAt(g.mode, g.step), page = { step: g.step, seat: seat, kind: kind, at: now || Date.now() };
    payload = payload || {};
    if (kind === 'write' || kind === 'guess' || kind === 'story') page.text = clip(payload.text, LIMITS.text);
    else {
      page.draw = payload.draw || null;
      if (payload.img) page.img = String(payload.img);
      if (kind === 'panel') page.text = clip(payload.text, LIMITS.caption);
    }
    if (payload.auto) page.auto = true;
    g.books[b].pages[g.step] = page;
    if (g.step === 0 && page.text) g.books[b].title = page.text;
    if (g.step === 0 && !page.text && g.extra.secret && g.extra.secret[b]) g.books[b].title = g.extra.secret[b];
    g.subs[seat] = true;
    return true;
  }
  function allIn(g) { for (var i = 0; i < g.N; i++) if (!g.subs[i]) return false; return true; }
  function waiting(g) { var out = []; for (var i = 0; i < g.N; i++) if (!g.subs[i]) out.push(i); return out; }
  /** 全部交了（或時間到、沒交的已經補上）→ 下一回合；最後一回合交完 → reveal */
  function advance(g, now) {
    if (g.phase !== 'play' || !allIn(g)) return false;
    g.step++; g.subs = {};
    if (g.step >= g.S) { g.phase = 'reveal'; g.deadline = 0; g.endedAt = now || Date.now(); return true; }
    g.deadline = (now || Date.now()) + secsFor(g.cfg, kindAt(g.mode, g.step)) * 1000;
    paletteRoll(g);
    return true;
  }
  /** 無限接龍：房主喊停。這一回合大家都交了就算進去，否則這一回合整回合不算（每本畫冊頁數一樣）；一頁都沒有就不能停 */
  function endNow(g, now) {
    if (g.phase !== 'play') return false;
    var S = allIn(g) ? g.step + 1 : g.step;
    if (S < 1) return false;
    g.S = S;
    g.books.forEach(function (bk) { bk.pages.length = Math.min(bk.pages.length, S); });
    g.phase = 'reveal'; g.deadline = 0; g.subs = {}; g.endedAt = now || Date.now();
    return true;
  }
  /** 時間到：沒交的人用草稿（或空白）補交。drafts＝{ seat: payload }。fallback(seat, kind) 給「沒有寫」時的內容 */
  function timeUp(g, drafts, now, fallback) {
    if (g.phase !== 'play') return 0;
    var n = 0;
    for (var i = 0; i < g.N; i++) {
      if (g.subs[i]) continue;
      var kind = kindAt(g.mode, g.step), d = (drafts && drafts[i]) || {}, p = { auto: true };
      if (kind === 'write' || kind === 'guess' || kind === 'story') p.text = clip(d.text, LIMITS.text) || (fallback ? fallback(i, kind) : '（沒有寫）');
      else { p.draw = d.draw || null; p.img = d.img || ''; if (kind === 'panel') p.text = clip(d.text, LIMITS.caption); }
      if (submit(g, i, p, now)) n++;
    }
    return n;
  }
  /** 回放用：整本畫冊（只有 reveal 之後才拿得到） */
  function books(g) { return g.phase === 'play' ? [] : g.books; }

  // ───────── 你畫我猜 ─────────
  /**
   * 開一局你畫我猜。opt：{ cfg, seats, seed, now, words（DPWords）, minor }
   */
  function guessNew(opt) {
    var cfg = cleanCfg(opt.cfg), m = mode(cfg.mode);
    if (m.fam !== 'guess') throw new Error('不是你畫我猜');
    var seats = (opt.seats || []).slice(0, LIMITS.seats);
    if (seats.length < m.min) throw new Error(m.zh + '至少要 ' + m.min + ' 人');
    var seed = (opt.seed >>> 0) || seedOf(Date.now() + ':' + Math.random());
    var g = { v: 1, fam: 'guess', mode: m.id, cfg: cfg, seed: seed, seats: seats, N: seats.length, order: seats.map(function (_, i) { return i; }),
      turn: -1, turns: [], phase: 'choose', deadline: 0, scores: {}, streak: {}, chat: [], used: [], minor: !!opt.minor, startedAt: opt.now || Date.now() };
    seats.forEach(function (_, i) { g.scores[i] = 0; g.streak[i] = 0; });
    g.T = m.rule && m.rule.solo ? cfg.rounds : cfg.rounds * g.N;
    nextTurn(g, opt.words, opt.now);
    return g;
  }
  function drawersOf(g, t) {
    var m = mode(g.mode), p = t % g.N, a = g.order[p];
    if (m.rule && m.rule.solo) return [g.order[0]];
    if (m.rule && m.rule.pair) return [a, g.order[(p + 1) % g.N]];
    return [a];
  }
  function choicesFor(g, words) {
    var minor = g.minor;
    var rng = rngOf(g.seed + (g.turn + 1) * 7919), cfg = g.cfg, out = [], used = {};
    g.used.forEach(function (w) { used[w] = 1; });
    // 自訂詞：房主加進來的，三個選項裡最多放一個
    var custom = cfg.words.filter(function (w) { return !used[w]; });
    if (custom.length && rng() < 0.5) { var cw = custom[Math.floor(rng() * custom.length)]; out.push({ w: cw, cat: 'custom', lv: 2, alts: [] }); used[cw] = 1; }
    if (words && words.pick) {
      var ex = new Set(Object.keys(used));
      words.pick(3 - out.length, { rng: rng, minor: minor, cats: cfg.cats.length ? cfg.cats : null, lv: cfg.lv, exclude: ex }).forEach(function (e) { out.push({ w: e.w, cat: e.cat, lv: e.lv, alts: e.alts || [] }); });
    }
    while (out.length < 3 && custom.length) { var w2 = custom[Math.floor(rng() * custom.length)]; if (!out.some(function (o) { return o.w === w2; })) out.push({ w: w2, cat: 'custom', lv: 2, alts: [] }); else break; }
    return out;
  }
  function nextTurn(g, words, now) {
    g.turn++;
    if (g.turn >= g.T) { g.phase = 'done'; g.deadline = 0; g.endedAt = now || Date.now(); return false; }
    var dr = drawersOf(g, g.turn);
    var t = { n: g.turn, round: Math.floor(g.turn / g.N), drawers: dr, choices: choicesFor(g, words), word: null, cat: '', alts: [], lv: 0,
      startedAt: now || Date.now(), drawAt: 0, endAt: 0, guessed: [], draw: null, img: '', hint: [], by: 'none' };
    g.turns.push(t);
    g.phase = 'choose';
    g.deadline = (now || Date.now()) + g.cfg.secs.choose * 1000;
    return true;
  }
  function cur(g) { return g.turns[g.turn] || null; }
  function isDrawer(g, seat) { var t = cur(g); return !!t && t.drawers.indexOf(seat) >= 0; }
  /** 畫家選詞（i＝0..2；時間到沒選就 auto＝true 由程式隨機挑） */
  function choose(g, seat, i, now, auto) {
    var t = cur(g); if (!t || g.phase !== 'choose') return false;
    if (!auto && t.drawers[0] !== seat) return false;
    var c = t.choices[i == null ? 0 : i]; if (!c) return false;
    t.word = c.w; t.cat = c.cat; t.alts = c.alts || []; t.lv = c.lv; t.by = auto ? 'auto' : 'drawer';
    t.drawAt = now || Date.now(); t.endAt = t.drawAt + g.cfg.secs.draw * 1000;
    t.hint = hintPlan(g, t);
    g.used.push(c.w);
    g.phase = 'draw'; g.deadline = t.endAt;
    return true;
  }
  // 提示：一開始就公開字數和分類；過了 45% 的時間公開一個字，75% 再一個（四個字以上），最多公開一半
  function hintPlan(g, t) {
    var cs = chars(t.word), rng = rngOf(g.seed + t.n * 131), idx = [];
    cs.forEach(function (c, i) { if (/[\p{L}\p{N}]/u.test(c)) idx.push(i); });
    idx = shuffle(idx, rng);
    var plan = [], max = Math.floor(idx.length / 2);
    if (max >= 1) plan.push({ at: 0.45, i: idx[0] });
    if (max >= 2 && idx.length >= 4) plan.push({ at: 0.75, i: idx[1] });
    return plan;
  }
  /** 給猜的人看的提示（畫家看得到全部）。→ { len, cat, mask:[字或 null], open } */
  function hint(g, seat, now) {
    var t = cur(g); if (!t || !t.word) return null;
    var cs = chars(t.word), full = isDrawer(g, seat) || g.phase === 'reveal' || g.phase === 'done' || t.guessed.some(function (x) { return x.seat === seat; });
    var frac = t.endAt > t.drawAt ? ((now || Date.now()) - t.drawAt) / (t.endAt - t.drawAt) : 0, open = {};
    t.hint.forEach(function (h) { if (frac >= h.at) open[h.i] = 1; });
    return { len: cs.length, cat: t.cat, mask: cs.map(function (c, i) { return full || open[i] || !/[\p{L}\p{N}]/u.test(c) ? c : null; }), open: full };
  }
  /**
   * 有人送出一句話。→ { kind: 'correct'|'close'|'chat'|'hidden'|'guess', pts?, order? }
   *   correct：猜中了（聊天裡只顯示「○○ 猜中了」）；close：只告訴本人「很接近了」；
   *   known：畫家或已經猜中的人說的話（作答時間只給知道答案的人看）；guess：猜錯了，大家看得到；chat：非作答時間的聊天
   */
  function say(g, seat, text, now, toSimp) {
    var t = cur(g), msg = clip(text, LIMITS.chat);
    if (!msg) return { kind: 'empty' };
    var at = now || Date.now();
    if (!t || g.phase !== 'draw') { g.chat.push({ seat: seat, text: msg, kind: 'chat', at: at }); return { kind: 'chat' }; }
    var answers = [t.word].concat(t.alts || []), knows = isDrawer(g, seat) || t.guessed.some(function (x) { return x.seat === seat; });
    if (knows) { g.chat.push({ seat: seat, text: msg, kind: 'known', at: at }); return { kind: 'known' }; }
    var r = judge(msg, answers, toSimp);
    if (r === 'exact' || r === 'typo') {
      var k = t.guessed.length, pts = k === 0 ? SCORE.first : k === 1 ? SCORE.second : k === 2 ? SCORE.third : SCORE.other;
      g.streak[seat] = (g.streak[seat] || 0) + 1;
      if (g.streak[seat] % SCORE.streakEvery === 0) pts += SCORE.streak;
      t.guessed.push({ seat: seat, at: at, pts: pts, order: k + 1, typo: r === 'typo' });
      g.scores[seat] = (g.scores[seat] || 0) + pts;
      t.drawers.forEach(function (d) { g.scores[d] = (g.scores[d] || 0) + SCORE.drawerEach; });
      g.chat.push({ seat: seat, text: '', kind: 'correct', at: at, order: k + 1, pts: pts });
      if (everyoneGuessed(g)) { t.drawers.forEach(function (d) { g.scores[d] += SCORE.allBonus; }); t.all = true; endTurn(g, at); }
      return { kind: 'correct', pts: pts, order: k + 1, typo: r === 'typo' };
    }
    g.chat.push({ seat: seat, text: msg, kind: 'guess', at: at });
    return { kind: r === 'close' ? 'close' : 'guess' };
  }
  function guessers(g) { var t = cur(g); return g.seats.map(function (_, i) { return i; }).filter(function (i) { return !t || t.drawers.indexOf(i) < 0; }); }
  function everyoneGuessed(g) { var t = cur(g), gs = guessers(g); return gs.length > 0 && gs.every(function (i) { return t.guessed.some(function (x) { return x.seat === i; }); }); }
  /** 這一輪結束（時間到、全員猜中、畫家離開）：沒猜中的人連續猜中歸零，進 reveal */
  function endTurn(g, now) {
    var t = cur(g); if (!t || (g.phase !== 'draw' && g.phase !== 'choose')) return false;
    guessers(g).forEach(function (i) { if (!t.guessed.some(function (x) { return x.seat === i; })) g.streak[i] = 0; });
    t.endedAt = now || Date.now();
    g.phase = 'reveal'; g.deadline = t.endedAt + g.cfg.secs.reveal * 1000;
    return true;
  }
  /** reveal 結束 → 下一位畫家（或整局結束） */
  function afterReveal(g, words, now) { if (g.phase !== 'reveal') return false; return nextTurn(g, words, now); }
  /** 接力繪畫：現在輪到哪一位畫家下筆 */
  function activeDrawer(g, now) {
    var t = cur(g), m = mode(g.mode); if (!t) return -1;
    if (!(m.rule && m.rule.relay) || t.drawers.length < 2 || !t.drawAt) return t.drawers[0];
    var k = Math.floor(((now || Date.now()) - t.drawAt) / (m.rule.relay * 1000));
    return t.drawers[k % 2];
  }
  function ranking(g) {
    return g.seats.map(function (s, i) { return { seat: i, score: g.scores[i] || 0 }; }).sort(function (a, b) { return b.score - a.score || a.seat - b.seat; })
      .map(function (r, k, arr) { r.rank = k > 0 && arr[k - 1].score === r.score ? arr[k - 1].rank : k + 1; return r; });
  }

  // ───────── 判答 ─────────
  // 拿掉空白與標點、全形轉半形、英文轉小寫；toSimp（yw-hans.js 的 YWHans.conv）把繁體轉簡體，繁簡寫法都算對
  var PUNCT = /[\s\u3000·・.,，。!！?？~～\-_—…、'"“”‘’`()（）\[\]【】{}「」『』<>《》:：;；\/\\|+=*&^%$#@]/g;
  function norm(s, toSimp) {
    s = String(s == null ? '' : s);
    try { s = s.normalize('NFKC'); } catch (e) { /* 舊瀏覽器 */ }
    s = s.toLowerCase().replace(PUNCT, '');
    if (toSimp) { try { s = String(toSimp(s)); } catch (e) { /* 轉不了就用原文 */ } }
    return s;
  }
  function dist(a, b) {
    a = chars(a); b = chars(b);
    if (Math.abs(a.length - b.length) > 2) return 9;
    var prev = [], i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      var row = [i];
      for (j = 1; j <= b.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = row;
    }
    return prev[b.length];
  }
  /**
   * 判一句猜測：exact 完全對（含同義說法、繁簡）｜typo 合理的錯別字（三個字以上、字數一樣錯一個字；英文五個字母以上差一個）｜close 很接近｜no
   * 多打一兩個字也算對（「一隻企鵝」→ 企鵝），但答案只有一個字時要完全一樣（「貓頭鷹」不是「貓」）
   */
  function judge(guess, answers, toSimp) {
    var g = norm(guess, toSimp); if (!g) return 'no';
    var best = 'no';
    (answers || []).forEach(function (ans) {
      var a = norm(ans, toSimp); if (!a || best === 'exact') return;
      var la = chars(a).length, lg = chars(g).length, latin = /^[a-z0-9]+$/.test(a);
      if (g === a) { best = 'exact'; return; }
      if (la >= 2 && g.indexOf(a) >= 0 && lg - la <= 2) { best = 'exact'; return; }
      var d = dist(g, a);
      // 錯別字：中文要字數一樣、只錯一個字（少打一個字不算，那是「很接近」）；英文五個字母以上，多、少、錯一個都算
      if (d <= 1 && (latin ? la >= 5 : la >= 3 && lg === la)) { if (best !== 'exact') best = 'typo'; return; }
      if (best === 'no' && la >= 2 && (d === 1 || (lg >= Math.ceil(la / 2) && a.indexOf(g) >= 0) || (latin && d === 2 && la >= 6))) best = 'close';
    });
    return best;
  }
  function containsAny(text, answers, toSimp) {
    var t = norm(text, toSimp);
    return (answers || []).some(function (a) { a = norm(a, toSimp); return a && t.indexOf(a) >= 0; });
  }

  var API = {
    CHAIN: CHAIN, GUESS: GUESS, MODES: MODES, SCORE: SCORE, LIMITS: LIMITS, PALETTE: PALETTE, ANIM_THEMES: ANIM_THEMES, COMIC_THEMES: COMIC_THEMES,
    mode: mode, defaults: defaults, cleanCfg: cleanCfg, kindAt: kindAt, isDrawKind: isDrawKind, secsFor: secsFor,
    chain: { create: chainNew, task: task, submit: submit, allIn: allIn, waiting: waiting, advance: advance, timeUp: timeUp, endNow: endNow, bookAt: bookAt, seatFor: seatFor, books: books, passOrder: passOrder },
    guess: { create: guessNew, choose: choose, say: say, hint: hint, endTurn: endTurn, afterReveal: afterReveal, cur: cur, isDrawer: isDrawer, activeDrawer: activeDrawer, guessers: guessers, ranking: ranking, everyoneGuessed: everyoneGuessed },
    match: { norm: norm, dist: dist, judge: judge, containsAny: containsAny },
    rng: rngOf, seedOf: seedOf, shuffle: shuffle, clip: clip
  };
  if (typeof module === 'object' && module.exports) module.exports = API;
  root.DPEngine = API;
})(typeof window !== 'undefined' ? window : globalThis);

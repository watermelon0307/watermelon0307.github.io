/* 餘溫卡牌俱樂部 · C05 失控貓咪 CAT PANIC! —— 規則引擎（os/panic-engine.js）
 * 一般 <script>：window.PanicEngine；Node 可以 require。純資料、不碰 DOM、不碰 Math.random（自帶種子亂數，存在局面裡，可以存檔續玩）。
 *
 * 一副 72 張：
 *   失控貓咪 panic ×5、救命罐罐 calm ×8、
 *   基本功能 27：才不要喵 nope ×5、深夜暴走 zoom ×4、拒絕營業 dayoff ×5、貓咪預言 vision ×5、紙箱大風吹 shuffle ×4、交出罐罐 favor ×4
 *   原創功能 12：沙發底下 bottom、尾巴反轉 reverse、命運肉球 fate、指定暴走 target、貓咪透視 xray、貓咪分身 clone 各 2
 *   貓咪 20：橘橘大王 orange、暗夜小黑 black、棉花雪球 snow、三花魔女 calico、灰灰博士 gray 各 4
 *
 * 開局：失控貓咪放「人數 − 1」張、其餘移出本局；每人一張救命罐罐＋七張普通牌（不含失控貓咪與罐罐）；
 *   剩下的罐罐放回牌堆：2～3 人放 2 張、4 人以上放「8 − 人數」張，其餘移出；最後全部洗勻。
 * 回合：可以先出任意張功能牌／貓咪組合，最後從牌堆頂抽一張（抽完這個回合就結束）。
 *   抽到失控貓咪：有救命罐罐就一定要用，然後秘密把牠放回牌堆任一位置；沒有就淘汰（九命模式先扣一條命）。
 *   被暴走的人身上有多個待執行回合：每抽一張（或用一張拒絕營業）只抵消一個。
 * 反制：功能牌和組合技打出後先進「反應窗」，任何拿著才不要喵的人都可以出（可以反制反制）；
 *   反應窗由畫面計時，時間到送系統動作 resolve：反制張數是奇數就取消，偶數就生效。救命罐罐不能被反制。
 * 勝利：最後一位存活的玩家。
 *
 * API
 *   create({ players:[{ id, name }], rules?, seed? }) → state
 *   apply(state, seat, action) → { ok, code?, events:[…] }   會直接改 state
 *     出牌期（輪到的人）：draw｜play { id, target?, name? }｜combo { ids, target?, name? }
 *     反應窗（任何人）：nope
 *     失控（抽到的人）：calm｜accept（沒有罐罐，接受淘汰）
 *     埋牌（抽到的人）：bury { pos }（0＝最上面、牌堆張數＝最底下、−1＝隨機）
 *     交出（被索取的人）：give { id }；命運肉球：arrange { order:[三個 id] }；五貓：dig { id }
 *     系統（seat 傳 −1）：resolve（反應窗結束）｜timeout（目前該動作的人逾時：代抽／代用罐罐／隨機埋／隨機交…）
 *   legal(state, seat) → 這個席位現在能做的動作
 *   view(state, seat) → 這個席位看得到的局面（別人只有張數；AI 只能拿這個；seat −1 是觀戰者）
 *   redact(event, seat) → 這個席位看得到的事件（別人抽到什麼、預言內容、埋在哪都會拿掉）
 *   reactors(state) → 現在可以出才不要喵的席位
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.PanicEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var CATS = ['orange', 'black', 'snow', 'calico', 'gray'];
  var BASIC = ['nope', 'zoom', 'dayoff', 'vision', 'shuffle', 'favor'];
  var ORIG = ['bottom', 'reverse', 'fate', 'target', 'xray', 'clone'];
  var KINDS = ['panic', 'calm'].concat(BASIC, ORIG, CATS);
  var COUNT = { panic: 5, calm: 8, nope: 5, zoom: 4, dayoff: 5, vision: 5, shuffle: 4, favor: 4, bottom: 2, reverse: 2, fate: 2, target: 2, xray: 2, clone: 2, orange: 4, black: 4, snow: 4, calico: 4, gray: 4 };
  var ZH = {
    panic: '失控貓咪', calm: '救命罐罐', nope: '才不要喵！', zoom: '深夜暴走', dayoff: '拒絕營業', vision: '貓咪預言', shuffle: '紙箱大風吹', favor: '交出罐罐！',
    bottom: '沙發底下', reverse: '尾巴反轉', fate: '命運肉球', target: '指定暴走', xray: '貓咪透視', clone: '貓咪分身',
    orange: '橘橘大王', black: '暗夜小黑', snow: '棉花雪球', calico: '三花魔女', gray: '灰灰博士'
  };
  var EN = {
    panic: 'PANIC CAT', calm: 'CALM DOWN', nope: 'NOPE', zoom: 'ZOOMIES', dayoff: 'DAY OFF', vision: 'CAT VISION', shuffle: 'SHUFFLE', favor: 'FAVOR',
    bottom: 'UNDER THE SOFA', reverse: 'TAIL SPIN', fate: 'FATE PAW', target: 'TARGETED ZOOMIES', xray: 'CAT X-RAY', clone: 'COPYCAT',
    orange: 'KING TANGERINE', black: 'MIDNIGHT', snow: 'SNOWBALL', calico: 'CALICO WITCH', gray: 'DR. GRAY'
  };
  // 出牌期能主動打出的功能牌；貓咪分身能複製的牌
  var ACTIVE = { zoom: 1, dayoff: 1, vision: 1, shuffle: 1, favor: 1, bottom: 1, reverse: 1, fate: 1, target: 1, xray: 1, clone: 1 };
  var COPYABLE = { zoom: 1, dayoff: 1, vision: 1, shuffle: 1, favor: 1, bottom: 1, reverse: 1, fate: 1, target: 1, xray: 1 };
  var NEEDS_TARGET = { favor: 1, target: 1, xray: 1 };

  var RULES = {
    hand: 7,          // 開局普通手牌張數（不含罐罐）
    startCalm: 1,     // 開局每人幾張救命罐罐（0＝極限模式）
    originals: true,  // 原創功能牌（關掉＝原味模式，60 張）
    lives: 0,         // 九命模式：每人額外幾次免淘汰
    stack: false,     // 暴走疊加：被暴走的人再暴走，下一位要「剩下回合＋2」
    extra: 0,         // 原創功能牌額外再加幾份（混亂模式 1）
    counts: null,     // 自訂房間：各功能牌張數 { zoom: 6, … }（不能改失控貓咪與罐罐）
    turnCap: 1200
  };
  var MODES = {
    classic: { zh: '經典模式', sub: '標準 72 張牌', rules: {}, timer: 25, players: [2, 6], def: 4 },
    pure: { zh: '原味模式', sub: '移除 12 張原創功能牌', rules: { originals: false }, timer: 25, players: [2, 6], def: 4 },
    extreme: { zh: '極限模式', sub: '開局沒有救命罐罐', rules: { startCalm: 0 }, timer: 25, players: [2, 6], def: 4 },
    nine: { zh: '九命模式', sub: '每人多一次免淘汰', rules: { lives: 1 }, timer: 25, players: [2, 6], def: 4 },
    blitz: { zh: '閃電模式', sub: '開局四張＋一張罐罐', rules: { hand: 4 }, timer: 15, players: [2, 6], def: 4 },
    chaos: { zh: '混亂模式', sub: '暴走疊加・原創牌加倍', rules: { stack: true, extra: 1 }, timer: 25, players: [2, 6], def: 5 }
  };

  // ───────── 亂數：mulberry32，狀態存在局面裡 ─────────
  function rnd(s) {
    var t = (s.rng = (s.rng + 0x6D2B79F5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function shuffle(s, a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(rnd(s) * (i + 1)); var x = a[i]; a[i] = a[j]; a[j] = x; } return a; }

  function mergeRules(r) {
    var o = {}, k; for (k in RULES) o[k] = RULES[k];
    if (r) for (k in RULES) if (Object.prototype.hasOwnProperty.call(r, k) && r[k] != null) o[k] = r[k];
    o.hand = Math.max(1, Math.min(10, o.hand | 0));
    o.startCalm = Math.max(0, Math.min(2, o.startCalm | 0));
    o.lives = Math.max(0, Math.min(3, o.lives | 0));
    o.extra = Math.max(0, Math.min(2, o.extra | 0));
    o.originals = !!o.originals; o.stack = !!o.stack;
    if (o.counts && typeof o.counts === 'object') {
      var c = {}; for (k in o.counts) if (COUNT[k] != null && k !== 'panic' && k !== 'calm') c[k] = Math.max(0, Math.min(10, o.counts[k] | 0));
      o.counts = c;
    } else o.counts = null;
    return o;
  }

  /** 這個規則下一副牌各種牌的張數（不含開局調整） */
  function deckCounts(rules) {
    var r = mergeRules(rules), out = {};
    KINDS.forEach(function (k) {
      var n = COUNT[k];
      if (ORIG.indexOf(k) >= 0) n = r.originals ? n * (1 + r.extra) : 0;
      if (r.counts && r.counts[k] != null) n = r.counts[k];
      out[k] = n;
    });
    return out;
  }
  /** 開局配置（給畫面的「配置計算器」）：放幾張失控貓咪、每人幾張、放回幾張罐罐、初始牌堆幾張 */
  function setup(rules, n) {
    var r = mergeRules(rules), c = deckCounts(r), total = 0, k;
    for (k in c) total += c[k];
    var panic = Math.max(1, Math.min(c.panic, n - 1));
    var dealtCalm = Math.min(c.calm, r.startCalm * n);
    var back = Math.max(0, Math.min(c.calm - dealtCalm, n <= 3 ? 2 : 8 - n));
    var normal = total - c.panic - c.calm, hand = r.hand;
    if (normal < hand * n) hand = Math.floor(normal / n);
    return { panic: panic, hand: hand + Math.min(r.startCalm, Math.floor(c.calm / n)), normal: hand, calmBack: back, pile: normal - hand * n + panic + back, total: total };
  }

  function create(o) {
    o = o || {};
    var r = mergeRules(o.rules), ps = o.players || [], n = ps.length;
    if (n < 2 || n > 10) throw new Error('人數要 2～10 人');
    var s = { v: 1, rng: (o.seed == null ? 1234567 : o.seed) >>> 0, rules: r };
    var c = deckCounts(r), panics = [], calms = [], normal = [], uid = 0, all = [];
    KINDS.forEach(function (k) { for (var i = 0; i < c[k]; i++) all.push({ k: k }); });
    shuffle(s, all);   // 先洗再編號：id 看不出牌種
    all.forEach(function (cd) { cd.id = 'c' + (uid++); if (cd.k === 'panic') panics.push(cd); else if (cd.k === 'calm') calms.push(cd); else normal.push(cd); });
    var st = setup(r, n);
    s.players = ps.map(function (p, i) { return { id: p.id == null ? 'p' + i : p.id, name: p.name || ('玩家' + (i + 1)), hand: [], alive: true, lives: r.lives }; });
    shuffle(s, normal);
    for (var i = 0; i < n; i++) {
      for (var j = 0; j < st.normal; j++) s.players[i].hand.push(normal.pop());
      for (j = 0; j < r.startCalm && calms.length; j++) s.players[i].hand.push(calms.pop());
    }
    s.removed = [];
    var pile = normal.slice();
    for (i = 0; i < panics.length; i++) (i < st.panic ? pile : s.removed).push(panics[i]);
    for (i = 0; i < calms.length; i++) (i < st.calmBack ? pile : s.removed).push(calms[i]);
    s.draw = shuffle(s, pile);
    s.discard = [];
    s.total = all.length;
    s.turn = Math.floor(rnd(s) * n);
    s.turns = 1;
    s.dir = 1;
    s.phase = 'play';
    s.react = null; s.give = null; s.fate = null; s.dig = null; s.bury = null; s.panic = null;
    s.know = ps.map(function () { return []; });     // 每人私下知道的牌堆頂（id，最上面在前）
    s.seen = ps.map(function () { return null; });   // 每人最近一次透視到的牌 { target, k, at }
    s.lastFn = null;
    s.lastBury = null;     // 公開：誰在第幾回合埋過牌（不含位置）
    s.calmUsed = ps.map(function () { return 0; });
    s.winner = -1; s.place = []; s.turnNo = 1;
    s.stats = { calm: zeros(n), nope: zeros(n), fn: zeros(n), combos: ps.map(function () { return {}; }), maxCalm: zeros(n), drawn: zeros(n), noCalmWin: false };
    ps.forEach(function (_, k) { noteCalm(s, k); });
    s.log = [];
    return s;
  }
  function zeros(n) { var a = []; for (var i = 0; i < n; i++) a.push(0); return a; }
  function noteCalm(s, i) { var n = count(s.players[i].hand, 'calm'); if (n > s.stats.maxCalm[i]) s.stats.maxCalm[i] = n; }
  function count(h, k) { var n = 0; for (var i = 0; i < h.length; i++) if (h[i].k === k) n++; return n; }
  function find(h, id) { for (var i = 0; i < h.length; i++) if (h[i].id === id) return i; return -1; }
  function takeKind(h, k) { for (var i = 0; i < h.length; i++) if (h[i].k === k) return h.splice(i, 1)[0]; return null; }
  function alive(s) { var o = []; s.players.forEach(function (p, i) { if (p.alive) o.push(i); }); return o; }
  function nextAlive(s, i, dir) {
    var n = s.players.length, d = dir || s.dir;
    for (var k = 1; k <= n; k++) { var j = ((i + d * k) % n + n) % n; if (s.players[j].alive) return j; }
    return i;
  }
  function clone(x) { return JSON.parse(JSON.stringify(x)); }
  function panicsInDraw(s) { return count(s.draw, 'panic'); }
  /** 知道的牌堆頂：id 陣列，null＝那個位置不知道；尾巴的 null 沒意義，砍掉 */
  function trimKnow(kn) { while (kn.length && kn[kn.length - 1] === null) kn.pop(); return kn; }

  // ───────── 回合 ─────────
  function startTurn(s, i, turns, ev) {
    s.turn = i; s.turns = Math.max(1, turns | 0); s.turnNo++;
    s.phase = 'play';
    ev.push({ e: 'turn', p: i, turns: s.turns });
  }
  /** 結束目前玩家的一個回合（抽完牌或拒絕營業） */
  function endOne(s, ev) {
    s.turns--;
    if (s.turns > 0) { s.turnNo++; s.phase = 'play'; ev.push({ e: 'again', p: s.turn, turns: s.turns }); return; }
    startTurn(s, nextAlive(s, s.turn), 1, ev);
  }
  /** 暴走：把回合丟給 j，要進行 n 個（疊加規則下：被暴走的人再暴走＝剩下回合＋2） */
  function attack(s, i, j, ev) {
    var n = s.rules.stack && s.turns > 1 ? s.turns + 2 : 2;
    ev.push({ e: 'attacked', p: i, target: j, turns: n });
    startTurn(s, j, n, ev);
  }

  // ───────── 抽牌與失控 ─────────
  function drawCard(s, i, fromBottom, ev) {
    if (!s.draw.length) { ev.push({ e: 'dry', p: i }); endOne(s, ev); return; }
    var cd = fromBottom ? s.draw.pop() : s.draw.shift();
    s.stats.drawn[i]++;
    // 大家知道的牌堆頂要跟著移動
    s.know.forEach(function (kn, k) {
      if (!kn.length) return;
      if (fromBottom) { if (kn.length > s.draw.length) s.know[k] = kn.slice(0, s.draw.length); }
      else if (kn[0] === cd.id || kn[0] === null) { kn.shift(); trimKnow(kn); } else s.know[k] = [];
    });
    if (cd.k === 'panic') {
      s.phase = 'panic'; s.panic = { by: i, id: cd.id, card: cd };
      ev.push({ e: 'panic', p: i, id: cd.id, bottom: !!fromBottom, hasCalm: count(s.players[i].hand, 'calm') > 0 });
      return;
    }
    s.players[i].hand.push(cd); noteCalm(s, i);
    ev.push({ e: 'draw', p: i, bottom: !!fromBottom, secret: { card: cd }, to: [i] });
    endOne(s, ev);
  }
  function useCalm(s, i, ev) {
    var h = s.players[i].hand, cd = takeKind(h, 'calm');
    if (!cd) return false;
    s.discard.push(cd); s.calmUsed[i]++; s.stats.calm[i]++;
    var pc = s.panic.card; s.panic = null;
    s.phase = 'bury'; s.bury = { by: i, card: pc };
    ev.push({ e: 'calm', p: i, id: cd.id });
    return true;
  }
  function eliminate(s, i, ev) {
    var p = s.players[i], pc = s.panic && s.panic.card;
    s.panic = null;
    if (p.lives > 0 && pc) {
      // 九命：扣一條命，失控貓咪隨機回到牌堆
      p.lives--;
      var pos = Math.floor(rnd(s) * (s.draw.length + 1));
      s.draw.splice(pos, 0, pc);
      s.know.forEach(function (_, k) { s.know[k] = []; });
      ev.push({ e: 'life', p: i, left: p.lives });
      s.phase = 'play';
      endOne(s, ev);
      return;
    }
    if (pc) s.removed.push(pc);
    p.alive = false;
    while (p.hand.length) s.removed.push(p.hand.pop());
    s.place.unshift(i);
    s.know[i] = [];
    ev.push({ e: 'out', p: i });
    var al = alive(s);
    if (al.length <= 1) { win(s, al[0], ev); return; }
    s.phase = 'play';
    if (s.turn === i) startTurn(s, nextAlive(s, i), 1, ev);
  }
  function win(s, i, ev) {
    s.winner = i; s.phase = 'over';
    if (s.place[0] !== i) s.place.unshift(i);
    if (s.stats.calm[i] === 0) s.stats.noCalmWin = true;
    ev.push({ e: 'win', p: i });
  }

  // ───────── 出牌 ─────────
  /** 檢查一張功能牌的參數，回傳要放進反應窗的效果；不合法回傳字串錯誤碼 */
  function effectOf(s, i, kind, a) {
    var eff = { k: kind };
    if (kind === 'clone') {
      if (!s.lastFn) return 'noCopy';
      eff.copy = s.lastFn;
      kind = s.lastFn;
    }
    if (NEEDS_TARGET[kind]) {
      var t = a.target == null ? -1 : a.target | 0;
      if (t === i || !s.players[t] || !s.players[t].alive) return 'badTarget';
      if (kind === 'favor' && !s.players[t].hand.length) return 'emptyTarget';
      eff.target = t;
    }
    return eff;
  }
  function play(s, i, a, ev) {
    if (s.phase !== 'play' || s.turn !== i) return 'notYourTurn';
    var h = s.players[i].hand, at = find(h, a.id);
    if (at < 0) return 'noCard';
    var cd = h[at];
    if (!ACTIVE[cd.k]) return cd.k === 'calm' ? 'calmOnlyInPanic' : cd.k === 'nope' ? 'nopeOnlyReact' : CATS.indexOf(cd.k) >= 0 ? 'catNeedsCombo' : 'cantPlay';
    var eff = effectOf(s, i, cd.k, a);
    if (typeof eff === 'string') return eff;
    h.splice(at, 1); s.discard.push(cd);
    s.stats.fn[i]++;
    s.phase = 'react';
    s.react = { by: i, kind: cd.k, ids: [cd.id], eff: eff, chain: [] };
    ev.push({ e: 'play', p: i, k: cd.k, id: cd.id, target: eff.target, copy: eff.copy });
    return null;
  }
  function combo(s, i, a, ev) {
    if (s.phase !== 'play' || s.turn !== i) return 'notYourTurn';
    var h = s.players[i].hand, ids = a.ids || [], cards = [], seen = {};
    for (var k = 0; k < ids.length; k++) {
      var at = find(h, ids[k]); if (at < 0 || seen[ids[k]]) return 'noCard';
      seen[ids[k]] = 1; cards.push(h[at]);
    }
    var kinds = cards.map(function (c) { return c.k; });
    if (kinds.some(function (k) { return CATS.indexOf(k) < 0; })) return 'notCats';
    var same = kinds.every(function (k) { return k === kinds[0]; }), eff;
    if (cards.length === 2 && same) eff = { k: 'pair', cat: kinds[0] };
    else if (cards.length === 3 && same) {
      if (KINDS.indexOf(a.name) < 0) return 'needName';
      eff = { k: 'triple', cat: kinds[0], name: a.name };
    } else if (cards.length === 5 && uniq(kinds).length === 5) eff = { k: 'five' };
    else return 'badCombo';
    if (eff.k !== 'five') {
      var t = a.target == null ? -1 : a.target | 0;
      if (t === i || !s.players[t] || !s.players[t].alive) return 'badTarget';
      if (!s.players[t].hand.length) return 'emptyTarget';
      eff.target = t;
    }
    cards.forEach(function (c) { h.splice(find(h, c.id), 1); s.discard.push(c); });
    var ck = s.stats.combos[i]; ck[eff.k] = (ck[eff.k] || 0) + 1;
    s.phase = 'react';
    s.react = { by: i, kind: eff.k, ids: ids.slice(), eff: eff, chain: [], combo: true };
    ev.push({ e: 'combo', p: i, k: eff.k, cat: eff.cat, ids: ids.slice(), target: eff.target, name: eff.name });
    return null;
  }
  function uniq(a) { var o = [], m = {}; a.forEach(function (x) { if (!m[x]) { m[x] = 1; o.push(x); } }); return o; }

  /** 反應窗結束：奇數張反制＝取消，偶數＝生效 */
  function resolve(s, ev) {
    var R = s.react; s.react = null; s.phase = 'play';
    var cancelled = R.chain.length % 2 === 1;
    ev.push({ e: 'resolve', p: R.by, k: R.kind, cancelled: cancelled, nopes: R.chain.length });
    if (cancelled) return;
    var eff = R.eff, i = R.by, k = eff.copy || eff.k;
    if (COPYABLE[eff.k]) s.lastFn = eff.k;
    switch (k) {
      case 'zoom': attack(s, i, nextAlive(s, i), ev); break;
      case 'target': attack(s, i, eff.target, ev); break;
      case 'dayoff': ev.push({ e: 'dayoff', p: i }); endOne(s, ev); break;
      case 'reverse': s.dir = -s.dir; ev.push({ e: 'reverse', p: i, dir: s.dir }); endOne(s, ev); break;
      case 'vision': {
        var top = s.draw.slice(0, 3), old = s.know[i];
        s.know[i] = top.map(function (c) { return c.id; }).concat(old.slice(top.length));
        ev.push({ e: 'vision', p: i, n: top.length, secret: { cards: clone(top) }, to: [i] });
        break;
      }
      case 'shuffle':
        shuffle(s, s.draw); s.know.forEach(function (_, j) { s.know[j] = []; });
        ev.push({ e: 'shuffled', p: i });
        break;
      case 'favor':
        if (!s.players[eff.target].alive || !s.players[eff.target].hand.length) { ev.push({ e: 'fizzle', p: i, k: k }); break; }
        s.phase = 'give'; s.give = { from: eff.target, to: i };
        ev.push({ e: 'favorAsk', p: i, target: eff.target });
        break;
      case 'bottom': ev.push({ e: 'bottom', p: i }); drawCard(s, i, true, ev); break;
      case 'fate': {
        var t3 = s.draw.slice(0, 3);
        if (!t3.length) { ev.push({ e: 'fizzle', p: i, k: k }); break; }
        s.phase = 'fate'; s.fate = { by: i, ids: t3.map(function (c) { return c.id; }) };
        s.know[i] = s.fate.ids.concat(s.know[i].slice(t3.length));
        ev.push({ e: 'fateOpen', p: i, n: t3.length, secret: { cards: clone(t3) }, to: [i] });
        break;
      }
      case 'xray': {
        var th = s.players[eff.target].hand;
        if (!th.length) { ev.push({ e: 'fizzle', p: i, k: k }); break; }
        var pick = th[Math.floor(rnd(s) * th.length)];
        s.seen[i] = { target: eff.target, k: pick.k, id: pick.id, at: s.turnNo };
        ev.push({ e: 'xray', p: i, target: eff.target, secret: { card: clone(pick) }, to: [i] });
        break;
      }
      case 'pair': {
        var ph = s.players[eff.target].hand;
        if (!ph.length) { ev.push({ e: 'fizzle', p: i, k: k }); break; }
        var cd = ph.splice(Math.floor(rnd(s) * ph.length), 1)[0];
        s.players[i].hand.push(cd); noteCalm(s, i);
        ev.push({ e: 'steal', p: i, target: eff.target, secret: { card: clone(cd) }, to: [i, eff.target] });
        break;
      }
      case 'triple': {
        var got = takeKind(s.players[eff.target].hand, eff.name);
        if (got) { s.players[i].hand.push(got); noteCalm(s, i); ev.push({ e: 'took', p: i, target: eff.target, name: eff.name, card: clone(got) }); }
        else ev.push({ e: 'miss', p: i, target: eff.target, name: eff.name });
        break;
      }
      case 'five':
        if (!digPool(s).length) { ev.push({ e: 'fizzle', p: i, k: k }); break; }
        s.phase = 'dig'; s.dig = { by: i };
        ev.push({ e: 'digOpen', p: i });
        break;
    }
  }
  function digPool(s) { return s.discard.filter(function (c) { return c.k !== 'panic'; }); }

  function bury(s, i, pos, ev) {
    var B = s.bury, n = s.draw.length;
    pos = pos == null || pos < 0 ? Math.floor(rnd(s) * (n + 1)) : Math.min(n, Math.max(0, pos | 0));
    s.draw.splice(pos, 0, B.card);
    // 埋牌的人知道位置；其他人先前看過的順序不再可信
    s.know.forEach(function (kn, k) {
      if (k !== i) { s.know[k] = []; return; }
      if (pos <= kn.length) kn.splice(pos, 0, B.card.id);
      else if (pos <= 40) { while (kn.length < pos) kn.push(null); kn.push(B.card.id); }
    });
    s.bury = null; s.phase = 'play';
    s.lastBury = { by: i, turnNo: s.turnNo, size: n + 1 };
    ev.push({ e: 'buried', p: i, secret: { pos: pos, of: n + 1 }, to: [i] });
    endOne(s, ev);
  }

  // ───────── apply ─────────
  function apply(s, seat, a) {
    var ev = [], err = null;
    if (!a || !a.t) return { ok: false, code: 'badAction', events: ev };
    if (s.phase === 'over') return { ok: false, code: 'over', events: ev };
    var sys = a.t === 'resolve' || a.t === 'timeout';
    if (!sys && (seat < 0 || !s.players[seat] || !s.players[seat].alive)) return { ok: false, code: 'notAlive', events: ev };
    switch (a.t) {
      case 'draw':
        if (s.phase !== 'play' || s.turn !== seat) err = 'notYourTurn'; else drawCard(s, seat, false, ev);
        break;
      case 'play': err = play(s, seat, a, ev); break;
      case 'combo': err = combo(s, seat, a, ev); break;
      case 'nope': {
        if (s.phase !== 'react') { err = 'noWindow'; break; }
        var R = s.react, last = R.chain.length ? R.chain[R.chain.length - 1].by : R.by;
        if (last === seat) { err = 'ownCard'; break; }
        var cd = takeKind(s.players[seat].hand, 'nope');
        if (!cd) { err = 'noNope'; break; }
        s.discard.push(cd); R.chain.push({ by: seat, id: cd.id }); s.stats.nope[seat]++;
        ev.push({ e: 'nope', p: seat, id: cd.id, n: R.chain.length, cancels: R.chain.length % 2 === 1 });
        break;
      }
      case 'calm':
        if (s.phase !== 'panic' || s.panic.by !== seat) { err = 'noPanic'; break; }
        if (!useCalm(s, seat, ev)) err = 'noCalm';
        break;
      case 'accept':
        if (s.phase !== 'panic' || s.panic.by !== seat) { err = 'noPanic'; break; }
        if (count(s.players[seat].hand, 'calm')) { err = 'mustCalm'; break; }
        eliminate(s, seat, ev);
        break;
      case 'bury':
        if (s.phase !== 'bury' || s.bury.by !== seat) { err = 'noBury'; break; }
        bury(s, seat, a.pos, ev);
        break;
      case 'give': {
        if (s.phase !== 'give' || s.give.from !== seat) { err = 'noGive'; break; }
        var gh = s.players[seat].hand, gi = find(gh, a.id);
        if (gi < 0) { err = 'noCard'; break; }
        var g = gh.splice(gi, 1)[0], to = s.give.to;
        s.players[to].hand.push(g); noteCalm(s, to);
        s.give = null; s.phase = 'play';
        ev.push({ e: 'gave', p: seat, target: to, secret: { card: clone(g) }, to: [seat, to] });
        break;
      }
      case 'arrange': {
        if (s.phase !== 'fate' || s.fate.by !== seat) { err = 'noFate'; break; }
        var ids = s.fate.ids, ord = a.order || ids;
        if (ord.length !== ids.length || ord.some(function (x) { return ids.indexOf(x) < 0; }) || uniq(ord).length !== ids.length) { err = 'badOrder'; break; }
        var head = ord.map(function (id) { return s.draw[find(s.draw, id)]; });
        s.draw.splice(0, ids.length);
        s.draw = head.concat(s.draw);
        s.know.forEach(function (_, k) { s.know[k] = k === seat ? ord.slice() : []; });
        s.fate = null; s.phase = 'play';
        ev.push({ e: 'arranged', p: seat });
        break;
      }
      case 'dig': {
        if (s.phase !== 'dig' || s.dig.by !== seat) { err = 'noDig'; break; }
        var di = find(s.discard, a.id);
        if (di < 0 || s.discard[di].k === 'panic') { err = 'badDig'; break; }
        var dc = s.discard.splice(di, 1)[0];
        s.players[seat].hand.push(dc); noteCalm(s, seat);
        s.dig = null; s.phase = 'play';
        ev.push({ e: 'dug', p: seat, card: clone(dc) });
        break;
      }
      case 'resolve':
        if (seat !== -1) { err = 'systemOnly'; break; }
        if (s.phase !== 'react') { err = 'noWindow'; break; }
        resolve(s, ev);
        break;
      case 'timeout':
        if (seat !== -1) { err = 'systemOnly'; break; }
        timeout(s, ev);
        break;
      default: err = 'badAction';
    }
    if (err) return { ok: false, code: err, events: [] };
    if (s.phase !== 'over' && s.turnNo > s.rules.turnCap) stalemate(s, ev);
    s.log.push.apply(s.log, ev.map(function (e) { return pub(e); }));
    if (s.log.length > 400) s.log.splice(0, s.log.length - 400);
    return { ok: true, events: ev };
  }
  function pub(e) { var o = {}, k; for (k in e) if (k !== 'secret' && k !== 'to') o[k] = e[k]; return o; }
  /** 步數到上限（理論上不會發生）：手牌最多的人獲勝 */
  function stalemate(s, ev) {
    var al = alive(s), best = al[0];
    al.forEach(function (i) { if (s.players[i].hand.length > s.players[best].hand.length) best = i; });
    ev.push({ e: 'stalemate' });
    al.forEach(function (i) { if (i !== best) { s.players[i].alive = false; s.place.unshift(i); } });
    win(s, best, ev);
  }
  function timeout(s, ev) {
    ev.push({ e: 'timeout', phase: s.phase });
    switch (s.phase) {
      case 'play': drawCard(s, s.turn, false, ev); break;
      case 'react': resolve(s, ev); break;
      case 'panic': if (!useCalm(s, s.panic.by, ev)) eliminate(s, s.panic.by, ev); break;
      case 'bury': bury(s, s.bury.by, -1, ev); break;
      case 'give': {
        var g = s.give, gh = s.players[g.from].hand;
        var cd = gh.splice(Math.floor(rnd(s) * gh.length), 1)[0];
        s.players[g.to].hand.push(cd); noteCalm(s, g.to);
        s.give = null; s.phase = 'play';
        ev.push({ e: 'gave', p: g.from, target: g.to, secret: { card: clone(cd) }, to: [g.from, g.to] });
        break;
      }
      case 'fate': s.know[s.fate.by] = s.fate.ids.slice(); s.fate = null; s.phase = 'play'; ev.push({ e: 'arranged', p: s.turn, kept: true }); break;
      case 'dig': {
        var pool = digPool(s), dc = pool[Math.floor(rnd(s) * pool.length)];
        s.discard.splice(find(s.discard, dc.id), 1); s.players[s.dig.by].hand.push(dc);
        ev.push({ e: 'dug', p: s.dig.by, card: clone(dc) });
        s.dig = null; s.phase = 'play';
        break;
      }
    }
  }

  // ───────── 給畫面與 AI ─────────
  /** 目前「該誰動」：出牌期是輪到的人；其他階段是被要求動作的那位；反應窗回傳 −1（誰都可以反制） */
  function actor(s) {
    switch (s.phase) {
      case 'play': return s.turn;
      case 'panic': return s.panic.by;
      case 'bury': return s.bury.by;
      case 'give': return s.give.from;
      case 'fate': return s.fate.by;
      case 'dig': return s.dig.by;
      default: return -1;
    }
  }
  function reactors(s) {
    if (s.phase !== 'react') return [];
    var R = s.react, last = R.chain.length ? R.chain[R.chain.length - 1].by : R.by, out = [];
    s.players.forEach(function (p, i) { if (p.alive && i !== last && count(p.hand, 'nope')) out.push(i); });
    return out;
  }
  function legal(s, i) {
    var out = [], p = s.players[i];
    if (!p || !p.alive || s.phase === 'over') return out;
    var h = p.hand, others = alive(s).filter(function (j) { return j !== i; });
    switch (s.phase) {
      case 'play':
        if (s.turn !== i) return out;
        out.push({ t: 'draw' });
        var done = {};
        h.forEach(function (cd) {
          if (!ACTIVE[cd.k] || done[cd.k]) return;
          done[cd.k] = 1;
          var k = cd.k === 'clone' ? s.lastFn : cd.k;
          if (!k) return;
          if (NEEDS_TARGET[k]) others.forEach(function (t) { if (k !== 'favor' || s.players[t].hand.length) out.push({ t: 'play', id: cd.id, target: t }); });
          else out.push({ t: 'play', id: cd.id });
        });
        var by = {};
        h.forEach(function (cd) { if (CATS.indexOf(cd.k) >= 0) (by[cd.k] = by[cd.k] || []).push(cd.id); });
        Object.keys(by).forEach(function (k) {
          var ids = by[k];
          others.forEach(function (t) {
            if (!s.players[t].hand.length) return;
            if (ids.length >= 2) out.push({ t: 'combo', ids: ids.slice(0, 2), target: t });
            if (ids.length >= 3) out.push({ t: 'combo', ids: ids.slice(0, 3), target: t, needName: true });
          });
        });
        if (Object.keys(by).length === 5) out.push({ t: 'combo', ids: CATS.map(function (k) { return by[k][0]; }) });
        break;
      case 'react': if (reactors(s).indexOf(i) >= 0) out.push({ t: 'nope' }); break;
      case 'panic': if (s.panic.by === i) out.push(count(h, 'calm') ? { t: 'calm' } : { t: 'accept' }); break;
      case 'bury': if (s.bury.by === i) out.push({ t: 'bury', max: s.draw.length }); break;
      case 'give': if (s.give.from === i) h.forEach(function (cd) { out.push({ t: 'give', id: cd.id }); }); break;
      case 'fate': if (s.fate.by === i) out.push({ t: 'arrange', ids: s.fate.ids.slice() }); break;
      case 'dig': if (s.dig.by === i) digPool(s).forEach(function (cd) { out.push({ t: 'dig', id: cd.id }); }); break;
    }
    return out;
  }
  function kindOf(s, id) {
    var i = find(s.draw, id); if (i >= 0) return s.draw[i].k;
    return null;
  }
  /** 這個席位看得到的局面 */
  function view(s, i) {
    var me = s.players[i], R = s.react;
    var v = {
      me: i, phase: s.phase, turn: s.turn, turns: s.turns, dir: s.dir, turnNo: s.turnNo, actor: actor(s),
      n: s.players.length, rules: clone(s.rules),
      players: s.players.map(function (p, k) { return { name: p.name, alive: p.alive, count: p.hand.length, lives: p.lives, calmUsed: s.calmUsed[k] }; }),
      hand: me ? clone(me.hand) : [],
      drawCount: s.draw.length, panics: panicsInDraw(s),
      discard: s.discard.map(function (c) { return { id: c.id, k: c.k }; }),
      removedCount: s.removed.length,
      lastFn: s.lastFn, lastBury: s.lastBury ? clone(s.lastBury) : null,
      react: R ? { by: R.by, kind: R.kind, eff: { k: R.eff.k, copy: R.eff.copy, target: R.eff.target, name: R.eff.name, cat: R.eff.cat }, chain: R.chain.map(function (c) { return c.by; }) } : null,
      give: s.give ? { from: s.give.from, to: s.give.to } : null,
      panic: s.panic ? { by: s.panic.by } : null,
      bury: s.bury ? { by: s.bury.by, max: s.draw.length } : null,
      fate: s.fate ? { by: s.fate.by } : null,
      dig: s.dig ? { by: s.dig.by } : null,
      know: [], seen: null, winner: s.winner, place: s.place.slice()
    };
    if (i >= 0 && me) {
      v.know = s.know[i].map(function (id) { return id == null ? null : { id: id, k: kindOf(s, id) }; });
      v.seen = s.seen[i] ? clone(s.seen[i]) : null;
      if (s.fate && s.fate.by === i) v.fate.cards = s.fate.ids.map(function (id) { return { id: id, k: kindOf(s, id) }; });
      if (s.dig && s.dig.by === i) v.dig.pool = digPool(s).map(function (c) { return { id: c.id, k: c.k }; });
    }
    return v;
  }
  /** 事件裡的祕密只給該看的人 */
  function redact(e, seat) {
    if (!e.secret) return e;
    if (e.to && e.to.indexOf(seat) >= 0) { var o = pub(e), k; for (k in e.secret) o[k] = e.secret[k]; return o; }
    return pub(e);
  }

  return {
    CATS: CATS, BASIC: BASIC, ORIG: ORIG, KINDS: KINDS, COUNT: COUNT, ZH: ZH, EN: EN, ACTIVE: ACTIVE, COPYABLE: COPYABLE, NEEDS_TARGET: NEEDS_TARGET,
    RULES: RULES, MODES: MODES, mergeRules: mergeRules, deckCounts: deckCounts, setup: setup,
    create: create, apply: apply, legal: legal, view: view, redact: redact, reactors: reactors, actor: actor, nextAlive: nextAlive,
    clone: clone
  };
});

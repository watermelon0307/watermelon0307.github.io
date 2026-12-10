/* 餘溫卡牌俱樂部 · C01 虹色失序 CHROMATIC CHAOS —— 規則引擎（os/chroma-engine.js）
 * 一般 <script>：window.ChromaEngine；Node 可以 require。純資料、不碰 DOM、不碰 Math.random（自己帶種子亂數，存在局面裡，可以存檔續玩）。
 *
 * 一副 108 張：四色（緋紅 crimson、蒼藍 azure、翠綠 verdant、琥珀 amber）0–9 各兩張（80）
 *   ＋五種有色功能牌各四色一張（20）：時序逆流 rev、靜默結界 seal、鏡面折射 mirror、色彩交換 swap、雙重幻彩 double
 *   ＋兩種無色萬象牌各四張（8）：虹色裂隙 rift（指定顏色）、虹色共鳴 echo（指定顏色＋全員各選一張往下傳）。
 *   混沌模式再加一份功能牌（136 張）；7 人以上用兩副（216 張，混沌再加一份功能牌）。關掉「允許色彩交換」時拿掉交換牌。
 *
 * 出牌：同色、同數字、或同種功能符號；萬象牌隨時能出。也可以不出改抽一張：抽到能出的可以馬上出，或留著結束回合。
 * 色彩共鳴：場上連續 N 張（預設 3，共鳴模式 2）同一有效顏色 → 下一位行動的玩家拿到「共鳴權」，當回合二選一：
 *   共鳴連擊（這回合出完牌可以再出一張）／共鳴轉色（重新指定場上顏色）。用了或回合結束就沒了；萬象牌改色會把計數歸零。
 * 虹色宣言：出完牌只剩一張 → 開一個宣言窗（秒數由畫面那邊計，這裡只收 call／lapse／catch 三個動作）。
 *   時間內 call 就安全；時間到（lapse）還沒宣言，在輪回 TA 之前被別人 catch → 抽兩張懲罰牌。
 * 勝利：清空手牌、而且這張牌的效果結算完（虹色共鳴傳完牌還是 0 張才算）。2V2 由隊伍獲勝。
 *
 * API
 *   create({ players:[{ id, name, team? }], rules?, seed? }) → state
 *   apply(state, seat, action) → { ok, code?, events:[…] }      會直接改 state
 *       action.t：play { id, color?, target? }｜draw｜pass（抽到能出的牌但不出）｜end（雙重幻彩／共鳴連擊的額外一張不出了）
 *                 combo（用共鳴權：連擊）｜tint { color }（用共鳴權：轉色）｜pick { id }（虹色共鳴時選要傳的牌）
 *                 call（宣言）｜catch { target }（指出沒宣言的人）
 *       系統動作（seat 傳 -1）：lapse { target }（宣言時間到）｜timeout（目前這位逾時：代抽／代選／結束）
 *   legal(state, seat) → 目前能做的動作（給畫面高亮與 AI）
 *   view(state, seat) → 這個席位看得到的局面（別人只有張數；AI 只能拿這個）
 *   playable(state, card) → bool；deck(rules) → 一副牌的牌面；RULES、MODES、COLORS、KINDS、ZH
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ChromaEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var COLORS = ['crimson', 'azure', 'verdant', 'amber'];
  var FN = ['rev', 'seal', 'mirror', 'swap', 'double'];
  var WILD = ['rift', 'echo'];
  var KINDS = ['num'].concat(FN, WILD);
  var COPYABLE = { rev: 1, seal: 1, swap: 1, double: 1 };
  var ZH = {
    crimson: '緋紅', azure: '蒼藍', verdant: '翠綠', amber: '琥珀',
    num: '數字', rev: '時序逆流', seal: '靜默結界', mirror: '鏡面折射', swap: '色彩交換', double: '雙重幻彩', rift: '虹色裂隙', echo: '虹色共鳴'
  };
  var EN = { crimson: 'CRIMSON', azure: 'AZURE', verdant: 'VERDANT', amber: 'AMBER', rev: 'TIME REVERSE', seal: 'SILENT SEAL', mirror: 'MIRROR REFLECTION', swap: 'COLOR EXCHANGE', double: 'DOUBLE PRISM', rift: 'CHROMATIC RIFT', echo: 'RAINBOW RESONANCE' };
  var HEX = { crimson: '#D94359', azure: '#487BD9', verdant: '#43AD85', amber: '#E9B84D' };

  var RULES = { hand: 7, resonance: true, resN: 3, call: true, swap: true, chaos: false, teams: false, decks: 0, turnCap: 900 };
  // 模式：只是預設規則（畫面上還能再調）；timer 給畫面用（秒，0＝不限）
  var MODES = {
    classic: { zh: '經典模式', sub: '標準 108 張卡牌', rules: {}, timer: 20, players: [2, 10], def: 4 },
    speed: { zh: '極速模式', sub: '初始五張・每回合十秒', rules: { hand: 5 }, timer: 10, players: [2, 10], def: 4 },
    chaos: { zh: '混沌模式', sub: '功能牌加倍出現', rules: { chaos: true }, timer: 20, players: [2, 10], def: 4 },
    resonance: { zh: '共鳴模式', sub: '兩張同色就觸發共鳴', rules: { resN: 2 }, timer: 20, players: [2, 10], def: 4 },
    team: { zh: '雙人合作', sub: '2V2 組隊・隊友坐對面', rules: { teams: true }, timer: 20, players: [4, 4], def: 4 },
    brawl: { zh: '大亂鬥', sub: '6～10 人多人對戰', rules: {}, timer: 15, players: [6, 10], def: 8 }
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
    o.hand = Math.max(1, Math.min(12, o.hand | 0));
    o.resN = Math.max(2, Math.min(5, o.resN | 0));
    o.decks = o.decks | 0;
    return o;
  }

  /** 一副牌的牌面（沒有 id） */
  function deck(rules, players) {
    var r = mergeRules(rules), out = [], copies = r.decks > 0 ? Math.min(3, r.decks) : (players > 6 ? 2 : 1);
    for (var d = 0; d < copies; d++) {
      COLORS.forEach(function (c) { for (var n = 0; n <= 9; n++) { out.push({ c: c, k: 'num', n: n }, { c: c, k: 'num', n: n }); } });
      var fnSets = r.chaos ? 2 : 1;
      for (var f = 0; f < fnSets; f++) {
        FN.forEach(function (k) { if (k === 'swap' && !r.swap) return; COLORS.forEach(function (c) { out.push({ c: c, k: k, n: -1 }); }); });
        WILD.forEach(function (k) { for (var i = 0; i < 4; i++) out.push({ c: null, k: k, n: -1 }); });
      }
    }
    return out;
  }

  function nActive(s) { return s.players.length; }
  function step(s, from, k) { var n = nActive(s); return (((from + s.dir * k) % n) + n) % n; }
  function top(s) { return s.discard[s.discard.length - 1]; }
  function hand(s, i) { return s.players[i].hand; }
  function find(h, id) { for (var i = 0; i < h.length; i++) if (h[i].id === id) return i; return -1; }
  function okColor(c) { return COLORS.indexOf(c) >= 0; }
  function teamOf(s, i) { return s.rules.teams ? (i % 2) : i; }

  /** 這張牌現在接不接得上（不管輪到誰、什麼階段） */
  function matches(s, card, strict) {
    var t = top(s);
    if (!t) return true;
    if (card.k === 'num') return card.c === s.color || (t.k === 'num' && t.n === card.n);
    if (WILD.indexOf(card.k) >= 0) return strict ? t.k === card.k : true;
    return card.c === s.color || t.k === card.k;
  }
  function playable(s, card) { return matches(s, card, s.phase === 'extra'); }

  function create(cfg) {
    cfg = cfg || {};
    var ps = (cfg.players || []).slice(0, 10);
    if (ps.length < 2) throw new Error('至少要兩位玩家');
    var rules = mergeRules(cfg.rules);
    if (rules.teams && ps.length !== 4) rules.teams = false;
    var s = {
      v: 1, rng: (cfg.seed >>> 0) || 20261210, rules: rules,
      players: ps.map(function (p, i) { return { id: String(p.id || ('p' + i)), name: String(p.name || ('玩家' + (i + 1))).slice(0, 20), team: rules.teams ? i % 2 : i, hand: [] }; }),
      draw: [], discard: [], color: null, dir: 1, turn: 0, phase: 'play',
      res: { color: null, n: 0 }, resRight: -1, comboArm: false, extra: 0, extraSrc: '', drawn: null, lastFn: null,
      pass: null, calls: {}, winner: -1, winTeam: -1, turnNo: 1, stall: 0, lacks: {}, log: [],
      stats: { plays: 0, res: {}, rev: {}, mirror: {}, maxHand: {}, calls: {}, caught: {} }
    };
    var faces = deck(rules, ps.length), id = 0;
    s.draw = shuffle(s, faces).map(function (f) { return { id: 'k' + (id++).toString(36), c: f.c, k: f.k, n: f.n }; });
    for (var r = 0; r < rules.hand; r++) for (var i = 0; i < ps.length; i++) s.players[i].hand.push(s.draw.pop());
    // 起始牌一定是數字牌：不是的話塞回牌堆中間再翻
    var guard = 0, first = s.draw.pop();
    while (first.k !== 'num' && guard++ < 200) { s.draw.splice(Math.floor(rnd(s) * s.draw.length), 0, first); first = s.draw.pop(); }
    s.discard.push(first); s.color = first.c; s.res = { color: first.c, n: 1 };
    s.turn = Math.floor(rnd(s) * ps.length);
    s.players.forEach(function (p, i) { s.stats.maxHand[i] = p.hand.length; });
    s.log.push({ e: 'start', top: pub(first), turn: s.turn });
    return s;
  }

  function pub(c) { return c ? { c: c.c, k: c.k, n: c.n } : null; }

  // 從牌堆抽 n 張：抽完就把棄牌堆（留最上面那張）洗回去
  function drawN(s, i, n, ev) {
    var got = [];
    for (var k = 0; k < n; k++) {
      if (!s.draw.length) {
        if (s.discard.length <= 1) break;
        var keep = s.discard.pop(); s.draw = shuffle(s, s.discard); s.discard = [keep];
        ev.push({ e: 'shuffle', n: s.draw.length });
      }
      var c = s.draw.pop(); hand(s, i).push(c); got.push(c);
    }
    if (hand(s, i).length > 1 && s.calls[i]) delete s.calls[i];
    if ((s.stats.maxHand[i] || 0) < hand(s, i).length) s.stats.maxHand[i] = hand(s, i).length;
    return got;
  }

  function legal(s, i) {
    var out = [];
    if (s.winner >= 0) return out;
    var c = s.calls[i];
    if (c && c.st === 'open') out.push({ t: 'call' });
    Object.keys(s.calls).forEach(function (k) { if (+k !== i && s.calls[k].st === 'missed') out.push({ t: 'catch', target: +k }); });
    if (s.phase === 'pass') {
      if (s.pass.need[i] && !(i in s.pass.picks)) hand(s, i).forEach(function (cd) { out.push({ t: 'pick', id: cd.id }); });
      return out;
    }
    if (i !== s.turn) return out;
    var h = hand(s, i);
    if (s.phase === 'drawn') {
      var d = h[find(h, s.drawn)];
      if (d && playable(s, d)) out.push({ t: 'play', id: d.id, wild: WILD.indexOf(d.k) >= 0, target: d.k === 'swap' || (d.k === 'mirror' && s.lastFn === 'swap') });
      out.push({ t: 'pass' });
      return out;
    }
    h.forEach(function (cd) { if (playable(s, cd)) out.push({ t: 'play', id: cd.id, wild: WILD.indexOf(cd.k) >= 0, target: cd.k === 'swap' || (cd.k === 'mirror' && s.lastFn === 'swap') }); });
    if (s.phase === 'extra') out.push({ t: 'end' });
    else {
      out.push({ t: 'draw' });
      if (s.resRight === i && !s.comboArm) { out.push({ t: 'combo' }); out.push({ t: 'tint' }); }
    }
    return out;
  }

  function fail(code) { return { ok: false, code: code, events: [] }; }

  function apply(s, i, a) {
    if (!a || typeof a.t !== 'string') return fail('INVALID');
    if (s.winner >= 0) return fail('OVER');
    var ev = [];
    switch (a.t) {
      case 'call': return doCall(s, i, ev);
      case 'catch': return doCatch(s, i, a.target | 0, ev);
      case 'lapse': {
        var c = s.calls[a.target];
        if (!c || c.st !== 'open') return fail('NO_CALL');
        c.st = 'missed'; ev.push({ e: 'lapse', p: a.target | 0 });
        return { ok: true, events: ev };
      }
      case 'pick': return doPick(s, i, a.id, ev);
      case 'timeout': return doTimeout(s, ev);
    }
    if (s.phase === 'pass') return fail('PASSING');
    if (i !== s.turn) return fail('WRONG_TURN');
    var h = hand(s, i);
    if (a.t === 'play') {
      var at = find(h, a.id); if (at < 0) return fail('NO_CARD');
      var card = h[at];
      if (s.phase === 'drawn' && card.id !== s.drawn) return fail('ONLY_DRAWN');
      if (!playable(s, card)) return fail('ILLEGAL');
      var wild = WILD.indexOf(card.k) >= 0;
      if (wild && !okColor(a.color)) return fail('NEED_COLOR');
      var eff = card.k === 'mirror' ? (s.lastFn || '') : card.k;
      var tgt = -1;
      if (eff === 'swap') {
        tgt = a.target == null ? -1 : a.target | 0;
        if (tgt === i || tgt < 0 || tgt >= nActive(s)) return fail('NEED_TARGET');
      }
      return doPlay(s, i, at, card, wild ? a.color : card.c, eff, tgt, ev);
    }
    if (a.t === 'draw') {
      if (s.phase !== 'play') return fail('ILLEGAL');
      var cur = s.color;
      var got = drawN(s, i, 1, ev);
      s.lacks[i] = s.lacks[i] || {}; s.lacks[i][cur] = s.turnNo;
      ev.push({ e: 'draw', p: i, n: got.length, cards: got.map(function (x) { return x.id; }) });
      if (!got.length) { s.stall++; ev.push({ e: 'dry', p: i }); return endTurn(s, i, false, ev); }
      s.stall = 0;
      if (playable(s, got[0])) { s.phase = 'drawn'; s.drawn = got[0].id; ev.push({ e: 'drawn', p: i, can: true }); return { ok: true, events: ev }; }
      return endTurn(s, i, false, ev);
    }
    if (a.t === 'pass') { if (s.phase !== 'drawn') return fail('ILLEGAL'); return endTurn(s, i, false, ev); }
    if (a.t === 'end') { if (s.phase !== 'extra') return fail('ILLEGAL'); ev.push({ e: 'endExtra', p: i }); return endTurn(s, i, s._skip, ev); }
    if (a.t === 'combo') {
      if (s.phase !== 'play' || s.resRight !== i || s.comboArm) return fail('NO_RIGHT');
      s.comboArm = true; s.resRight = -1; s.stats.res[i] = (s.stats.res[i] || 0) + 1;
      ev.push({ e: 'combo', p: i });
      return { ok: true, events: ev };
    }
    if (a.t === 'tint') {
      if (s.phase !== 'play' || s.resRight !== i || s.comboArm) return fail('NO_RIGHT');
      if (!okColor(a.color)) return fail('NEED_COLOR');
      s.color = a.color; s.res = { color: a.color, n: 0 }; s.resRight = -1; s.stats.res[i] = (s.stats.res[i] || 0) + 1;
      ev.push({ e: 'tint', p: i, color: a.color });
      return { ok: true, events: ev };
    }
    return fail('INVALID');
  }

  function doPlay(s, i, at, card, color, eff, tgt, ev) {
    var h = hand(s, i), wild = WILD.indexOf(card.k) >= 0, isExtra = s.phase === 'extra', src = s.extraSrc;
    h.splice(at, 1);
    s.discard.push(card);
    s.drawn = null; s.stall = 0; s.stats.plays++;
    var prevColor = s.color;
    s.color = color;
    ev.push({ e: 'play', p: i, card: pub(card), id: card.id, color: color, extra: isExtra, eff: eff });
    // 色彩共鳴
    var resHit = false;
    if (s.rules.resonance) {
      if (wild) s.res = { color: color, n: 0 };
      else if (s.res.color === color) s.res.n++;
      else s.res = { color: color, n: 1 };
      if (s.res.n >= s.rules.resN) { resHit = true; s.res.n = 0; }
      ev.push({ e: 'resMeter', color: s.res.color, n: resHit ? s.rules.resN : s.res.n, need: s.rules.resN, hit: resHit });
    }
    if (wild && prevColor !== color) ev.push({ e: 'recolor', from: prevColor, to: color });
    // 效果
    var skip = false;
    if (card.k === 'mirror') { ev.push({ e: 'mirror', p: i, copy: eff || null }); s.stats.mirror[i] = (s.stats.mirror[i] || 0) + (eff ? 1 : 0); }
    if (COPYABLE[card.k]) s.lastFn = card.k;
    if (eff === 'rev') {
      s.stats.rev[i] = (s.stats.rev[i] || 0) + 1;
      if (nActive(s) === 2) { skip = true; ev.push({ e: 'rev', p: i, dir: s.dir, again: true }); }
      else { s.dir = -s.dir; ev.push({ e: 'rev', p: i, dir: s.dir }); }
    } else if (eff === 'seal') {
      skip = true; ev.push({ e: 'seal', p: i, target: step(s, i, 1) });
    } else if (eff === 'swap') {
      var th = hand(s, tgt), n = Math.min(2, h.length, th.length);
      var mine = shuffle(s, h.slice()).slice(0, n), theirs = shuffle(s, th.slice()).slice(0, n);
      mine.forEach(function (c) { h.splice(find(h, c.id), 1); th.push(c); });
      theirs.forEach(function (c) { th.splice(find(th, c.id), 1); h.push(c); });
      ev.push({ e: 'swap', p: i, target: tgt, n: n, give: mine.map(function (c) { return c.id; }), take: theirs.map(function (c) { return c.id; }) });
      if (th.length > 1 && s.calls[tgt]) delete s.calls[tgt];
    } else if (eff === 'double') {
      if (isExtra && src === 'double') ev.push({ e: 'double', p: i, fizzle: true });
      else { s.extra++; s.extraSrc = 'double'; ev.push({ e: 'double', p: i }); }
    } else if (card.k === 'rift') {
      ev.push({ e: 'rift', p: i, color: color });
    }
    if (s.comboArm) { s.comboArm = false; s.extra++; if (!s.extraSrc) s.extraSrc = 'res'; }
    if (isExtra) s.extra = Math.max(0, s.extra - 1);
    if (resHit) s._resPending = true;
    s._skip = (s._skip || false) || skip;
    // 虹色宣言
    if (h.length === 1 && s.rules.call) { s.calls[i] = { st: 'open', turn: s.turnNo }; ev.push({ e: 'callOpen', p: i }); }
    else if (h.length !== 1 && s.calls[i]) delete s.calls[i];
    // 虹色共鳴：全員各選一張往下傳（先傳完才算勝負）
    if (card.k === 'echo') {
      var need = {}, any = false;
      s.players.forEach(function (p, k) { if (p.hand.length) { need[k] = true; any = true; } });
      ev.push({ e: 'echo', p: i, color: color });
      if (any) { s.pass = { by: i, need: need, picks: {}, dir: s.dir }; s.phase = 'pass'; ev.push({ e: 'passStart', need: Object.keys(need).map(Number) }); return { ok: true, events: ev }; }
    }
    return afterPlay(s, i, ev);
  }

  function afterPlay(s, i, ev) {
    var h = hand(s, i);
    if (!h.length) return win(s, i, ev);
    if (s.extra > 0) {
      s.phase = 'extra';
      // 沒有接得上的額外牌就直接結束（省得玩家多按一下）
      var any = h.some(function (c) { return matches(s, c, true); });
      ev.push({ e: 'extra', p: i, src: s.extraSrc, any: any });
      if (any) return { ok: true, events: ev };
    }
    return endTurn(s, i, s._skip, ev);
  }

  function win(s, i, ev) {
    s.winner = i; s.winTeam = teamOf(s, i); s.phase = 'over';
    ev.push({ e: 'win', p: i, team: s.rules.teams ? s.winTeam : -1 });
    s.log.push({ e: 'win', p: i, turnNo: s.turnNo });
    return { ok: true, events: ev };
  }

  function endTurn(s, i, skip, ev) {
    var nxt = step(s, i, skip ? 2 : 1);
    if (skip && nActive(s) === 2) nxt = i;     // 兩人局：時序逆流／靜默結界＝自己再行動一次
    if (skip) ev.push({ e: 'skip', p: step(s, i, 1) === i ? -1 : step(s, i, 1) });
    s.phase = 'play'; s.extra = 0; s.extraSrc = ''; s.comboArm = false; s.drawn = null; s._skip = false;
    s.resRight = -1;
    if (s._resPending) { s._resPending = false; s.resRight = nxt; ev.push({ e: 'resonance', p: nxt, color: s.color }); }
    s.turn = nxt; s.turnNo++;
    // 輪回這位時，沒被抓到的「沒宣言」就算過關了
    if (s.calls[nxt] && s.calls[nxt].st !== 'open') delete s.calls[nxt];
    // 打不下去（牌堆、棄牌堆都空了大家一直抽不到）或步數到上限：手牌最少的人贏
    if (s.stall >= nActive(s) * 2 || s.turnNo > s.rules.turnCap) {
      var best = 0; s.players.forEach(function (p, k) { if (p.hand.length < s.players[best].hand.length) best = k; });
      ev.push({ e: 'stalemate' });
      return win(s, best, ev);
    }
    ev.push({ e: 'turn', p: nxt, turnNo: s.turnNo });
    return { ok: true, events: ev };
  }

  function doPick(s, i, id, ev) {
    if (s.phase !== 'pass') return fail('NOT_PASSING');
    if (!s.pass.need[i]) return fail('NO_NEED');
    if (i in s.pass.picks) return fail('PICKED');
    if (find(hand(s, i), id) < 0) return fail('NO_CARD');
    s.pass.picks[i] = id;
    ev.push({ e: 'picked', p: i });
    var all = Object.keys(s.pass.need).every(function (k) { return k in s.pass.picks; });
    if (!all) return { ok: true, events: ev };
    // 同時往目前出牌方向的下一位傳
    var moving = [];
    Object.keys(s.pass.picks).forEach(function (k) {
      k = +k; var h = hand(s, k), at = find(h, s.pass.picks[k]);
      moving.push({ from: k, to: step(s, k, 1), card: h.splice(at, 1)[0] });
    });
    moving.forEach(function (m) { hand(s, m.to).push(m.card); });
    ev.push({ e: 'passed', moves: moving.map(function (m) { return { from: m.from, to: m.to, id: m.card.id }; }) });
    var by = s.pass.by; s.pass = null; s.phase = 'play';
    s.players.forEach(function (p, k) {
      if (p.hand.length === 1 && s.rules.call && !s.calls[k]) { s.calls[k] = { st: 'open', turn: s.turnNo }; ev.push({ e: 'callOpen', p: k }); }
      else if (p.hand.length !== 1 && s.calls[k]) delete s.calls[k];
      if ((s.stats.maxHand[k] || 0) < p.hand.length) s.stats.maxHand[k] = p.hand.length;
    });
    // 傳完之後有人手牌清空（出牌的人自己 0 張而上家沒牌可傳）→ 贏
    for (var k = 0; k < s.players.length; k++) { var w = (by + k) % s.players.length; if (!s.players[w].hand.length) return win(s, w, ev); }
    return afterPlay(s, by, ev);
  }

  function doCall(s, i, ev) {
    var c = s.calls[i];
    if (!c) return fail('NO_CALL');
    if (c.st === 'declared') return fail('ALREADY');
    if (c.st !== 'open') return fail('TOO_LATE');
    c.st = 'declared'; s.stats.calls[i] = (s.stats.calls[i] || 0) + 1;
    ev.push({ e: 'call', p: i });
    return { ok: true, events: ev };
  }

  function doCatch(s, i, t, ev) {
    var c = s.calls[t];
    if (t === i) return fail('SELF');
    if (!c) return fail('NO_CALL');
    if (c.st === 'open') return fail('TOO_EARLY');
    if (c.st === 'declared') return fail('ALREADY');
    delete s.calls[t];
    var got = drawN(s, t, 2, ev);
    s.stats.caught[t] = (s.stats.caught[t] || 0) + 1;
    ev.push({ e: 'caught', p: t, by: i, n: got.length, cards: got.map(function (x) { return x.id; }) });
    return { ok: true, events: ev };
  }

  // 逾時：輪到的人代抽（抽到能出也不出）；額外牌階段直接結束；傳牌階段替還沒選的人挑最後一張
  function doTimeout(s, ev) {
    var i = s.turn;
    if (s.phase === 'pass') {
      var out = { ok: true, events: ev };
      Object.keys(s.pass.need).forEach(function (k) { k = +k; if (!(k in s.pass.picks) && s.phase === 'pass') { var h = hand(s, k); out = doPick(s, k, h[h.length - 1].id, ev); } });
      return out;
    }
    ev.push({ e: 'timeout', p: i });
    if (s.phase === 'extra') return endTurn(s, i, s._skip, ev);
    if (s.phase === 'drawn') return endTurn(s, i, false, ev);
    var got = drawN(s, i, 1, ev);
    ev.push({ e: 'draw', p: i, n: got.length, cards: got.map(function (x) { return x.id; }), auto: true });
    if (!got.length) s.stall++;
    return endTurn(s, i, false, ev);
  }

  function view(s, i) {
    var t = top(s);
    return {
      me: i, phase: s.phase, turn: s.turn, dir: s.dir, color: s.color, top: pub(t), turnNo: s.turnNo,
      recent: s.discard.slice(-4).map(pub), drawN: s.draw.length, discardN: s.discard.length,
      hand: i >= 0 ? hand(s, i).map(function (c) { return { id: c.id, c: c.c, k: c.k, n: c.n }; }) : [],
      players: s.players.map(function (p, k) { return { id: p.id, name: p.name, team: p.team, n: p.hand.length, call: s.calls[k] ? s.calls[k].st : '' }; }),
      res: { color: s.res.color, n: s.res.n, need: s.rules.resN, on: s.rules.resonance },
      resRight: s.resRight, comboArm: s.comboArm, extra: s.extra, extraSrc: s.extraSrc,
      drawn: i === s.turn ? s.drawn : null, lastFn: s.lastFn, teams: s.rules.teams,
      pass: s.phase === 'pass' ? { need: !!s.pass.need[i], done: i in s.pass.picks, by: s.pass.by, to: i >= 0 ? step(s, i, 1) : -1 } : null,
      lacks: JSON.parse(JSON.stringify(s.lacks)), winner: s.winner, winTeam: s.winTeam, rules: s.rules
    };
  }

  function clone(s) { return JSON.parse(JSON.stringify(s)); }
  function label(c) { if (!c) return ''; if (c.k === 'num') return ZH[c.c] + ' ' + c.n; return (c.c ? ZH[c.c] + '・' : '') + ZH[c.k]; }

  return {
    COLORS: COLORS, FN: FN, WILD: WILD, KINDS: KINDS, ZH: ZH, EN: EN, HEX: HEX, RULES: RULES, MODES: MODES,
    create: create, apply: apply, legal: legal, view: view, playable: playable, matches: matches, deck: deck, clone: clone, label: label,
    next: step, teamOf: teamOf, mergeRules: mergeRules
  };
});

/* 餘溫・桌遊俱樂部 — 五子棋（os/bg-games/gomoku.js）
 * 一般 <script>：載入時向 BG.games 登錄、向 BGAI.policy 登錄策略；Node 可以 require（module.exports = { adapter, entry, ai }）。
 * 規則：15×15、FREESTYLE（五顆以上連成一線就贏）、黑先、輪流；下滿沒有人連成五子＝和局。
 *   行動 PLACE，legalActionId＝place_<row>_<col>（row、col 從 0 開始、從左上角算），payload { row, col }。
 *   事件 STONE_PLACED { row, col, color:'BLACK'|'WHITE', seatId, n }（公開）；連成五子時 FIVE_IN_ROW { seatId, line:[[r,c]…] }。
 * 轉接器是純規則：同步、不碰 DOM、不用 Math.random／Date.now；所有狀態都在 state 裡（純 JSON）。
 * 機器人（ai.choose）只看自己的觀測（公開盤面），用機器人亂數流；四級難度只改搜尋深度、候選寬度與失誤率。
 * 畫面在 board-view.js（ES module，mountTable 時用 import() 延遲載入）。
 */
(function (root) {
  'use strict';

  var SCRIPT = (root.document && root.document.currentScript && root.document.currentScript.src) || '';
  function req(p) { try { return typeof require === 'function' ? require(p) : null; } catch (e) { return null; } }

  var N_DEFAULT = 15;
  var COLOR = { 1: 'BLACK', 2: 'WHITE' };
  var ZH = { 1: '黑', 2: '白' };
  var DIRS = [[0, 1], [1, 0], [1, 1], [1, -1]];

  function sizeOf(options) { var n = options && options.size; return Number.isInteger(n) && n >= 5 && n <= 19 ? n : N_DEFAULT; }
  function cellName(r, c) { return (r + 1) + '-' + (c + 1); }

  /** 從 (r,c) 往四個方向數，找到一條 ≥5 的線就回傳那條線的座標 */
  function winLine(cells, n, r, c) {
    var v = cells[r * n + c];
    if (!v) return null;
    for (var d = 0; d < 4; d++) {
      var dr = DIRS[d][0], dc = DIRS[d][1], line = [[r, c]];
      for (var k = 1; k < n; k++) { var rr = r + dr * k, cc = c + dc * k; if (rr < 0 || rr >= n || cc < 0 || cc >= n || cells[rr * n + cc] !== v) break; line.push([rr, cc]); }
      for (k = 1; k < n; k++) { var r2 = r - dr * k, c2 = c - dc * k; if (r2 < 0 || r2 >= n || c2 < 0 || c2 >= n || cells[r2 * n + c2] !== v) break; line.unshift([r2, c2]); }
      if (line.length >= 5) return line;
    }
    return null;
  }

  var adapter = {
    manifest: {
      id: 'gomoku', name: '五子棋', nameEn: 'GOMOKU', category: 'abstract',
      minSeats: 2, maxSeats: 2, rulesVersion: 'gomoku.freestyle.v1', gameVersion: '1.0.0',
      actionTypes: ['PLACE'], estMinutes: [5, 15], difficulty: 2,
      publicInfo: ['棋盤', '輪到誰', '最後一手'], privateInfo: [],
      voice: false, ai: true, aiLevel: 'L3', dice: 'none', secretTurns: false, maxActions: 400
    },
    setup: function (cfg) {
      var n = sizeOf(cfg.options), cells = [];
      for (var i = 0; i < n * n; i++) cells.push(0);
      return { n: n, cells: cells, seats: cfg.seats.map(function (s) { return s.seatId; }), turn: 0, moves: 0, last: null, line: null, winner: null, over: false, reason: '' };
    },
    current: function (s) { return s.over ? null : s.seats[s.turn]; },
    phase: function (s) { return s.over ? 'ENDED' : 'PLAY'; },
    legal: function (s, seatId) {
      if (s.over || s.seats[s.turn] !== seatId) return [];
      var out = [], n = s.n, mid = (n - 1) / 2, best = -1, bestD = 1e9;
      for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) {
        if (s.cells[r * n + c]) continue;
        var d = Math.abs(r - mid) + Math.abs(c - mid);
        if (d < bestD) { bestD = d; best = out.length; }
        out.push({ legalActionId: 'place_' + r + '_' + c, type: 'PLACE', payload: { row: r, col: c }, label: '落子 ' + cellName(r, c), target: { kind: 'cell', id: r + '_' + c }, group: '落子' });
      }
      if (best >= 0) out[best].isDefault = true;
      return out;
    },
    apply: function (s, a, ctx) {
      var r = a.payload.row, c = a.payload.col, n = s.n, v = s.turn + 1;
      if (s.cells[r * n + c]) throw new Error('OCCUPIED');
      s.cells[r * n + c] = v; s.moves++; s.last = [r, c];
      ctx.emit('STONE_PLACED', { row: r, col: c, color: COLOR[v], seatId: a.seatId, n: s.moves });
      var line = winLine(s.cells, n, r, c);
      if (line) { s.over = true; s.winner = a.seatId; s.line = line; s.reason = 'FIVE_IN_ROW'; ctx.emit('FIVE_IN_ROW', { seatId: a.seatId, color: COLOR[v], line: line }); return; }
      if (s.moves >= n * n) { s.over = true; s.reason = 'BOARD_FULL'; return; }
      s.turn ^= 1;
    },
    view: function (s) {
      var stones = [], n = s.n;
      for (var i = 0; i < n * n; i++) if (s.cells[i]) stones.push({ row: Math.floor(i / n), col: i % n, color: COLOR[s.cells[i]] });
      return { public: {
        size: n, ruleVariant: 'FREESTYLE', board: s.cells.map(function (x) { return x === 1 ? 'B' : x === 2 ? 'W' : '.'; }).join(''),
        stones: stones, moveCount: s.moves, lastMove: s.last ? { row: s.last[0], col: s.last[1] } : null, winLine: s.line,
        toMove: s.over ? null : COLOR[s.turn + 1], colors: { black: s.seats[0], white: s.seats[1] }
      } };
    },
    isOver: function (s) { return !!s.over; },
    result: function (s) {
      var sc = {};
      s.seats.forEach(function (id) { sc[id] = s.winner ? (id === s.winner ? 1 : 0) : 0.5; });
      return { winners: s.winner ? [s.winner] : [], scores: sc, reason: s.reason || 'FIVE_IN_ROW' };
    }
  };

  // ═══════════════════ 機器人 ═══════════════════
  // 棋型分數：在 (r,c) 放下 who 之後，四個方向各自形成什麼棋型。只看包含這一點的片段。
  var CAT = { FIVE: 6, OPEN4: 5, FOUR: 4, OPEN3: 3, THREE: 2, OPEN2: 1, NONE: 0 };
  var PATS = [
    [CAT.FIVE, ['11111']],
    [CAT.OPEN4, ['011110']],
    [CAT.FOUR, ['11110', '01111', '11101', '11011', '10111']],
    [CAT.OPEN3, ['001110', '011100', '010110', '011010']],
    [CAT.THREE, ['11100', '00111', '11010', '01011', '10110', '01101', '10011', '11001', '10101', '01110']],
    [CAT.OPEN2, ['001100', '011000', '000110', '010100', '001010', '0011', '1100']]
  ];
  var SCORE = [4, 60, 700, 5000, 12000, 100000, 10000000];
  function lineAt(cells, n, r, c, dr, dc, who) {
    var s = '';
    for (var k = -5; k <= 5; k++) {
      if (k === 0) { s += '1'; continue; }
      var rr = r + dr * k, cc = c + dc * k;
      if (rr < 0 || rr >= n || cc < 0 || cc >= n) s += '2';
      else { var v = cells[rr * n + cc]; s += v === 0 ? '0' : v === who ? '1' : '2'; }
    }
    return s;
  }
  function catOf(str) {
    for (var p = 0; p < PATS.length; p++) {
      var list = PATS[p][1];
      for (var q = 0; q < list.length; q++) {
        var pat = list[q], from = 0, at;
        while ((at = str.indexOf(pat, from)) >= 0) { if (at <= 5 && at + pat.length > 5) return PATS[p][0]; from = at + 1; }
      }
    }
    return CAT.NONE;
  }
  /** 在 (r,c) 放 who：回傳 { score, top（最強的棋型）, fours, open3 } */
  function attack(cells, n, r, c, who) {
    var score = 0, top = 0, fours = 0, open3 = 0;
    for (var d = 0; d < 4; d++) {
      var k = catOf(lineAt(cells, n, r, c, DIRS[d][0], DIRS[d][1], who));
      score += SCORE[k]; if (k > top) top = k;
      if (k === CAT.FOUR || k === CAT.OPEN4) fours++;
      if (k === CAT.OPEN3) open3++;
    }
    if (top < CAT.FIVE) {
      if (fours >= 2 || (fours >= 1 && open3 >= 1)) { score += 90000; if (top < CAT.OPEN4) top = CAT.OPEN4; }
      else if (open3 >= 2) score += 30000;
    }
    return { score: score, top: top, fours: fours, open3: open3 };
  }
  /** 候選點：離現有棋子兩格以內的空格；空盤就是天元 */
  function candidates(cells, n) {
    var out = [], mark = {}, any = false;
    for (var i = 0; i < n * n; i++) {
      if (!cells[i]) continue; any = true;
      var r = Math.floor(i / n), c = i % n;
      for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++) {
        var rr = r + dr, cc = c + dc, j = rr * n + cc;
        if (rr < 0 || rr >= n || cc < 0 || cc >= n || cells[j] || mark[j]) continue;
        mark[j] = 1; out.push(j);
      }
    }
    if (!any) { var m = Math.floor(n / 2); out.push(m * n + m); }
    return out;
  }
  /** 每個候選點：進攻分＋防守分（對手在這裡下的分數 × 防守權重） */
  function rank(cells, n, who, defW) {
    var opp = 3 - who, list = candidates(cells, n), out = [];
    for (var i = 0; i < list.length; i++) {
      var j = list[i], r = Math.floor(j / n), c = j % n;
      var a = attack(cells, n, r, c, who), d = attack(cells, n, r, c, opp);
      out.push({ i: j, r: r, c: c, a: a, d: d, s: a.score + d.score * defW });
    }
    out.sort(function (x, y) { return y.s - x.s || x.i - y.i; });
    return out;
  }
  /** 連續衝四取勝（VCF）：只走「下了就成四」的步；對手只能擋那一點。找到就回傳第一步。 */
  function vcf(cells, n, who, depth, budget) {
    if (depth <= 0 || budget.n <= 0) return -1;
    var opp = 3 - who, list = candidates(cells, n), fours = [];
    for (var i = 0; i < list.length; i++) {
      var j = list[i], r = Math.floor(j / n), c = j % n, a = attack(cells, n, r, c, who);
      if (a.top === CAT.FIVE) return j;
      if (a.top === CAT.OPEN4 && a.fours >= 1) fours.unshift(j); else if (a.fours >= 1) fours.push(j);
    }
    for (var f = 0; f < fours.length; f++) {
      budget.n--;
      var m = fours[f]; cells[m] = who;
      var fivePts = [];
      var near = candidates(cells, n);
      for (var q = 0; q < near.length && fivePts.length < 2; q++) { var k = near[q]; if (attack(cells, n, Math.floor(k / n), k % n, who).top === CAT.FIVE) fivePts.push(k); }
      var won = false;
      if (fivePts.length >= 2) won = true;
      else if (fivePts.length === 1) {
        var b = fivePts[0];
        if (attack(cells, n, Math.floor(b / n), b % n, opp).top !== CAT.FIVE) {
          cells[b] = opp;
          won = vcf(cells, n, who, depth - 1, budget) >= 0;
          cells[b] = 0;
        }
      }
      cells[m] = 0;
      if (won) return m;
    }
    return -1;
  }
  /** 局面評估（輪到 who）：自己最好的一步 vs 對手最好的一步 */
  function evalPos(cells, n, who) {
    var mine = 0, theirs = 0, list = candidates(cells, n);
    for (var i = 0; i < list.length; i++) {
      var j = list[i], r = Math.floor(j / n), c = j % n;
      var a = attack(cells, n, r, c, who).score, d = attack(cells, n, r, c, 3 - who).score;
      if (a > mine) mine = a; if (d > theirs) theirs = d;
    }
    return mine * 1.15 - theirs;
  }
  function negamax(cells, n, who, depth, alpha, beta, K, budget) {
    if (depth === 0 || budget.n <= 0) return evalPos(cells, n, who);
    budget.n--;
    var moves = rank(cells, n, who, 0.9).slice(0, K);
    if (!moves.length) return 0;
    if (moves[0].a.top === CAT.FIVE) return 1e9;
    var best = -1e12;
    for (var i = 0; i < moves.length; i++) {
      var m = moves[i]; cells[m.i] = who;
      var v = -negamax(cells, n, 3 - who, depth - 1, -beta, -alpha, K, budget) * 0.999;
      cells[m.i] = 0;
      if (v > best) best = v; if (v > alpha) alpha = v; if (alpha >= beta) break;
    }
    return best;
  }

  var LEVELS = {
    easy: { depth: 0, K: 6, err: 0.32, defW: [0.35, 0.85], temp: 0.55, vcf: 0, blockMiss: 0.25 },
    normal: { depth: 0, K: 4, err: 0.1, defW: [0.8, 0.95], temp: 0.18, vcf: 0, blockMiss: 0 },
    hard: { depth: 0, K: 3, err: 0.03, defW: [0.9, 0.92], temp: 0.06, vcf: 8, blockMiss: 0 },
    expert: { depth: 3, K: 8, err: 0, defW: [0.92, 0.92], temp: 0, vcf: 12, blockMiss: 0 }
  };
  /** 從公開觀測選一步：回傳 { legalActionId, ranked, weight, why } */
  function choose(pub, level, rng, lean) {
    lean = lean || {};
    var L = LEVELS[level] || LEVELS.normal, n = pub.size, cells = [];
    var who = pub.toMove === 'BLACK' ? 1 : 2, opp = 3 - who;
    for (var i = 0; i < n * n; i++) cells.push(pub.board[i] === 'B' ? 1 : pub.board[i] === 'W' ? 2 : 0);
    var defW = L.defW[0] + (L.defW[1] - L.defW[0]) * rng();
    if (lean.risk) defW = Math.max(0.3, defW - lean.risk * 0.1);
    var list = rank(cells, n, who, defW);
    var id = function (m) { return 'place_' + m.r + '_' + m.c; };
    var ranked = list.slice(0, 5).map(id);
    var errRate = Math.min(0.6, L.err * (lean.err || 1));
    var depth = L.depth ? Math.max(1, Math.min(4, L.depth + (lean.depth > 0 ? 1 : lean.depth < 0 ? -1 : 0))) : 0;
    // 1 能贏就贏（最低級偶爾也會看漏，但只在它「沒注意到」的時候）
    if (list[0].a.top === CAT.FIVE && !(L.blockMiss && rng() < L.blockMiss * 0.5)) return { legalActionId: id(list[0]), ranked: ranked, weight: 0.1, why: 'win' };
    // 2 對手下一步會連五：一定要擋（最低級有時沒擋到）
    var threat = null; for (i = 0; i < list.length; i++) if (list[i].d.top === CAT.FIVE) { threat = list[i]; break; }
    if (threat && !(L.blockMiss && rng() < L.blockMiss)) return { legalActionId: id(threat), ranked: ranked, weight: 0.3, why: 'block' };
    // 3 有活四就下
    if (!threat) for (i = 0; i < list.length; i++) if (list[i].a.top === CAT.OPEN4) return { legalActionId: id(list[i]), ranked: ranked, weight: 0.3, why: 'four' };
    // 4 連續衝四取勝
    if (L.vcf && !threat) { var w = vcf(cells.slice(), n, who, L.vcf, { n: 400 }); if (w >= 0) return { legalActionId: 'place_' + Math.floor(w / n) + '_' + (w % n), ranked: ranked, weight: 0.8, why: 'vcf' }; }
    // 5 搜尋
    var pick = list[0];
    if (depth > 0 && list.length > 1) {
      var best = -1e15, budget = { n: depth >= 3 ? 1600 : 500 }, top = list.slice(0, L.K);
      for (i = 0; i < top.length; i++) {
        cells[top[i].i] = who;
        var v = -negamax(cells, n, opp, depth - 1, -1e15, 1e15, L.K, budget) + top[i].s * 0.02;
        cells[top[i].i] = 0;
        if (v > best) { best = v; pick = top[i]; }
      }
    } else if (L.temp > 0 && list.length > 1) {
      // 低難度：在前幾名裡依分數加權抽（分數差越大越不會抽錯）
      var pool = list.slice(0, L.K), s0 = pool[0].s || 1, ws = pool.map(function (m) { return Math.exp(-((s0 - m.s) / Math.max(1, s0)) / L.temp); });
      var tot = ws.reduce(function (a, b) { return a + b; }, 0), x = rng() * tot;
      for (i = 0; i < pool.length; i++) { x -= ws[i]; if (x <= 0) { pick = pool[i]; break; } }
    }
    // 6 合法的失誤：換成另一個看起來還可以的點（從來不違規）
    if (errRate > 0 && rng() < errRate && list.length > 2) { var alt = list[1 + Math.floor(rng() * Math.min(list.length - 1, 6))]; if (!threat || alt === threat) pick = alt; }
    return { legalActionId: id(pick), ranked: [id(pick)].concat(ranked.filter(function (x) { return x !== id(pick); })).slice(0, 5), weight: depth ? 0.7 : 0.4, why: 'search' };
  }
  function policy(obs, actions, ctx) {
    var pub = obs && obs.public;
    if (!pub || !pub.board || !pub.toMove) return null;
    var lvl = (ctx.profile && ctx.profile.diff) || ctx.difficulty || 'normal';
    var res = choose(pub, lvl, ctx.rng, ctx.persona && ctx.persona.lean);
    var ok = actions.some(function (a) { return a.legalActionId === res.legalActionId; });
    return ok ? res : null;
  }
  var ai = { choose: choose, policy: policy, LEVELS: LEVELS, attack: attack, winLine: winLine };

  // ═══════════════════ 登錄 ═══════════════════
  var VIEW = 'board-view.js';
  function viewUrl() { try { return new URL(VIEW, SCRIPT || (root.location && root.location.href) || '').href; } catch (e) { return './bg-games/' + VIEW; } }
  var def = {
    manifest: adapter.manifest, adapter: adapter, source: 'native',
    options: [], seatNames: ['黑方', '白方'],
    blurb: '十五路棋盤，黑白輪流落子，先連成五顆的人贏。',
    rules: [
      { title: '棋盤', text: '15×15 的交叉點；黑先，之後輪流，一次放一顆。' },
      { title: '勝利', text: '橫、直、斜任一方向連成五顆或更多（自由規則，長連也算贏）。' },
      { title: '和局', text: '棋盤下滿仍沒有人連成五顆。' },
      { title: '操作', text: '點一個交叉點會先出現半透明的棋子，再點一次才落子；引擎接受後棋子才會真的落下。' }
    ],
    mountTable: function (container, port, ctx) {
      return import(viewUrl()).then(function (m) { return m.mount(container, port, Object.assign({}, ctx, { game: 'gomoku' })); });
    },
    extra: { ai: ai, perspective: 'board' }
  };
  var entry = null;
  var BG = root.BG || null;
  if (BG && BG.games) { try { entry = BG.games.register(def); } catch (e) { if (root.console) root.console.error('[gomoku] 登錄失敗', e); } }
  var BGAI = root.BGAI || null;
  if (BGAI && BGAI.policy) BGAI.policy.register('gomoku', policy);

  var API = { adapter: adapter, entry: entry, def: def, ai: ai };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  void req;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

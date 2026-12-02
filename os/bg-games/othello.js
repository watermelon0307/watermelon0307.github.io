/* 餘溫・桌遊俱樂部 — 黑白棋（os/bg-games/othello.js）
 * 一般 <script>：載入時向 BG.games 登錄、向 BGAI.policy 登錄策略；Node 可以 require（module.exports = { adapter, entry, ai, perft }）。
 * 規則：8×8；開局白在 (3,3)(4,4)、黑在 (3,4)(4,3)（row, col 從左上角算）；黑先。
 *   合法步：空格，而且至少在一個方向夾住對方的棋子。下了就把八個方向所有被夾住的棋子翻過來。
 *   一方沒有合法步：引擎自動略過並發 TURN_PASSED { seatId, reason:'NO_LEGAL_MOVE' }——所以「沒結束」一定代表「輪到的人至少有一步」。
 *   雙方都沒有合法步就結束（NO_MOVES_LEFT），棋子多的贏，一樣多是和局。
 *   行動 PLACE，legalActionId＝place_<row>_<col>；事件 DISC_PLACED { row, col, color, seatId, flipped:[[r,c]…] }。
 * 合法步生成器通過 perft（深度 1–7＝4、12、56、244、1396、8200、55092）。
 */
(function (root) {
  'use strict';

  var SCRIPT = (root.document && root.document.currentScript && root.document.currentScript.src) || '';
  var COLOR = { 1: 'BLACK', 2: 'WHITE' };
  var D8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

  function flips(cells, i, v) {
    if (cells[i]) return [];
    var r = i >> 3, c = i & 7, opp = 3 - v, out = [];
    for (var d = 0; d < 8; d++) {
      var dr = D8[d][0], dc = D8[d][1], rr = r + dr, cc = c + dc, run = [];
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && cells[rr * 8 + cc] === opp) { run.push(rr * 8 + cc); rr += dr; cc += dc; }
      if (run.length && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && cells[rr * 8 + cc] === v) for (var k = 0; k < run.length; k++) out.push(run[k]);
    }
    return out;
  }
  function hasFlip(cells, i, v) {
    if (cells[i]) return false;
    var r = i >> 3, c = i & 7, opp = 3 - v;
    for (var d = 0; d < 8; d++) {
      var dr = D8[d][0], dc = D8[d][1], rr = r + dr, cc = c + dc, n = 0;
      while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && cells[rr * 8 + cc] === opp) { n++; rr += dr; cc += dc; }
      if (n && rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && cells[rr * 8 + cc] === v) return true;
    }
    return false;
  }
  function moves(cells, v) { var out = []; for (var i = 0; i < 64; i++) if (hasFlip(cells, i, v)) out.push(i); return out; }
  function counts(cells) { var b = 0, w = 0; for (var i = 0; i < 64; i++) { if (cells[i] === 1) b++; else if (cells[i] === 2) w++; } return { BLACK: b, WHITE: w }; }
  function startCells() { var c = []; for (var i = 0; i < 64; i++) c.push(0); c[27] = 2; c[36] = 2; c[28] = 1; c[35] = 1; return c; }
  /** 標準 perft：被迫略過也算一層 */
  function perft(cells, v, depth) {
    if (!depth) return 1;
    var mv = moves(cells, v);
    if (!mv.length) return moves(cells, 3 - v).length ? perft(cells, 3 - v, depth - 1) : 1;
    var n = 0;
    for (var k = 0; k < mv.length; k++) {
      var c2 = cells.slice(), fl = flips(cells, mv[k], v); c2[mv[k]] = v;
      for (var j = 0; j < fl.length; j++) c2[fl[j]] = v;
      n += perft(c2, 3 - v, depth - 1);
    }
    return n;
  }
  var COLS = 'ABCDEFGH';
  function cellName(r, c) { return COLS[c] + (r + 1); }

  var adapter = {
    manifest: {
      id: 'othello', name: '黑白棋', nameEn: 'REVERSI', category: 'abstract',
      minSeats: 2, maxSeats: 2, rulesVersion: 'othello.standard.v1', gameVersion: '1.0.0',
      actionTypes: ['PLACE'], estMinutes: [8, 20], difficulty: 2,
      publicInfo: ['棋盤', '雙方棋子數', '輪到誰', '最後一手'], privateInfo: [],
      voice: false, ai: true, aiLevel: 'L3', dice: 'none', secretTurns: false, maxActions: 80
    },
    setup: function (cfg) {
      return { cells: startCells(), seats: cfg.seats.map(function (s) { return s.seatId; }), turn: 0, moves: 0, passes: 0, last: null, over: false };
    },
    current: function (s) { return s.over ? null : s.seats[s.turn]; },
    phase: function (s) { return s.over ? 'ENDED' : 'PLAY'; },
    legal: function (s, seatId) {
      if (s.over || s.seats[s.turn] !== seatId) return [];
      var v = s.turn + 1, list = moves(s.cells, v), out = [], best = -1, bestN = -1;
      for (var k = 0; k < list.length; k++) {
        var i = list[k], r = i >> 3, c = i & 7, n = flips(s.cells, i, v).length;
        if (n > bestN) { bestN = n; best = k; }
        out.push({ legalActionId: 'place_' + r + '_' + c, type: 'PLACE', payload: { row: r, col: c }, label: '落子 ' + cellName(r, c) + '（翻 ' + n + ' 顆）', target: { kind: 'cell', id: r + '_' + c }, group: '落子' });
      }
      if (best >= 0) out[best].isDefault = true;
      return out;
    },
    apply: function (s, a, ctx) {
      var r = a.payload.row, c = a.payload.col, i = r * 8 + c, v = s.turn + 1;
      var fl = flips(s.cells, i, v);
      if (!fl.length) throw new Error('NO_FLIP');
      s.cells[i] = v; fl.forEach(function (k) { s.cells[k] = v; });
      s.moves++; s.last = [r, c];
      var cnt = counts(s.cells);
      ctx.emit('DISC_PLACED', { row: r, col: c, color: COLOR[v], seatId: a.seatId, flipped: fl.map(function (k) { return [k >> 3, k & 7]; }), counts: cnt });
      if (moves(s.cells, 3 - v).length) { s.turn ^= 1; return; }
      if (moves(s.cells, v).length) { s.passes++; ctx.emit('TURN_PASSED', { seatId: s.seats[s.turn ^ 1], color: COLOR[3 - v], reason: 'NO_LEGAL_MOVE' }); return; }
      s.over = true;
    },
    view: function (s) {
      var cnt = counts(s.cells);
      return { public: {
        size: 8, ruleVariant: 'STANDARD', board: s.cells.map(function (x) { return x === 1 ? 'B' : x === 2 ? 'W' : '.'; }).join(''),
        counts: cnt, moveCount: s.moves, passes: s.passes, lastMove: s.last ? { row: s.last[0], col: s.last[1] } : null,
        toMove: s.over ? null : COLOR[s.turn + 1], colors: { black: s.seats[0], white: s.seats[1] }
      } };
    },
    isOver: function (s) { return !!s.over; },
    result: function (s) {
      var c = counts(s.cells), sc = {};
      sc[s.seats[0]] = c.BLACK; sc[s.seats[1]] = c.WHITE;
      return { winners: c.BLACK === c.WHITE ? [] : [c.BLACK > c.WHITE ? s.seats[0] : s.seats[1]], scores: sc, reason: 'NO_MOVES_LEFT' };
    }
  };

  // ═══════════════════ 機器人 ═══════════════════
  var W = [
    120, -20, 20, 5, 5, 20, -20, 120,
    -20, -40, -5, -5, -5, -5, -40, -20,
    20, -5, 15, 3, 3, 15, -5, 20,
    5, -5, 3, 3, 3, 3, -5, 5,
    5, -5, 3, 3, 3, 3, -5, 5,
    20, -5, 15, 3, 3, 15, -5, 20,
    -20, -40, -5, -5, -5, -5, -40, -20,
    120, -20, 20, 5, 5, 20, -20, 120
  ];
  var CORNER_OF = { 9: 0, 1: 0, 8: 0, 14: 7, 6: 7, 15: 7, 49: 56, 48: 56, 57: 56, 54: 63, 55: 63, 62: 63 };
  function evaluate(cells, v) {
    var opp = 3 - v, pos = 0, mine = 0, theirs = 0, empty = 0;
    for (var i = 0; i < 64; i++) {
      var x = cells[i];
      if (!x) { empty++; continue; }
      var w = W[i];
      if (CORNER_OF[i] !== undefined && cells[CORNER_OF[i]]) w = 6;   // 角已經有人了，旁邊就不危險
      if (x === v) { pos += w; mine++; } else { pos -= w; theirs++; }
    }
    var mv = moves(cells, v).length, mo = moves(cells, opp).length;
    var mob = mv + mo ? 100 * (mv - mo) / (mv + mo) : 0;
    var disc = mine + theirs ? 100 * (mine - theirs) / (mine + theirs) : 0;
    var late = empty < 14 ? 1 : 0;
    return pos * 1.0 + mob * (late ? 0.6 : 1.4) + disc * (late ? 1.2 : 0.05);
  }
  function play(cells, i, v) { var c2 = cells.slice(), fl = flips(cells, i, v); c2[i] = v; for (var k = 0; k < fl.length; k++) c2[fl[k]] = v; return c2; }
  function search(cells, v, depth, alpha, beta, exact, budget) {
    budget.n--;
    var mv = moves(cells, v);
    if (!mv.length) {
      if (!moves(cells, 3 - v).length) { var c = counts(cells), d = (v === 1 ? c.BLACK - c.WHITE : c.WHITE - c.BLACK); return d * 10000; }
      return -search(cells, 3 - v, depth, -beta, -alpha, exact, budget);
    }
    if ((depth <= 0 && !exact) || budget.n <= 0) return evaluate(cells, v);
    mv.sort(function (a, b) { return W[b] - W[a]; });
    var best = -1e9;
    for (var k = 0; k < mv.length; k++) {
      var val = -search(play(cells, mv[k], v), 3 - v, depth - 1, -beta, -alpha, exact, budget);
      if (val > best) best = val; if (val > alpha) alpha = val; if (alpha >= beta) break;
    }
    return best;
  }
  var LEVELS = {
    easy: { depth: 0, err: 0.3, temp: 0.6, exact: 0 },
    normal: { depth: 2, err: 0.08, temp: 0.15, exact: 0 },
    hard: { depth: 4, err: 0.02, temp: 0, exact: 8 },
    expert: { depth: 5, err: 0, temp: 0, exact: 12 }
  };
  function choose(pub, level, rng, lean) {
    lean = lean || {};
    var L = LEVELS[level] || LEVELS.normal, cells = [];
    for (var i = 0; i < 64; i++) cells.push(pub.board[i] === 'B' ? 1 : pub.board[i] === 'W' ? 2 : 0);
    var v = pub.toMove === 'BLACK' ? 1 : 2, mv = moves(cells, v), empty = 0;
    for (i = 0; i < 64; i++) if (!cells[i]) empty++;
    if (!mv.length) return null;
    var depth = Math.max(0, Math.min(6, L.depth + (L.depth && lean.depth > 0 ? 1 : L.depth && lean.depth < 0 ? -1 : 0)));
    var exact = L.exact && empty <= L.exact, budget = { n: exact ? 400000 : 60000 };
    var scored = mv.map(function (m) {
      var c2 = play(cells, m, v);
      var val = depth || exact ? -search(c2, 3 - v, depth - 1, -1e9, 1e9, exact, budget) : W[m] + flips(cells, m, v).length * 2 + (lean.risk || 0) * 10 * (W[m] < 0 ? 1 : 0);
      return { i: m, v: val };
    });
    scored.sort(function (a, b) { return b.v - a.v || a.i - b.i; });
    var id = function (m) { return 'place_' + (m.i >> 3) + '_' + (m.i & 7); };
    var pick = scored[0];
    if (L.temp > 0 && scored.length > 1) {
      var s0 = scored[0].v, span = Math.max(1, Math.abs(s0) + 20);
      var ws = scored.map(function (m) { return Math.exp(-((s0 - m.v) / span) / L.temp); }), tot = ws.reduce(function (a, b) { return a + b; }, 0), x = rng() * tot;
      for (i = 0; i < scored.length; i++) { x -= ws[i]; if (x <= 0) { pick = scored[i]; break; } }
    }
    var err = Math.min(0.6, L.err * (lean.err || 1));
    if (err > 0 && scored.length > 1 && rng() < err) pick = scored[1 + Math.floor(rng() * (scored.length - 1))];
    return { legalActionId: id(pick), ranked: [id(pick)].concat(scored.slice(0, 5).map(id).filter(function (x) { return x !== id(pick); })).slice(0, 5), weight: depth >= 4 ? 0.8 : 0.45, why: exact ? 'endgame' : 'search' };
  }
  function policy(obs, actions, ctx) {
    var pub = obs && obs.public;
    if (!pub || !pub.board || !pub.toMove) return null;
    var res = choose(pub, (ctx.profile && ctx.profile.diff) || ctx.difficulty || 'normal', ctx.rng, ctx.persona && ctx.persona.lean);
    return res && actions.some(function (a) { return a.legalActionId === res.legalActionId; }) ? res : null;
  }
  var ai = { choose: choose, policy: policy, LEVELS: LEVELS, evaluate: evaluate };

  // ═══════════════════ 登錄 ═══════════════════
  function viewUrl() { try { return new URL('board-view.js', SCRIPT || (root.location && root.location.href) || '').href; } catch (e) { return './bg-games/board-view.js'; } }
  var def = {
    manifest: adapter.manifest, adapter: adapter, source: 'native',
    options: [], seatNames: ['黑方', '白方'],
    blurb: '八路棋盤上夾住對手、翻成自己的顏色，終局時棋子多的人贏。',
    rules: [
      { title: '開局', text: '中央四顆交叉擺好，黑先。' },
      { title: '落子', text: '只能下在「能夾住對方棋子」的空格；被夾住的那一排全部翻成你的顏色。' },
      { title: '略過', text: '沒有地方可下時自動略過，換對手繼續。' },
      { title: '終局', text: '雙方都不能下就結束，棋子多的人贏；一樣多是和局。' }
    ],
    mountTable: function (container, port, ctx) {
      return import(viewUrl()).then(function (m) { return m.mount(container, port, Object.assign({}, ctx, { game: 'othello' })); });
    },
    extra: { ai: ai, perspective: 'board' }
  };
  var entry = null, BG = root.BG || null;
  if (BG && BG.games) { try { entry = BG.games.register(def); } catch (e) { if (root.console) root.console.error('[othello] 登錄失敗', e); } }
  if (root.BGAI && root.BGAI.policy) root.BGAI.policy.register('othello', policy);

  var API = { adapter: adapter, entry: entry, def: def, ai: ai, perft: perft, moves: moves, flips: flips, startCells: startCells, counts: counts };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));

// 象棋：規則引擎與 AI 測試（node tools/xq-test/run.js）
/* global require, __dirname, process */
'use strict';
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const E = require(path.join(__dirname, '../../os/xq-engine.js'));
const AI = require(path.join(__dirname, '../../os/xq-ai.js'));
let pass = 0, fail = 0;
const T0 = Date.now();
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✘ ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '（得到 ' + JSON.stringify(a) + '，應為 ' + JSON.stringify(b) + '）');
const throws = (f) => { try { f(); return false; } catch (e) { return true; } };
function sect(t) { console.log('▸ ' + t); }
function seeded(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const ucis = (fen, sq) => E.game(fen).moves(sq ? { square: sq } : undefined).map((m) => m.uci).sort();
const zhs = (fen, sq) => E.game(fen).moves(sq ? { square: sq } : undefined).map((m) => m.zh).sort();
const isLegal = (fen, uci) => E.game(fen).moves().some((m) => m.uci === uci);
function play(fen, list) { const g = E.game(fen); for (const u of list) if (!g.move(u)) throw new Error('測試棋譜不合法：' + u + ' @ ' + g.fen()); return g; }
const MID = '1r1akabr1/9/c1n1b1nc1/pCp1p3p/6p2/2P6/P3P1P1P/2N1C1N2/9/1RBAKABR1 w - - 14 8'; // 中炮七路馬對屏風馬，走了 14 步

// ── 暴力走法產生器：跟引擎完全分開，照規則字面一條一條寫（二維陣列、每次複製棋盤），慢但一看就懂 ──
const BF = (() => {
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const colorOf = (p) => (p === p.toUpperCase() ? 'w' : 'b');
  const typeOf = (p) => { const t = p.toLowerCase(); return t === 'e' ? 'b' : t === 'h' ? 'n' : t; };
  const onBoard = (f, r) => f >= 0 && f <= 8 && r >= 0 && r <= 9;
  const inPalace = (c, f, r) => f >= 3 && f <= 5 && (c === 'w' ? r <= 2 : r >= 7);
  const ownHalf = (c, r) => (c === 'w' ? r <= 4 : r >= 5);
  const other = (c) => (c === 'w' ? 'b' : 'w');
  const sq = (f, r) => 'abcdefghi'[f] + r;
  function parse(fen) {
    const [board, side] = fen.split(' ');
    const g = [];
    board.split('/').forEach((row, i) => {
      const cells = [];
      for (const ch of row) { if (/\d/.test(ch)) for (let k = 0; k < +ch; k++) cells.push(null); else cells.push(ch); }
      g[9 - i] = cells;
    });
    return { g, side: side === 'b' ? 'b' : 'w' };
  }
  function pseudo(g, c) {
    const out = [];
    for (let r = 0; r < 10; r++) {
      for (let f = 0; f < 9; f++) {
        const p = g[r][f];
        if (!p || colorOf(p) !== c) continue;
        const add = (tf, tr) => { if (!onBoard(tf, tr)) return; const q = g[tr][tf]; if (q && colorOf(q) === c) return; out.push([f, r, tf, tr]); };
        const t = typeOf(p);
        if (t === 'k') { for (const [df, dr] of DIRS) if (inPalace(c, f + df, r + dr)) add(f + df, r + dr); }
        else if (t === 'a') { for (const [df, dr] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) if (inPalace(c, f + df, r + dr)) add(f + df, r + dr); }
        else if (t === 'b') {
          for (const [df, dr] of [[2, 2], [2, -2], [-2, 2], [-2, -2]]) {
            const tf = f + df, tr = r + dr;
            if (onBoard(tf, tr) && ownHalf(c, tr) && !g[r + dr / 2][f + df / 2]) add(tf, tr); // 象眼要空、不能過河
          }
        } else if (t === 'n') {
          for (const [df, dr] of [[1, 2], [-1, 2], [1, -2], [-1, -2], [2, 1], [2, -1], [-2, 1], [-2, -1]]) {
            const tf = f + df, tr = r + dr;
            if (!onBoard(tf, tr)) continue;
            const lf = Math.abs(df) === 2 ? f + df / 2 : f, lr = Math.abs(dr) === 2 ? r + dr / 2 : r; // 馬腳：走兩格那個方向的第一格
            if (!g[lr][lf]) add(tf, tr);
          }
        } else if (t === 'r') {
          for (const [df, dr] of DIRS) { let tf = f + df, tr = r + dr; while (onBoard(tf, tr)) { add(tf, tr); if (g[tr][tf]) break; tf += df; tr += dr; } }
        } else if (t === 'c') {
          for (const [df, dr] of DIRS) {
            let tf = f + df, tr = r + dr, screen = false;
            while (onBoard(tf, tr)) {
              const q = g[tr][tf];
              if (!screen) { if (!q) out.push([f, r, tf, tr]); else screen = true; }
              else if (q) { if (colorOf(q) !== c) out.push([f, r, tf, tr]); break; }
              tf += df; tr += dr;
            }
          }
        } else if (t === 'p') {
          add(f, r + (c === 'w' ? 1 : -1));
          if (!ownHalf(c, r)) { add(f - 1, r); add(f + 1, r); }
        }
      }
    }
    return out;
  }
  function apply(g, m) { const h = g.map((row) => row.slice()); h[m[3]][m[2]] = h[m[1]][m[0]]; h[m[1]][m[0]] = null; return h; }
  function king(g, c) { for (let r = 0; r < 10; r++) for (let f = 0; f < 9; f++) if (g[r][f] && typeOf(g[r][f]) === 'k' && colorOf(g[r][f]) === c) return [f, r]; return null; }
  function facing(g) {
    const a = king(g, 'w'), b = king(g, 'b');
    if (a[0] !== b[0]) return false;
    for (let r = a[1] + 1; r < b[1]; r++) if (g[r][a[0]]) return false;
    return true;
  }
  function exposed(g, c) { // c 方的帥將能被吃、或兩王照面
    if (facing(g)) return true;
    const k = king(g, c);
    return pseudo(g, other(c)).some((m) => m[2] === k[0] && m[3] === k[1]);
  }
  const uci = (m) => sq(m[0], m[1]) + sq(m[2], m[3]);
  function legalOf(g, c) { return pseudo(g, c).filter((m) => !exposed(apply(g, m), c)); }
  function legal(fen) { const { g, side } = parse(fen); return legalOf(g, side).map(uci).sort(); }
  function inCheck(fen) { const { g, side } = parse(fen); return exposed(g, side); }
  function attacked(fen, f, r, by) { // 如果 (f,r) 上是對方的子，by 方能不能吃到
    const { g } = parse(fen), h = g.map((row) => row.slice());
    h[r][f] = by === 'w' ? 'r' : 'R';
    return pseudo(h, by).some((m) => m[2] === f && m[3] === r);
  }
  function perft(fen, d) {
    const { g, side } = parse(fen);
    const rec = (b, c, n) => { const ms = legalOf(b, c); if (n === 1) return ms.length; let s = 0; for (const m of ms) s += rec(apply(b, m), other(c), n - 1); return s; };
    return rec(g, side, d);
  }
  return { legal, inCheck, attacked, perft };
})();

// 隨機的少子局面：兩個王＋幾個子，仕、相、兵只放在它們可能出現的點上
function randomFen(r) {
  const g = Array.from({ length: 10 }, () => Array(9).fill(null));
  const pickSq = (list) => { for (let k = 0; k < 30; k++) { const s = list[Math.floor(r() * list.length)]; if (!g[s[1]][s[0]]) return s; } return null; };
  const all = []; for (let rr = 0; rr < 10; rr++) for (let f = 0; f < 9; f++) all.push([f, rr]);
  const pal = (c) => all.filter(([f, rr]) => f >= 3 && f <= 5 && (c ? rr >= 7 : rr <= 2));
  const mir = (list, c) => list.map(([f, rr]) => [f, c ? 9 - rr : rr]);
  const ADVP = [[3, 0], [5, 0], [4, 1], [3, 2], [5, 2]], ELEP = [[2, 0], [6, 0], [0, 2], [4, 2], [8, 2], [2, 4], [6, 4]];
  const PAWN = all.filter(([f, rr]) => rr >= 5 || ((rr === 3 || rr === 4) && f % 2 === 0));
  for (const c of [0, 1]) { const s = pickSq(pal(c)); g[s[1]][s[0]] = c ? 'k' : 'K'; }
  const n = 1 + Math.floor(r() * 9), cnt = {};
  for (let k = 0; k < n; k++) {
    const c = r() < 0.5 ? 1 : 0, t = 'arnbcpp'[Math.floor(r() * 7)], key = c + t, lim = t === 'p' ? 5 : 2;
    if ((cnt[key] || 0) >= lim) continue;
    const list = t === 'a' ? mir(ADVP, c) : t === 'b' ? mir(ELEP, c) : t === 'p' ? mir(PAWN, c) : all;
    const s = pickSq(list);
    if (!s) continue;
    g[s[1]][s[0]] = c ? t : t.toUpperCase(); cnt[key] = (cnt[key] || 0) + 1;
  }
  const rows = [];
  for (let rr = 9; rr >= 0; rr--) { let s = '', e = 0; for (let f = 0; f < 9; f++) { const p = g[rr][f]; if (!p) { e++; continue; } if (e) { s += e; e = 0; } s += p; } if (e) s += e; rows.push(s); }
  return rows.join('/') + ' ' + (r() < 0.5 ? 'w' : 'b') + ' - - 0 1';
}

sect('perft（走法產生器）');
{
  [44, 1920, 79666, 3290240].forEach((n, i) => {
    const t = Date.now(), got = E.perft(E.START, i + 1), ms = Date.now() - t;
    eq(got, n, '開局 perft(' + (i + 1) + ')');
    if (n > 1e6) { console.log('  開局 perft(4) = ' + got + '，' + ms + ' ms（' + (got / Math.max(1, ms) / 1000).toFixed(1) + 'M 節點／秒）'); ok(ms < 8000, 'perft(4) 要在 8 秒內（' + ms + ' ms）'); }
  });
  if (process.env.XQ_PERFT5) { // 選用：XQ_PERFT5=1 node tools/xq-test/run.js（約 7 秒）
    const t = Date.now(), got = E.perft(E.START, 5);
    eq(got, 133312995, '開局 perft(5)');
    console.log('  開局 perft(5) = ' + got + '，' + (Date.now() - t) + ' ms');
  }
  // 其他局面：跟暴力產生器的 perft 對照
  [MID, '4k4/9/9/9/9/4C4/9/9/9/4K4 w - - 0 1', '3ak4/4a4/9/9/4R4/9/9/5R3/9/3K5 b - - 0 1', 'r1ba1a3/4kn3/2n1b4/pNp1p1p1p/4c4/6P2/P1P2R2P/1CcK5/9/2BA1AB2 w - - 0 1'].forEach((f, i) => {
    if (!E.validate(f).ok) { ok(false, 'perft 局面 ' + i + ' 不合法：' + E.validate(f).error); return; }
    eq(E.perft(f, 2), BF.perft(f, 2), 'perft(2) 跟暴力產生器一致：局面 ' + (i + 1));
    if (i < 2) eq(E.perft(f, 3), BF.perft(f, 3), 'perft(3) 跟暴力產生器一致：局面 ' + (i + 1));
  });
}

sect('對拍：引擎 vs 暴力走法產生器');
{
  const r = seeded(20261211);
  let positions = 0, sparse = 0, moveDiff = 0, checkDiff = 0, attDiff = 0, totalMoves = 0, checks = 0;
  const shown = [];
  function compare(fen) {
    const g = E.game(fen), mine = g.moves().map((m) => m.uci).sort(), ref = BF.legal(fen);
    positions++; totalMoves += ref.length;
    if (JSON.stringify(mine) !== JSON.stringify(ref)) { moveDiff++; if (shown.length < 3) shown.push(fen + '\n      引擎 ' + mine.join(' ') + '\n      暴力 ' + ref.join(' ')); }
    const ic = BF.inCheck(fen);
    if (ic) checks++;
    if (g.inCheck() !== ic) checkDiff++;
    for (let k = 0; k < 3; k++) {
      const f = Math.floor(r() * 9), rr = Math.floor(r() * 10), s = 'abcdefghi'[f] + rr, p = g.get(s), by = r() < 0.5 ? 'w' : 'b';
      if (p && p.type === 'k') continue;
      if (g.attacked(s, by) !== BF.attacked(fen, f, rr, by)) attDiff++;
    }
    return g;
  }
  // 隨機對局（偏好吃子，才會走到少子的殘局）
  for (let game = 0; game < 40; game++) {
    const g = E.game();
    for (let ply = 0; ply < 160; ply++) {
      const fen = g.fen(), ms = compare(fen).moves();
      if (!ms.length) break;
      const caps = ms.filter((m) => m.captured);
      const pool = caps.length && r() < 0.6 ? caps : ms;
      g.move(pool[Math.floor(r() * pool.length)].uci);
    }
  }
  const fromGames = positions;
  // 隨機擺的少子局面
  let tries = 0;
  while (sparse < 2500 && tries < 60000) {
    tries++;
    const f = randomFen(r);
    if (!E.validate(f).ok) continue;
    sparse++; compare(f);
  }
  console.log('  對拍 ' + positions + ' 個局面（隨機對局 ' + fromGames + '、隨機擺子 ' + sparse + '），共 ' + totalMoves + ' 個合法著法，其中 ' + checks + ' 個局面正被將軍');
  shown.forEach((s) => console.log('    差異：' + s));
  ok(positions >= 5000 && sparse >= 2500, '對拍的局面夠多（' + positions + '）');
  eq(moveDiff, 0, '合法著法完全一致');
  eq(checkDiff, 0, 'inCheck 完全一致');
  eq(attDiff, 0, 'attacked 完全一致');
}

sect('規則：馬腳、象眼、九宮、炮架、兵、飛將');
{
  // 馬腳
  eq(ucis('3k5/9/9/9/9/4N4/9/9/9/5K3 w - - 0 1', 'e4'), ['e4c3', 'e4c5', 'e4d2', 'e4d6', 'e4f2', 'e4f6', 'e4g3', 'e4g5'], '馬在中間：8 個點');
  eq(ucis('3k5/9/9/9/4P4/3pN4/9/9/9/5K3 w - - 0 1', 'e4'), ['e4d2', 'e4f2', 'e4g3', 'e4g5'], '蹩馬腳：e5、d4 有子 → 少 4 個點');
  eq(ucis(E.START, 'b0'), ['b0a2', 'b0c2'], '開局的馬：d1 被相擋住（馬腳在 c0）');
  ok(E.game('4k4/9/3N5/9/9/9/9/9/9/3K5 b - - 0 1').inCheck(), '馬 d7 將 e9');
  ok(!E.game('4k4/3r5/3N5/9/9/9/9/9/9/3K5 b - - 0 1').inCheck(), '馬腳 d8 被塞住 → 不是將軍');
  // 象眼、象不過河
  eq(ucis('5k3/9/9/9/9/9/3p5/4B4/5p3/3K5 w - - 0 1', 'e2'), ['e2c0', 'e2g4'], '塞象眼：d3、f1 有子 → 只剩 c0、g4');
  eq(ucis('4k4/9/9/9/9/2B6/9/9/9/3K5 w - - 0 1', 'c4'), ['c4a2', 'c4e2'], '河邊的相不能過河（沒有 a6、e6）');
  eq(ucis('4k4/9/9/4r4/9/2B6/9/9/9/3K5 w - - 0 1', 'c4'), ['c4a2', 'c4e2'], '對岸有車也不能過河去吃');
  eq(ucis('5k3/9/9/9/2b6/9/9/9/9/3K5 b - - 0 1', 'c5'), ['c5a7', 'c5e7'], '黑象也不能過河');
  // 九宮
  eq(ucis('5k3/9/9/9/9/9/9/9/9/3K5 w - - 0 1', 'd0'), ['d0d1', 'd0e0'], '帥不能出九宮（沒有 c0）');
  eq(ucis('3k5/9/9/9/9/9/9/5K3/9/9 w - - 0 1', 'f2'), ['f2e2', 'f2f1'], '帥在 f2：不能到 f3、g2');
  eq(ucis('5k3/9/9/9/9/9/9/3A5/9/4K4 w - - 0 1', 'd2'), ['d2e1'], '仕在 d2：只能回 e1');
  eq(ucis('9/9/3k5/9/9/9/9/9/9/5K3 b - - 0 1', 'd7'), ['d7d8', 'd7e7'], '將在 d7：不能到 c7、d6');
  eq(ucis('5k3/9/9/9/9/9/9/9/4A4/4K4 w - - 0 1', 'e1'), ['e1d0', 'e1d2', 'e1f0', 'e1f2'], '仕在九宮中心：4 個斜點');
  // 炮架
  const fileA = (fen) => ucis(fen, 'a0').filter((u) => u[2] === 'a');
  eq(fileA('4k4/9/9/9/r8/9/9/9/9/C2K5 w - - 0 1'), ['a0a1', 'a0a2', 'a0a3', 'a0a4'], '沒有炮架：炮不能吃 a5');
  eq(fileA('4k4/9/9/r8/9/9/P8/9/9/C2K5 w - - 0 1'), ['a0a1', 'a0a2', 'a0a6'], '一個炮架：隔山打車 a6');
  eq(fileA('4k4/9/r8/9/p8/9/P8/9/9/C2K5 w - - 0 1'), ['a0a1', 'a0a2', 'a0a5'], '兩個炮架：只能吃第一個架子後面的卒 a5，吃不到 a7');
  eq(fileA('4k4/9/r8/9/P8/9/P8/9/9/C2K5 w - - 0 1'), ['a0a1', 'a0a2'], '炮架後面是自己的子：什麼都吃不到');
  ok(!E.game('4k4/9/9/9/9/4C4/9/9/9/3K5 b - - 0 1').inCheck() && E.game('4k4/9/9/9/4p4/4C4/9/9/9/3K5 b - - 0 1').inCheck(), '炮要隔一個子才能將軍');
  // 兵
  eq(ucis('4k4/9/9/9/9/9/2P6/9/9/3K5 w - - 0 1', 'c3'), ['c3c4'], '沒過河的兵只能前進');
  eq(ucis('4k4/9/9/9/9/2P6/9/9/9/3K5 w - - 0 1', 'c4'), ['c4c5'], '河邊（c4）還沒過河：不能橫走');
  eq(ucis('4k4/9/9/9/2P6/9/9/9/9/3K5 w - - 0 1', 'c5'), ['c5b5', 'c5c6', 'c5d5'], '過河兵可以左右（不能後退）');
  eq(ucis('2P2k3/9/9/9/9/9/9/9/9/4K4 w - - 0 1', 'c9'), ['c9b9', 'c9d9'], '底兵只能左右');
  eq(ucis('4k4/9/9/4p4/9/9/9/9/9/3K5 b - - 0 1', 'e6'), ['e6e5'], '黑卒沒過河只能往下');
  eq(ucis('4k4/9/9/9/9/4p4/9/9/9/3K5 b - - 0 1', 'e4'), ['e4d4', 'e4e3', 'e4f4'], '黑卒過河之後可以左右');
  // 飛將（照面）
  eq(ucis('4k4/9/9/9/9/9/9/9/9/3K5 w - - 0 1', 'd0'), ['d0d1'], '帥不能走到跟將照面的 e0');
  eq(ucis('3k5/9/9/9/9/9/9/9/9/4K4 b - - 0 1', 'd9'), ['d9d8'], '將也不能走到照面的 e9');
  eq(ucis('4k4/9/9/9/9/4C4/9/9/9/4K4 w - - 0 1', 'e4'), ['e4e1', 'e4e2', 'e4e3', 'e4e5', 'e4e6', 'e4e7', 'e4e8'], '兩王之間唯一的炮：只能沿著直線走（像被牽制）');
  eq(ucis('4k4/9/9/9/9/4N4/9/9/9/4K4 w - - 0 1', 'e4'), [], '兩王之間唯一的馬：完全不能動');
  ok(isLegal('4k4/9/9/4p4/9/4N4/9/9/9/4K4 w - - 0 1', 'e4c5'), '中間還有別的子：馬可以離開');
  ok(E.game('4k4/9/9/9/9/9/9/9/9/3K5 w - - 0 1').attacked('e0', 'b') === false && !E.validate('4k4/9/9/9/9/9/9/9/9/4K4 w - - 0 1').ok, '兩王照面的局面不合法');
  ok(isLegal('3k5/9/9/9/9/9/9/9/9/4K4 w - - 0 1', 'e0f0') && !isLegal('3k5/9/9/9/9/9/9/9/9/4K4 w - - 0 1', 'e0d0'), '帥可以橫走到 f0，但不能走到跟將照面的 d0');
}

sect('終局判定');
{
  // 將死：馬後炮
  let g = E.game('4k4/9/4N4/8p/9/9/9/C8/9/3K5 w - - 0 1');
  const m = g.move('a2e2');
  ok(m && m.zh === '炮九平五' && m.check && m.mate, '馬後炮：炮九平五（check、mate）');
  eq(g.status(), { over: true, result: '1-0', winner: 'w', reason: 'checkmate', check: true }, '將死：紅勝');
  // 困斃：沒有合法著法、沒被將軍 → 輸
  g = E.game('3ak4/4a4/9/9/4R4/9/9/5R3/9/3K5 b - - 0 1');
  eq(g.moves().length, 0, '困斃局面：黑方沒有任何合法著法');
  eq(g.status(), { over: true, result: '1-0', winner: 'w', reason: 'stalemate', check: false }, '困斃：沒棋可走的黑方輸');
  // 長將判負
  const PC = '4k4/R8/9/8p/9/9/9/9/9/3K5 w - - 0 1', pcl = ['a8a9', 'e9e8', 'a9a8', 'e8e9', 'a8a9', 'e9e8', 'a9a8'];
  g = play(PC, pcl);
  ok(!g.status().over && g.status().check, '長將：第 7 步還沒結束');
  g.move('e8e9');
  eq(g.repetitions(), 3, '同一局面第三次出現');
  eq(g.status(), { over: true, result: '0-1', winner: 'b', reason: 'perpetual-check', check: false }, '紅方每步都將軍 → 長將判負（黑勝）');
  g.undo();
  ok(!g.status().over, '悔一步就不算');
  // 長捉判負：車一直捉沒有保護的馬
  const CH = '1n2k4/9/9/4p4/9/9/9/9/9/R2K5 w - - 0 1', chl = ['a0b0', 'b9a7', 'b0a0', 'a7b9', 'a0b0', 'b9a7', 'b0a0', 'a7b9'];
  g = play(CH, chl);
  eq(g.status(), { over: true, result: '0-1', winner: 'b', reason: 'perpetual-chase', check: false }, '車每步都捉無根的馬 → 長捉判負');
  // 黑方長捉（顏色對調）
  g = play('r2k5/9/9/9/9/4P4/9/9/9/1N2K4 b - - 0 1', ['a9b9', 'b0a2', 'b9a9', 'a2b0', 'a9b9', 'b0a2', 'b9a9', 'a2b0']);
  eq(g.status().reason + '／' + g.status().winner, 'perpetual-chase／w', '黑車長捉紅馬 → 黑方判負');
  // 循環判和：雙方的馬來回跳
  g = play(E.START, ['h0g2', 'h9g7', 'g2h0', 'g7h9', 'h0g2', 'h9g7', 'g2h0']);
  ok(!g.status().over && g.repetitions() === 2, '來回跳：還沒三次');
  g.move('g7h9');
  eq(g.status(), { over: true, result: '1/2-1/2', winner: null, reason: 'repetition', check: false }, '沒有將軍也沒有捉 → 循環判和');
  // 車來回走但對方的子有保護 → 不算捉 → 和
  g = play('1nbck4/9/9/4p4/9/9/9/9/9/R2K5 w - - 0 1', ['a0b0', 'b9a7', 'b0a0', 'a7b9', 'a0b0', 'b9a7', 'b0a0', 'a7b9']);
  eq(g.status().reason, 'repetition', '同樣車來回捉馬，但馬有根（a7 有象、b9 有隔象的砲）→ 不算捉 → 循環判和');
  // 自然限著
  g = E.game('4k4/9/9/9/9/9/9/9/9/3K1R3 w - - 119 80');
  ok(!g.status().over && g.halfmove() === 119, '119 個半步：還沒');
  g.move('f0f1');
  eq(g.status(), { over: true, result: '1/2-1/2', winner: null, reason: 'move-limit', check: false }, '120 個半步沒有吃子 → 和');
  g = E.game('4k4/9/9/9/9/9/9/9/5r3/3K1R3 w - - 119 80'); g.move('f0f1');
  ok(g.halfmove() === 0 && !g.status().over, '吃子會把半步數歸零');
  // 子力不足
  eq(E.game('3ak4/4a4/4b4/9/9/9/9/4B4/4A4/3AK4 w - - 0 1').status().reason, 'insufficient', '雙方只剩帥將仕相 → 和');
  ok(!E.game('3ak4/4a4/4b4/9/9/9/P8/4B4/4A4/3AK4 w - - 0 1').status().over, '還有一個兵就不算子力不足');
  eq(E.game().status(), { over: false, result: null, winner: null, reason: null, check: false }, '開局：還沒結束');
  ok(typeof E.RULES === 'string' && /長將/.test(E.RULES) && /120/.test(E.RULES), 'RULES 說明（' + E.RULES + '）');
}

sect('中文記譜');
{
  let g = E.game();
  const seq = [['h2e2', '炮二平五'], ['h9g7', '馬８進７'], ['h0g2', '馬二進三'], ['i9h9', '車９平８'], ['i0h0', '車一平二'], ['b9c7', '馬２進３'], ['c3c4', '兵七進一'], ['g6g5', '卒７進１'], ['h0h6', '車二進六'], ['h7i7', '砲８平９']];
  seq.forEach(([u, z]) => { const m = g.move(u); eq(m && m.zh, z, u + ' → ' + z); });
  eq(zhs(E.START, 'e0'), ['帥五進一'], '帥五進一');
  eq(zhs(E.START, 'f0'), ['仕四進五'], '仕四進五');
  eq(zhs(E.START, 'g0').sort(), ['相三進一', '相三進五'], '相三進五／相三進一');
  eq(zhs(E.START, 'b2').includes('炮八進四') && zhs(E.START, 'b2').includes('炮八退一'), true, '炮八進四、炮八退一');
  const B1 = play(E.START, ['h2e2']).fen();
  eq(zhs(B1, 'g9').sort(), ['象７進５', '象７進９'], '黑象：象７進５');
  eq(zhs(B1, 'd9'), ['士４進５'], '黑士：士４進５');
  eq(zhs(B1, 'b7').includes('砲２進４') && zhs(B1, 'b7').includes('砲２平５'), true, '黑砲：砲２進４、砲２平５');
  // 前／後
  const TWO = '4k4/9/9/9/9/7R1/9/9/9/3K3R1 w - - 0 1';
  ok(zhs(TWO, 'h4').includes('前車進一') && zhs(TWO, 'h4').includes('前車平五') && zhs(TWO, 'h0').includes('後車進一') && zhs(TWO, 'h4').includes('前車退一'), '同一直線兩隻車：前車進一、後車進一、前車平五');
  eq(E.game(TWO).move('前車進一').uci, 'h4h5', '解析「前車進一」');
  eq(E.game(TWO).move('後車進三').uci, 'h0h3', '解析「後車進三」');
  eq(E.game(TWO).move('車二進一'), null, '「車二進一」有兩隻車都能走 → 不接受');
  eq(E.game(TWO).move('車二進五').uci, 'h4h9', '「車二進五」只有前車能走 → 寬鬆接受');
  const BTWO = '1r2k4/9/9/9/1r7/9/9/9/9/3K5 b - - 0 1';
  ok(zhs(BTWO, 'b5').includes('前車進１') && zhs(BTWO, 'b9').includes('後車進１'), '黑方：前車進１（橫線小的在前）');
  const HH = '4k4/9/9/9/9/9/2N6/9/2N6/3K5 w - - 0 1';
  ok(zhs(HH, 'c3').includes('前馬進六') && zhs(HH, 'c1').includes('後馬進六'), '兩隻馬：前馬進六、後馬進六');
  // 三兵、四兵、兩條直線
  const P3 = '3k5/9/4P4/4P4/4P4/9/9/9/9/5K3 w - - 0 1';
  eq(zhs(P3), ['中兵平六', '中兵平四', '前兵平六', '前兵平四', '前兵進一', '後兵平六', '後兵平四', '帥四平五', '帥四進一'].sort(), '同一直線三個兵：前兵／中兵／後兵');
  eq(E.game(P3).move('中兵平四').uci, 'e6f6', '解析「中兵平四」');
  const P4 = '3k5/4P4/4P4/4P4/4P4/9/9/9/9/5K3 w - - 0 1';
  ok(zhs(P4).includes('一兵進一') && zhs(P4).includes('二兵平六') && zhs(P4).includes('四兵平四'), '四個兵：一兵、二兵、三兵、四兵（序數放在兵前面）');
  eq(E.game(P4).move('三兵平四').uci, 'e6f6', '解析「三兵平四」');
  const PP2 = '3k5/9/9/3P1P3/3P1P3/9/9/9/9/4K4 w - - 0 1';
  ok(zhs(PP2).includes('前六進一') && zhs(PP2).includes('後四平三') && zhs(PP2).includes('前四平五'), '兩條直線各兩個兵：前六進一、後四平三（省略兵字）');
  eq(E.game(PP2).move('後六平七').uci, 'd5c5', '解析「後六平七」');
  const BP3 = '5k3/9/9/9/9/2p6/2p6/2p6/9/4K4 b - - 0 1';
  ok(zhs(BP3).includes('前卒進１') && zhs(BP3).includes('前卒平２') && zhs(BP3).includes('中卒平２') && zhs(BP3).includes('後卒平４'), '黑方三個卒：前卒進１、中卒平２、後卒平４（橫線小的在前）');
  eq(E.game(BP3).move('前卒進１').uci, 'c2c1', '解析「前卒進１」');
  // 變體字、半形數字、簡體、WXF
  const alt = [['炮2平5', E.START, 'h2e2'], ['炮二平五', E.START, 'h2e2'], ['俥一進一', E.START, 'i0i1'], ['傌二進三', E.START, 'h0g2'], ['C2.5', E.START, 'h2e2'], ['H2+3', E.START, 'h0g2'],
    ['马8进7', B1, 'h9g7'], ['馬8進7', B1, 'h9g7'], ['砲８平５', B1, 'h7e7'], ['炮8平5', B1, 'h7e7'], ['包８平５', B1, 'h7e7'], ['象7進5', B1, 'g9e7'], ['將５進１', B1, 'e9e8'], ['士6进5', B1, 'f9e8'],
    ['帥五進一', E.START, 'e0e1'], ['帅5进1', E.START, 'e0e1'], ['仕4進5', E.START, 'f0e1'], ['兵7進1', E.START, 'c3c4'], ['車九進一', E.START, 'a0a1'], [' 炮 二 平 五 ', E.START, 'h2e2']];
  alt.forEach(([s, fen, u]) => { const m = E.game(fen).move(s); eq(m && m.uci, u, '解析「' + s + '」'); });
  ['炮二平十', '馬二進四', '炮五平二', '兵七進二', 'xyz', '', '車二進'].forEach((s) => eq(E.game().move(s), null, '不合法的記譜回 null：「' + s + '」'));
  // 隨機對局：每一步的 zh 在合法著法裡唯一，而且解析回來是同一步
  const r = seeded(77);
  let pos = 0, moves = 0, dup = 0, bad = 0;
  for (let k = 0; k < 24; k++) {
    const gg = E.game();
    for (let ply = 0; ply < 140; ply++) {
      const ms = gg.moves();
      if (!ms.length) break;
      const fen = gg.fen(), core = E.core, p = new core.Pos().load(fen), list = core.legalMoves(p), seen = {};
      pos++;
      for (const mv of ms) {
        moves++;
        if (seen[mv.zh]) dup++; seen[mv.zh] = 1;
        const x = core.findMove(p, mv.zh, list);
        if (!x || core.uciOf(x) !== mv.uci) { bad++; if (bad < 4) console.log('    解析失敗：' + fen + ' ' + mv.uci + ' ' + mv.zh); }
      }
      const caps = ms.filter((m) => m.captured && m.piece !== 'p');
      const pool = caps.length && r() < 0.35 ? caps : ms;
      gg.move(pool[Math.floor(r() * pool.length)].uci);
    }
  }
  console.log('  記譜來回：' + pos + ' 個局面、' + moves + ' 個著法');
  eq(dup, 0, '每個局面的中文記譜都不重複');
  eq(bad, 0, '每個中文記譜都解析回同一步');
}

sect('FEN 與 validate');
{
  const fens = [E.START, MID, '3ak4/4a4/9/9/4R4/9/9/5R3/9/3K5 b - - 7 41', '4k4/9/9/9/9/4C4/9/9/9/4K4 w - - 0 1'];
  fens.forEach((f) => eq(E.game(f).fen(), f, 'FEN 來回一致：' + f.split(' ')[0]));
  eq(E.game().fen(), E.START, '不給 FEN＝標準開局');
  eq(E.game('rheakaehr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RHEAKAEHR w').fen(), E.START, '接受 e（象）、h（馬）與只有兩欄的 FEN');
  eq(E.game(E.START.replace(' w ', ' b ')).turn(), 'b', 'b＝黑方先走');
  const bad = [
    ['', 'FEN'], ['garbage', 'FEN'], ['rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/RNBAKABNR w', '10 列'],
    ['rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABN w', '9 格'], ['rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNRR w', '超過'],
    ['rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR x', '輪到誰'], ['rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNX w', '無法辨識'],
    ['rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBKKABNR w', '剛好一個'], ['4k4/9/9/9/9/9/9/9/9/2K6 w', '九宮'],
    ['4k4/9/9/9/9/9/4B4/9/9/3K5 w', '相'], ['4k4/9/9/9/2B6/9/9/9/9/3K5 w', '相'], ['4k4/9/9/9/9/9/9/4P4/9/3K5 w', '出發橫線'],
    ['4k4/9/9/9/9/9/3P5/9/9/3K5 w', '原本的直線'], ['4k4/9/9/9/9/9/9/9/9/3KA4 w', '仕'], ['3ka4/9/9/9/9/9/9/9/9/3K5 w', '士'],
    ['4k4/9/9/9/4R4/9/9/9/9/3K5 w', '將軍'], ['4k4/9/9/9/9/9/9/9/9/4K4 w', '照面'], ['4k4/9/9/9/9/9/9/9/9/RRRK5 w', '太多'],
    ['rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR w - - x 1', '步數'], ['4k4/9/9/9/9/9/9/9/9/3K5 w - - 0 1 extra', '欄位']
  ];
  bad.forEach(([f, want]) => {
    const v = E.validate(f);
    ok(!v.ok && typeof v.error === 'string' && v.error.indexOf(want) >= 0, '不合法：' + JSON.stringify(f.split(' ')[0]) + ' → ' + v.error);
    ok(throws(() => E.game(f)), 'game() 也丟錯誤：' + JSON.stringify(f.split(' ')[0]));
  });
  eq(E.validate(E.START), { ok: true, error: null }, 'validate：合法');
  ok(E.validate('3k5/9/9/9/9/9/9/9/9/4K4 b - - 0 1').ok, '輪到被將軍（照面不算，因為不在同一直線）的一方是合法的');
  ok(E.validate('4k4/9/9/9/4R4/9/9/9/9/3K5 b - - 0 1').ok, '輪到被將軍的一方走：合法');
}

sect('走棋與悔棋');
{
  let g = E.game();
  ok(g.move('h2e2') && g.move('h9g7') && g.move({ from: 'h0', to: 'g2' }) && g.move('車９平８'), 'uci、中文、物件都能走');
  eq(g.history().map((m) => m.zh), ['炮二平五', '馬８進７', '馬二進三', '車９平８'], 'history 依序');
  eq(g.lastMove().uci, 'i9h9', 'lastMove');
  eq([g.ply(), g.moveNumber(), g.halfmove(), g.turn()], [4, 3, 4, 'w'], 'ply／moveNumber／halfmove／turn');
  eq(g.move('e2e6').captured, 'p', '炮打中卒：captured');
  eq(g.halfmove(), 0, '吃子後半步數歸零');
  eq(g.move('h2h9'), null, '不合法的 uci 回 null');
  eq(g.move({ from: 'a9', to: 'b8' }), null, '不合法的物件回 null');
  eq(g.move(null), null, '亂給參數回 null');
  eq(g.move('e9d9'), null, '不能走到自己的子上');
  ok(g.legal('g7e6') && !g.legal('d9e8') && g.ply() === 5, 'legal()：只檢查不走（士 d9e8 會變成炮架、讓將被將軍 → 不合法）');
  const before = g.fen(); g.move('g7e6'); const u = g.undo();
  ok(u && u.uci === 'g7e6' && u.captured === 'c' && g.fen() === before, 'undo 回到上一步');
  eq(E.game().undo(), null, '沒有棋可悔回 null');
  ok(E.game().move('H2E2') && E.game().move('h2-e2'), 'uci 大寫、加 - 也接受');
  const mv = E.game().moves({ square: 'h2' });
  ok(mv.length === 12 && mv.every((m) => m.from === 'h2' && m.color === 'w' && m.piece === 'c' && !m.check && !m.mate && 'zh' in m && ('captured' in m) === (m.uci === 'h2h9')), 'moves({square})：只列這一格、只有 h2h9（炮打馬）有 captured');
  eq(Object.keys(E.game().moves()[0]), ['from', 'to', 'color', 'piece', 'uci', 'zh', 'check', 'mate'], 'Move 欄位（沒吃子就沒有 captured）');
  eq(E.game().moves({ square: 'e5' }), [], '空格子沒有著法');
  // 隨機下 200 步再全部悔回去
  const r = seeded(20261212);
  g = E.game();
  const fens = [g.fen()];
  for (let k = 0; k < 200; k++) { const ms = g.moves(); if (!ms.length) break; g.move(ms[Math.floor(r() * ms.length)].uci); fens.push(g.fen()); }
  ok(fens.length > 60, '隨機對局走了 ' + (fens.length - 1) + ' 步');
  let same = true;
  for (let k = fens.length - 1; k > 0; k--) { if (g.fen() !== fens[k]) same = false; g.undo(); }
  ok(same && g.fen() === fens[0], '悔棋把 FEN 完整還原（共 ' + (fens.length - 1) + ' 步）');
  g = E.game(); g.move('h2e2'); g.move('h9g7');
  const c = g.clone(); c.move('h0g2');
  ok(g.fen() !== c.fen() && g.history().length === 2 && c.history().length === 3 && c.history()[0].zh === '炮二平五', 'clone 之後互不影響');
  eq(c.startFen(), E.START, 'clone 保留起始局面');
  eq(E.game().material(), { w: { r: 2, n: 2, c: 2, a: 2, b: 2, p: 5 }, b: { r: 2, n: 2, c: 2, a: 2, b: 2, p: 5 } }, 'material');
  eq(E.game().pieces().length, 32, 'pieces 32 個');
  eq(E.game().pieces()[0], { sq: 'a0', type: 'r', color: 'w' }, 'pieces 欄位');
  eq([E.game().get('e0'), E.game().get('b7'), E.game().get('e5')], [{ type: 'k', color: 'w' }, { type: 'c', color: 'b' }, null], 'get');
  eq([E.game().kingSquare('w'), E.game().kingSquare('b')], ['e0', 'e9'], 'kingSquare');
  ok(E.game().attacked('e2', 'w') && E.game().attacked('h9', 'w') && !E.game().attacked('e4', 'b') && !E.game().attacked('b4', 'w') && E.game().attacked('a4', 'w'), 'attacked（相管 e2、炮隔砲打 h9、兵管 a4、炮沒架子管不到 b4）');
  ok(E.NAMES.w.k === '帥' && E.NAMES.b.k === '將' && E.NAMES.b.c === '砲' && E.NAMES.w.p === '兵' && E.NAMES.b.p === '卒' && E.NAMES.b.a === '士' && E.NAMES.b.b === '象', 'NAMES');
}

sect('PGN');
{
  let g = play(E.START, ['h2e2', 'h9g7', 'h0g2']);
  let p = g.pgn({ Red: '你', Black: '餘溫', Event: '友誼賽' });
  ok(p.includes('[Game "Chinese Chess"]') && p.includes('[Event "友誼賽"]') && p.includes('[Red "你"]') && p.includes('[Black "餘溫"]') && p.includes('[Result "*"]') && p.includes('[Date "'), 'PGN 標頭');
  ok(/\n\n1\. 炮二平五 馬８進７ 2\. 馬二進三 \*\n$/.test(p), '棋譜本文（' + JSON.stringify(p.split('\n\n')[1]) + '）');
  ok(!p.includes('[FEN'), '標準開局不寫 FEN');
  g = E.game('4k4/9/4N4/8p/9/9/9/C8/9/3K5 w - - 0 1'); g.move('a2e2');
  p = g.pgn();
  ok(p.includes('[FEN "4k4/9/4N4/8p/9/9/9/C8/9/3K5 w - - 0 1"]') && /炮九平五 1-0\n$/.test(p), '自訂局面：FEN 標頭、將死 1-0');
  ok(/0-1\n$/.test(E.game().pgn({ Result: '0-1' })), '可以覆寫結果（例如認輸）');
  g = E.game('3ak4/4a4/9/9/4R4/9/9/5R3/9/3K5 b - - 0 30');
  ok(/\[Result "1-0"\]/.test(g.pgn()), '困斃：1-0');
  g = play(E.START.replace(' w ', ' b '), ['h9g7', 'h0g2']);
  ok(/\n\n1\.\.\. 馬８進７ 2\. 馬二進三 \*\n$/.test(g.pgn()), '黑方先走：1... 開頭');
}

sect('AI：等級與人格');
{
  eq(AI.LEVELS.length, 11, 'LEVELS 有 0～10');
  eq(AI.LEVELS[0], null, 'LEVELS[0] 是 null');
  const want = [[1, '初學者', 400, '容易出現失誤'], [2, '入門', 600, '理解基本規則'], [3, '普通', 800, '基礎攻防'], [4, '熟練', 1000, '懂得交換棋子'], [5, '中階', 1200, '基礎戰術'],
    [6, '進階', 1500, '多步預判'], [7, '高手', 1800, '完整戰略'], [8, '專家', 2100, '精密計算'], [9, '大師', 2400, '高階戰術'], [10, '極限', 2800, '高強度引擎']];
  want.forEach(([lv, zh, elo, note]) => { const L = AI.LEVELS[lv]; eq([L.lv, L.zh, L.elo, L.note], [lv, zh, elo, note], 'Lv' + lv + ' 名稱／Elo／說明'); ok(L.cfg && L.cfg.maxDepth > 0 && L.cfg.timeMs > 0, 'Lv' + lv + ' 有 cfg'); });
  ok(AI.LEVELS[10].cfg.timeMs >= 2000 && AI.LEVELS[10].cfg.timeMs <= 3000, 'Lv10 預設約 2500 毫秒');
  const pw = [['tsundere', '傲嬌型', '主動進攻、不輕易認輸'], ['schemer', '腹黑型', '誘導交換、設置戰術陷阱'], ['gentle', '溫柔型', '穩健防守、適時教學'], ['kuudere', '三無型', '精密計算、極少發言'],
    ['puppy', '犬系', '積極交換棋子、大膽進攻'], ['wave', '電波型', '冷門開局、出其不意'], ['rational', '理性型', '控制局勢、重視子力效率'], ['lazy', '慵懶型', '簡化棋局、偏好殘局']];
  eq(AI.PERSONAS.map((p) => [p.id, p.zh, p.style]), pw, '8 種人格：id／名稱／風格');
  ok(AI.PERSONAS.every((p) => Object.keys(p).join() === 'id,zh,style,note' && p.note), '人格欄位剛好是 { id, zh, style, note }');
  // 評估要左右對稱、紅黑對稱（翻轉棋盤＋交換顏色＋交換輪到誰 → 走棋方分數一樣）
  const flip = (f) => { const [bd, sd, ...rest] = f.split(' '); return bd.split('/').reverse().map((r) => r.replace(/[a-z]/gi, (c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase()))).join('/') + ' ' + (sd === 'w' ? 'b' : 'w') + ' ' + rest.join(' '); };
  const mirror = (f) => { const [bd, ...rest] = f.split(' '); return bd.split('/').map((r) => [...r.replace(/\d/g, (d) => '.'.repeat(+d))].reverse().join('').replace(/\.+/g, (m) => m.length)).join('/') + ' ' + rest.join(' '); };
  const rs = seeded(5);
  let asym = 0, ne = 0, ge = E.game();
  for (let k = 0; k < 400; k++) {
    const ms = ge.moves();
    if (!ms.length || ge.status().over) { ge = E.game(); continue; }
    ge.move(ms[Math.floor(rs() * ms.length)].uci);
    const f = ge.fen(), v = AI._internal.evaluate(f);
    ne++;
    if (v !== AI._internal.evaluate(flip(f)) || v !== AI._internal.evaluate(mirror(f))) asym++;
  }
  eq(asym, 0, '評估紅黑對稱、左右對稱（' + ne + ' 個局面）');
  eq(AI._internal.evaluate(E.START), 10, '開局評估＝先手的 10 分');
  const bk = AI._internal.book();
  ok(bk.lines >= 25 && bk.lines <= 60 && bk.offbeat >= 8, '開局庫 ' + bk.lines + ' 條（冷門 ' + bk.offbeat + ' 條）');
  eq(bk.bad, [], '開局庫每一步都合法');
}

sect('AI：每個等級都下合法的棋');
{
  const P6 = [
    ['開局', E.START], ['中局', MID], ['殘局', '3ak4/4a4/4b4/9/2p6/6P2/9/4B4/4A4/2N1KA3 w - - 0 40'],
    ['被將軍', '4k4/9/9/9/3r5/R8/9/9/9/3K5 w - - 0 1'], ['只有一步', '3ak4/4a4/9/9/4R4/9/9/9/9/3K5 b - - 0 1'],
    ['黑方', play(E.START, ['h2e2']).fen()]
  ];
  const ids = AI.PERSONAS.map((p) => p.id), combos = [];
  for (let lv = 1; lv <= 10; lv++) combos.push([lv, ids[lv % 8]]);
  ids.forEach((id) => combos.push([6, id]));
  let bad = 0, n = 0;
  for (const [lv, per] of combos) {
    for (const [name, fen] of P6) {
      const r = AI.think(fen, { level: lv, persona: per, seed: lv * 31 + n, timeMs: 60 });
      n++;
      if (!r || !isLegal(fen, r.uci) || typeof r.zh !== 'string' || !Array.isArray(r.pv) || r.pv[0] !== r.uci || E.game(fen).move(r.zh).uci !== r.uci) { bad++; console.log('    Lv' + lv + ' ' + per + ' ' + name + '：' + JSON.stringify(r)); }
    }
  }
  eq(bad, 0, n + ' 次思考全部回傳合法著法（zh 也對得上）');
  const one = '3ak4/4a4/9/9/4R4/9/9/9/9/3K5 b - - 0 1', oneList = ucis(one);
  eq(AI.think(one, { level: 10 }).uci, oneList.length === 1 ? oneList[0] : '?', '只有一步可以走（' + oneList.join(',') + '）');
  const st = AI.think('3ak4/4a4/9/9/4R4/9/9/5R3/9/3K5 b - - 0 1', { level: 5 });
  ok(st.uci === null && st.mate === 0 && st.score === -10000, '已經困斃：uci 是 null、score −10000');
}

// 殺棋驗證用：紅方走 u 之後，是不是不管黑怎麼應，紅都能一步殺（將死或困斃）
const winsNow = (g) => { const s = g.status(); return s.over && s.winner === 'w'; };
function mateIn1(fen) { return E.game(fen).moves().filter((m) => { const g = play(fen, [m.uci]); return winsNow(g); }).map((m) => m.uci); }
function mateIn2After(fen, u) {
  const g = play(fen, [u]);
  if (winsNow(g)) return false;
  const replies = g.moves();
  return replies.length > 0 && replies.every((r) => mateIn1(play(g.fen(), [r.uci]).fen()).length > 0);
}

sect('AI：戰術');
{
  const M1 = '4k4/9/4N4/8p/9/9/9/C8/9/3K5 w - - 0 1';
  eq(mateIn1(M1), ['a2e2'], '自建的一步殺：只有炮九平五（馬後炮）');
  for (let lv = 5; lv <= 10; lv++) {
    ['kuudere', 'lazy', 'puppy'].forEach((per, i) => {
      const r = AI.think(M1, { level: lv, persona: per, seed: lv * 7 + i });
      ok(r.uci === 'a2e2' && r.mate === 1 && r.zh === '炮九平五', 'Lv' + lv + ' ' + per + ' 看到一步殺（' + r.zh + '）');
    });
  }
  const M2 = '4k4/9/9/9/9/9/9/9/7R1/3K4R w - - 0 1';
  eq(mateIn1(M2), [], '兩步殺局面：沒有一步殺');
  const m2 = E.game(M2).moves().filter((m) => mateIn2After(M2, m.uci)).map((m) => m.uci);
  ok(m2.length >= 1, '兩步殺局面：驗證過的第一步 ' + m2.join(','));
  for (let lv = 8; lv <= 10; lv++) {
    const t = Date.now(), r = AI.think(M2, { level: lv, seed: lv }), ms = Date.now() - t;
    ok(m2.includes(r.uci) && r.mate === 2 && ms <= AI.LEVELS[lv].cfg.timeMs + 300, 'Lv' + lv + ' 找到兩步殺（' + r.zh + '，mate ' + r.mate + '，' + ms + ' ms）');
  }
  const a = AI.analyse(M2, { timeMs: 500 });
  ok(m2.includes(a.best) && a.mate === 2 && a.score === 9998 && a.pv.length >= 3, 'analyse：兩步殺（' + a.bestZh + '，' + a.pv.join(' ') + '）');
  // 車被馬捉：一定要跑
  const H1 = '3aka3/9/1n7/p3p4/2R6/9/4P1P2/9/9/3AKA3 w - - 0 1';
  const rookHangs = (fen) => E.game(fen).moves().some((m) => m.captured === 'r' && AI._internal.see(fen, m.uci) >= 400);
  ok(rookHangs(play(H1, ['e3e4']).fen()), '（確認：不理它的話車會被馬吃）');
  for (const lv of [4, 6, 8, 10]) {
    const r = AI.think(H1, { level: lv, seed: lv, timeMs: 300 }), after = play(H1, [r.uci]).fen();
    ok(!rookHangs(after), 'Lv' + lv + ' 不會把車留給馬吃（' + r.zh + '）');
  }
  // 有毒的卒：車吃 c6 卒會被馬吃回
  const H2 = '3aka3/1n7/9/2p1p4/9/9/4P1P2/9/9/2RAKA3 w - - 0 1';
  ok(AI._internal.see(H2, 'c0c6') < 0, 'SEE：車吃有馬保護的卒＝虧（' + AI._internal.see(H2, 'c0c6') + '）');
  ok(AI._internal.see('4k4/9/9/9/2p6/9/9/9/9/2R2K3 w - - 0 1', 'c0c5') === 100, 'SEE：車吃沒保護的卒＝+100');
  for (const lv of [4, 6, 8, 10]) {
    const r = AI.think(H2, { level: lv, seed: lv, timeMs: 300 }), after = play(H2, [r.uci]).fen();
    ok(r.uci !== 'c0c6' && !rookHangs(after), 'Lv' + lv + ' 不吃有毒的卒（' + r.zh + '）');
  }
  const ha = AI.analyse(H1, { timeMs: 400 });
  ok(ha.best && ha.best.slice(0, 2) === 'c5' && Array.isArray(ha.pv) && ha.pv[0] === ha.best && ha.depth > 0 && typeof ha.bestZh === 'string', 'analyse：車要跑，有 PV 與深度（' + ha.bestZh + '，' + ha.score + '，深度 ' + ha.depth + '）');
  const h = AI.hint(M1, { timeMs: 300 });
  eq(h.best, 'a2e2', 'hint 也找到殺棋');
  const dead = AI.analyse('3ak4/4a4/9/9/4R4/9/9/5R3/9/3K5 b - - 0 1');
  ok(dead.best === null && dead.mate === 0, 'analyse：已經困斃');
}

sect('AI：不會走成長將／長捉判負');
{
  // 黑方多兩隻車；紅車一直捉黑馬是紅方唯一的「和棋」機會 —— 但第三次重複時會被判長捉負，AI 必須避開
  const P1 = '1n2k4/7rr/9/9/9/9/9/9/9/1R1K5 b - - 0 1', hist = ['b9a7', 'b0a0', 'a7b9', 'a0b0', 'b9a7', 'b0a0', 'a7b9'];
  const g = play(P1, hist), fen = g.fen();
  const g2 = play(P1, hist.concat(['a0b0']));
  eq(g2.status().reason + '／' + g2.status().winner, 'perpetual-chase／b', '（確認：紅再走 a0b0 就是長捉判負）');
  for (const lv of [3, 6, 8, 10]) {
    const r = AI.think(fen, { level: lv, seed: lv, timeMs: 300, history: hist, startFen: P1, persona: 'puppy' });
    ok(r.uci && r.uci !== 'a0b0', 'Lv' + lv + ' 不走會被判長捉負的 a0b0（' + r.zh + '）');
  }
  const an = AI.analyse(fen, { timeMs: 300, history: hist, startFen: P1 });
  ok(an.best !== 'a0b0' && an.score < -300, 'analyse 也會剔除：寧可接受劣勢分數（' + an.bestZh + '，' + an.score + '），也不走「看起來是和棋」的長捉');
  // 長將：紅方一直將軍、第三次會判負 → 搜尋裡就把長將當成輸
  // 長將：黑方多兩隻車，紅車一直將軍；第三次會判紅負 → 搜尋與根節點都要避開
  const PCF = 'R3k4/9/9/8p/9/9/9/7r1/8r/3K5 b - - 0 1', ph = ['e9e8', 'a9a8', 'e8e9', 'a8a9', 'e9e8', 'a9a8', 'e8e9'];
  eq(play(PCF, ph.concat(['a8a9'])).status().reason, 'perpetual-check', '（確認：紅再走 a8a9 就是長將判負）');
  const gp = play(PCF, ph);
  for (const lv of [5, 8]) {
    const rp = AI.think(gp.fen(), { level: lv, seed: 2, timeMs: 300, history: ph, startFen: PCF });
    ok(rp.uci && rp.uci !== 'a8a9', 'Lv' + lv + ' 不走會被判長將負的 a8a9（' + rp.zh + '）');
  }
}

sect('AI：時間、可重現');
{
  console.log('  等級  深度   節點數     時間   節點／秒  著法（中局）');
  for (let lv = 1; lv <= 10; lv++) {
    const t = Date.now(), r = AI.think(MID, { level: lv, seed: 11 }), ms = Date.now() - t;
    console.log('  Lv' + String(lv).padEnd(3) + String(r.depth).padStart(4) + String(r.nodes).padStart(10) + String(ms).padStart(8) + ' ms' + String(ms ? Math.round(r.nodes / ms) + 'k' : '-').padStart(9) + '  ' + r.zh);
    ok(ms <= AI.LEVELS[lv].cfg.timeMs + 300, 'Lv' + lv + ' 思考時間在上限內（' + ms + ' ms）');
    if (lv === 1) ok(ms < 300, 'Lv1 很快（' + ms + ' ms）');
  }
  [['開局', E.START], ['中局', MID]].forEach(([name, fen]) => {
    const t = Date.now(), r = AI.analyse(fen, { timeMs: 1000 }), ms = Date.now() - t;
    console.log('  1 秒分析（' + name + '）：深度 ' + r.depth + '、' + r.nodes + ' 節點、' + Math.round(r.nodes / ms) + 'k 節點／秒、' + r.bestZh + '（' + r.score + '）');
    ok(r.depth >= 7, '1 秒內' + name + '至少算到 7 層（' + r.depth + '）');
  });
  const t = Date.now(), r10 = AI.think(MID, { level: 10, timeMs: 800 }), ms = Date.now() - t;
  ok(ms <= 1100 && r10.uci, '自訂 timeMs 也守得住（800 → ' + ms + ' ms）');
  const a1 = AI.think(MID, { level: 4, seed: 42 }), a2 = AI.think(MID, { level: 4, seed: 42 });
  eq(a1, Object.assign({}, a2, { ms: a1.ms }), 'Lv4 同一個 seed → 完全一樣');
  const b1 = AI.think(MID, { level: 6, persona: 'schemer', seed: 9, depth: 4, timeMs: 20000 }), b2 = AI.think(MID, { level: 6, persona: 'schemer', seed: 9, depth: 4, timeMs: 20000 });
  ok(b1.uci === b2.uci && b1.score === b2.score && b1.nodes === b2.nodes, 'Lv6 腹黑型（固定深度）同一個 seed → 一樣');
  const w1 = AI.think(E.START, { level: 5, persona: 'wave', seed: 3 }), w2 = AI.think(E.START, { level: 5, persona: 'wave', seed: 3 });
  ok(w1.book && w1.uci === w2.uci, '開局庫的選擇也可重現');
  const lv1 = new Set();
  for (let s = 0; s < 12; s++) lv1.add(AI.think(MID, { level: 1, seed: s }).uci);
  ok(lv1.size >= 3, 'Lv1 換 seed 會下不同的棋（' + lv1.size + ' 種）');
  const odd = ['h2d2', 'b2f2', 'h2f2', 'b2d2', 'a3a4', 'f0e1', 'e3e4', 'h2h4', 'b2c2']; // 只出現在冷門線的第一步（過宮炮、士角炮、邊兵……）
  let offW = 0, offK = 0;
  for (let s = 0; s < 30; s++) {
    if (odd.includes(AI.think(E.START, { level: 7, persona: 'wave', seed: s }).uci)) offW++;
    if (odd.includes(AI.think(E.START, { level: 7, persona: 'kuudere', seed: s }).uci)) offK++;
  }
  ok(offW >= 12 && offW > offK * 2, '電波型比較常走冷門開局（電波 ' + offW + '／30、三無 ' + offK + '／30）');
  ok(!AI.think(E.START, { level: 2, seed: 1 }).book && AI.think(E.START, { level: 3, seed: 1 }).book, '開局庫從 Lv3 開始用');
  const reply = AI.think(play(E.START, ['h2e2']).fen(), { level: 8, seed: 5, history: ['h2e2'] });
  ok(reply.book && ['h9g7', 'b9c7', 'h7e7', 'b7e7', 'c6c5', 'g9e7', 'h9i7'].includes(reply.uci), '黑方應中炮也走開局庫（' + reply.zh + '）');
}

sect('AI：覆盤');
{
  const H2 = '3aka3/1n7/9/2p1p4/9/9/4P1P2/9/9/2RAKA3 w - - 0 1';
  const prog = [];
  const rv = AI.review(H2, ['c0c6', 'b8c6', 'e3e4', 'c6d4'], { timeMs: 150, onProgress: (i, n) => prog.push([i, n]) });
  eq(rv.moves.length, 4, '每一步都有評語');
  eq(rv.moves[0].cls, 'blunder', '車吃有毒的卒是 blunder（loss ' + rv.moves[0].loss + '）');
  ok(rv.moves[0].before > 300 && rv.moves[0].after < 0, 'before／after 是紅方觀點（' + rv.moves[0].before + ' → ' + rv.moves[0].after + '）');
  ok(['best', 'good', 'brilliant'].includes(rv.moves[1].cls) && rv.moves[1].zh === '馬２進３', '馬吃車是好棋（' + rv.moves[1].cls + '）');
  ok(rv.moves.every((m) => m.ply >= 1 && (m.color === 'w' || m.color === 'b') && typeof m.uci === 'string' && typeof m.zh === 'string' && m.loss >= 0 && typeof m.best === 'string' && typeof m.bestZh === 'string'), '欄位齊全');
  eq(Object.keys(rv.moves[0]), ['ply', 'color', 'uci', 'zh', 'best', 'bestZh', 'before', 'after', 'loss', 'cls'], 'review 著法欄位');
  ok(rv.accuracy.w >= 0 && rv.accuracy.w <= 100 && rv.accuracy.b >= 0 && rv.accuracy.b <= 100 && rv.accuracy.w < rv.accuracy.b, '送車的一方準確度比較低（紅 ' + rv.accuracy.w + '、黑 ' + rv.accuracy.b + '）');
  ok(Math.round(rv.accuracy.w * 10) === rv.accuracy.w * 10, '準確度取一位小數');
  const tot = (c) => Object.values(rv.counts[c]).reduce((x, y) => x + y, 0);
  ok(tot('w') === 2 && tot('b') === 2 && rv.counts.w.blunder >= 1, 'counts 加起來等於步數');
  eq(Object.keys(rv.counts.w), ['brilliant', 'best', 'good', 'inaccuracy', 'mistake', 'blunder'], 'cls 種類跟西洋棋一樣');
  eq(prog[prog.length - 1], [5, 5], 'onProgress 回報到最後');
  const mate = AI.review('4k4/9/4N4/8p/9/9/9/C8/9/3K5 w - - 0 1', ['a2e2'], { timeMs: 80 });
  ok(mate.moves[0].cls === 'best' && mate.moves[0].after === 2000, '將死那一步是 best、after＝2000');
  const pcr = AI.review('4k4/R8/9/8p/9/9/9/9/9/3K5 w - - 0 1', ['a8a9', 'e9e8', 'a9a8', 'e8e9', 'a8a9', 'e9e8', 'a9a8', 'e8e9'], { timeMs: 60 });
  eq(pcr.moves[7].after, -2000, '長將判負：最後局面算紅方輸（−2000）');
  ok(throws(() => AI.review(E.START, ['h2e2', 'h2e2'])), '不合法的棋譜會丟錯誤');
  eq(AI.review(E.START, [], {}).accuracy, { w: 100, b: 100 }, '空棋譜');
  const quiet = AI.review(E.START, ['h2e2', 'h9g7', 'h0g2', 'i9h9'], { timeMs: 60 });
  ok(quiet.moves.every((m) => m.cls !== 'brilliant' && m.cls !== 'blunder'), '普通開局沒有 brilliant／blunder（' + quiet.moves.map((m) => m.cls).join(',') + '）');
}

sect('Worker 協定');
{
  const dir = path.join(__dirname, '../../os');
  const out = [];
  const ctx = { console, Date, Math, postMessage: null };
  ctx.self = ctx;
  ctx.importScripts = (...files) => files.forEach((f) => vm.runInContext(fs.readFileSync(path.join(dir, f), 'utf8'), ctx, { filename: f }));
  ctx.postMessage = (m) => out.push(JSON.parse(JSON.stringify(m)));
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(dir, 'xq-worker.js'), 'utf8'), ctx, { filename: 'xq-worker.js' });
  ok(typeof ctx.onmessage === 'function' && ctx.XQEngine && ctx.XQAI, 'Worker 載入引擎與 AI（self.XQEngine、self.XQAI）');
  ctx.onmessage({ data: { id: 1, cmd: 'think', args: [E.START, { level: 2, seed: 1 }] } });
  ok(out[0] && out[0].id === 1 && out[0].ok && isLegal(E.START, out[0].result.uci) && typeof out[0].result.zh === 'string', 'think → { id, ok, result }');
  ctx.onmessage({ data: { id: 2, cmd: 'review', args: [E.START, ['h2e2', 'h9g7'], { timeMs: 30 }] } });
  const pr = out.filter((m) => m.id === 2 && m.progress);
  ok(pr.length === 3 && pr[2].progress.join() === '3,3' && out[out.length - 1].ok && out[out.length - 1].result.moves.length === 2, 'review 會回報進度 { id, progress:[i,n] }');
  ctx.onmessage({ data: { id: 3, cmd: 'nope', args: [] } });
  ok(out[out.length - 1].id === 3 && out[out.length - 1].ok === false && /不支援/.test(out[out.length - 1].error), '不認得的指令 → ok:false');
  ctx.onmessage({ data: { id: 4, cmd: 'analyse', args: ['bad fen', {}] } });
  ok(out[out.length - 1].ok === false && out[out.length - 1].error, 'FEN 錯誤 → ok:false＋訊息（' + out[out.length - 1].error + '）');
  ctx.onmessage({ data: { id: 5, cmd: 'hint', args: [E.START, { timeMs: 50 }] } });
  ok(out[out.length - 1].ok && out[out.length - 1].result.best && out[out.length - 1].result.bestZh, 'hint');
}

sect('棋力：Lv8 對 Lv2');
{
  const val = (m) => m.p + 2 * m.a + 2 * m.b + 4 * m.n + 4.5 * m.c + 9 * m.r;
  function match(wl, bl, seed) {
    const g = E.game(), hist = [];
    while (hist.length < 60 && !g.status().over) {
      const lv = g.turn() === 'w' ? wl : bl;
      const r = AI.think(g.fen(), { level: lv, seed: seed * 1000 + hist.length, history: hist, timeMs: lv >= 8 ? 120 : undefined, persona: AI.PERSONAS[(seed + hist.length) % 8].id });
      if (!g.move(r.uci)) return { res: 'illegal' };
      hist.push(r.uci);
    }
    const st = g.status(), mt = g.material(), d = val(mt.w) - val(mt.b);
    let w = 0.5;
    if (st.over) w = st.result === '1-0' ? 1 : st.result === '0-1' ? 0 : 0.5;
    else if (d >= 3) w = 1; else if (d <= -3) w = 0;
    return { w, plies: hist.length, reason: st.reason || ('子力差 ' + d) };
  }
  const t = Date.now();
  let s8 = 0, s2 = 0;
  for (let k = 0; k < 4; k++) {
    const r8 = k % 2 === 0, r = match(r8 ? 8 : 2, r8 ? 2 : 8, k + 1);
    ok(r.res !== 'illegal', '對局沒有不合法著法');
    const p8 = r8 ? r.w : 1 - r.w;
    s8 += p8; s2 += 1 - p8;
    console.log('  第 ' + (k + 1) + ' 局（Lv8 執' + (r8 ? '紅' : '黑') + '）：Lv8 得 ' + p8 + '，' + r.plies + ' 步，' + r.reason);
  }
  console.log('  總分 Lv8 ' + s8 + ' : ' + s2 + ' Lv2（' + (Date.now() - t) + ' ms）');
  ok(s8 > s2, 'Lv8 比 Lv2 強');
}

console.log((fail ? '✘' : '✔') + ' 象棋測試：通過 ' + pass + ' 項，失敗 ' + fail + ' 項（' + ((Date.now() - T0) / 1000).toFixed(1) + ' 秒）');
process.exit(fail ? 1 : 0);

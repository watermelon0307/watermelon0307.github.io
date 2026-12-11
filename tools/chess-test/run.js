// 西洋棋：規則引擎與 AI 測試（node tools/chess-test/run.js）
'use strict';
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const E = require(path.join(__dirname, '../../os/chess-engine.js'));
const AI = require(path.join(__dirname, '../../os/chess-ai.js'));
let pass = 0, fail = 0;
const T0 = Date.now();
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('  ✘ ' + m); } };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), m + '（得到 ' + JSON.stringify(a) + '，應為 ' + JSON.stringify(b) + '）');
const throws = (f) => { try { f(); return false; } catch (e) { return true; } };
function sect(t) { console.log('▸ ' + t); }
function seeded(seed) { let t = seed >>> 0; return () => { t = (t + 0x6D2B79F5) | 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
const sans = (g) => g.moves().map((m) => m.san).sort();
const isLegal = (fen, uci) => E.game(fen).moves().some((m) => m.uci === uci);

sect('perft（走法產生器）');
{
  const KIWI = 'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq -';
  const cases = [
    ['開局', E.START, [20, 400, 8902, 197281, 4865609]],
    ['Kiwipete', KIWI, [48, 2039, 97862]],
    ['殘局（吃過路兵、將軍）', '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - -', [14, 191, 2812, 43238]],
    ['升變＋易位', 'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
    ['升變陷阱', 'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]]
  ];
  for (const [name, fen, arr] of cases) {
    arr.forEach((n, i) => {
      const t = Date.now(), got = E.perft(fen, i + 1), ms = Date.now() - t;
      eq(got, n, name + ' perft(' + (i + 1) + ')');
      if (n > 1e6) console.log('  ' + name + ' perft(' + (i + 1) + ') = ' + got + '，' + ms + ' ms（' + (got / ms / 1000).toFixed(1) + 'M 節點／秒）');
      if (n > 1e6) ok(ms < 6000, 'perft(5) 要在 6 秒內（' + ms + ' ms）');
    });
  }
}

sect('FEN');
{
  const fens = [
    E.START,
    'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
    'rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3',
    '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 b - - 13 57',
    'r3k3/8/8/8/8/8/8/4K2R b Kq - 0 1'
  ];
  fens.forEach((f) => eq(E.game(f).fen(), f, 'FEN 來回一致：' + f.split(' ')[0]));
  eq(E.game().fen(), E.START, '不給 FEN＝標準開局');
  eq(E.game('rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1').fen(), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1', '沒有兵能吃的過路兵格會被整理成 -');
  eq(E.game('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -').fen(), E.START, '只有 4 欄也可以（步數補 0 1）');
  eq(E.game('4k3/8/8/8/8/8/8/R3K3 w KQkq - 0 1').fen(), '4k3/8/8/8/8/8/8/R3K3 w Q - 0 1', '王車不在原位的易位權會拿掉');
  const bad = ['', 'garbage', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP w KQkq - 0 1', 'rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQ1BNR w KQkq - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR x KQkq - 0 1',
    'Pnbqkbnr/pppppppp/8/8/8/8/1PPPPPPP/RNBQKBNR w KQkq - 0 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq e4 0 1',
    'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - x 1', 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKKNR w KQkq - 0 1',
    '4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1', 'rnbqkbnr/ppppzppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'];
  bad.forEach((f) => ok(throws(() => E.game(f)), '不合法的 FEN 要丟錯誤：' + JSON.stringify(f)));
  let msg = ''; try { E.game('8/8/8/8/8/8/8/8 w - - 0 1'); } catch (e) { msg = e.message; }
  ok(/王/.test(msg), '錯誤訊息是中文（' + msg + '）');
  eq(E.validate(E.START), { ok: true, error: null }, 'validate：合法');
  ok(!E.validate('x').ok, 'validate：不合法');
}

sect('SAN');
{
  let g = E.game('rnbqkbnr/pppppppp/8/8/8/5N2/PPP1PPPP/RNBQKB1R w KQkq - 0 1');
  ok(sans(g).includes('Nbd2') && sans(g).includes('Nfd2'), '兩隻馬去同一格：寫出發直行（Nbd2／Nfd2）');
  g = E.game('7k/8/8/R7/8/8/8/R3K3 w - - 0 1');
  ok(sans(g).includes('R1a3') && sans(g).includes('R5a3'), '同一直行的兩隻車：寫出發橫列（R1a3／R5a3）');
  g = E.game('8/7k/8/8/8/Q7/8/Q1Q1K3 w - - 0 1');
  ok(sans(g).includes('Qa1b2'), '三隻后：直行、橫列都撞到就寫完整格子（Qa1b2）');
  g = E.game('7k/4P3/8/8/8/8/8/K7 w - - 0 1');
  ok(sans(g).includes('e8=Q+') && sans(g).includes('e8=R+') && sans(g).includes('e8=N') && sans(g).includes('e8=B'), '升變：e8=Q+、e8=R+、e8=N、e8=B');
  eq(g.moves({ square: 'e7' }).length, 4, '升變分成 4 個著法');
  g = E.game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  ok(sans(g).includes('O-O') && sans(g).includes('O-O-O'), '易位：O-O、O-O-O');
  let m = g.move('O-O');
  ok(m && m.flags === 'k' && m.rookFrom === 'h1' && m.rookTo === 'f1' && m.to === 'g1', '王翼易位：flags k、車 h1→f1');
  eq(g.fen(), 'r3k2r/8/8/8/8/8/8/R4RK1 b kq - 1 1', '易位之後的 FEN');
  m = g.move('O-O-O');
  ok(m && m.flags === 'q' && m.rookFrom === 'a8' && m.rookTo === 'd8', '后翼易位：flags q、車 a8→d8');
  g = E.game('rnbqkbnr/ppp1pppp/8/3pP3/8/8/PPPP1PPP/RNBQKBNR w KQkq d6 0 3');
  m = g.move('exd6');
  ok(m && m.flags === 'e' && m.epCapture === 'd5' && m.captured === 'p' && m.san === 'exd6', '吃過路兵 exd6：flags e、epCapture d5');
  eq(g.get('d5'), null, '被吃的兵真的拿掉了');
  g = E.game();
  ['e4', 'e5', 'Bc4', 'Nc6'].forEach((s) => g.move(s));
  m = g.move('Bxf7+');
  ok(m && m.san === 'Bxf7+' && m.check && !m.mate && m.captured === 'p' && m.flags === 'c', '將軍：Bxf7+');
  g = E.game();
  ['f3', 'e5', 'g4'].forEach((s) => g.move(s));
  m = g.move('Qh4#');
  ok(m && m.san === 'Qh4#' && m.mate && m.check, '將死：Qh4#');
  g = E.game();
  m = g.move('e4');
  ok(m && m.flags === 'b' && m.piece === 'p' && m.color === 'w' && m.uci === 'e2e4' && m.from === 'e2' && m.to === 'e4', '兵走兩步：flags b、uci e2e4');
  eq(E.game().moves({ square: 'e2' }).map((x) => x.san), ['e3', 'e4'], 'moves({square})：只列這一格');
  eq(E.game().moves({ square: 'e4' }), [], '空格子沒有著法');
}

sect('走棋與悔棋');
{
  let g = E.game();
  ok(g.move('e4') && g.move('e7e5') && g.move({ from: 'g1', to: 'f3' }), 'SAN、UCI、物件都能走');
  eq(g.history().map((m) => m.san), ['e4', 'e5', 'Nf3'], 'history 依序');
  ok(g.move('Nc6') && g.move('Bb5') && g.move('a6'), '繼續走');
  eq(g.move('e5'), null, '不合法的 SAN 回 null');
  eq(g.move('e2e4'), null, '不合法的 UCI 回 null');
  eq(g.move({ from: 'b5', to: 'b8' }), null, '不合法的物件回 null');
  eq(g.move('Ke3'), null, '王不能走進被攻擊的格子');
  eq(g.move(null), null, '亂給參數回 null');
  eq(g.move('O-O-O'), null, '還不能后翼易位');
  ok(g.move('O-O'), '可以王翼易位');
  ok(g.move('Nhf6') === null && g.move('Nf6') && g.turn() === 'w', '出發直行上沒有那個棋子就回 null；Nf6 可以');
  ok(E.game().move('Ngf3') && E.game().move('N1f3') && E.game().move('Ng1f3'), '多寫出發格（Ngf3、N1f3、Ng1f3）也接受');
  ok(E.game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1').move('0-0'), '0-0 寫法也接受');
  const before = g.fen(); g.move('d4'); const u = g.undo();
  ok(u && u.san === 'd4' && g.fen() === before, 'undo 回到上一步');
  g = E.game('8/1P6/8/8/8/8/6p1/K6k w - - 0 1');
  m0(g.move({ from: 'b7', to: 'b8' }), 'q', '物件沒給升變 → 后');
  g = E.game('8/1P6/8/8/8/8/6p1/K6k w - - 0 1');
  m0(g.move('b7b8n'), 'n', 'UCI 升變成馬');
  g = E.game('8/1P6/8/8/8/8/6p1/K6k w - - 0 1');
  m0(g.move('b7b8'), 'q', 'UCI 升變沒寫棋子 → 后');
  g = E.game('8/1P6/8/8/8/8/6p1/K6k w - - 0 1');
  m0(g.move('b8=R'), 'r', 'SAN 升變成車');
  function m0(m, p, msg) { ok(m && m.promotion === p && m.flags.indexOf('p') >= 0, msg); }
  eq(E.game().undo(), null, '沒有棋可悔回 null');
  // 隨機下 200 步再全部悔回去，每一步的 FEN（易位權、過路兵、步數）都要一模一樣
  const r = seeded(20261211);
  g = E.game();
  const fens = [g.fen()];
  for (let i = 0; i < 200; i++) {
    const ms = g.moves();
    if (!ms.length) break;
    g.move(ms[Math.floor(r() * ms.length)].uci); fens.push(g.fen());
  }
  ok(fens.length > 60, '隨機對局走了 ' + (fens.length - 1) + ' 步');
  let same = true;
  for (let i = fens.length - 1; i > 0; i--) { if (g.fen() !== fens[i]) same = false; g.undo(); }
  ok(same && g.fen() === fens[0], '悔棋把 FEN 完整還原（共 ' + (fens.length - 1) + ' 步）');
  // clone 互不影響
  g = E.game(); g.move('d4'); g.move('d5');
  const c = g.clone(); c.move('c4');
  ok(g.fen() !== c.fen() && g.history().length === 2 && c.history().length === 3 && c.history()[0].san === 'd4', 'clone 之後互不影響');
  eq(c.startFen(), E.START, 'clone 保留起始局面');
  eq(E.game().material(), { w: { p: 8, n: 2, b: 2, r: 2, q: 1 }, b: { p: 8, n: 2, b: 2, r: 2, q: 1 } }, 'material');
  eq(E.game().pieces().length, 32, 'pieces 32 個');
  eq(E.game().get('e1'), { type: 'k', color: 'w' }, 'get e1');
  eq(E.game().get('e4'), null, 'get 空格');
  eq(E.game().kingSquare('b'), 'e8', 'kingSquare');
  ok(E.game().attacked('f3', 'w') && !E.game().attacked('e4', 'w') && E.game().attacked('f6', 'b'), 'attacked');
}

sect('易位與吃過路兵的限制');
{
  let g = E.game('r3k2r/8/8/8/8/8/5r2/R3K2R w KQkq - 0 1');
  ok(!isLegal(g.fen(), 'e1g1') && isLegal(g.fen(), 'e1c1'), '經過被攻擊的 f1 不能王翼易位');
  g = E.game('r3k2r/8/8/8/4r3/8/8/R3K2R w KQkq - 0 1');
  ok(g.inCheck() && !isLegal(g.fen(), 'e1g1') && !isLegal(g.fen(), 'e1c1'), '被將軍時不能易位');
  g = E.game('r3k2r/8/8/8/8/8/6r1/R3K2R w KQkq - 0 1');
  ok(!isLegal(g.fen(), 'e1g1'), '易位後會被將軍（g1 被攻擊）不行');
  g = E.game('r3k2r/8/8/8/8/8/1r6/R3K2R w KQkq - 0 1');
  ok(isLegal(g.fen(), 'e1c1'), '只有 b1 被攻擊時仍然可以后翼易位');
  g = E.game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  g.move('Ra2'); g.move('Rh7'); g.move('Ra1'); g.move('Rh8');
  ok(!isLegal(g.fen(), 'e1c1') && isLegal(g.fen(), 'e1g1'), '車動過就失去那一邊的易位權');
  ok(g.fen().split(' ')[2] === 'Kq', '易位權字串跟著更新（' + g.fen().split(' ')[2] + '）');
  g = E.game('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  g.move('Rxa8+');
  eq(g.fen().split(' ')[2], 'Kk', '車被吃掉也失去易位權');
  g = E.game('8/8/8/KPp4r/8/8/8/7k w - c6 0 1');
  ok(!isLegal(g.fen(), 'b5c6') && isLegal(g.fen(), 'b5b6'), '吃過路兵會讓自己的王被將軍 → 不合法');
  g = E.game('4k3/8/8/8/1p6/8/P7/4K3 w - - 0 1');
  g.move('a4');
  ok(g.fen().split(' ')[3] === 'a3' && isLegal(g.fen(), 'b4a3'), '對方兵在旁邊：記下過路兵格並可以吃');
  g.move('Kd7'); g.move('Kd2');
  ok(!isLegal(g.fen(), 'b4a3') && g.fen().split(' ')[3] === '-', '過路兵只能馬上吃');
}

sect('終局判定');
{
  let g = E.game('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  eq(g.status(), { over: true, result: '1/2-1/2', reason: 'stalemate', check: false }, '逼和');
  g = E.game();
  ['f3', 'e5', 'g4', 'Qh4#'].forEach((s) => g.move(s));
  eq(g.status(), { over: true, result: '0-1', reason: 'checkmate', check: true }, '愚人殺：黑勝');
  g = E.game();
  ['Nf3', 'Nf6', 'Ng1', 'Ng8', 'Nf3', 'Nf6', 'Ng1'].forEach((s) => g.move(s));
  ok(!g.status().over && g.repetitions() === 2, '馬來回：還沒三次');
  g.move('Ng8');
  eq(g.repetitions(), 3, '回到開局第三次');
  eq(g.status().reason, 'threefold', '三次重複和棋');
  g.undo();
  ok(!g.status().over, '悔一步就不是三次重複了');
  g = E.game('8/8/8/4k3/8/8/4K3/4R3 w - - 99 80');
  ok(!g.status().over, '半步鐘 99：還沒');
  g.move('Ra1');
  eq(g.status().reason, 'fifty', '五十步和棋（半步鐘 100）');
  g = E.game('8/8/8/5k2/8/8/3K4/4R3 w - - 99 80'); ok(g.move('Rf1+'), 'Rf1+');
  eq(g.status().reason, 'fifty', '將軍但不是將死：一樣五十步');
  const ins = [
    ['8/8/4k3/8/8/4K3/8/8 w - - 0 1', true, '王對王'],
    ['8/8/4k3/8/8/4K3/8/6N1 w - - 0 1', true, '王馬對王'],
    ['8/8/4k3/8/8/4K3/8/2B5 w - - 0 1', true, '王象對王'],
    ['5b2/8/4k3/8/8/4K3/8/2B5 w - - 0 1', true, '王象對王象（同色格）'],
    ['2b5/8/4k3/8/8/4K3/8/2B5 w - - 0 1', false, '王象對王象（不同色格）'],
    ['5b2/8/4k3/8/8/4B3/8/2B1K3 w - - 0 1', true, '好幾個同色格的象'],
    ['8/8/4k3/8/8/4K3/8/1NN5 w - - 0 1', false, '兩隻馬不算子力不足'],
    ['8/8/4k1n1/8/8/4K3/8/6N1 w - - 0 1', false, '王馬對王馬不算'],
    ['8/8/4k3/8/8/4K3/4P3/8 w - - 0 1', false, '有兵就不算'],
    ['8/8/4k3/8/8/4K3/8/7R w - - 0 1', false, '有車就不算']
  ];
  ins.forEach(([f, want, name]) => eq(E.game(f).status().reason === 'insufficient', want, '子力不足：' + name));
  eq(E.game().status(), { over: false, result: '*', reason: null, check: false }, '開局：還沒結束');
}

sect('PGN');
{
  let g = E.game();
  ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'].forEach((s) => g.move(s));
  let p = g.pgn({ White: '你', Black: '餘溫', Event: '友誼賽' });
  ok(p.includes('[Event "友誼賽"]') && p.includes('[Site "?"]') && p.includes('[White "你"]') && p.includes('[Black "餘溫"]') && p.includes('[Result "*"]') && p.includes('[Round "?"]') && p.includes('[Date "'), 'PGN 七個標準標頭');
  ok(p.indexOf('[Event') < p.indexOf('[Site') && p.indexOf('[Black') < p.indexOf('[Result'), '標頭順序');
  ok(/\n\n1\. e4 e5 2\. Nf3 Nc6 3\. Bb5 \*\n$/.test(p), '棋譜本文＋結果（' + JSON.stringify(p.split('\n\n')[1]) + '）');
  ok(!p.includes('SetUp'), '標準開局不寫 SetUp');
  g = E.game(); ['f3', 'e5', 'g4', 'Qh4#'].forEach((s) => g.move(s));
  ok(/\[Result "0-1"\]/.test(g.pgn()) && /Qh4# 0-1\n$/.test(g.pgn()), '將死：結果 0-1');
  ok(/1-0\n$/.test(g.pgn({ Result: '1-0' })), '可以覆寫結果（例如認輸）');
  const f = '4k3/8/8/8/8/8/4P3/4K3 b - - 0 30';
  g = E.game(f); g.move('Kd7'); g.move('e4');
  p = g.pgn();
  ok(p.includes('[SetUp "1"]') && p.includes('[FEN "' + f + '"]'), '自訂起始局面：SetUp＋FEN');
  ok(/\n\n30\.\.\. Kd7 31\. e4 \*\n$/.test(p), '黑方先走：30... 開頭');
  const r = seeded(7); g = E.game();
  for (let i = 0; i < 160; i++) { const ms = g.moves(); if (!ms.length || g.status().over) break; g.move(ms[Math.floor(r() * ms.length)].uci); }
  p = g.pgn();
  ok(p.split('\n').every((l) => l.length <= 80), '每行不超過 80 字');
  ok(p.trim().endsWith(g.status().result), '最後是結果記號');
}

sect('AI：等級與人格');
{
  eq(AI.LEVELS.length, 11, 'LEVELS 有 0～10');
  eq(AI.LEVELS[0], null, 'LEVELS[0] 是 null');
  const want = [[1, '初學者', 400, '容易出現失誤'], [2, '入門', 600, '理解基本規則'], [3, '普通', 800, '基礎攻防'], [4, '熟練', 1000, '懂得交換棋子'], [5, '中階', 1200, '基礎戰術'],
    [6, '進階', 1500, '多步預判'], [7, '高手', 1800, '完整戰略'], [8, '專家', 2100, '精密計算'], [9, '大師', 2400, '高階戰術'], [10, '極限', 2800, '高強度引擎']];
  want.forEach(([lv, zh, elo, note]) => { const L = AI.LEVELS[lv]; eq([L.lv, L.zh, L.elo, L.note], [lv, zh, elo, note], 'Lv' + lv + ' 名稱／Elo／說明'); ok(L.cfg && L.cfg.maxDepth > 0 && L.cfg.timeMs > 0, 'Lv' + lv + ' 有 cfg'); });
  ok(AI.LEVELS[10].cfg.timeMs >= 2000 && AI.LEVELS[10].cfg.timeMs <= 3000, 'Lv10 預設約 2500 毫秒');
  const pw = [['tsundere', '傲嬌型', '積極進攻'], ['schemer', '腹黑型', '戰術佈局'], ['gentle', '溫柔型', '穩健防守'], ['kuudere', '三無型', '精密計算'],
    ['puppy', '犬系', '大膽冒險'], ['wave', '電波型', '非典型開局'], ['rational', '理性型', '位置控制'], ['lazy', '慵懶型', '簡化局面']];
  eq(AI.PERSONAS.map((p) => [p.id, p.zh, p.style]), pw, '8 種人格：id／名稱／風格');
  ok(AI.PERSONAS.every((p) => Object.keys(p).join() === 'id,zh,style,note' && p.note), '人格欄位剛好是 { id, zh, style, note }');
  const bk = AI._internal.book();
  ok(bk.lines >= 40 && bk.lines <= 80, '開局庫 ' + bk.lines + ' 條');
  eq(bk.bad, [], '開局庫每一步都合法');
}

sect('AI：每個等級都下合法的棋');
{
  const P6 = [
    ['開局', E.START],
    ['中局', 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 0 8'],
    ['殘局', '8/5pk1/6p1/8/3K4/8/5PPP/8 w - - 0 40'],
    ['被將軍', 'r3k3/8/8/8/1b6/8/8/R3K2R w KQq - 0 1'],
    ['只有一步', 'rnb1kbnr/pppp1ppp/8/4p3/7q/5P2/PPPPP1PP/RNBQKBNR w KQkq - 1 3'],
    ['升變競賽', '8/1P6/8/8/8/8/6p1/K6k w - - 0 1']
  ];
  const ids = AI.PERSONAS.map((p) => p.id);
  const combos = [];
  for (let lv = 1; lv <= 10; lv++) combos.push([lv, ids[lv % 8]]);
  ids.forEach((id) => combos.push([6, id]));
  let bad = 0, n = 0;
  for (const [lv, per] of combos) {
    for (const [name, fen] of P6) {
      const r = AI.think(fen, { level: lv, persona: per, seed: lv * 31 + n, timeMs: 60 });
      n++;
      if (!r || !isLegal(fen, r.uci) || typeof r.san !== 'string' || !Array.isArray(r.pv) || r.pv[0] !== r.uci) { bad++; console.log('    Lv' + lv + ' ' + per + ' ' + name + '：' + JSON.stringify(r)); }
    }
  }
  eq(bad, 0, n + ' 次思考全部回傳合法著法');
  eq(AI.think(P6[4][1], { level: 10 }).uci, 'g2g3', '只有一步可以走：g3');
  const st = AI.think('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3', { level: 5 });
  ok(st.uci === null && st.mate === 0, '已經被將死：uci 是 null');
  const r = AI.think(P6[5][1], { level: 8, timeMs: 300 });
  eq(r.uci, 'b7b8q', '升變競賽：先升后');
}

sect('AI：戰術');
{
  const backRank = '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1';
  for (let lv = 5; lv <= 10; lv++) {
    ['kuudere', 'lazy', 'puppy'].forEach((per, i) => {
      const r = AI.think(backRank, { level: lv, persona: per, seed: lv * 7 + i });
      ok(r.uci === 'a1a8' && r.mate === 1, 'Lv' + lv + ' ' + per + ' 看到一步殺 Ra8#（' + r.san + '）');
    });
  }
  const black = '3r2k1/5ppp/8/8/8/8/5PPP/6K1 b - - 0 1';
  eq(AI.think(black, { level: 6, seed: 3 }).uci, 'd8d1', '黑方也會底線殺 Rd1#');
  const morphy = 'kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1';
  for (let lv = 8; lv <= 10; lv++) {
    const t = Date.now(), r = AI.think(morphy, { level: lv, seed: lv }), ms = Date.now() - t;
    ok(r.uci === 'a1a6' && r.mate === 2 && ms <= AI.LEVELS[lv].cfg.timeMs + 300, 'Lv' + lv + ' 找到兩步殺 Ra6!（' + r.san + '，' + ms + ' ms）');
  }
  const hang = 'rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3';
  const a = AI.analyse(hang, { timeMs: 500 });
  ok(a.best === 'f3h4' && a.bestSan === 'Nxh4' && a.score > 600, 'analyse：吃掉沒人保護的后（' + a.bestSan + '，' + a.score + '）');
  ok(Array.isArray(a.pv) && a.pv[0] === 'f3h4' && a.depth > 0, 'analyse 有 PV 與深度');
  const h = AI.hint(hang, { timeMs: 300 });
  eq(h.best, 'f3h4', 'hint 也一樣');
  ok(AI._internal.see('4k3/8/8/3p4/4P3/8/8/4K3 w - - 0 1', 'e4d5') === 100 && AI._internal.see('4k3/2p5/3p4/8/8/8/3Q4/4K3 w - - 0 1', 'd2d6') < 0, 'SEE：白吃兵＝+100、后吃有保護的兵＝虧');
  const ana = AI.analyse('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3');
  ok(ana.best === null && ana.mate === 0, 'analyse：已經被將死');
  // 重複局面：歷史讓 AI 知道這是第三次 → 領先的一方會避開
  const hist = ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1'];
  const g = E.game(); hist.forEach((u) => g.move(u));
  const rr = AI.analyse(g.fen(), { history: hist, timeMs: 200 });
  ok(rr.best && isLegal(g.fen(), rr.best), '帶歷史的 analyse 也回傳合法著法（' + rr.bestSan + '，' + rr.score + '）');
  eq(rr.best === 'f6g8' ? rr.score : 0, 0, '走回去重複第三次＝和棋分數 0');
}

sect('AI：時間、可重現');
{
  const mid = 'r1bq1rk1/pp2bppp/2n1pn2/2pp4/3P4/2PBPN2/PP1N1PPP/R1BQ1RK1 w - - 0 8';
  console.log('  等級  深度   節點數     時間   節點／秒  著法');
  for (let lv = 1; lv <= 10; lv++) {
    const t = Date.now(), r = AI.think(mid, { level: lv, seed: 11 }), ms = Date.now() - t;
    console.log('  Lv' + String(lv).padEnd(3) + String(r.depth).padStart(4) + String(r.nodes).padStart(10) + String(ms).padStart(8) + ' ms' + String(ms ? Math.round(r.nodes / ms) + 'k' : '-').padStart(9) + '  ' + r.san);
    ok(ms <= AI.LEVELS[lv].cfg.timeMs + 300, 'Lv' + lv + ' 思考時間在上限內（' + ms + ' ms）');
    if (lv === 1) ok(ms < 300, 'Lv1 很快（' + ms + ' ms）');
  }
  const t = Date.now(), r10 = AI.think(mid, { level: 10, timeMs: 800 }), ms = Date.now() - t;
  ok(ms <= 1100 && r10.uci, '自訂 timeMs 也守得住（800 → ' + ms + ' ms）');
  const a1 = AI.think(mid, { level: 4, seed: 42 }), a2 = AI.think(mid, { level: 4, seed: 42 });
  eq(a1, Object.assign({}, a2, { ms: a1.ms }), 'Lv4 同一個 seed → 完全一樣');
  const b1 = AI.think(mid, { level: 6, persona: 'schemer', seed: 9, depth: 4, timeMs: 20000 }), b2 = AI.think(mid, { level: 6, persona: 'schemer', seed: 9, depth: 4, timeMs: 20000 });
  ok(b1.uci === b2.uci && b1.score === b2.score && b1.nodes === b2.nodes, 'Lv6 腹黑型（固定深度）同一個 seed → 一樣');
  const w1 = AI.think(E.START, { level: 5, persona: 'wave', seed: 3 }), w2 = AI.think(E.START, { level: 5, persona: 'wave', seed: 3 });
  ok(w1.book && w1.uci === w2.uci, '開局庫的選擇也可重現');
  const lv1 = new Set();
  for (let s = 0; s < 12; s++) lv1.add(AI.think(mid, { level: 1, seed: s }).uci);
  ok(lv1.size >= 3, 'Lv1 換 seed 會下不同的棋（' + lv1.size + ' 種）');
  const main = ['e2e4', 'd2d4', 'c2c4', 'g1f3'];
  let offW = 0, offK = 0;
  for (let s = 0; s < 30; s++) {
    if (!main.includes(AI.think(E.START, { level: 7, persona: 'wave', seed: s }).uci)) offW++;
    if (!main.includes(AI.think(E.START, { level: 7, persona: 'kuudere', seed: s }).uci)) offK++;
  }
  ok(offW >= 6 && offW > offK, '電波型比較常走冷門開局（電波 ' + offW + '／30、三無 ' + offK + '／30）');
  ok(!AI.think(E.START, { level: 2, seed: 1 }).book && AI.think(E.START, { level: 3, seed: 1 }).book, '開局庫從 Lv3 開始用');
}

sect('AI：覆盤');
{
  const moves = ['e2e4', 'e7e5', 'g1f3', 'd8h4', 'f3h4', 'f8c5'];
  const prog = [];
  const rv = AI.review(E.START, moves, { timeMs: 120, onProgress: (i, n) => prog.push([i, n]) });
  eq(rv.moves.length, 6, '每一步都有評語');
  eq(rv.moves[3].cls, 'blunder', '送后 Qh4?? 是 blunder（loss ' + rv.moves[3].loss + '）');
  ok(rv.moves[3].before > -200 && rv.moves[3].after > 500, 'before／after 是白方觀點（' + rv.moves[3].before + ' → ' + rv.moves[3].after + '）');
  ok(['best', 'good', 'brilliant'].includes(rv.moves[4].cls) && rv.moves[4].san === 'Nxh4', '吃后是好棋（' + rv.moves[4].cls + '）');
  ok(rv.moves.every((m) => m.ply >= 1 && (m.color === 'w' || m.color === 'b') && typeof m.uci === 'string' && typeof m.san === 'string' && m.loss >= 0 && typeof m.best === 'string' && typeof m.bestSan === 'string'), '欄位齊全');
  ok(rv.accuracy.w >= 0 && rv.accuracy.w <= 100 && rv.accuracy.b >= 0 && rv.accuracy.b <= 100, '準確度在 0～100（白 ' + rv.accuracy.w + '、黑 ' + rv.accuracy.b + '）');
  ok(rv.accuracy.w > rv.accuracy.b, '送后的一方準確度比較低');
  ok(Math.round(rv.accuracy.w * 10) === rv.accuracy.w * 10, '準確度取一位小數');
  const tot = (c) => Object.values(rv.counts[c]).reduce((a, b) => a + b, 0);
  ok(tot('w') === 3 && tot('b') === 3 && rv.counts.b.blunder >= 1, 'counts 加起來等於步數');
  eq(prog[prog.length - 1], [7, 7], 'onProgress 回報到最後');
  const mate = AI.review(E.START, ['f2f3', 'e7e5', 'g2g4', 'd8h4'], { timeMs: 80 });
  ok(mate.moves[2].cls === 'blunder' && mate.moves[3].cls === 'best' && mate.moves[3].after === -2000, '愚人殺：g4?? 是 blunder、Qh4# 是 best、殺棋算 −2000');
  ok(throws(() => AI.review(E.START, ['e2e4', 'e2e4'])), '不合法的棋譜會丟錯誤');
  eq(AI.review(E.START, [], {}).accuracy, { w: 100, b: 100 }, '空棋譜');
  // 希臘禮物 Bxh7+：送象但評估不掉 → brilliant（深度不夠的機器可能只給 best）
  const gg = AI.review('rnbq1rk1/pppnbppp/4p3/3pP3/3P3P/3B1N2/PPP2PP1/RNBQK2R w KQ - 0 8', ['d3h7', 'g8h7'], { timeMs: 800 });
  console.log('  希臘禮物 Bxh7+：' + gg.moves[0].cls + '（' + gg.moves[0].before + ' → ' + gg.moves[0].after + '）');
  ok(['brilliant', 'best'].includes(gg.moves[0].cls) && gg.moves[1].cls === 'best', '棄子 Bxh7+ 不會被當成失誤');
  const quiet = AI.review(E.START, ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1b5', 'a7a6'], { timeMs: 60 });
  ok(quiet.moves.every((m) => m.cls !== 'brilliant'), '普通開局沒有 brilliant');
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
  vm.runInContext(fs.readFileSync(path.join(dir, 'chess-worker.js'), 'utf8'), ctx, { filename: 'chess-worker.js' });
  ok(typeof ctx.onmessage === 'function' && ctx.CCEngine && ctx.CCAI, 'Worker 載入引擎與 AI');
  ctx.onmessage({ data: { id: 1, cmd: 'think', args: [E.START, { level: 2, seed: 1 }] } });
  ok(out[0] && out[0].id === 1 && out[0].ok && isLegal(E.START, out[0].result.uci), 'think → { id, ok, result }');
  ctx.onmessage({ data: { id: 2, cmd: 'review', args: [E.START, ['e2e4', 'e7e5'], { timeMs: 30 }] } });
  const pr = out.filter((m) => m.id === 2 && m.progress);
  ok(pr.length === 3 && out[out.length - 1].ok && out[out.length - 1].result.moves.length === 2, 'review 會回報進度 { id, progress:[i,n] }');
  ctx.onmessage({ data: { id: 3, cmd: 'nope', args: [] } });
  ok(out[out.length - 1].id === 3 && out[out.length - 1].ok === false && /不支援/.test(out[out.length - 1].error), '不認得的指令 → ok:false');
  ctx.onmessage({ data: { id: 4, cmd: 'analyse', args: ['bad fen', {}] } });
  ok(out[out.length - 1].ok === false && out[out.length - 1].error, 'FEN 錯誤 → ok:false＋訊息');
  ctx.onmessage({ data: { id: 5, cmd: 'hint', args: [E.START, { timeMs: 50 }] } });
  ok(out[out.length - 1].ok && out[out.length - 1].result.best, 'hint');
}

sect('棋力：Lv8 對 Lv2');
{
  const val = (m) => m.p + 3 * m.n + 3 * m.b + 5 * m.r + 9 * m.q;
  function play(wl, bl, seed) {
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
  for (let i = 0; i < 4; i++) {
    const w8 = i % 2 === 0, r = play(w8 ? 8 : 2, w8 ? 2 : 8, i + 1);
    ok(r.res !== 'illegal', '對局沒有不合法著法');
    const p8 = w8 ? r.w : 1 - r.w;
    s8 += p8; s2 += 1 - p8;
    console.log('  第 ' + (i + 1) + ' 局（Lv8 執' + (w8 ? '白' : '黑') + '）：Lv8 得 ' + p8 + '，' + r.plies + ' 步，' + r.reason);
  }
  console.log('  總分 Lv8 ' + s8 + ' : ' + s2 + ' Lv2（' + (Date.now() - t) + ' ms）');
  ok(s8 > s2, 'Lv8 比 Lv2 強');
}

console.log((fail ? '✘' : '✔') + ' 西洋棋測試：通過 ' + pass + ' 項，失敗 ' + fail + ' 項（' + ((Date.now() - T0) / 1000).toFixed(1) + ' 秒）');
process.exit(fail ? 1 : 0);

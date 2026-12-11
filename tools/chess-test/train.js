/* 西洋棋 · 棋藝訓練的題目與課程驗證：node tools/chess-test/train.js
 * 每一題都用自己的規則引擎走一遍、用 AI 確認答案真的是對的（不是憑感覺擺的）。
 */
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '../../os/chess-engine.js'));
const AI = require(path.join(__dirname, '../../os/chess-ai.js'));
const TR = require(path.join(__dirname, '../../os/chess-train.js'));
let pass = 0, fail = 0;
const T0 = Date.now();
function ok(c, msg) { if (c) pass++; else { fail++; console.log('  ✘ ' + msg); } }

console.log('▸ 謎題');
const ids = {};
TR.PUZZLES.forEach((p) => {
  ok(!ids[p.id], p.id + '：編號不重複'); ids[p.id] = 1;
  ok(TR.CAT[p.cat], p.id + '：分類存在');
  const v = E.validate(p.fen); ok(v.ok, p.id + '：FEN 合法 ' + (v.error || ''));
  if (!v.ok) return;
  const g = E.game(p.fen);
  ok(!g.status().over, p.id + '：開始時還沒結束');
  let legal = true, last = null;
  p.line.forEach((u, i) => { if (!legal) return; last = g.move(u); if (!last) { legal = false; ok(false, p.id + '：第 ' + (i + 1) + ' 步 ' + u + ' 不合法'); } });
  if (!legal) return;
  ok(p.line.length % 2 === 1, p.id + '：最後一步是玩家走的');
  ok(p.hint && p.note, p.id + '：有提示和解說');
  if (p.goal === 'mate') {
    ok(g.status().reason === 'checkmate', p.id + '：照答案走完是將死');
    const r = AI.analyse(p.fen, { timeMs: 1500 });
    const n = (p.line.length + 1) / 2;
    ok(r.mate === n, p.id + '：引擎確認是 ' + n + ' 步殺（引擎說 ' + r.mate + '）');
    if (n === 1) ok(E.game(p.fen).moves().some((m) => m.uci === p.line[0] && m.mate), p.id + '：答案本身就是將死');
    else ok(r.best === p.line[0], p.id + '：第一步就是引擎首選（' + r.best + '）');
    // 兩步殺：對方的每一種應著，玩家都還有一步殺（不是只有劇本那一條）
    if (n === 2) {
      const g2 = E.game(p.fen); g2.move(p.line[0]);
      const replies = g2.moves(); let allMate = replies.length > 0;
      replies.forEach((rp) => { g2.move(rp.uci); if (!g2.moves().some((m) => m.mate)) allMate = false; g2.undo(); });
      ok(allMate, p.id + '：不管對方怎麼應，都還有一步殺');
    }
  } else {
    const r = AI.analyse(p.fen, { timeMs: 2500 });
    ok(r.best === p.line[0], p.id + '：第一步是引擎首選（引擎說 ' + r.bestSan + '）');
    ok(r.score >= 250 || r.mate > 0, p.id + '：走對之後明顯佔優（' + r.score + '）');
  }
});
ok(TR.PUZZLES.length >= 15, '至少 15 題');
ok(TR.puzzle('p01') === TR.PUZZLES[0], 'puzzle(id) 找得到');
const d1 = TR.daily(new Date(2026, 11, 11)), d2 = TR.daily(new Date(2026, 11, 11)), d3 = TR.daily(new Date(2026, 11, 12));
ok(d1 === d2 && d1 && d3, '每日殘局：同一天同一題');

console.log('▸ 開局教學');
TR.OPENINGS.forEach((o) => {
  const g = E.game(); let good = true;
  o.moves.forEach((m, i) => { if (!good) return; const mv = g.move(m[0]); if (!mv) { good = false; ok(false, o.zh + '：第 ' + (i + 1) + ' 步 ' + m[0] + ' 不合法'); } else if (mv.san.replace(/[+#]/g, '') !== m[0].replace(/[+#]/g, '')) ok(false, o.zh + '：' + m[0] + ' 的標準寫法是 ' + mv.san); });
  ok(good, o.zh + '：每一步都合法');
  ok(o.side === 'w' || o.side === 'b', o.zh + '：有指定執哪一方');
  ok(o.moves.every((m) => m[1] && m[1].length > 2), o.zh + '：每一步都有講解');
  ok(o.moves.length >= 8 && o.idea, o.zh + '：至少 8 步、有主旨');
  // 輪到玩家的最後一步要是玩家走的（課程結束在玩家手上）
  ok((o.moves.length % 2 === 1) === (o.side === 'w'), o.zh + '：最後一步是玩家走');
});

console.log('▸ 殘局練習');
TR.ENDGAMES.forEach((e) => {
  const v = E.validate(e.fen); ok(v.ok, e.zh + '：FEN 合法');
  if (!v.ok) return;
  const g = E.game(e.fen);
  ok(g.turn() === e.side, e.zh + '：輪到玩家先走');
  ok(!g.status().over, e.zh + '：還沒結束');
  const r = AI.analyse(e.fen, { timeMs: 1500 });
  if (e.goal === 'mate') ok(r.score >= 300 || r.mate > 0, e.zh + '：引擎同意進攻方會贏（' + r.score + '）');
  else ok(Math.abs(r.score) < 150 && !r.mate, e.zh + '：引擎同意守得住（' + r.score + '）');
});

console.log((fail ? '✘' : '✔') + ' 西洋棋訓練題：通過 ' + pass + ' 項，失敗 ' + fail + ' 項（' + ((Date.now() - T0) / 1000).toFixed(1) + ' 秒）');
process.exit(fail ? 1 : 0);

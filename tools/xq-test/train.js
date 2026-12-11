/* 象棋 · 象棋學院的題目與課程驗證：node tools/xq-test/train.js
 * 每一題都用自己的規則引擎窮舉驗證（不是憑感覺擺的）：
 *   答案的第一步是唯一的正解、守方每一種應法都逃不掉、照主線走完是將死、沒有更短的殺法。
 * 開局課程逐步檢查合法性，並確認寫法和引擎自己產生的中文記譜一致。
 */
/* global require, __dirname, process */
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '../../os/xq-engine.js'));
const TR = require(path.join(__dirname, '../../os/xq-train.js'));
let AI = null; try { AI = require(path.join(__dirname, '../../os/xq-ai.js')); } catch (e) { AI = null; }
let pass = 0, fail = 0;
const T0 = Date.now();
function ok(c, msg) { if (c) pass++; else { fail++; console.log('  ✘ ' + msg); } }

// ── 窮舉：攻方能不能在 n 步內強迫將死 ──
function win(g, n) {
  for (const m of g.moves()) { const mv = g.move(m.uci); if (mv.mate) { g.undo(); return true; } if (n > 1 && !g.status().over && lose(g, n - 1)) { g.undo(); return true; } g.undo(); }
  return false;
}
function lose(g, n) { const ms = g.moves(); if (!ms.length) return true; for (const m of ms) { g.move(m.uci); const r = win(g, n); g.undo(); if (!r) return false; } return true; }
function solutions(g, n) {
  const out = [];
  for (const m of g.moves()) { const mv = g.move(m.uci); let r = mv.mate; if (!r && n > 1 && !g.status().over) r = lose(g, n - 1); g.undo(); if (r) out.push(mv.uci); }
  return out;
}

console.log('▸ 殺棋題');
const ids = {};
TR.PUZZLES.forEach((p) => {
  ok(!ids[p.id], p.id + '：編號不重複'); ids[p.id] = 1;
  ok(TR.CAT[p.cat], p.id + '：分類存在');
  ok(p.zh && p.hint && p.note, p.id + '：有標題、提示和解說');
  const v = E.validate(p.fen); ok(v.ok, p.id + '：FEN 合法 ' + (v.error || ''));
  if (!v.ok) return;
  const g = E.game(p.fen);
  ok(!g.status().over && !g.inCheck(), p.id + '：開始時沒有結束、也沒有正在被將軍');
  ok(g.turn() === 'w', p.id + '：紅方先走');
  const n = (p.line.length + 1) / 2;
  ok(p.line.length % 2 === 1, p.id + '：最後一步是玩家走的');
  ok(p.cat === 'm' + n, p.id + '：分類和步數一致（' + n + ' 步）');
  // 沒有更短的殺
  for (let k = 1; k < n; k++) ok(!solutions(E.game(p.fen), k).length, p.id + '：沒有 ' + k + ' 步殺的捷徑');
  // 每一個攻方的回合：答案是正解，其他正解必須寫在 alt 裡
  const h = E.game(p.fen);
  for (let i = 0; i < p.line.length; i++) {
    if (i % 2 === 0) {
      const left = n - i / 2, sol = solutions(h, left), alt = (p.alt && p.alt[i]) || [];
      ok(sol.indexOf(p.line[i]) >= 0, p.id + '：第 ' + (i + 1) + ' 步 ' + p.line[i] + ' 是 ' + left + ' 步殺的正解');
      const extra = sol.filter((u) => u !== p.line[i] && alt.indexOf(u) < 0);
      ok(!extra.length, p.id + '：第 ' + (i + 1) + ' 步沒有沒列出的其他正解（' + extra.join(',') + '）');
    } else {
      // 守方：主線這一步是合法的，而且已經是拖最久的應法之一
      const left = n - (i + 1) / 2;
      ok(h.legal(p.line[i]), p.id + '：守方第 ' + (i + 1) + ' 步合法');
      let longest = true;
      for (const r of h.moves()) { h.move(r.uci); const faster = left > 1 && win(h, left - 1); h.undo(); if (r.uci === p.line[i] && faster) longest = false; }
      ok(longest, p.id + '：守方主線是拖最久的應法');
    }
    const mv = h.move(p.line[i]); if (!mv) { ok(false, p.id + '：第 ' + (i + 1) + ' 步不合法'); return; }
  }
  ok(h.status().reason === 'checkmate', p.id + '：照答案走完是將死');
  // 守方的每一種應法，攻方都還能在剩下的步數內殺
  ok(lose((() => { const g2 = E.game(p.fen); g2.move(p.line[0]); return g2; })(), n - 1) || n === 1, p.id + '：第一步之後守方怎麼應都逃不掉');
  if (AI && AI.analyse) {
    try { const r = AI.analyse(p.fen, { timeMs: 1200 }); ok(r && r.mate === n, p.id + '：AI 也算出 ' + n + ' 步殺（AI：' + (r && r.mate) + '）'); }
    catch (e) { ok(false, p.id + '：AI 分析出錯 ' + e.message); }
  }
});

console.log('▸ 戰術課程');
const WANT = ['馬後炮', '雙車錯', '重炮', '天地炮', '臥槽馬', '掛角馬', '釣魚馬', '八角馬', '鐵門栓', '海底撈月', '車馬冷著'];
ok(TR.PATTERNS.length === WANT.length, '戰術課程有 ' + WANT.length + ' 課');
WANT.forEach((w) => ok(TR.PATTERNS.some((x) => x.zh === w && TR.puzzle(x.puzzle)), '有「' + w + '」這一課，題目存在'));
const lz = TR.puzzle('p-lengzhao'); if (lz) { const g = E.game(lz.fen); ok(!g.move(lz.line[0]).check, '車馬冷著的第一步不將軍'); }
const sc = TR.puzzle('p-shuangche'); if (sc) { const g = E.game(sc.fen); const a = g.move(sc.line[0]); g.move(sc.line[1]); const b = g.move(sc.line[2]); ok(a.piece === 'r' && b.piece === 'r' && a.from !== b.from && a.check && b.mate, '雙車錯：兩隻不同的車輪流將軍'); }
const cp = TR.puzzle('p-chongpao'); if (cp) { const g = E.game(cp.fen); const m = g.move(cp.line[0]); const cs = g.pieces().filter((x) => x.color === 'w' && x.type === 'c'); ok(m.piece === 'c' && cs.length === 2 && cs.every((x) => x.sq[0] === g.kingSquare('b')[0]), '重炮：兩隻炮在將的同一直線'); }
const td = TR.puzzle('p-tiandi'); if (td) { const g = E.game(td.fen); g.move(td.line[0]); const cs = g.pieces().filter((x) => x.color === 'w' && x.type === 'c'); ok(cs.some((x) => x.sq[0] === 'e') && cs.some((x) => x.sq[1] === '9'), '天地炮：一炮在中路、一炮在底線'); }

console.log('▸ 開局課程');
ok(TR.OPENINGS.length === 10, '開局課程有 10 課');
['當頭炮', '屏風馬', '反宮馬', '順手炮', '列手炮', '飛相局', '仙人指路', '過宮炮', '起馬局', '士角炮'].forEach((w) => ok(TR.OPENINGS.some((o) => o.zh === w), '有「' + w + '」'));
TR.OPENINGS.forEach((o) => {
  const g = E.game();
  ok(o.side === 'w' || o.side === 'b', o.id + '：執子方向');
  ok(o.idea && o.moves.length >= 6, o.id + '：有說明、至少 6 步');
  o.moves.forEach((m, i) => {
    if (!m || !m[1]) { ok(false, o.id + '：第 ' + (i + 1) + ' 步沒有說明'); return; }
    const g2 = g.clone(); const mv = g2.move(m[0]);
    ok(!!mv, o.id + '：第 ' + (i + 1) + ' 步「' + m[0] + '」合法');
    if (!mv) return;
    ok(mv.zh === m[0], o.id + '：第 ' + (i + 1) + ' 步寫法和引擎一致（引擎：' + mv.zh + '）');
    ok(mv.color === (i % 2 ? 'b' : 'w'), o.id + '：第 ' + (i + 1) + ' 步輪到正確的一方');
    g.move(m[0]);
  });
  ok(!g.status().over, o.id + '：走完還沒結束');
});

console.log('▸ 殘局挑戰');
TR.ENDGAMES.forEach((e) => {
  const v = E.validate(e.fen); ok(v.ok, e.id + '：FEN 合法 ' + (v.error || ''));
  if (!v.ok) return;
  const g = E.game(e.fen);
  ok(!g.status().over && g.moves().length > 0, e.id + '：開始時還沒結束');
  ok(e.goal === 'win' || e.goal === 'draw', e.id + '：目標');
  ok(e.side === 'w' || e.side === 'b', e.id + '：執子方向');
  ok(e.zh && e.note && e.tip && e.level, e.id + '：有名稱、說明、提示');
});
ok(TR.CLASSICS.length === 4 && TR.CLASSICS.every((c) => !c.fen), '古典排局四局都標成校對中，沒有放未核對的局面');

console.log('▸ 每日棋題');
const seen = {};
for (let d = 0; d < 400; d++) { const day = new Date(2026, 0, 1 + d); const p = TR.daily(day); ok(p && TR.puzzle(p.id) === p, '每日棋題 ' + d); seen[p.id] = 1; }
ok(Object.keys(seen).length === TR.PUZZLES.length, '一輪下來每一題都會出現');

console.log('\n' + (fail ? '✘' : '✓') + ' 通過 ' + pass + '，失敗 ' + fail + '（' + ((Date.now() - T0) / 1000).toFixed(1) + ' 秒）');
process.exit(fail ? 1 : 0);

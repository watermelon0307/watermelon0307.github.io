// 誰是臥底 UNDERCOVER：規則引擎＋AI＋詞庫測試。用法：node tools/undercover-test/run.js [每種設定模擬幾局，預設 80]
'use strict';
const path = require('path');
const E = require(path.join(__dirname, '../../os/undercover-engine.js'));
const W = require(path.join(__dirname, '../../os/undercover-words.js'));
const AI = require(path.join(__dirname, '../../os/undercover-ai.js'));
let L = null; try { L = require(path.join(__dirname, '../../os/undercover-lines.js')); } catch (e) { L = null; }
const N = +process.argv[2] || 80;

let pass = 0, fail = 0;
function ok(cond, msg) { if (cond) pass++; else { fail++; console.log('✗ ' + msg); } }
function eq(a, b, msg) { ok(JSON.stringify(a) === JSON.stringify(b), msg + '（得到 ' + JSON.stringify(a) + '，應為 ' + JSON.stringify(b) + '）'); }
function rngOf(seed) { let t = seed >>> 0; return function () { t = (t + 0x6D2B79F5) >>> 0; let x = Math.imul(t ^ (t >>> 15), t | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }
function A(s, seat, a) { const r = E.apply(s, seat, a); if (!r.ok) console.log('   動作失敗', seat, JSON.stringify(a), r.code, s.phase); return r; }
const PAIR = { a: '牛奶', b: '豆漿', cat: 'food', lv: 1, t: '飲料' };

// ───────── 人數配比 ─────────
(function () {
  const want = { 3: [2, 1, 0], 4: [3, 1, 0], 5: [4, 1, 0], 6: [4, 1, 1], 7: [5, 1, 1], 8: [5, 2, 1], 10: [7, 2, 1], 12: [8, 3, 1], 16: [11, 4, 1] };
  Object.keys(want).forEach((n) => { const c = E.counts(+n, 'classic', {}); eq([c.civ, c.spy, c.blank], want[n], n + ' 人配比＝規格'); });
  for (let n = 3; n <= 16; n++) { const c = E.counts(n, 'classic', {}); ok(c.civ + c.spy + c.blank === n && c.civ > c.spy + c.blank, n + ' 人：總數正確、平民多於其他'); }
  const nb = E.counts(8, 'classic', { blank: false }); eq([nb.civ, nb.spy, nb.blank], [6, 2, 0], '關掉白板時平民補上');
  eq(E.counts(2, 'classic', {}), null, '經典 2 人不能開');
  eq(E.counts(17, 'classic', {}), null, '17 人不能開');
  eq(E.counts(4, 'blank', {}), null, '空白謊言至少 5 人');
  const b5 = E.counts(5, 'blank', {}); eq([b5.civ, b5.spy, b5.blank], [3, 1, 1], '空白謊言 5 人一定有白板');
  const b10 = E.counts(10, 'blank', {}); eq(b10.blank, 2, '空白謊言 10 人兩個白板');
  eq(E.counts(13, 'allspy', {}), null, '全員臥底最多 12 人');
  eq(E.counts(11, 'flash', {}), null, '十秒謊言最多 10 人');
  eq(E.counts(5, 'chaos', {}), null, '身份失序至少 6 人');
  eq(E.counts(2, 'sync', {}).civ, 2, '默契挑戰 2 人可以開');
  const cu = E.counts(10, 'classic', { counts: { spy: 3, blank: 1 } }); eq([cu.civ, cu.spy, cu.blank], [6, 3, 1], '自訂人數');
  const bad = E.counts(6, 'classic', { counts: { spy: 3, blank: 1 } }); eq([bad.civ, bad.spy, bad.blank], [4, 1, 1], '不合理的自訂人數不採用');
})();

// ───────── 開局：身份、詞、發詞事件只給本人 ─────────
(function () {
  const s = E.create({ n: 8, mode: 'classic', pair: PAIR, seed: 42 });
  const roles = s.seats.map((p) => p.role);
  eq([roles.filter((r) => r === 'civ').length, roles.filter((r) => r === 'spy').length, roles.filter((r) => r === 'blank').length], [5, 2, 1], '8 人開局身份數量');
  ok(s.civWord !== s.spyWord && [PAIR.a, PAIR.b].indexOf(s.civWord) >= 0 && [PAIR.a, PAIR.b].indexOf(s.spyWord) >= 0, '平民與臥底的詞是那一組的兩個詞');
  s.seats.forEach((p) => ok(p.role === 'civ' ? p.word === s.civWord : p.role === 'spy' ? p.word === s.spyWord : p.word === '', '每個人的詞跟身份一致'));
  const deals = s.log.filter((e) => e.t === 'deal');
  eq(deals.length, 8, '每人一個發詞事件');
  deals.forEach((e) => {
    const mine = E.redact(e, e.seat), other = E.redact(e, (e.seat + 1) % 8);
    ok(mine.word === s.seats[e.seat].word, '發詞事件本人看得到詞');
    ok(other.word === undefined && other.blank === undefined, '發詞事件別人看不到詞');
  });
  // 觀點：只有自己的詞；經典模式不告訴你是平民還是臥底
  for (let i = 0; i < 8; i++) {
    const v = E.view(s, i), js = JSON.stringify(v);
    ok(v.me.word === s.seats[i].word, '觀點裡有自己的詞');
    ok(v.me.role === (s.seats[i].role === 'blank' ? 'blank' : undefined), '經典模式只有白板知道自己的身份');
    const other = s.seats.find((p, k) => k !== i && p.word && p.word !== s.seats[i].word);
    if (other) ok(js.indexOf(other.word) < 0, '觀點裡沒有別人的（不同的）詞');
    ok(v.seats.every((x) => x.role === undefined && x.word === undefined), '觀點裡沒有任何人的身份');
  }
  const sv = JSON.stringify(E.view(s, -1)); ok(sv.indexOf(s.civWord) < 0 && sv.indexOf(s.spyWord) < 0, '觀戰者看不到詞');
})();

// ───────── 描述檢查 ─────────
(function () {
  const s = E.create({ n: 4, mode: 'classic', pair: { a: '摩天輪', b: '旋轉木馬', cat: 'daily', lv: 2 }, seed: 3 });
  const i = s.seats.findIndex((p) => p.word === '摩天輪'), j = s.seats.findIndex((p) => p.word === '旋轉木馬');
  if (i >= 0) { eq(E.check(s, i, '就是摩天輪').code, 'word', '說出整個詞'); eq(E.check(s, i, '像摩天大樓').code, 'part', '說出詞裡連續兩個字'); ok(E.check(s, i, '可以看夜景').ok, '正常描述可以'); }
  if (j >= 0) { eq(E.check(s, j, '會旋轉的').code, 'part', '旋轉木馬：說「旋轉」不行'); ok(E.check(s, j, '上上下下').ok, '旋轉木馬：正常描述可以'); }
  eq(E.check(s, 0, '   ').code, 'empty', '空白不算描述');
  eq(E.check(s, 0, '這是一句非常非常非常非常非常非常非常非常非常非常非常非常非常長的描述ABCDEFG').code, 'long', '太長');
})();

// ───────── 流程：描述 → 討論 → 投票 → 出局 ─────────
(function () {
  const s = E.create({ n: 5, mode: 'classic', pair: PAIR, seed: 9 });
  const order = s.order.slice(); eq(order.length, 5, '第一輪 5 人都要描述');
  ok(order.every((x, k) => k === 0 || x === (order[k - 1] + 1) % 5), '描述依座位順序（順時針）');
  eq(E.apply(s, (order[0] + 1) % 5, { t: 'say', text: '白白的' }).code, 'notYou', '還沒輪到不能說');
  order.forEach((seat) => A(s, seat, { t: 'say', text: '早餐會喝' + seat }));
  eq(s.phase, 'talk', '描述完進入自由討論');
  A(s, 0, { t: 'talk', text: '我覺得 2 號怪怪的' }); A(s, 0, { t: 'talk', text: '再說一次' });
  eq(E.apply(s, 0, { t: 'talk', text: '第三次' }).code, 'tooMany', '討論每人最多兩句');
  A(s, -1, { t: 'endTalk' });
  eq(s.phase, 'vote', '討論結束開始投票');
  eq(E.apply(s, 1, { t: 'vote', target: 1 }).code, 'badTarget', '不能投自己');
  const spy = s.seats.findIndex((p) => p.role === 'spy');
  const voters = E.voters(s);
  voters.forEach((v) => { const r = A(s, v, { t: 'vote', target: v === spy ? (spy + 1) % 5 : spy }); ok(r.ok, '投票成功'); });
  const tally = s.log.filter((e) => e.t === 'tally').pop();
  ok(tally && tally.top.length === 1 && tally.top[0] === spy, '最高票是臥底');
  ok(tally.ballots && tally.ballots.length === 5, '公開票型：看得到誰投誰');
  const out = s.log.filter((e) => e.t === 'out').pop();
  ok(out && out.seat === spy && out.role === 'spy', '臥底出局並公開身份');
  eq(s.phase, 'over', '5 人局臥底出局＝結束');
  eq(s.winner, 'civ', '平民勝');
  // 投票中：別人只看得到誰投了，看不到投誰
  const s2 = E.create({ n: 5, mode: 'flash', pair: PAIR, seed: 11 });
  s2.order.slice().forEach((seat) => A(s2, seat, { t: 'pass' }));
  eq(s2.phase, 'vote', '十秒謊言沒有討論，直接投票');
  A(s2, 0, { t: 'vote', target: 1 });
  const v1 = E.view(s2, 1); ok(v1.vote.done.indexOf(0) >= 0 && JSON.stringify(v1).indexOf('"ballot"') < 0, '別人只知道 0 號投了');
  const ev = s2.log.filter((e) => e.t === 'voted').pop(); ok(E.redact(ev, 1).target === undefined && E.redact(ev, 0).target === 1, '投票事件的目標只有本人看得到');
})();

// ───────── 平票：PK、重投、再平票無人出局 ─────────
(function () {
  const s = E.create({ n: 6, mode: 'classic', pair: PAIR, seed: 5, rules: { blank: false } });
  s.order.slice().forEach((seat) => A(s, seat, { t: 'say', text: '描述' + seat }));
  A(s, -1, { t: 'endTalk' });
  // 0、1、2 投 3；3、4、5 投 0 → 0 與 3 平票
  [[0, 3], [1, 3], [2, 3], [3, 0], [4, 0], [5, 0]].forEach(([v, t]) => A(s, v, { t: 'vote', target: t }));
  eq(s.phase, 'pk', '平票進入 PK');
  eq(s.pk.seats, [0, 3], 'PK 的是平票的兩個人');
  eq(E.actor(s), 0, 'PK 先由座位小的說');
  A(s, 0, { t: 'say', text: '我真的是好人' }); A(s, 3, { t: 'say', text: '我也是' });
  eq(s.phase, 'vote', 'PK 完重投'); eq(E.voters(s), [1, 2, 4, 5], '平票的人不投'); eq(E.cands(s), [0, 3], '只能投平票的人');
  [[1, 0], [2, 3], [4, 0], [5, 3]].forEach(([v, t]) => A(s, v, { t: 'vote', target: t }));
  ok(s.log.some((e) => e.t === 'none' && e.why === 'tie'), '再平票：本輪無人出局');
  eq(s.round, 2, '進入第二輪'); ok(s.seats.every((p) => p.alive), '沒有人出局');
})();

// ───────── 白板：活到最後兩人／出局猜詞 ─────────
(function () {
  const s = E.create({ n: 6, mode: 'blank', pair: PAIR, seed: 21 });
  ok(s.rules.blankGuess === true, '空白謊言預設開啟白板猜詞');
  ok(E.create({ n: 6, mode: 'classic', pair: PAIR, seed: 21 }).rules.blankGuess === false, '經典模式預設不開白板猜詞');
  const blank = s.seats.findIndex((p) => p.role === 'blank');
  s.order.slice().forEach((seat) => A(s, seat, { t: 'pass' }));
  A(s, -1, { t: 'endTalk' });
  E.voters(s).forEach((v) => A(s, v, { t: 'vote', target: v === blank ? (blank + 1) % 6 : blank }));
  eq(s.phase, 'guess', '白板出局可以猜詞');
  eq(E.actor(s), blank, '由出局的白板猜');
  A(s, blank, { t: 'guess', word: s.civWord });
  eq([s.phase, s.winner, s.why], ['over', 'blank', 'guess'], '猜中平民的詞＝白板勝');
  const s2 = E.create({ n: 6, mode: 'blank', pair: PAIR, seed: 21 });
  s2.order.slice().forEach((seat) => A(s2, seat, { t: 'pass' })); A(s2, -1, { t: 'endTalk' });
  E.voters(s2).forEach((v) => A(s2, v, { t: 'vote', target: v === blank ? (blank + 1) % 6 : blank }));
  A(s2, blank, { t: 'guess', word: '果汁' });
  ok(s2.phase !== 'over' || s2.winner !== 'blank', '猜錯不會贏');
  // 最後兩人有白板 → 白板勝
  const s3 = E.create({ n: 6, mode: 'classic', pair: PAIR, seed: 8 });
  const b3 = s3.seats.findIndex((p) => p.role === 'blank'), c3 = s3.seats.findIndex((p) => p.role === 'civ');
  s3.seats.forEach((p, i) => { if (i !== b3 && i !== c3) p.alive = false; });
  eq(E.winner(s3), { side: 'blank', why: 'final' }, '白板活到最後兩人');
  // 臥底人數 ≥ 其他存活者 → 臥底勝
  const s4 = E.create({ n: 8, mode: 'classic', pair: PAIR, seed: 8 });
  let civs = 0; s4.seats.forEach((p) => { if (p.role === 'civ') { civs++; if (civs > 2) p.alive = false; } if (p.role === 'blank') p.alive = false; });
  eq(E.winner(s4), { side: 'spy', why: 'outnumber' }, '兩個臥底對兩個平民＝臥底勝');
})();

// ───────── 身份失序：洗牌後各陣營人數不變、新詞只給本人 ─────────
(function () {
  let hit = 0;
  for (let k = 0; k < 30; k++) {
    const s = E.create({ n: 8, mode: 'chaos', pair: PAIR, seed: 100 + k, pool: [{ a: '咖啡', b: '奶茶', cat: 'food', lv: 2 }, { a: '蛋糕', b: '布丁', cat: 'food', lv: 1 }] });
    const before = E.countRoles(s);
    for (let r = 0; r < 3 && s.phase !== 'over'; r++) {
      s.order.slice().forEach((seat) => { if (s.phase === 'speak') A(s, seat, { t: 'pass' }); });
      if (s.phase === 'talk') A(s, -1, { t: 'endTalk' });
      if (s.phase === 'vote') A(s, -1, { t: 'closeVote' });
    }
    if (s.shuffles.length) {
      hit++;
      const re = s.log.filter((e) => e.t === 'deal' && e.re);
      ok(re.length > 0 && re.every((e) => E.redact(e, (e.seat + 1) % 8).word === undefined), '洗牌後的新詞只給本人');
      const now = E.countRoles(s); ok(now.spy === before.spy && now.civ === before.civ && now.blank === before.blank, '洗牌後各陣營人數不變（沒人出局時）');
    }
  }
  ok(hit >= 25, '身份失序：第三輪前一定洗過一次（' + hit + '/30）');
})();

// ───────── 全員臥底、默契挑戰 ─────────
(function () {
  const g = W.group(rngOf(4), 6, { cat: 'abstract' });
  eq(g.words.length, 6, '全員臥底：拿到 6 個詞');
  eq(new Set(g.words).size, 6, '全員臥底：6 個詞都不一樣');
  const s = E.create({ n: 6, mode: 'allspy', pair: g.pair, words: g.words, seed: 6 });
  eq(new Set(s.seats.map((p) => p.word)).size, 6, '全員臥底：每人的詞都不同');
  const s2 = E.create({ n: 4, mode: 'sync', pair: PAIR, seed: 6, rules: { rounds: 2 } });
  const order = s2.order.slice();
  A(s2, order[0], { t: 'say', text: '白色的' }); A(s2, order[1], { t: 'say', text: '白色' }); A(s2, order[2], { t: 'say', text: '早餐' }); A(s2, order[3], { t: 'say', text: '熱熱的' });
  const sy = s2.log.filter((e) => e.t === 'sync').pop();
  eq(sy.gain, 1, '默契挑戰：「白色的」「白色」撞在一起得 1 分');
  ok(s2.seats[order[0]].score === 1 && s2.seats[order[1]].score === 1 && s2.seats[order[2]].score === 0, '撞在一起的兩人各得 1 分');
  s2.order.slice().forEach((seat) => A(s2, seat, { t: 'pass' }));
  eq([s2.phase, s2.winner], ['over', 'team'], '默契挑戰兩輪後結束');
})();

// ───────── 詞庫 ─────────
(function () {
  const all = W.all();
  ok(all.length >= 20, '詞庫有資料（' + all.length + ' 組）');
  const seen = {}; let dup = 0, badClue = 0, short = 0;
  all.forEach((p) => {
    if (seen[p.key]) dup++; seen[p.key] = 1;
    if (!(p.s.length >= 3 && p.ca.length >= 2 && p.cb.length >= 2)) short++;
    p.s.concat(p.ca, p.cb).forEach((c) => {
      [p.a, p.b].forEach((w) => {
        const wl = w.toLowerCase(), cl = c.toLowerCase();
        let bad = cl.indexOf(wl) >= 0;
        if (wl.length >= 2) for (let i = 0; i + 2 <= wl.length; i++) { const g2 = wl.substr(i, 2); if (/^[a-z0-9]{2}$/.test(g2)) continue; if (cl.indexOf(g2) >= 0) bad = true; }
        if (wl.length === 1 && cl.indexOf(wl) >= 0) bad = true;
        if (bad) { badClue++; if (badClue <= 8) console.log('   提示洩漏：', p.a, '/', p.b, '→', c); }
      });
    });
  });
  eq(dup, 0, '詞組不重複'); eq(badClue, 0, '提示不含詞或詞裡連續兩個字'); eq(short, 0, '每組提示數量足夠');
  const cats = {}; all.forEach((p) => { cats[p.cat] = (cats[p.cat] || 0) + 1; });
  console.log('   詞庫：' + all.length + ' 組｜' + W.CATS.map((c) => c.zh + ' ' + (cats[c.key] || 0)).join('、'));
  const d = W.draw(rngOf(1), { cat: 'food', lv: 1 }); ok(d.cat === 'food' && d.lv === 1, '指定類別與難度抽詞');
  const c = W.custom([{ a: '貓', b: '狗' }, { a: '同', b: '同' }]); eq(c.length, 1, '自訂詞組：兩個詞一樣的不收');
})();

// ───────── 台詞 ─────────
(function () {
  if (!L) { console.log('   （台詞模組還沒有，略過）'); return; }
  AI.PERSONAS.forEach((p) => { ['wrap', 'vague', 'suspect', 'defend', 'out_civ', 'out_spy', 'win', 'lose'].forEach((k) => ok(!!L.line(p.id, k, { clue: '白色的', who: '3號', why: '說得太模糊', word: '牛奶' }, Math.random), p.id + ' 有「' + k + '」台詞')); });
})();

// ───────── 模擬：AI 對局（只拿觀點） ─────────
function simulate(mode, n, lv, seed, cat) {
  const rnd = rngOf(seed);
  let pair, words, pool = [];
  if (mode === 'allspy') { const g = W.group(rnd, n, { cat }); pair = g.pair; words = g.words; }
  else pair = W.draw(rnd, { cat: cat || 'random' });
  if (mode === 'chaos') for (let k = 0; k < 4; k++) pool.push(W.draw(rnd, { cat: pair.cat }));
  const s = E.create({ n, mode, pair, words, pool, seed });
  const profs = []; for (let i = 0; i < n; i++) profs.push(AI.profile(AI.PERSONAS[(seed + i) % 12].id, lv, seed * 31 + i));
  let guard = 0, leaks = 0, speeches = 0, empty = 0;
  while (s.phase !== 'over' && guard++ < 600) {
    if (s.phase === 'speak' || s.phase === 'pk') {
      const i = E.actor(s), v = E.view(s, i);
      const d = AI.describe(v, profs[i]);
      speeches++;
      if (!d.text) { empty++; A(s, i, { t: 'pass' }); continue; }
      const r = E.apply(s, i, { t: 'say', text: d.text });
      if (!r.ok) { leaks++; if (leaks < 4) console.log('   AI 描述不合規：', d.text, r.code, s.seats[i].word); A(s, i, { t: 'pass' }); }
    } else if (s.phase === 'talk') {
      E.alive(s).forEach((i) => { const m = AI.remark(E.view(s, i), profs[i]); if (m && m.text) E.apply(s, i, { t: 'talk', text: m.text, to: m.to }); });
      A(s, -1, { t: 'endTalk' });
    } else if (s.phase === 'vote') {
      E.voters(s).forEach((i) => { if (s.phase === 'vote') A(s, i, { t: 'vote', target: AI.vote(E.view(s, i), profs[i]) }); });
    } else if (s.phase === 'guess') {
      const i = E.actor(s); A(s, i, { t: 'guess', word: AI.guessWord(E.view(s, i), profs[i]) });
    } else break;
  }
  return { s, guard, leaks, speeches, empty };
}
(function () {
  const modes = [['classic', 7], ['classic', 8], ['blank', 7], ['flash', 6], ['chaos', 8], ['allspy', 6], ['sync', 5], ['classic', 4], ['classic', 12]];
  modes.forEach(([mode, n]) => {
    const tally = {}; let rounds = 0, leaks = 0, stuck = 0, empty = 0, speeches = 0;
    for (let k = 0; k < N; k++) {
      const r = simulate(mode, n, 1 + (k % 6), 1000 + k * 7 + n, null);
      if (r.s.phase !== 'over') stuck++;
      tally[r.s.winner + (r.s.why === 'guess' ? '(猜中)' : r.s.why === 'final' ? '(活到最後)' : '')] = (tally[r.s.winner + (r.s.why === 'guess' ? '(猜中)' : r.s.why === 'final' ? '(活到最後)' : '')] || 0) + 1; rounds += r.s.round; leaks += r.leaks; empty += r.empty; speeches += r.speeches;
    }
    eq(stuck, 0, mode + ' ' + n + ' 人：每局都會結束');
    eq(leaks, 0, mode + ' ' + n + ' 人：AI 描述從不說出自己的詞');
    ok(empty / Math.max(1, speeches) < 0.02, mode + ' ' + n + ' 人：AI 幾乎都說得出描述（空白 ' + empty + '/' + speeches + '）');
    console.log('   ' + mode + ' ' + n + ' 人 × ' + N + '：' + Object.keys(tally).map((w) => w + ' ' + Math.round(tally[w] / N * 100) + '%').join('、') + '｜平均 ' + (rounds / N).toFixed(1) + ' 輪');
  });
  // 難度：高難度平民比較會抓臥底
  [1, 6].forEach((lv) => {
    let civ = 0; for (let k = 0; k < N; k++) { const r = simulate('classic', 7, lv, 5000 + k, null); if (r.s.winner === 'civ') civ++; }
    console.log('   經典 7 人，全部 LV' + lv + '：平民勝率 ' + Math.round(civ / N * 100) + '%');
  });
})();

console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);

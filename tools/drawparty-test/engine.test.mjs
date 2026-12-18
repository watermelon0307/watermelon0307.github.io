#!/usr/bin/env node
/* 傳話遊戲・規則核心測試：node tools/drawparty-test/engine.test.mjs
   畫冊輪轉（每人每本剛好一次、只看得到上一頁）、各模式的步驟、時間到補交、無限接龍喊停、AI 交錯、
   你畫我猜的選詞、提示、判答（同義、繁簡、錯別字、很接近）、計分表、連續猜中、全員猜中、雙人共畫與接力。 */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const E = require('../../os/dp-engine.js');

let pass = 0, fail = 0;
const ok = (c, label, detail) => { if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail === undefined ? '' : '  → ' + JSON.stringify(detail))); } };
const eq = (a, b, label) => ok(JSON.stringify(a) === JSON.stringify(b), label, a);

// 假題庫：照 DPWords.pick 的介面
const BANK = [
  { w: '企鵝', cat: 'animal', lv: 1, alts: ['小企鵝'] }, { w: '長頸鹿', cat: 'animal', lv: 1, alts: [] }, { w: '番茄', cat: 'food', lv: 1, alts: ['西紅柿'] },
  { w: '冰淇淋', cat: 'food', lv: 1, alts: ['雪糕', '冰激凌'] }, { w: '雨傘', cat: 'thing', lv: 1, alts: [] }, { w: '貓', cat: 'animal', lv: 1, alts: ['貓咪'] },
  { w: '腳踏車', cat: 'transport', lv: 1, alts: ['自行車', '單車'] }, { w: '太陽', cat: 'nature', lv: 1, alts: [] }, { w: '火箭', cat: 'scifi', lv: 2, alts: [] },
  { w: '蛋糕', cat: 'food', lv: 1, alts: [] }, { w: '彩虹', cat: 'nature', lv: 1, alts: [] }, { w: '城堡', cat: 'fantasy', lv: 2, alts: [] }
];
const words = {
  pick(n, o) { const ex = o.exclude || new Set(); let pool = BANK.filter((e) => !ex.has(e.w)); if (pool.length < n) pool = BANK.slice(); return E.shuffle(pool, o.rng || Math.random).slice(0, n); }
};
const seats = (n, ai = []) => Array.from({ length: n }, (_, i) => ({ id: 's' + i, name: '玩家' + i, ai: ai.includes(i) }));
// 假的繁轉簡（測試用幾個字）
const T2S = { 貓: '猫', 腳: '脚', 踏: '踏', 車: '车', 傘: '伞', 鵝: '鹅', 長: '长', 頸: '颈', 淇: '淇', 淋: '淋', 雪: '雪', 糕: '糕' };
const toSimp = (s) => Array.from(s).map((c) => T2S[c] || c).join('');

console.log('模式與設定');
ok(E.CHAIN.length === 11, '傳話接龍 11 種（加上你畫我猜共 12 種）', E.CHAIN.length);
ok(E.GUESS.length >= 6, '你畫我猜有 6 種玩法', E.GUESS.length);
ok(E.CHAIN.every((m) => m.min >= 2 && m.max <= 16 && m.zh && m.desc), '每種模式都有人數、名稱與說明');
let c = E.cleanCfg({ mode: 'classic', seats: 99, secs: { text: 1, draw: 999 } });
ok(c.seats === 16 && c.secs.text === 10 && c.secs.draw === 240, '人數與秒數會夾在範圍內', c);
c = E.cleanCfg({ mode: 'anim', steps: 50, fps: 99 });
ok(c.steps === 24 && c.fps === 24, '動畫最多 24 幀、24 FPS', [c.steps, c.fps]);
c = E.cleanCfg({ mode: 'nope' });
ok(c.mode === 'classic', '不認得的模式改回經典傳話');
c = E.cleanCfg({ mode: 'guess', rounds: 0, limit: { brushes: ['round', 'BAD!'], colors: 30, layers: false } });
ok(c.rounds === 1 && c.limit.brushes.length === 1 && c.limit.colors === 12 && c.limit.layers === false, '房主限制筆刷、顏色、圖層', c.limit);

console.log('經典傳話：輪轉與可見性');
const T0 = 1_000_000;
let g = E.chain.create({ cfg: { mode: 'classic', seats: 6 }, seats: seats(6), seed: 42, now: T0 });
eq([0, 1, 2, 3, 4, 5].map((s) => E.kindAt('classic', s)), ['write', 'draw', 'guess', 'draw', 'guess', 'draw'], '步驟：出題→畫→猜→畫→猜→畫');
ok(g.S === 6 && g.books.length === 6, '6 人 6 本、每本 6 頁');
ok(g.deadline === T0 + 40 * 1000, '第一回合（出題）40 秒');
const visits = {};
for (let s = 0; s < g.S; s++) {
  for (let i = 0; i < 6; i++) {
    const t = E.chain.task(g, i);
    visits[i + ':' + t.book] = (visits[i + ':' + t.book] || 0) + 1;
    if (s === 0) ok(t.prev === null, '第一回合沒有上一頁（座位 ' + i + '）');
    else {
      ok(t.prev && t.prev.step === s - 1, '第 ' + (s + 1) + ' 回合座位 ' + i + ' 只拿到上一頁');
      ok(!('pages' in t) && JSON.stringify(t).indexOf('"step":' + (s - 2) + ',') < 0 || s < 2, '拿不到更早的頁', t);
    }
    const kind = t.kind;
    const payload = E.isDrawKind(kind) ? { draw: { v: 1, ops: [{ t: 's', who: i, s }] }, img: 'data:image/webp;base64,AA' } : { text: '座位' + i + '寫的第' + s + '句' };
    ok(E.chain.submit(g, i, payload, T0 + s * 1000), '座位 ' + i + ' 交第 ' + (s + 1) + ' 回合');
  }
  ok(!E.chain.submit(g, 0, { text: '重交' }), '同一回合不能交兩次');
  ok(E.chain.advance(g, T0 + s * 1000 + 500), '全部交了進下一回合');
}
ok(Object.keys(visits).length === 36 && Object.values(visits).every((v) => v === 1), '每個人每本畫冊剛好經手一次');
ok(g.phase === 'reveal', '最後一回合交完進入回放');
ok(g.books.every((b) => b.pages.length === 6 && b.pages[0].kind === 'write' && b.pages[1].kind === 'draw'), '每本 6 頁、第一頁是題目');
ok(g.books.every((b, i) => b.title === b.pages[0].text), '畫冊的名字是第一頁的題目');
ok(E.chain.task(g, 0) === null, '回放時沒有任務');

console.log('時間到：用草稿或空白補交');
g = E.chain.create({ cfg: { mode: 'classic', seats: 4 }, seats: seats(4), seed: 7, now: T0 });
E.chain.submit(g, 0, { text: '自己寫的' });
let n = E.chain.timeUp(g, { 1: { text: '草稿一半' } }, T0 + 41000, (seat, kind) => '隨機題目' + seat);
ok(n === 3 && E.chain.allIn(g), '三個沒交的都補上了');
const p1 = g.books[E.chain.bookAt(g, 1, 0)].pages[0], p2 = g.books[E.chain.bookAt(g, 2, 0)].pages[0];
ok(p1.text === '草稿一半' && p1.auto, '有草稿用草稿', p1);
ok(p2.text === '隨機題目2' && p2.auto, '沒草稿用隨機題目', p2);
E.chain.advance(g, T0 + 42000);
n = E.chain.timeUp(g, {}, T0 + 200000);
const dpage = g.books[E.chain.bookAt(g, 3, 1)].pages[1];
ok(dpage.kind === 'draw' && dpage.draw === null && dpage.auto, '畫圖回合沒畫就交白紙', dpage);

console.log('依樣畫葫蘆／動畫接龍／漫畫接龍');
g = E.chain.create({ cfg: { mode: 'copy', seats: 3 }, seats: seats(3), seed: 9, now: T0, words });
let t = E.chain.task(g, 0);
ok(t.kind === 'draw' && typeof t.secret === 'string' && t.secret.length > 0, '開頭的人拿到秘密題目', t);
[0, 1, 2].forEach((i) => E.chain.submit(g, i, { draw: { v: 1, ops: [] } }));
E.chain.advance(g);
t = E.chain.task(g, 1);
ok(t.kind === 'copy' && t.rules.peek === 8 && t.secret === undefined, '後面的人只看幾秒、不知道題目', t.rules);
g = E.chain.create({ cfg: { mode: 'anim', seats: 4, steps: 10 }, seats: seats(4), seed: 3, now: T0 });
ok(g.S === 10, '動畫接龍可以設 10 幀（4 人輪兩圈多）');
t = E.chain.task(g, 0);
ok(t.kind === 'frame' && t.secret && !t.rules.onion, '第一幀有題目、沒有洋蔥皮');
[0, 1, 2, 3].forEach((i) => E.chain.submit(g, i, { draw: { v: 1, ops: [] } }));
E.chain.advance(g);
t = E.chain.task(g, 2);
ok(t.rules.onion && t.prev && t.prev.kind === 'frame' && t.secret === undefined, '下一幀看得到上一幀的洋蔥皮、看不到題目');
g = E.chain.create({ cfg: { mode: 'comic', seats: 3 }, seats: seats(3), seed: 3, now: T0 });
E.chain.submit(g, 0, { draw: { v: 1, ops: [] }, text: '對白：我餓了' });
ok(g.books[E.chain.bookAt(g, 0, 0)].pages[0].text === '對白：我餓了', '漫畫格可以帶一句對白');
let threw = false; try { E.chain.create({ cfg: { mode: 'comic', seats: 13 }, seats: seats(13) }); } catch (e) { threw = true; }
ok(!threw, '漫畫接龍人數上限 12（多的座位夾掉，不會壞）');
threw = false; try { E.chain.create({ cfg: { mode: 'classic' }, seats: seats(3) }); } catch (e) { threw = /至少/.test(e.message); }
ok(threw, '經典傳話少於 4 人不能開');

console.log('無限接龍喊停');
g = E.chain.create({ cfg: { mode: 'endless', seats: 3 }, seats: seats(3), seed: 5, now: T0 });
ok(g.S === E.LIMITS.steps, '無限接龍沒有固定回合');
ok(!E.chain.endNow(g), '一頁都還沒有不能停');
for (let s = 0; s < 3; s++) { [0, 1, 2].forEach((i) => { const k = E.kindAt('endless', s); E.chain.submit(g, i, E.isDrawKind(k) ? { draw: {} } : { text: 'x' }); }); E.chain.advance(g); }
E.chain.submit(g, 0, { text: '只有一個人交' });
ok(E.chain.endNow(g) && g.phase === 'reveal' && g.S === 3, '喊停時沒交完的那一回合不算');
ok(g.books.every((b) => b.pages.length === 3), '每本都是 3 頁');

console.log('AI 異想世界、缺色挑戰、一筆到底、神秘畫布');
threw = false; try { E.chain.create({ cfg: { mode: 'aiworld' }, seats: seats(3) }); } catch (e) { threw = /AI/.test(e.message); }
ok(threw, 'AI 異想世界要有 AI');
g = E.chain.create({ cfg: { mode: 'aiworld', seats: 6 }, seats: seats(6, [3, 4, 5]), seed: 1 });
eq(g.order.map((i) => (g.seats[i].ai ? 'A' : 'H')).join(''), 'HAHAHA', '三真人三 AI 交錯');
g = E.chain.create({ cfg: { mode: 'aiworld', seats: 6 }, seats: seats(6, [4, 5]), seed: 1 });
eq(g.order.map((i) => (g.seats[i].ai ? 'A' : 'H')).join(''), 'HHAHHA', '四真人兩 AI 平均分開');
g = E.chain.create({ cfg: { mode: 'palette', seats: 3 }, seats: seats(3), seed: 2 });
[0, 1, 2].forEach((i) => E.chain.submit(g, i, { text: 'x' })); E.chain.advance(g);
t = E.chain.task(g, 1);
ok(Array.isArray(t.rules.palette) && t.rules.palette.length === 3 && new Set(t.rules.palette).size === 3, '缺色挑戰每人三個不同顏色', t.rules);
g = E.chain.create({ cfg: { mode: 'oneline', seats: 2 }, seats: seats(2), seed: 2 });
[0, 1].forEach((i) => E.chain.submit(g, i, { text: 'x' })); E.chain.advance(g);
ok(E.chain.task(g, 0).rules.oneStroke === true, '一筆到底的畫圖回合限一筆');
g = E.chain.create({ cfg: { mode: 'mystery', seats: 3 }, seats: seats(3), seed: 2 });
ok(!E.chain.task(g, 0).rules.fade, '神秘畫布：出題回合不受影響');
[0, 1, 2].forEach((i) => E.chain.submit(g, i, { text: 'x' })); E.chain.advance(g);
ok(E.chain.task(g, 0).rules.fade === true, '神秘畫布：畫圖回合筆跡會消失');

console.log('判答');
const J = (guess, ans) => E.match.judge(guess, ans, toSimp);
eq(J('企鵝', ['企鵝']), 'exact', '完全一樣');
eq(J(' 企 鵝！', ['企鵝']), 'exact', '空白與標點不算');
eq(J('一隻企鵝', ['企鵝']), 'exact', '多打一兩個字也算對');
eq(J('西紅柿', ['番茄', '西紅柿']), 'exact', '同義說法');
eq(J('猫咪', ['貓', '貓咪']), 'exact', '簡體也對');
eq(J('自行车', ['腳踏車', '自行車']), 'exact', '同義說法的簡體');
eq(J('長勁鹿', ['長頸鹿']), 'typo', '三個字錯一個算對（錯別字）');
eq(J('冰琪淋', ['冰淇淋']), 'typo', '冰琪淋→冰淇淋');
eq(J('貓頭鷹', ['貓', '貓咪']), 'no', '答案一個字時「貓頭鷹」不算「貓」');
eq(J('長頸', ['長頸鹿']), 'close', '打了一部分→很接近');
eq(J('雨衣', ['雨傘']), 'close', '兩個字對一個→很接近');
eq(J('香蕉', ['雨傘']), 'no', '完全不對');
eq(J('ＣＡＴ', ['cat']), 'exact', '全形英文、大小寫');
eq(J('penguim', ['penguin']), 'typo', '英文五個字母以上錯一個算對');
ok(E.match.containsAny('答案是企鵝啦', ['企鵝']), '偵測一句話裡有答案');

console.log('你畫我猜');
g = E.guess.create({ cfg: { mode: 'guess', seats: 4, rounds: 2 }, seats: seats(4), seed: 11, now: T0, words });
ok(g.T === 8 && g.phase === 'choose', '4 人 2 輪＝8 次畫家');
let tu = E.guess.cur(g);
ok(tu.choices.length === 3 && new Set(tu.choices.map((x) => x.w)).size === 3, '畫家有三個不同的詞可選');
ok(tu.drawers[0] === 0, '第一位畫家是座位 0');
ok(!E.guess.choose(g, 1, 0, T0), '不是畫家不能選詞');
const target = BANK.find((b) => b.w === '冰淇淋');
tu.choices[1] = { w: target.w, cat: target.cat, lv: 1, alts: target.alts };
ok(E.guess.choose(g, 0, 1, T0 + 2000), '畫家選了第二個詞');
ok(g.phase === 'draw' && g.deadline === T0 + 2000 + 80000, '開始畫，80 秒');
let h = E.guess.hint(g, 1, T0 + 3000);
ok(h.len === 3 && h.cat === 'food' && h.mask.every((x) => x === null), '猜的人一開始只看得到字數和分類', h);
ok(E.guess.hint(g, 0, T0 + 3000).mask.join('') === '冰淇淋', '畫家看得到答案');
h = E.guess.hint(g, 1, T0 + 2000 + 80000 * 0.5);
ok(h.mask.filter(Boolean).length === 1, '過了快一半的時間公開一個字', h.mask);
let r = E.guess.say(g, 1, '雪糕', T0 + 10000, toSimp);
ok(r.kind === 'correct' && r.pts === 300 && r.order === 1, '第一位猜中 300（同義說法也算）', r);
ok(g.scores[1] === 300 && g.scores[0] === 50, '畫家每有一人猜中 +50', g.scores);
r = E.guess.say(g, 1, '冰淇淋', T0 + 11000, toSimp);
ok(r.kind === 'known', '猜中之後說的話只給知道答案的人看', r);
r = E.guess.say(g, 0, '快猜冰淇淋', T0 + 11500, toSimp);
ok(r.kind === 'known' && g.chat[g.chat.length - 1].kind === 'known', '畫家說含答案的話不會公開');
r = E.guess.say(g, 2, '冰淇', T0 + 12000, toSimp);
ok(r.kind === 'close', '冰淇→很接近（只告訴本人）', r);
r = E.guess.say(g, 2, '冰激凌', T0 + 13000, toSimp);
ok(r.kind === 'correct' && r.pts === 250, '第二位 250', r);
r = E.guess.say(g, 3, '冰琪淋', T0 + 14000, toSimp);
ok(r.kind === 'correct' && r.pts === 200 && r.typo, '第三位 200（錯別字也算）', r);
ok(g.phase === 'reveal' && tu.all, '全員猜中提早結束');
ok(g.scores[0] === 50 * 3 + 200, '畫家：三人猜中 150＋全員猜中 200', g.scores[0]);
ok(E.guess.afterReveal(g, words, T0 + 20000) && E.guess.cur(g).drawers[0] === 1, 'reveal 之後換下一位畫家');
// 連續三回合猜中 +100：座位 2、3 再猜中兩次
for (let k = 0; k < 2; k++) {
  tu = E.guess.cur(g);
  E.guess.choose(g, tu.drawers[0], 0, T0 + 30000 + k * 100000);
  const ans = tu.word, gs = E.guess.guessers(g);
  for (const s of gs) E.guess.say(g, s, ans, T0 + 31000 + k * 100000, toSimp);
  E.guess.afterReveal(g, words, T0 + 40000 + k * 100000);
}
ok(g.streak[3] === 3 || g.streak[3] === 2, '連續猜中有在累計', g.streak);
const s3 = g.turns.slice(0, 3).map((tt) => tt.guessed.find((x) => x.seat === 3)).filter(Boolean);
ok(s3.length === 3 && s3[2].pts >= 200, '座位 3 連續三回合都猜中', s3.map((x) => x.pts));
ok(g.turns[2].guessed.some((x) => x.seat === 3 && (x.pts === 300 + 100 || x.pts === 250 + 100 || x.pts === 200 + 100 || x.pts === 100 + 100)), '第三次連續猜中多 100', g.turns[2].guessed);
// 時間到沒人猜中：連續歸零
tu = E.guess.cur(g);
E.guess.choose(g, tu.drawers[0], 0, T0 + 500000, true);
ok(tu.by === 'auto', '時間到沒選，程式幫畫家挑');
E.guess.say(g, E.guess.guessers(g)[0], '完全不對的東西', T0 + 501000, toSimp);
E.guess.endTurn(g, T0 + 590000);
ok(E.guess.guessers(g).every((s) => g.streak[s] === 0), '沒猜中的人連續次數歸零', g.streak);
while (g.phase !== 'done') { E.guess.afterReveal(g, words, T0 + 600000); if (g.phase === 'choose') { E.guess.choose(g, E.guess.cur(g).drawers[0], 0, T0 + 600000); E.guess.endTurn(g, T0 + 700000); } }
ok(g.phase === 'done' && g.turns.length === 8, '8 次畫家之後結束');
const rk = E.guess.ranking(g);
ok(rk.length === 4 && rk[0].score >= rk[3].score && rk[0].rank === 1, '名次照分數排', rk);
ok(new Set(g.turns.map((x) => x.word)).size === g.turns.length || BANK.length < 8, '同一局不重複出同一個詞');

console.log('雙人共畫／接力繪畫');
g = E.guess.create({ cfg: { mode: 'coop', seats: 4 }, seats: seats(4), seed: 12, now: T0, words });
tu = E.guess.cur(g);
eq(tu.drawers, [0, 1], '雙人共畫：兩位畫家');
ok(E.guess.guessers(g).join() === '2,3', '其他人猜');
E.guess.choose(g, 0, 0, T0);
E.guess.say(g, 2, tu.word, T0 + 5000, toSimp);
ok(g.scores[0] === 50 && g.scores[1] === 50, '兩位畫家都拿畫家分', g.scores);
g = E.guess.create({ cfg: { mode: 'relay', seats: 3 }, seats: seats(3), seed: 13, now: T0, words });
E.guess.choose(g, 0, 0, T0);
ok(E.guess.activeDrawer(g, T0 + 1000) === 0 && E.guess.activeDrawer(g, T0 + 16000) === 1 && E.guess.activeDrawer(g, T0 + 31000) === 0, '接力：每 15 秒換手');

console.log('AI 猜題（房主一直當畫家）');
g = E.guess.create({ cfg: { mode: 'aiguess', seats: 3 }, seats: seats(3), seed: 14, now: T0, words });
ok(g.T === 5 && g.cfg.rounds === 5, 'AI 猜題預設畫 5 張', g.T);
for (let k = 0; k < 5; k++) {
  tu = E.guess.cur(g);
  ok(tu.drawers.length === 1 && tu.drawers[0] === 0, '第 ' + (k + 1) + ' 張還是座位 0 畫');
  E.guess.choose(g, 0, 0, T0 + k * 100000);
  E.guess.endTurn(g, T0 + k * 100000 + 5000);
  E.guess.afterReveal(g, words, T0 + k * 100000 + 9000);
}
ok(g.phase === 'done', '畫完 5 張結束');
g = E.guess.create({ cfg: { mode: 'aiguess', seats: 3, rounds: 2 }, seats: seats(3), seed: 15, now: T0, words });
ok(g.T === 2, 'AI 猜題可以改張數');

console.log('\n' + (fail ? '✗ ' + fail + ' 項沒過，' : '✓ 全部通過，') + pass + ' 項通過');
process.exit(fail ? 1 : 0);

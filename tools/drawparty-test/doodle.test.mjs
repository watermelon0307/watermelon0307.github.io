#!/usr/bin/env node
/* 傳話遊戲・塗鴉小圖庫測試：node tools/drawparty-test/doodle.test.mjs
   部件數量與 id、每個部件（含每種變體）都能被 DPShapes.parse 收下、畫在框框與畫布裡、同種子畫一樣、不寫字；
   compose() 的 30 個題目、關係、場景、表情記號、分類代表與神祕箱、簡體題目（yw-hans.js）；
   最後拿 DPWords.all() 全部題目算覆蓋率（全畫到／畫到一部分／只畫分類代表／什麼都沒認出）。 */
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const require = createRequire(import.meta.url);
const D = require('../../os/dp-doodle.js');
const S = require('../../os/dp-shapes.js');
let W = null;
try { W = require('../../os/dp-words.js'); } catch { /* 沒有題庫就跳過覆蓋率 */ }

let pass = 0, fail = 0;
const ok = (c, label, detail) => { if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (detail === undefined ? '' : '  → ' + JSON.stringify(detail).slice(0, 400))); } };
const rngOf = (seed) => { let s = (seed >>> 0) % 2147483646 + 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; };

const TYPES = new Set(['circle', 'ellipse', 'rect', 'line', 'poly', 'arc', 'dot']);
const KEYS = new Set(['t', 'cx', 'cy', 'r', 'rx', 'ry', 'x0', 'y0', 'x1', 'y1', 'pts', 'smooth', 'a0', 'a1', 'fill', 'stroke', 'lw']);
const COLOR = /^(#[0-9a-f]{3}|#[0-9a-f]{6}|none)$/i;
// 外框（弧線取樣，圓、橢圓用半徑）
function bbox(list) {
  const b = [Infinity, Infinity, -Infinity, -Infinity];
  const add = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); };
  for (const s of list) {
    if (s.t === 'circle' || s.t === 'dot') { add(s.cx - s.r, s.cy - s.r); add(s.cx + s.r, s.cy + s.r); }
    else if (s.t === 'ellipse') { add(s.cx - s.rx, s.cy - s.ry); add(s.cx + s.rx, s.cy + s.ry); }
    else if (s.t === 'rect') { add(s.x0, s.y0); add(s.x1, s.y1); }
    else if (s.t === 'arc') { for (let i = 0; i <= 24; i++) { const a = (s.a0 + (s.a1 - s.a0) * i / 24) * Math.PI / 180; add(s.cx + Math.cos(a) * s.r, s.cy + Math.sin(a) * s.r); } }
    else if (s.pts) for (const p of s.pts) add(p[0], p[1]);
  }
  return b;
}
// 圖形只能是 dp-shapes 認得的幾種、欄位只有座標和顏色：沒有任何地方放得下文字
function noText(list) {
  for (const s of list) {
    if (!TYPES.has(s.t)) return 'type ' + s.t;
    for (const k of Object.keys(s)) {
      if (!KEYS.has(k)) return 'key ' + k;
      const v = s[k];
      if ((k === 'fill' || k === 'stroke') && !COLOR.test(String(v))) return k + ' ' + v;
      if (k === 'pts' && !(Array.isArray(v) && v.every((p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite)))) return 'pts';
      if (k !== 't' && k !== 'fill' && k !== 'stroke' && k !== 'pts' && k !== 'smooth' && !Number.isFinite(v)) return k + ' ' + v;
    }
  }
  return '';
}

console.log('部件');
const C = D.COMPONENTS;
ok(Array.isArray(C) && typeof D.compose === 'function' && typeof D.find === 'function' && typeof D.count === 'function', 'API：COMPONENTS、compose、find、count');
ok(D.count() === C.length && C.length >= 160, '至少 160 個部件（' + C.length + ' 個）', C.length);
const ids = C.map((c) => c.id);
ok(new Set(ids).size === ids.length, '部件 id 不重複', ids.filter((x, i) => ids.indexOf(x) !== i));
ok(C.every((c) => /^[a-z][a-z0-9]*$/.test(c.id) && c.zh && typeof c.cat === 'string' && typeof c.draw === 'function'), '每個部件都有 id、中文名、分類、draw()');
const fewKw = C.filter((c) => !Array.isArray(c.kw) || c.kw.length < 2).map((c) => c.id);
ok(!fewKw.length, '每個部件至少 2 個關鍵字', fewKw);
const byCat = {};
for (const c of C) byCat[c.cat] = (byCat[c.cat] || 0) + 1;
console.log('    分類：' + Object.keys(byCat).map((k) => k + ' ' + byCat[k]).join('、'));
const need = { animal: 30, food: 25, nature: 15, place: 10, transport: 10, school: 8, fantasy: 10, scifi: 8, spooky: 8, festival: 8, sport: 8, music: 5 };
const short = Object.keys(need).filter((k) => (byCat[k] || 0) < need[k]).map((k) => k + ' ' + (byCat[k] || 0) + '/' + need[k]);
ok(!short.length, '各類數量夠（動物 30+、食物 25+、自然 15+、地點 10+、交通 10+、學校 8+、奇幻 10+、科幻 8+、恐怖 8+、節慶 8+、運動 8+、音樂 5+）', short);
ok((byCat.daily || 0) + (byCat.thing || 0) + (byCat.object || 0) >= 30, '日常用品＋東西 30+', (byCat.daily || 0) + (byCat.thing || 0));
ok((byCat.job || 0) + (byCat.player || 0) >= 15, '人物（職業＋一般人）15+', (byCat.job || 0) + (byCat.player || 0));

// 每個部件、每種變體（kv 的選項）各畫幾次
const BOXES = [{ x: 4, y: 4, w: 92, h: 67 }, { x: 0, y: 0, w: 100, h: 75 }, { x: 10, y: 20, w: 30, h: 30 }, { x: 60, y: 5, w: 35, h: 60 }, { x: 2, y: 50, w: 60, h: 22 }];
const bad = { parse: [], count: [], box: [], canvas: [], text: [], det: [], throw: [] };
let drawn = 0, maxN = 0, minN = 99, defMax = 0;
for (const c of C) {
  const sp = D._spec && D._spec[c.id];
  const vars = [{}], seen = new Set(['{}']);
  if (sp && sp.kv) for (const w of Object.keys(sp.kv)) { const o = { ...sp.kv[w] }; delete o.by; const k = JSON.stringify(o); if (!seen.has(k)) { seen.add(k); vars.push(o); } }
  vars.forEach((o, vi) => {
    BOXES.forEach((box, bi) => {
      let sh;
      try { sh = c.draw(box, rngOf(1000 + bi * 7 + vi), { ...o }); } catch (e) { bad.throw.push(c.id + ' ' + e.message); return; }
      drawn++;
      const n = sh.length;
      maxN = Math.max(maxN, n); minN = Math.min(minN, n); if (vi === 0) defMax = Math.max(defMax, n);
      if (n < 3 || n > 18) bad.count.push(c.id + JSON.stringify(o) + ' ' + n);
      if (S.parse(sh).length !== n) bad.parse.push(c.id + JSON.stringify(o));
      const t = noText(sh);
      if (t) bad.text.push(c.id + ' ' + t);
      const b = bbox(sh), tol = 0.6;
      if (b[0] < box.x - tol || b[1] < box.y - tol || b[2] > box.x + box.w + tol || b[3] > box.y + box.h + tol) bad.box.push(c.id + JSON.stringify(o) + ' ' + b.map((v) => v.toFixed(1)));
      if (b[0] < -0.5 || b[1] < -0.5 || b[2] > 100.5 || b[3] > 75.5) bad.canvas.push(c.id + JSON.stringify(o));
      if (bi === 2 && JSON.stringify(c.draw(box, rngOf(1000 + bi * 7 + vi), { ...o })) !== JSON.stringify(sh)) bad.det.push(c.id);
    });
  });
}
ok(!bad.throw.length, '畫了 ' + drawn + ' 次（' + C.length + ' 個部件 × 變體 × 5 種框框），沒有出錯', bad.throw);
ok(!bad.count.length && defMax <= 14, '每張 3～18 個圖形（預設畫法最多 ' + defMax + '、全部 ' + minN + '～' + maxN + '）', bad.count);
ok(!bad.parse.length, 'DPShapes.parse 全部收下，數量不變', bad.parse);
ok(!bad.box.length, '畫在框框裡（等比例縮放）', bad.box.slice(0, 8));
ok(!bad.canvas.length, '不超出畫布 100×75', bad.canvas.slice(0, 8));
ok(!bad.text.length, '只有圖形：沒有文字、數字欄位或奇怪的顏色', bad.text.slice(0, 8));
ok(!bad.det.length, '同一個種子畫出來一模一樣', bad.det);
const cat0 = C.find((c) => c.id === 'cat');
const vary = C.filter((c) => JSON.stringify(c.draw(BOXES[0], rngOf(1), {})) !== JSON.stringify(c.draw(BOXES[0], rngOf(99), {}))).length;
ok(vary >= C.length * 0.5, '換種子會有點不一樣（' + vary + ' 個部件）', vary);
const red = cat0.draw({ x: 0, y: 0, w: 100, h: 75 }, rngOf(3), { color: '#D9564A', mood: 'angry' });
ok(red.some((s) => s.fill === '#D9564A') && S.parse(red).length === red.length, 'o.color、o.mood 會用上');

console.log('\n組圖 compose()');
const PROMPTS = [
  ['貓', ['cat']], ['拉麵', ['ramen']], ['火箭', ['rocket']], ['騎腳踏車的小狗', ['dog', 'bicycle']], ['戴帽子的貓', ['cat', 'hat']],
  ['熊抱著蛋糕', ['bear', 'cake']], ['小貓在沙發上睡覺', ['cat', 'sofa']], ['月亮上的兔子', ['moon', 'rabbit']], ['鯊魚在海裡游泳', ['shark']], ['下雨天撐傘的青蛙', ['frog', 'umbrella']],
  ['生氣的廚師', ['chef']], ['哭泣的鬼', ['ghost']], ['夜晚的城堡', ['castle']], ['恐龍吃披薩', ['dinosaur', 'pizza']], ['太空人在太空', ['astronaut']],
  ['天燈', ['lantern']], ['放天燈', ['lantern']], ['彈鋼琴', ['piano']], ['打籃球', ['basketball']], ['兩隻企鵝', ['penguin']],
  ['巫婆騎掃帚', ['witch', 'broom']], ['雪人戴圍巾', ['snowman', 'scarf']], ['機器人和外星人打架', ['robot', 'alien']], ['開心的太陽', ['sun']], ['海邊的燈塔', ['lighthouse']],
  ['唱歌的小鳥', ['bird']], ['好熱', []], ['擁抱', ['person']], ['一碗白飯', ['ricebowl']], ['神秘的咒語xyz', ['wand']]
];
const cbad = { throw: [], parse: [], canvas: [], text: [], used: [], det: [], size: [] };
for (const [p, want] of PROMPTS) {
  let r;
  try { r = D.compose(p, { seed: 42 }); } catch (e) { cbad.throw.push(p + ' ' + e.message); continue; }
  if (!r || !Array.isArray(r.shapes) || !Array.isArray(r.used) || !['full', 'part', 'cat', 'none'].includes(r.match)) { cbad.throw.push(p + ' bad result'); continue; }
  if (r.shapes.length < 3 || r.shapes.length > 90) cbad.size.push(p + ' ' + r.shapes.length);
  if (S.parse(r.shapes).length !== r.shapes.length) cbad.parse.push(p);
  const b = bbox(r.shapes);
  if (b[0] < -0.5 || b[1] < -0.5 || b[2] > 100.5 || b[3] > 75.5) cbad.canvas.push(p + ' ' + b.map((v) => v.toFixed(1)));
  const t = noText(r.shapes);
  if (t) cbad.text.push(p + ' ' + t);
  if (!want.every((id) => r.used.includes(id))) cbad.used.push(p + ' → ' + r.used.join(','));
  if (JSON.stringify(D.compose(p, { seed: 42 })) !== JSON.stringify(r)) cbad.det.push(p);
}
ok(!cbad.throw.length, PROMPTS.length + ' 個題目都畫得出來', cbad.throw);
ok(!cbad.used.length, '認得題目裡的東西', cbad.used);
ok(!cbad.size.length, '每張 3～90 個圖形', cbad.size);
ok(!cbad.parse.length, '組好的圖 DPShapes.parse 全部收下', cbad.parse);
ok(!cbad.canvas.length, '組好的圖不超出畫布', cbad.canvas);
ok(!cbad.text.length, '組好的圖沒有文字', cbad.text);
ok(!cbad.det.length, '同題目同種子畫一樣', cbad.det);
const r1 = D.compose('貓', { seed: 1 }), r2 = D.compose('貓', { seed: 2 });
ok(r1.match === 'full' && JSON.stringify(r1.shapes) !== JSON.stringify(r2.shapes), '換種子會換一點畫法');
const ra = D.compose('小狗', { rng: rngOf(5) }), rb = D.compose('小狗', { rng: rngOf(5) });
ok(JSON.stringify(ra) === JSON.stringify(rb), 'opts.rng 也可以（同一串亂數畫一樣）');
ok(JSON.stringify(D.compose('小狗', { seed: 'abc' })) === JSON.stringify(D.compose('小狗', { seed: 'abc' })), '字串種子也可以');
ok(JSON.stringify(D.compose('火箭')) === JSON.stringify(D.compose('火箭')), '沒給種子就用題目當種子');

console.log('\n關係、場景、記號');
const L = (p) => D.compose(p, { seed: 9 });
const plain = L('貓').shapes.length;
ok(L('晚上的貓').shapes.length > plain && L('下雨的貓').shapes.length > plain && L('雪地裡的貓').shapes.length > plain, '夜晚、下雨、下雪會加背景');
ok(['海邊的貓', '草地上的貓', '天空中的貓', '太空中的貓'].every((p) => L(p).shapes.length > plain), '海邊、草地、天空、太空也有背景');
ok(['睡覺的貓', '生氣的貓', '哭泣的貓', '開心的貓', '戀愛的貓', '跑步的貓', '很熱的貓', '很冷的貓', '唱歌的貓'].every((p) => L(p).shapes.length > plain), '睡、生氣、哭、開心、愛、跑、熱、冷、唱歌都有記號');
const ride = L('騎腳踏車的熊');
ok(ride.used.slice().sort().join() === 'bear,bicycle' && ride.match === 'full', '騎：熊和腳踏車', ride.used);
const on = D._analyze('貓在桌子上');
ok(on.comps.length === 2 && on.comps[0].id === 'cat' && on.comps[1].id === 'table', '在…上：貓、桌子', on.comps.map((c) => c.id));
ok(D.find('小貓在沙發上睡覺').join() === 'cat,sofa', 'find() 只回部件 id', D.find('小貓在沙發上睡覺'));
ok(D.compose('三隻小貓', { seed: 3 }).used.join() === 'cat' && D._analyze('三隻小貓').comps.length === 3, '數量：三隻小貓畫三隻');
const four = D._analyze('貓狗兔子熊老虎獅子');
ok(four.comps.length <= 4, '最多 4 個部件', four.comps.length);
ok(D.find('海豚').join() === 'dolphin' && D.find('海豹').join() === 'seal', '長的詞先認：海豚、海豹不會變成海＋豬', [D.find('海豚'), D.find('海豹')]);
ok(D.find('上海').length === 0 && D.find('熱狗').join() === 'hotdog', '不會誤認：上海不是海、熱狗不是狗', [D.find('上海'), D.find('熱狗')]);
ok(D.find('ＮＢＡ球員').join() === 'basketball', '全形、大小寫統一（ＮＢＡ → nba）', D.find('ＮＢＡ球員'));
const love = L('擁抱');
ok(love.used.join() === 'person' && love.shapes.length > L('人').shapes.length, '只有關係詞（擁抱）：畫兩個人');

console.log('\n認不出來的題目');
const cr = D.compose('qqq', { seed: 1, cat: 'animal' });
ok(cr.match === 'cat' && cr.shapes.length >= 3, '分類代表：認不出來就畫這一類的代表', cr);
const cats = W ? [...new Set(W.all().map((e) => e.cat))] : ['daily', 'animal', 'food', 'school', 'job', 'place', 'nature', 'sport', 'transport', 'thing', 'action', 'fantasy', 'scifi', 'anime', 'festival', 'abstract', 'spooky', 'dark'];
const spec = ['animal', 'food', 'object', 'nature', 'place', 'transport', 'player', 'school', 'fantasy', 'scifi', 'spooky', 'festival', 'sport', 'music', 'job', 'anime', 'abstract', 'darktale', 'daily', 'action', 'thing', 'dark'];
const noRep = [...new Set(cats.concat(spec))].filter((c) => D.compose('qqq', { seed: 2, cat: c }).match !== 'cat');
ok(!noRep.length, '每個分類都有代表（題庫 ' + cats.length + ' 類＋別名 dark→darktale、thing→object）', noRep);
const none = D.compose('qqq', { seed: 1 });
ok(none.match === 'none' && none.used.join() === 'mystery' && none.shapes.length >= 5 && !noText(none.shapes), '什麼都沒認出：畫發光的神祕箱', none.used);
ok(D.compose('', {}).match === 'none' && D.compose(null).match === 'none' && D.compose(123).match === 'none', '空題目、null、數字都不會出錯');

console.log('\n簡體題目');
let Y = null;
try {
  const ctx = { console, localStorage: { getItem: () => '', setItem() {} }, document: { addEventListener() {}, title: '' }, navigator: { languages: ['zh-TW'], language: 'zh-TW' } };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(readFileSync(new URL('../../yw-hans.js', import.meta.url), 'utf8'), ctx);
  Y = ctx.YWHans && typeof ctx.YWHans.conv === 'function' ? ctx.YWHans : null;
} catch (e) { console.log('    （yw-hans.js 載入失敗：' + e.message + '）'); }
if (Y) {
  const before = D.find('猫骑自行车');
  globalThis.YWHans = Y;
  const simp = D.find('猫骑自行车'), trad = D.find('貓騎腳踏車'), simp2 = D.find('一只小狗在吃面条');
  delete globalThis.YWHans;
  ok(simp.includes('cat') && simp.includes('bicycle'), '有 YWHans 時認得簡體：猫骑自行车', simp);
  ok(trad.includes('cat') && trad.includes('bicycle'), '繁體照樣認得', trad);
  ok(simp2.includes('dog') && simp2.includes('ramen'), '一只小狗在吃面条', simp2);
  ok(before.length <= simp.length && D.find('貓').join() === 'cat', '拿掉 YWHans 後回到繁體索引', before);
} else ok(false, '載入 yw-hans.js');

if (W) {
  console.log('\n覆蓋率（DPWords.all() 全部題目，種子 7）');
  const all = W.all(), tot = { full: 0, part: 0, cat: 0, none: 0 }, per = {};
  let errs = 0;
  for (const e of all) {
    let r;
    try { r = D.compose(e.w, { seed: 7, cat: e.cat }); } catch { errs++; continue; }
    tot[r.match]++;
    const p = per[e.cat] = per[e.cat] || { n: 0, hit: 0 };
    p.n++; if (r.match === 'full' || r.match === 'part') p.hit++;
  }
  const n = all.length, pc = (a) => (100 * a / n).toFixed(1) + '%';
  console.log('    ' + n + ' 個題目：全畫到 ' + tot.full + '（' + pc(tot.full) + '）、畫到一部分 ' + tot.part + '（' + pc(tot.part) + '）、只畫分類代表 ' + tot.cat + '（' + pc(tot.cat) + '）、沒認出 ' + tot.none + '（' + pc(tot.none) + '）');
  console.log('    各類（至少畫到一部分）：' + Object.keys(per).map((k) => k + ' ' + (100 * per[k].hit / per[k].n).toFixed(0) + '%').join('、'));
  ok(!errs, '全部題目都畫得出來', errs);
  ok((tot.full + tot.part) / n >= 0.55, '至少畫到一部分的題目 ≥ 55%（' + pc(tot.full + tot.part) + '）');
  ok(tot.none === 0, '有分類的題目不會變成神祕箱');
} else console.log('\n（沒有 os/dp-words.js，跳過覆蓋率）');

console.log('\n' + (fail ? '✗ ' + fail + ' 項沒過，' : '✓ 全部通過，') + pass + ' 項通過');
process.exit(fail ? 1 : 0);

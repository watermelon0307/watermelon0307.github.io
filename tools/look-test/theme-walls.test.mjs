#!/usr/bin/env node
/* 整套主題的靜態檢查（不開瀏覽器）：十六套的桌布檔案都在、大小在限制內、主畫面桌布庫與介面工作室是同一份名單；
   每套搭配（聊天排版、氣泡、元件、圖示、時鐘字、頭像框、系統配色）指到的東西真的存在、氣泡字看得清楚；
   舊的方案沒有新欄位也照舊讀得到、樣子不變；開場主題的手機材質是產生器最新的一份。
   node tools/look-test/theme-walls.test.mjs */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), read = (p) => readFileSync(ROOT + p, 'utf8'), ok = (t) => console.log('✓ ' + t);
const J = (x) => JSON.parse(JSON.stringify(x));
function env(files) {
  const noop = () => {}, m = new Map(), el = () => ({ style: {}, classList: { add: noop, remove: noop, toggle: noop, contains: () => false }, getAttribute: () => null, hasAttribute: () => false, setAttribute: noop, removeAttribute: noop, appendChild: noop, addEventListener: noop, querySelectorAll: () => [], dataset: {} });
  const w = { localStorage: { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: (k) => { m.delete(k); }, key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } },
    document: { documentElement: el(), addEventListener: noop, createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], head: el(), body: el() },
    navigator: { languages: ['zh-TW'] }, addEventListener: noop, dispatchEvent: noop, matchMedia: () => ({ matches: false, addEventListener: noop }), setTimeout, clearTimeout, console, URL, location: { href: 'http://x/os/Studio.dc.html' } };
  w.window = w; w.top = w; w.parent = w; w.self = w;
  const ctx = vm.createContext(w); for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return w;
}
const w = env(['os/preferences.js', 'os/bubble-shapes.js', 'os/ui-parts.js', 'os/icons.js', 'os/chat-styles.js', 'os/look-kit.js', 'os/theme-cards.js']);
const LK = w.YWLook, TPL = LK.TPL, WALLS = LK.WALLS, KITS = LK.KITS, sets = TPL.filter((t) => t.id !== 'warmth');
assert.equal(sets.length, 16);

/* ---- 桌布檔案 ---- */
const dir = ROOT + 'os/art/themes/', files = readdirSync(dir), used = new Set();
for (const t of sets) {
  const W = WALLS.find((x) => x.id === t.wp); assert.ok(W && W.art, t.id + ' 有自己的桌布');
  let sum = 0;
  for (const k of ['day', 'night']) for (const s of ['p', 'w', 'pv']) { const f = `${W.art}-${k}-${s}.webp`, n = statSync(dir + f).size; used.add(f); assert.ok(n <= (s === 'pv' ? 10 : 120) * 1024, f + ' 太大：' + n); if (s !== 'pv') sum += n; }
  assert.ok(sum <= 300 * 1024, `${t.id} 四張合計 ${(sum / 1024).toFixed(0)}KB，超過 300KB`);
}
assert.deepEqual(files.filter((f) => !used.has(f)), [], '沒有用不到的圖');
ok('十六套桌布日夜直橫都在，每張 120KB、每套 300KB 以內');

/* ---- 主畫面的桌布庫是同一份 ---- */
const home = read('os/Home.dc.html'), WPT = vm.runInNewContext(home.match(/WPT = (\[\[[\s\S]*?\]\]);/)[1]);
assert.deepEqual(J(WPT.map((x) => [x[0], x[1], x[3]]).sort()), J(sets.map((t) => { const W = WALLS.find((x) => x.id === t.wp); return [W.art, W.n, W.c]; }).sort()));
ok('主畫面「桌布」和介面工作室的十六張：代號、名字、底色一致');

/* ---- 搭配 ---- */
const csName = new Map(w.WCS.list.map((x) => [x.id, w.WCS.nameOf(x)]));
const card = w.YWThemeCards, CK = card.CLOCK, seen = { cs: new Set(), b: new Set() };
for (const t of sets) {
  const k = LK.kitOf(t.id); assert.ok(k, t.id + ' 有搭配');
  assert.ok(csName.has(k.cs), `${t.id} 的聊天排版 ${k.cs} 存在`); assert.equal(card.name('cs', k.cs), csName.get(k.cs), '排版名字跟聊天主題一樣');
  const B = LK.kitBub(t.id), S = w.YWBubbleShapes; assert.ok(!B.shape || S.has(B.shape), `${t.id} 的氣泡造型 ${B.shape} 存在`);
  const set = KITS[t.id].parts; assert.ok(w.YWParts.SETS.some((x) => x.id === set), `${t.id} 的元件 ${set} 存在`);
  assert.ok(w.WarmthIcons.STYLES.some((x) => x.id === k.icons.style), `${t.id} 的圖示 ${k.icons.style} 存在`);
  assert.ok(k.clock in CK, `${t.id} 的時鐘字存在`); assert.ok(card.name('deco', k.deco) !== '你選的', `${t.id} 的頭像框存在`);
  seen.cs.add(k.cs); seen.b.add(B.shape || 'plain');
}
assert.ok(seen.cs.size >= 14, '聊天排版不重複得太兇：' + seen.cs.size); assert.ok(seen.b.size >= 12, '氣泡造型也不一樣：' + seen.b.size);
const lum = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((x) => (x <= .04045 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
const cr = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
for (const t of sets) { const B = LK.kitBub(t.id); for (const [bg, ink] of [['th', 'thInk'], ['mi', 'miInk'], ['mi2', 'miInk']]) assert.ok(cr(B[bg], B[ink]) >= 4.5, `${t.id} ${bg} 對比 ${cr(B[bg], B[ink]).toFixed(2)}`); }
ok(`十六套搭配指到的東西都存在（${seen.cs.size} 款聊天排版、${seen.b.size} 種氣泡），氣泡字對比 4.5 以上`);

/* ---- 舊方案 ---- */
for (const t of sets) {
  assert.ok(WALLS.some((x) => x.id === t.wp0), t.id + ' 以前的桌布還在');
  const old = LK.sanitize({ v: 1, tpl: t.id, wp: t.wp0 }), o = J(old.tok || old);
  assert.equal(o.wp, t.wp0, t.id + ' 的舊存檔不會被換成新桌布'); assert.ok(!o.kit, '舊存檔不會自己多出搭配');
}
ok('以前存的方案：桌布照舊、不會自己多出搭配');

const p = spawnSync(process.execPath, [ROOT + 'tools/skin/dream-skin.mjs'], { encoding: 'utf8' }); assert.equal(p.status, 0, p.stderr); process.stdout.write(p.stdout);

/* ---- 主題搭的氣泡：日夜各一組，字都清楚；使用者動過就照他的 ---- */
for (const t of sets) {
  const B = LK.kitBub(t.id), c = J(LK.chatBub(B).s); assert.ok(c.l && c.d, t.id + ' 的氣泡有日夜兩組'); assert.notEqual(c.l.thBg, c.d.thBg, t.id);
  assert.ok(lum(c.l.thBg) > .7 && lum(c.d.thBg) < .12, `${t.id} 白天的底是亮的、夜裡是暗的 ${c.l.thBg} ${c.d.thBg}`); assert.equal(c.l.shape, c.d.shape);
  for (const g of ['l', 'd']) for (const [bg, ink] of [[c[g].thBg, c[g].thInk], ...(c[g].miBg.match(/#[0-9A-F]{6}/gi) || []).map((x) => [x, c[g].miInk])]) assert.ok(cr(bg, ink) >= 4.5, `${t.id} ${g} ${bg} ${ink} ${cr(bg, ink).toFixed(2)}`);
  const mine = LK.chatBub(Object.assign({}, B, { th: '#FFF0F0', thInk: '#402020' })).s; assert.ok(mine.l && !mine.d, t.id + ' 自己改過顏色就只有自己的那一組');
}
ok('主題搭的氣泡日夜各一組，字都清楚；自己改過顏色的照自己的');

/* ---- 主畫面的字、小工具、強調色跟著每一張桌布 ---- */
{
  const css = read('os/skin/Home.css'), pal = [...css.matchAll(/\.wth\.t-([a-z]+)(\.lt|:not\(\.lt\)|) \{ --hw-rgb:([\d,]+);--hw-ink:(#\w{6});--hw-sub:(#\w{6});--tc:(#\w{6}) \}/g)];
  for (const t of sets) assert.ok(pal.some((m) => m[1] === String(t.wp).replace(/^art-/, '')), t.id + ' 的主畫面有自己的配色 ' + t.wp);
  for (const m of pal) { const bg = '#' + m[3].split(',').map((n) => (+n).toString(16).padStart(2, '0')).join(''); for (const c of m.slice(4, 7)) assert.ok(cr(bg, c) >= 4.5, `主畫面 ${m[1]}${m[2]} ${bg} ${c} ${cr(bg, c).toFixed(2)}`); }
  assert.match(read('os/Home.dc.html'), /' wth t-' \+ String\(w\.id\)\.slice\(3\)/);
}
ok('主畫面的小工具與強調色跟著十六張桌布，字和底 4.5 以上');

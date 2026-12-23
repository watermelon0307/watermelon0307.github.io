#!/usr/bin/env node
/* 氣泡造型庫的單元測試（不開瀏覽器）：三處代號對得起來、舊資料一字不差、壞資料清掉、新預設看得清、
   說「像郵票」對得到、樣式只用自己的圖。 node tools/look-test/bubble-shapes.test.mjs */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), read = (p) => readFileSync(ROOT + p, 'utf8'), J = (x) => JSON.parse(JSON.stringify(x)), ok = (t) => console.log('✓ ' + t);
const noop = () => {}, node = () => ({ style: {}, dataset: {}, addEventListener: noop, appendChild: noop, remove: noop });
const w = { document: { documentElement: { classList: { contains: () => false } }, createElement: node, head: node(), querySelector: () => null, getElementById: () => null, addEventListener: noop }, localStorage: { getItem: () => null, setItem: noop }, WOS: { adapt: noop }, console, setTimeout };
w.window = w; w.top = w; const ctx = vm.createContext(w);
for (const f of ['os/look-kit.js', 'os/chat-look.js', 'os/bubble-shapes.js', 'os/bubble-lab.js']) vm.runInContext(read(f), ctx, { filename: f });
const K = w.YWLook, X = w.YWBubbleShapes, C = w.YWChatLook, css = read('os/bubble-shapes.css'), items = X.list.flatMap((g) => g.items), ids = items.map((x) => x.id);

assert.equal(X.list.length, 4); assert.ok(ids.length >= 18); assert.equal(new Set(ids).size, ids.length); assert.equal(new Set(items.map((x) => x.n)).size, ids.length, '名字不重複');
assert.deepEqual([...J(K.SHAPES)].sort(), [...ids].sort(), 'look-kit 的代號');
assert.deepEqual([...Object.keys(C.shapes), 'round'].sort(), [...ids].sort(), 'chat-look 的代號');
for (const x of items) {
  if (x.id === 'round') { assert.equal(X.cls('round', 'none'), ''); continue; }
  assert.ok(css.includes('.ob-s-' + x.id + ' {'), x.id + ' 有樣式');
  const d = C.shapes[x.id].split(' '); assert.deepEqual(d.slice(1), J(x.tails).filter((t) => t !== 'none'), x.id + ' 可以配的尾巴'); assert.equal(/ob-sk/.test(X.cls(x.id)), d[0] === '1', x.id);
}
assert.ok(!/backdrop-filter\s*:|[^-]filter\s*:|@keyframes|url\((?!"data:image\/svg)/.test(css.replace(/\/\*[\s\S]*?\*\//g, '')), '不用濾鏡、動畫與外部圖');
// --s-c／--s-tc／--s-dc／--s-rc／--s-kc 是每一則訊息才算得出來的顏色，寫在最外層那條規則裡會整個失效（畫不出來也不報錯）
for (const m of css.matchAll(/^\.ob-s-[a-z]+ \{.*$/gm)) assert.ok(!/var\(--s-(?:c|tc|dc|rc|kc)\)/.test(m[0]), '顏色要放在訊息那一層：' + m[0].slice(0, 30));
ok(ids.length + ' 種造型：清單、資料、聊天室、樣式四處一致');

const olds = ['follow', 'cream', 'lime', 'navy', 'clear', 'sticky', 'outline', 'peach', 'inkb', 'cotton', 'knit', 'dawn'], P = (id) => K.BUBBLES.find((p) => p.id === id);
for (const id of olds) { const p = P(id); assert.ok(p, '舊預設 ' + id + ' 還在'); assert.ok(!('shape' in p)); const b = K.presetToB(p), c = K.chatBub(b); assert.ok(!/"shape"/.test(JSON.stringify([c.b, c.s])), id + ' 沒有多出欄位'); }
for (const src of [{}, { bubble: { r: 9, mi: '#FF8800' } }, { binds: { c1: { bubble: { r: 4 } } } }]) { const o = K.sanitize(src).tok; assert.ok(!/"shape"/.test(JSON.stringify([o.bubble, o.binds, o.saved]))); }
ok('舊資料：沒有造型欄位就不會多出來');

const base = { th: '#FFFFFF', thInk: '#223344', mi: '#88AACC', mi2: '#88AACC', miInk: '#112233', fill: 'solid', r: 18 };
for (const bad of ['no', 'constructor', '__proto__', 'stamp;x', 7, null, {}, ['stamp'], 'url(x)']) assert.equal(K.cleanBubble({ ...base, shape: bad }).b.shape, undefined, String(bad));
for (const id of ids) { const c = K.chatBub({ ...base, shape: id }); assert.equal(c.b.shape, id); for (const g of Object.keys(c.s)) assert.equal(c.s[g].shape, id, id + ' ' + g); assert.equal(K.sanitize(J({ bubble: { ...base, shape: id } })).tok.bubble.shape, id); }
assert.equal(K.cleanBubble({ shape: '' }, K.cleanBubble({ ...base, shape: 'stamp' }).b).b.shape, undefined, '可以改回一般圓角');
const t = K.sanitize({ bubble: { ...base, shape: 'stamp' }, binds: { c1: { bubble: { r: 4 } }, c2: { bubble: { shape: 'torn' } } } }).tok;
assert.ok(!t.binds.c1.bubble.shape, '沒選造型的那位不會跟著大家變成郵票'); assert.equal(t.binds.c2.bubble.shape, 'torn');
ok('造型往返、壞資料清掉、專屬設定各是各的');

const cr = (a, b) => { const l = [a, b].map((h) => K.lum(h)); return (Math.max(...l) + .05) / (Math.min(...l) + .05); }, fresh = K.BUBBLES.filter((p) => p.shape);
assert.ok(fresh.length >= 12); assert.ok(new Set(fresh.map((p) => p.shape)).size >= 12); assert.equal(new Set(K.BUBBLES.map((p) => p.id)).size, K.BUBBLES.length);
for (const p of fresh) { assert.ok(ids.includes(p.shape), p.id); assert.ok(p.n.length <= 5, p.n); assert.ok(cr(p.th, p.thInk) >= 4.5, p.n + ' 對方'); assert.ok(cr(p.mi, p.miInk) >= 4.5 && cr(p.mi2, p.miInk) >= 4.5, p.n + ' 我'); if (p.tail) assert.ok(items.find((x) => x.id === p.shape).tails.includes(p.tail), p.n + ' 的尾巴'); }
ok(fresh.length + ' 套新預設：名字短、字看得清');

const L = w.YWBubbleLab, say = (q, b = base) => (L.local(q, b) || { b: {} }).b.shape;
for (const [q, id] of [['像郵票', 'stamp'], ['邮票', 'stamp'], ['撕紙', 'torn'], ['黃色便利貼', 'sticky'], ['电影票', 'ticket'], ['粉色的雲', 'cloud'], ['蝴蝶结', 'ribbon'], ['像素', 'pixel'], ['手繪', 'sketch'], ['小貓耳朵', 'ears'], ['藍紫漸變', undefined], ['圓角', undefined]]) assert.equal(say(q), id, q);
assert.equal(say('不要雲朵', { ...base, shape: 'cloud' }), undefined); assert.equal(say('粉色一點', { ...base, shape: 'cloud' }), 'cloud', '只改顏色，造型留著');
for (const id of ids) if (id !== 'round') assert.ok(L.SYS.includes(id + ' '), 'AI 說明有 ' + id);
assert.equal(L.readAi({ name: 'x', bubble: { shape: 'stamp' } }, K.cleanBubble(base).b, 'q').b.shape, 'stamp'); assert.equal(L.readAi({ bubble: { shape: 'evil', r: 9 } }, K.cleanBubble(base).b, 'q').b.shape, undefined);
ok('氣泡實驗室：關鍵字和 AI 都說得出造型');

const html = X.sample('stamp', { th: '"><script>', mi: 'url(http://x)', thInk: '#111111' }, { text: ['<b>', '&'] });
assert.ok(!/<script|url\(|<b>/.test(html)); assert.match(X.sample('torn', K.chatBub(base).s.l), /ob-s-torn/); assert.ok(!/ob-s-/.test(X.sample('沒有這個', {})));
ok('預覽：壞顏色與標籤進不去');

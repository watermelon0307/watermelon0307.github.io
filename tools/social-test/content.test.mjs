// 別人存的內容只能是內容。該寫字的地方塞一個物件（{ onclick:…, style:{…} }），不會變成網頁元素的屬性：不執行、不蓋住整頁、不去連站外的圖、也不讓整頁畫不出來。
//   node --test tools/social-test/content.test.mjs
// 曾經真的做得到：公開名片的「作品名稱」存成物件，任何人打開那張名片就執行裡面的程式。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { sandbox, response } from '../link-test/guest-fixture.mjs';

// ---------- 夠用的假 DOM：記得每個節點有什麼屬性、樣式、事件 ----------
class El {
  constructor(tag) { this.nodeType = 1; this.nodeName = tag.toUpperCase(); this.attrs = {}; this.css = {}; this.on = {}; this.childNodes = []; this.parentNode = null; const set = new Set(); this.classList = { add: (c) => set.add(c), remove: (c) => set.delete(c) }; this.set = set; this.style = { setProperty: (k, v) => { this.css[k] = v; }, removeProperty: (k) => { delete this.css[k]; } }; }
  setAttribute(k, v) { this.attrs[k] = v; } removeAttribute(k) { delete this.attrs[k]; } addEventListener(k, f) { this.on[k] = f; }
  append(...l) { for (const n of l) { assert.ok(n && typeof n.nodeType === 'number' && (n instanceof El || n instanceof Text), '只能放節點'); n.parentNode = this; this.childNodes.push(n); } }
  insertBefore(n) { this.append(n); } get firstChild() { return null; } contains() { return false; }
  get textContent() { return this.childNodes.map((x) => (x.nodeType === 3 ? x.nodeValue : x.textContent)).join(''); }
}
class Text { constructor(v) { this.nodeType = 3; this.nodeValue = v; } }
globalThis.document = { createElement: (t) => new El(t), createElementNS: (_, t) => new El(t), createTextNode: (v) => new Text(String(v)), styleSheets: [], head: { append() {} }, documentElement: new El('html'), addEventListener() {}, hidden: false };
const kept = new Map(), rows = new Map(); globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)), removeItem: (k) => kept.delete(k) };
globalThis.indexedDB = { open() { const r = {}, q = (fn) => { const t = {}, o = Object.fromEntries(['get', 'put', 'delete'].map((k) => [k, (...a) => { const x = {}; queueMicrotask(() => { x.result = fn[k]?.(...a); t.oncomplete?.(); }); return x; }])); t.objectStore = () => o; return t; };
  r.result = { objectStoreNames: { contains: () => true }, transaction: () => q({ get: (k) => (rows.has(k) ? structuredClone(rows.get(k)) : undefined), put: (v, k) => { rows.set(k, structuredClone(v)); } }) }; queueMicrotask(() => r.onsuccess()); return r; } };
globalThis.window = globalThis; globalThis.WarmthLink = { session: () => ({ id: 'u1' }) };
const { h, svg, paint, asContent, clone } = await import('../../os/social/dom.mjs'), { cache } = await import('../../os/social/net.mjs'), { vault } = await import('../../os/social/media.mjs'), { name } = await import('../../os/social/kit.mjs');

const evil = () => ({ onclick: 'top.__hit=1', style: { position: 'fixed', inset: '0', background: 'url(https://a.invalid/x.png)' }, class: 'so-sheet', ref: 1, gone: 1, text: '點我' });
const quiet = (el, why) => { assert.deepEqual([el.attrs, el.css, el.on, [...el.set], el.textContent], [{}, {}, {}, [], ''], why); };
/** 經過真的 os/link-api.js 拿回來 */
const fetched = async (body) => { const x = sandbox(); x.win.YowenID = { mode: 'supabase', session: () => ({ id: 'A' }), accessToken: async () => 't' }; x.win.WOS = { live: true }; x.win.fetch = async () => response(body); x.load('link-api'); return x.win.WarmthLink.rpc('card', {}); };

test('伺服器回來的物件，放在哪個位置都不會變成屬性', async () => {
  const r = await fetched({ data: [{ k: 'works', v: [{ t: evil(), s: '說明' }] }] }), t = r.data[0].v[0].t; assert.equal(t.text, '點我');
  quiet(h('b', t), '第二個位置'); quiet(h('b', null, t), '孩子'); quiet(h('b', [t]), '清單裡'); quiet(svg('text', t), 'svg');
  assert.equal(h('b', r.data[0].v[0].s).textContent, '說明', '字照樣看得到');
});
test('存在這台裝置再拿出來的也一樣', async () => {
  const r = await fetched({ t: evil() }); cache('x').set(r); quiet(h('b', cache('x').get().t), '小快取');
  await vault.set('kv', 'x', { list: [r] }); quiet(h('b', (await vault.get('kv', 'x')).list[0].t), '小資料庫');
  const blob = new Blob(['x']); await vault.set('kv', 'y', { b: blob, at: 1 }); assert.ok((await vault.get('kv', 'y')).b instanceof Blob);
});
test('複製一份來改、拿去玩的也一樣', async () => {   // 記號不會跟著 structuredClone 過去：好友出的一局猜番，線索存成物件，按開始就蓋住返回鍵
  const r = await fetched({ qs: [{ clues: [evil(), '第二條'], answer: evil() }] }), q = clone(r.qs)[0]; quiet(h('span', q.clues[0])); quiet(h('h2', { key: 1 }, q.answer)); assert.equal(h('span', q.clues[1]).textContent, '第二條');
  q.clues.push('新的'); assert.equal(r.qs[0].clues.length, 2, '是另外一份'); assert.equal(clone(undefined), undefined);
  const dir = new URL('../../os/mini/', import.meta.url), raw = readdirSync(dir).filter((f) => f.endsWith('.mjs') && /structuredClone\(|JSON\.parse\(JSON\.stringify\(/.test(readFileSync(new URL(f, dir), 'utf8')));
  assert.deepEqual(raw, [], '小程式裡都是大家一起寫的內容：複製要用 kit.mjs 的 clone');
});
test('長得像節點、不能變成字的物件，不會讓整頁畫不出來', async () => {
  for (const x of [{ nodeType: 1 }, { nodeType: 3 }, { nodeType: 11 }, { toString: 1, valueOf: 1 }, { style: '蓋住' }, { childNodes: 1, nodeType: 11 }]) { const t = (await fetched({ t: x })).t; quiet(h('b', t)); quiet(h('b', null, t, [t])); paint(new El('div'), t); assert.equal(name(t).textContent, ''); assert.equal(name([t]).textContent.includes('undefined'), false); }
});
test('沒做記號的也執行不了：事件只收函式，連結不能是程式', () => {
  const el = h('b', evil()); assert.deepEqual([el.attrs, el.on], [{}, {}]);
  for (const v of ['javascript:x()', 'java\nscript:x()', ' JAVASCRIPT:x()', '\u0001javascript:x()', 'vbscript:x', 'data:text/html,<script>x()</script>', 'DATA:application/xhtml+xml,x', 'data:,x']) { assert.equal(h('a', { href: v }).attrs.href, undefined, v); assert.equal(h('form', { action: v }).attrs.action, undefined, v); }
  for (const v of ['https://a.invalid/x?y=javascript:1', '#x', 'mailto:a@a.invalid', 'blob:x', '../a/b.html', 'data:image/png;base64,AA', 'data:audio/wav;base64,AA']) assert.equal(h('a', { href: v }).attrs.href, v);
});
test('樣式不會去連站外：顏色填成網址，看的人不會被記下位址', () => {
  for (const v of ['url(https://a.invalid/x.gif)', 'url( "https://a.invalid" )', "URL('//a.invalid/x')", 'url("/\t/a.invalid/x")', 'u\\72l(https://a.invalid)', 'image-set("https://a.invalid" 1x)', '-webkit-image-set(url(x) 1x)', 'cross-fade(url(a), url(b))', 'linear-gradient(red, blue), url(http://a.invalid)', 'url(data:text/html,x)']) {
    assert.deepEqual(h('i', { style: { '--c': v, background: v } }).css, {}, v); assert.equal(svg('rect', { fill: v }).attrs.fill, undefined, v);
  }
  for (const v of ['#8e2f3c', '12px', 'var(--c)', 'rgb(1, 2, 3)', 'linear-gradient(90deg, #fff, #000)', 'color-mix(in srgb, red 20%, blue)', 'translate(3px, 4px) scale(1.2)', '3 / 4', 'url("data:image/svg+xml,%3Csvg%20fill%3D\'url(%23a)\'%2F%3E") center / cover', 'url("blob:https://b.invalid/1")', 'url("../avatars/a.webp")', 'url(#g)']) {
    assert.equal(h('i', { style: { background: v } }).css.background, v); assert.equal(svg('rect', { fill: v }).attrs.fill, v);
  }
});
test('正常的寫法照舊', () => {
  let n = 0; const el = h('button.a#b', { class: ['c', false], style: { fontSize: '12px', '--d': 3 }, onclick: () => { n++; }, 'aria-label': '看', data: { k: 'x' }, title: '說明 (url(https://a.invalid)) \\o/', ref: (e) => { n += e ? 10 : 0; }, disabled: false }, '字', null, false, [h('i'), 5]);
  assert.deepEqual(el.css, { 'font-size': '12px', '--d': '3' }); assert.deepEqual([...el.set].sort(), ['a', 'c']); assert.equal(el.id, 'b'); assert.equal(el.attrs['data-k'], 'x'); assert.equal(el.attrs.title, '說明 (url(https://a.invalid)) \\o/', '一般的字不受影響'); assert.equal(el.textContent, '字5'); el.on.click.call(el, { type: 'click' }); assert.equal(n, 11);
  const mine = asContent({ a: { b: [{ c: 1 }] } }); assert.deepEqual(mine, { a: { b: [{ c: 1 }] } }); assert.equal(JSON.stringify(mine), '{"a":{"b":[{"c":1}]}}'); assert.deepEqual(Object.keys({ ...mine.a }), ['b']); assert.deepEqual(asContent(asContent(mine)), mine); assert.equal(asContent(null), null); assert.equal(asContent('x'), 'x');
  assert.equal(name('阿落').textContent, '阿落');
});

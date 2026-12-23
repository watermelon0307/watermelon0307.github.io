#!/usr/bin/env node
/* 靈動島造型的靜態檢查（不開瀏覽器）：node tools/check/island-skins.test.mjs
   登記表＝os/island-skins/ 的檔案＝聊天排版清單＋六個開場主題、五語名稱、壞值當預設、挑哪一款的規則、每一檔的大小與寫法、離線清單。 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => readFileSync(ROOT + p, 'utf8');
const el = () => ({ setAttribute() {}, getAttribute: () => null, classList: { contains: () => false } });
class Noop { observe() {} disconnect() {} }

/* 兩張登記表都用真的那一份 */
const c = { YWPreferences: { chat: { keys: { layout: 'k' }, layout: () => 'warmth', setLayout: () => true } }, addEventListener() {}, dispatchEvent() {} };
vm.runInNewContext(read('os/chat-styles.js'), { window: c, localStorage: { getItem: () => null }, document: { documentElement: el(), currentScript: { src: 'http://x/os/chat-styles.js' }, readyState: 'loading', addEventListener() {}, querySelectorAll: () => [], write() {} }, CustomEvent: class {}, console });
let saved = null, layout = 'warmth', lang = 'zh-Hant';
const w = { YWPreferences: { chat: { layout: () => layout }, island: { skin: () => saved, setSkin: (v) => { saved = v; return true; } } }, addEventListener() {} };
const html = el();
vm.runInNewContext(read('os/island-skins.js'), { window: w, URL, MutationObserver: Noop, setTimeout, localStorage: { getItem: (k) => (k === 'warmth.lang' ? lang : null) }, document: { documentElement: html, currentScript: { src: 'http://x/os/island-skins.js' }, addEventListener() {}, getElementById: () => null, querySelector: () => null } });
const S = w.WarmthIslandSkins, list = S.list(), ids = Array.from(list, (s) => s.id);
const DREAMS = ['abyss', 'vapor', 'christmas', 'valentine', 'gothic', 'amethyst'];

assert.deepEqual(ids, [...Array.from(c.WCS.list, (s) => s.id), ...DREAMS], '造型清單＝聊天排版清單（同順序）＋六個開場主題');
for (const s of c.WCS.list) assert.deepEqual(Array.from(list.find((x) => x.id === s.id).n), Array.from(s.n), s.id + ' 的名字要跟聊天排版一樣');
for (const s of list) { assert.equal(s.n.length, 5, s.id); assert.ok(Array.from(s.n).every((n) => n && n.trim()), s.id + ' 的名字不能空白'); }
assert.deepEqual(readdirSync(ROOT + 'os/island-skins').sort(), ids.map((id) => id + '.css').sort(), 'os/island-skins/ 的檔案要跟登記表一致');
lang = 'en'; assert.equal(S.name('soda'), 'Soda Pop'); lang = 'xx'; assert.equal(S.name('soda'), '汽水');
console.log('✓ 登記表、檔案、聊天排版清單與名稱一致：' + ids.length + ' 款');

/* 壞值當預設、存不進不存在的款 */
for (const bad of [null, '', 'nope', 'constructor', '__proto__', '../x', 7, {}]) { saved = bad; assert.equal(S.get(), 'auto', String(bad)); }
for (const bad of ['nope', 'toString', '', null, undefined]) { saved = 'riso'; assert.equal(S.set(bad), false); assert.equal(saved, 'riso'); }
assert.equal(S.set('soda'), true); assert.equal(S.get(), 'soda');
assert.equal(S.set('classic'), true); assert.equal(S.get(), 'classic');
assert.equal(S.set('auto'), true); assert.equal(saved, null, '跟著主題＝不留紀錄');
const R = (pref, page, chat, dream) => { const r = S.resolve({ pref, page, chat, dream }); return r.id + (r.acc ? '+acc' : '') + ':' + r.from; };
for (const page of ['Main', 'GroupCall', 'Group', 'Messages']) assert.equal(R('auto', page, 'riso', 'gothic'), 'riso:chat', page);
assert.equal(R('auto', 'Home', 'riso', 'gothic'), 'gothic:dream');
assert.equal(R('auto', 'Notes', 'riso', ''), '+acc:tone');
assert.equal(R('auto', 'Main', 'nope', ''), 'warmth:chat');
assert.equal(R('auto', 'Main', 'gothic', ''), 'warmth:chat', '開場主題不會被當成聊天排版');
assert.equal(R('auto', 'Home', 'riso', 'soda'), 'abyss:dream');
assert.equal(R('classic', 'Main', 'riso', 'gothic'), ':classic');
assert.equal(R('mint', 'Home', 'riso', 'gothic'), 'mint:fixed');
assert.equal(R('壞', 'Home', 'riso', 'gothic'), 'gothic:dream');
console.log('✓ 壞值當預設；聊天頁跟聊天排版、其他頁跟開場主題、關掉就是經典黑、固定一款到哪都一樣');

/* 每一款的檔：小、只管自己、不改安全提示色、不連外、不一直動 */
let total = 0, wip = 0;
for (const { id, tone } of list) {
  const raw = read('os/island-skins/' + id + '.css'), css = raw.replace(/\/\*[\s\S]*?\*\//g, ''), size = Buffer.byteLength(raw), draft = raw.includes('製作中');
  total += size; wip += draft;
  assert.ok(size <= 4096, `${id}.css ${size} bytes，一款最多 4 KB（盡量 3 KB 以內）`);
  if (size > 3072) console.log(`  注意 ${id}.css ${size} bytes，超過 3 KB`);
  assert.ok(raw.startsWith('/*'), id + ' 開頭要有一段說明');
  const flat = css.replace(/url\("[^"]*"\)/g, 'url()');
  assert.equal(flat.split('{').length, flat.split('}').length, id + ' 的大括號要成對');
  for (const m of flat.matchAll(/([^{}]+)\{([^{}]*)/g)) {
    const sel = m[1].trim();
    // 按鈕的 ::after 是加大的點擊範圍：在按鈕本體上剪形狀會把它一起剪小（要異形請畫在 ::before 或背景）
    if (/\.isl-(pill|btn)/.test(sel) && !/::before\s*$/.test(sel)) assert.ok(!/clip-path|overflow|contain\s*:|(^|[;\s])(width|height|min-height|padding|margin|position|top|left)\s*:/.test(m[2]), `${id}：按鈕不能剪形狀或改大小、位置 → ${sel}`);
    if (sel.startsWith('@')) { assert.match(sel, /^@(supports|media)\b/, id + '：' + sel); continue; }
    for (const one of sel.split(/,(?![^()]*\))/)) assert.match(one.trim(), new RegExp(`^\\.isk\\[data-skin="${id}"\\]`), `${id}：選擇器只能管自己這一款 → ${one.trim()}`);
  }
  assert.ok(!/--isk-(mic|cam)\s*:/.test(css), id + ' 不能改麥克風橘燈、相機綠燈的顏色');
  assert.ok(!/\.isl-pdot|\.isl-use\b|\.isl-dotc/.test(css), id + ' 不能動麥克風與相機的提示燈');
  assert.ok(!/@import|@keyframes|animation|backdrop-filter/.test(css), id + ' 不加一直跑的動畫與毛玻璃');
  for (const m of css.matchAll(/url\(\s*["']?([^"')]{0,30})/g)) assert.ok(/^(data:image\/svg|#)/.test(m[1]), id + ' 只能用內嵌的小 SVG');
  if (!draft && tone === 'duo') {
    assert.ok(css.includes(`.isk[data-skin="${id}"][data-night]`), id + ' 要有夜裡的樣子');
    assert.ok(css.includes(`.isk[data-skin="${id}"][data-hw][data-state="compact"]`), id + ' 要有真動態島用的深色精簡版');
  }
}
console.log(`✓ ${ids.length} 個樣式檔共 ${(total / 1024).toFixed(1)} KB，只管自己、不連外、不動提示燈` + (wip ? `（其中 ${wip} 款還在製作）` : ''));

/* 離線清單與載入方式 */
const sw = read('sw.js'), decl = sw.match(/const ISLAND_SKINS = (\[[^\]]+\])\.map\(id => "os\/island-skins\/" \+ id \+ "\.css"\);/);
assert.ok(decl, 'sw.js 要列出造型檔'); assert.deepEqual(JSON.parse(decl[1]).sort(), ids.slice().sort());
assert.match(read('index.html'), /<script src="\.\/os\/island-skins\.js" defer>/);
assert.doesNotMatch(read('index.html'), /os\/island-skins\/|chat-styles\.js/, '外殼不先載任何一款，也不載聊天排版那支大檔');
assert.match(read('yw-idn.js'), /island\\\.skin/, '選擇要跟著身分走');
console.log('✓ 離線清單與開機載入');

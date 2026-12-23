#!/usr/bin/env node
/* 介面工作室的門牌（不開瀏覽器）：舊的 #連結、warmth.studio.open 的寫法、全站的入口都要走得到對的那一頁；
   頭像框和聊天室是同一份、元件的挑選畫面和 ui-parts 的清單對得上。 node tools/look-test/studio-links.test.mjs */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), read = (p) => readFileSync(ROOT + p, 'utf8'), ok = (t) => console.log('✓ ' + t);
const src = read('os/Studio.dc.html'), body = src.slice(src.indexOf('class Component'), src.indexOf('</script>', src.indexOf('class Component')));
const w = { window: {}, console }; w.window.YWLook = { into: () => ({}) };
const C = vm.runInNewContext('class DCLogic { constructor() { this.props = {}; } }\n' + body + '\nComponent', w);
C.prototype.fromTpl = () => ({});
const at = (raw, pane) => { const c = new C(); c.state = { ...c.state, pane: pane || 'theme' }; const r = c.linkOf(raw); return r && r.pane; };

const MAP = {
  theme: ['#theme', 'quick:theme'], color: ['#color', '#colors', '#tone', '#tones', '#material', 'quick:tone', 'quick:color', 'creator:material'], wall: ['#wall', '#wallpaper', '#home', 'quick:wall'],
  icon: ['#icon', '#icons', 'quick:icon'], desk: ['#desk', 'creator:desk'], cstyle: ['#chat', 'quick:chat', '#cstyle'], bubble: ['#bubble', 'creator:bubble', 'creator'], frame: ['#frame', '#frames'], cbg: ['#bg', '#cbg'],
  parts: ['#comp', '#parts', '#components', 'creator:comp'], font: ['#font', '#fonts', 'quick:font'], kbd: ['#kbd', '#kb', '#keyboard', 'quick:kbd', 'QUICK:KBD'], player: ['#player', 'creator:player'],
  asset: ['#asset', 'creator:asset'], scheme: ['#scheme', '#schemes', 'creator:scheme'], more: ['#more']
};
for (const pane in MAP) for (const l of MAP[pane]) assert.equal(at(l.replace(/^#/, '')), pane, l + ' 要到「' + pane + '」');
assert.equal(at('quick', 'font'), 'font', '只寫 quick：停在現在這一頁'); assert.equal(at('creator', 'font'), 'font');
for (const l of ['', 'nope', 'constructor', 'island']) assert.equal(at(l), null, '認不得的不動：' + l);
ok('舊連結：' + Object.values(MAP).flat().length + ' 種寫法都到對的那一頁');

const c = new C(), panes = ['theme', 'parts', 'more', ...Object.values(c.SUBS).flat().map((x) => x[0]), ...c.MORE.map((x) => x.k).filter((k) => k !== 'pro' && k !== 'widgets')];
for (const p of panes) assert(p === 'icon' || p === 'kbd' ? src.includes("pane === '" + p + "'") : src.includes('{{pn.' + p + '}}'), '「' + p + '」有自己的畫面');
assert.equal(c.MAIN.length, 5, '五格'); assert(c.MORE.every((x) => x.d && x.n));
ok('五格與每個分頁都有畫面，「更多」每列都有一句說明');

const found = new Set(), files = readdirSync(ROOT + 'os').filter((f) => /\.(js|html)$/.test(f) && f !== 'Studio.dc.html').map((f) => 'os/' + f).concat('warmth-os.js', 'index.html');
for (const f of files) { const t = read(f); for (const m of t.matchAll(/(?<!Icon)Studio\.dc\.html#([\w-]+)/g)) found.add(m[1]); for (const m of t.matchAll(/['"]((?:quick|creator):[a-z]+)['"]/g)) found.add(m[1]); }
assert(found.size >= 4); for (const l of found) assert(at(l), '全站有入口連到 ' + l + '，工作室要認得');
ok('全站的入口（' + [...found].join('、') + '）都走得到');

const view = read('os/studio-view.js'), arr = (t, re) => JSON.stringify(vm.runInNewContext('(' + t.match(re)[1] + ')'));
assert.equal(arr(view, /var FRAMES = (\[.*\]);/), arr(read('os/Main.dc.html'), /^ {2}FRAMES = (\[.*\]);/m), '頭像框要和聊天室同一份');
const parts = vm.runInNewContext('(' + read('os/ui-parts.js').match(/var PARTS = (\[[\s\S]*?\n {2}\]\.map\(.*\));/)[1] + ')');
for (const p of parts) { assert(new RegExp('\\n {4}' + p.k + ': function').test(view), p.k + ' 有小樣子'); assert(p.where && p.opts.length >= 5 && p.opts.length <= 9); }
ok('頭像框同一份；十二種零件都有小樣子');

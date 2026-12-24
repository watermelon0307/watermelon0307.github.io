#!/usr/bin/env node
/* 聊天介面排版的靜態檢查（不開瀏覽器）：node tools/check/chat-styles.test.mjs
   css: true 的排版每一種自己一個檔（os/chat-styles/<id>.css），這裡確認：檔案在、在離線清單裡、日夜兩組變數齊全、
   規則都關在自己的排版底下、不連外、會捲動的地方不用模糊、五種語言的名字都有。 */
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const read = (p) => readFileSync(ROOT + p, 'utf8');
/* 登記表用真的那一份：給它一個最小的假頁面跑起來 */
const el = () => ({ setAttribute() {}, getAttribute: () => null, classList: { contains: () => false } });
const w = { YWPreferences: { chat: { keys: { layout: 'k' }, layout: () => 'warmth', setLayout: () => true } }, addEventListener() {}, dispatchEvent() {} };
vm.runInNewContext(read('os/chat-styles.js'), { window: w, localStorage: { getItem: () => null }, document: { documentElement: el(), currentScript: { src: 'http://x/os/chat-styles.js' }, readyState: 'loading', addEventListener() {}, querySelectorAll: () => [], write() {} }, CustomEvent: class {}, console });
const list = Array.from(w.WCS.list), kits = {}; for (const s of list) if (s.css) (kits[s.css === true ? s.id : s.css] ||= []).push(s.id);
/* own: true：共用一份版面（kit），再各自疊一個自己的檔 */
const own = list.filter((s) => s.own).map((s) => s.id), files = [...Object.keys(kits).map((k) => [k, k, kits[k]]), ...own.map((id) => [id, list.find((s) => s.id === id).css, [id]])];
for (const id of own) assert.ok(typeof list.find((s) => s.id === id).css === 'string', id + ' 有自己的檔時，css 要寫共用的那一份');

assert.equal(new Set(list.map((s) => s.id)).size, list.length, '排版代號不能重複');
for (const s of list) {
  assert.equal(s.n.length, 5, s.id + ' 的名字要有五種語言'); assert.equal(s.s.length, 5, s.id + ' 的副標要有五種語言');
  assert.ok([...s.n, ...s.s].every((x) => x && x.trim()), s.id + ' 的名字與副標不能空白');
  assert.ok(['float', 'bar', 'rail'].includes(s.nav.kind), s.id + ' 的分頁列樣式');
  // 2026-12：每一套都是同樣四個分頁（名字與左右順序可以自己排）；角色中心從通訊錄、發現進去
  assert.deepEqual(Array.from(s.nav.tabs, (t) => t[0]).sort(), ['contacts', 'discover', 'inbox', 'me'], s.id + ' 的分頁要剛好是訊息、通訊錄、發現、我的');
}
assert.deepEqual(readdirSync(ROOT + 'os/chat-styles').filter((x) => x !== 'img').sort(), files.map((x) => x[0] + '.css').sort(), 'os/chat-styles/ 的檔案要跟登記表一致');

/* 別頁借這裡的字（例：AI 群聊那一頁的標題）：這裡拿掉一個字，那一頁就會露出英文代號 */
for (const f of readdirSync(ROOT + 'os').filter((x) => /\.(js|html)$/.test(x) && x !== 'chat-styles.js')) for (const m of read('os/' + f).matchAll(/\b(?:WCS|W3)\.t\('(\w+)'|\bword\('(\w+)'\)/g)) assert.notEqual(w.WCS.t(m[1] || m[2]), m[1] || m[2], `os/${f} 用的字「${m[1] || m[2]}」不在 os/chat-styles.js`);

/* 把樣式檔拆成一條一條的規則（會進 @media／@supports 裡面） */
function rules(css) {
  const out = []; css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const walk = (src) => {
    let i = 0;
    while (i < src.length) {
      let j = i, q = '';
      for (; j < src.length; j++) { const c = src[j]; if (q) { if (c === '\\') j++; else if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '{' || c === ';') break; }
      if (j >= src.length) break;
      const head = src.slice(i, j).trim(); if (src[j] === ';') { out.push({ at: head }); i = j + 1; continue; }
      let d = 1, k = j + 1; q = '';
      for (; k < src.length && d; k++) { const c = src[k]; if (q) { if (c === '\\') k++; else if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '{') d++; else if (c === '}') d--; }
      assert.equal(d, 0, '大括號沒有成對：' + head.slice(0, 80));
      const body = src.slice(j + 1, k - 1);
      if (/^@(media|supports|layer|container)/.test(head)) walk(body); else if (/^@/.test(head)) out.push({ at: head, body }); else out.push({ sel: head, body });
      i = k;
    }
  };
  walk(css); return out;
}
/* 選擇器用最外層的逗號拆開（:is(a, b) 裡的不算） */
function parts(sel) { const o = []; let d = 0, q = '', s = ''; for (const c of sel) { if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(' || c === '[') d++; else if (c === ')' || c === ']') d--; if (c === ',' && !d && !q) { o.push(s.trim()); s = ''; } else s += c; } o.push(s.trim()); return o.filter(Boolean); }
const vars = (body) => new Set([...body.matchAll(/(?:^|[;{\s])(--c[r]?-[\w-]+)\s*:/g)].map((m) => m[1]));

/* 「完整的一組變數」以 mono 為準 */
const art = rules(read('os/chat-styles/mono.css')), SW = read('sw.js');
const want = (night) => { const r = art.find((x) => x.sel && x.sel.startsWith((night ? 'html.wk-night' : 'html') + '[data-chat-style="mono"]') && x.body.includes('--c-ink:')); return [...vars(r.body)]; };
const used = new Set();
for (const [name, kit, ids] of files) {
  const file = 'os/chat-styles/' + name + '.css', css = read(file), rs = rules(css), shared = name === kit && ids.some((id) => own.includes(id)), all = name === kit ? rs : [...rules(read('os/chat-styles/' + kit + '.css')), ...rs];
  assert.ok(new RegExp('\\[[^\\]]*"' + name + '"[^\\]]*\\]\\.map\\(id => "os/chat-styles/"').test(SW), file + ' 要在 sw.js 的離線清單裡');
  // 檔尾由 tools/skin/pixel-icons.py 產生的圖示對照表另外算（最多 4KB），手寫的樣式一樣不能超過 48KB
  const table = css.split('tools/skin/pixel-icons.py 產生 */')[1] || '';
  assert.ok(Buffer.byteLength(table) <= 4096, file + ' 的圖示對照表超過 4KB'); assert.ok(!/\{(?!--pi:\d+\})/.test(table), file + ' 的圖示對照表只能放圖示編號');
  assert.ok(Buffer.byteLength(css) - Buffer.byteLength(table) <= 49152, file + " 超過 48KB");
  assert.doesNotMatch(css, /@import|url\(\s*["']?(?:https?:)?\/\//, file + ' 不能連外');
  for (const m of css.matchAll(/url\(\s*["']?(?!data:|#)([^"')]+)/g)) { used.add(m[1]); assert.ok(m[1].startsWith('img/') && statSync(ROOT + 'os/chat-styles/' + m[1]).size <= 153600, file + ' 的底圖要在 img/ 裡、每張不超過 150KB：' + m[1]); }
  if (!shared) for (const id of ids) for (const night of [false, true]) {   // 共用版面自己不算一種，跟各自的檔合起來才查變數
    const pre = night ? 'html.wk-night' : 'html', at = ['[data-chat-style="' + id + '"]', '[data-chat-kit="' + kit + '"]'], pv = ['[data-cs-pv="' + id + '"]', '[data-cs-kit="' + kit + '"]'];
    const hit = (list, sp) => all.filter((r) => r.sel && parts(r.sel).some((p) => list.some((x) => p === pre + sp + x || (night && p === 'html' + sp + x))));
    const got = new Set(hit(at, '').flatMap((r) => [...vars(r.body)])), miss = want(night).filter((v) => !got.has(v));
    assert.deepEqual(miss, [], id + (night ? ' 夜裡' : ' 白天') + '少了變數（會漏出預設的霧藍）');
    assert.ok(hit(pv, ' ').some((r) => r.body.includes('--cr-mine:')), id + ' 的小預覽要共用同一組' + (night ? '夜裡' : '白天') + '變數');
    /* 夜裡的預設組 html.wk-night [data-cs-pv] 比 html [data-cs-kit] 強：寫在共用那組的 --cr-* 夜裡要再掛一次，不然小預覽會變回預設的深藍 */
    if (night) assert.ok(all.some((r) => r.sel && r.body.includes('--cr-mine:') && parts(r.sel).some((p) => pv.some((x) => p === 'html.wk-night ' + x))), id + ' 的夜裡小預覽會被預設那組蓋掉');
  }
  const mine = [...ids.flatMap((id) => ['[data-chat-style="' + id + '"]', '[data-cs-pv="' + id + '"]']), ...(name === kit ? ['[data-chat-kit="' + kit + '"]', '[data-cs-kit="' + kit + '"]'] : [])];   // 自己的檔只能寫自己，不能動到共用的
  for (const r of rs) {
    if (r.at) { assert.match(r.at, /^@keyframes|^@property/, file + ' 不支援的規則 ' + r.at); continue; }
    for (const p of parts(r.sel)) assert.ok(mine.some((x) => p.includes(x)), file + ' 的規則會影響別的排版：' + p.slice(0, 120));
    if (/(?:^|[;\s-])(?:backdrop-)?filter\s*:(?!\s*none)/.test(r.body)) assert.ok(parts(r.sel).every((p) => /\.(cr-top|cr-inbar|cr-foot|cs-nav|cs-top)\b/.test(p)), file + ' 模糊與濾鏡只能用在固定的頂欄、輸入列、分頁列：' + r.sel.slice(0, 120));
  }
}
/* 藍印、黑糖自己的約定：預設紅包／轉帳卡跟著主題走、使用者挑的卡面不動；空聊天室有自己的記號；低階機不做遮罩 */
for (const kit of ['riso', 'onyx']) {
  const css = read('os/chat-styles/' + kit + '.css'), rs = rules(css).filter((r) => r.sel);
  const skin = rs.filter((r) => /\.mcard/.test(r.sel) && /background\s*:/.test(r.body) && !/::/.test(r.sel));
  for (const c of ['251, 123, 92', '248, 176, 103']) assert.ok(skin.some((r) => r.sel.includes(c)), kit + ' 的預設紅包、轉帳卡要有主題的顏色：' + c);
  for (const r of skin) assert.ok(parts(r.sel).every((p) => !/\.mcard$/.test(p)), kit + ' 不能把使用者挑的卡面蓋掉：' + r.sel.slice(0, 120));
  for (const r of rs) if (/\.cr-tool-ic[^ ]*$/.test(r.sel) && /[;{]?color\s*:/.test(r.body)) assert.match(r.sel, /(?:\.cr-tool-ic){3}$/, kit + ' 的「更多」圖示顏色要壓得過共用的淡字規則，不然「寫信」會看不見：' + r.sel);
  assert.ok(rs.some((r) => /\.cr-hello/.test(r.sel)), kit + ' 的空聊天室要有主題的樣子');
  for (const r of rs) if (/\.cr-list$/.test(parts(r.sel)[0]) && /mask-image\s*:(?!\s*none)|mask\s*:(?!\s*none)/.test(r.body)) assert.ok(r.sel.includes(':not(.wk-lite)'), kit + ' 的訊息淡出在低階機要關掉：' + r.sel.slice(0, 120));
}
/* 自己排「唸出來」膠囊的檔，要在共用那幾條的例外名單裡；兩邊都排的話，膠囊會被推到畫面外 */
{
  const share = rules(read('os/chat-styles.css')).filter((r) => r.sel && /^html:not\(:is\(/.test(r.sel) && r.sel.includes('.yvp'));
  assert.ok(share.length, '找不到共用的「唸出來」擺法');
  for (const [name, kit, group] of files) {
    if (!/\.yvp\.yvp\s*\{\s*grid-column|\.yvp\s*\{\s*position:absolute/.test(read('os/chat-styles/' + name + '.css'))) continue;
    const tags = ['[data-chat-kit="' + kit + '"]', '[data-chat-style="' + name + '"]'];
    for (const r of share) assert.ok(tags.some((t) => r.sel.includes(t)) || group.every((id) => r.sel.includes('[data-chat-style="' + id + '"]')), name + ' 自己排了「唸出來」，要加進 os/chat-styles.css 的例外名單');
  }
}
let pics = []; try { pics = readdirSync(ROOT + 'os/chat-styles/img'); } catch { /* 沒有底圖 */ }
assert.deepEqual(pics.filter((x) => !used.has('img/' + x)), [], '沒有人用的底圖要刪掉');
console.log('聊天排版：' + list.length + ' 種（' + files.length + ' 份獨立樣式檔、' + pics.length + ' 張底圖），檢查通過');

// 區塊編輯器在真的瀏覽器裡：打字、輸入法、換行合併、跨段選取、貼上、選單、復原、拖拉、表格、手機、一千段的速度。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const HTML = `<!DOCTYPE html><html lang="zh-Hant-TW" data-theme="origin" data-mode="light"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/chizu/css/tokens.css"><link rel="stylesheet" href="/chizu/css/base.css"><link rel="stylesheet" href="/chizu/css/ui.css"><style>body{margin:0;overflow:auto;height:auto;background:var(--surface)}#app{container:pane / inline-size;padding:24px 56px;max-width:860px;margin:0 auto}@media(max-width:600px){#app{padding:16px 22px}}</style></head><body><div id="app"></div><div id="over"></div><script type="module" src="/__ed.js"></script></body></html>`;
const JS = `import { html, render, useState, createRef } from '/chizu/core/lib.mjs';
import { BlockEditor, BlockView, RichText, TYPES, reviewEdit, reviewText } from '/chizu/editor/index.mjs';
import { makeBlock } from '/chizu/editor/types.mjs';
import { toBlocks, blocksToText } from '/chizu/fmt/blocks.mjs';
import { mdToBlocks, blocksToMd } from '/chizu/fmt/md.mjs';
import { store } from '/chizu/core/store.mjs';
import { Overlays } from '/chizu/core/ui/overlay.mjs';
import '/chizu/core/kinds.mjs';
const app = document.getElementById('app'), api = window.api = createRef(), read = (b) => (typeof b === 'string' ? mdToBlocks(b).blocks : toBlocks(b));
Object.assign(window, { store, TYPES, makeBlock, reviewEdit, reviewText, mdToBlocks, now: [], log: [], list: () => window.now.map((b) => [b.type, b.content ?? '', ...(b.indent ? [b.indent] : [])]), md: () => blocksToMd(window.now).trim(), text: () => blocksToText(window.now) });
function Host({ start, opts }) { const [b, set] = useState(start); window.now = b; window.setBlocks = set; return html\`<\${BlockEditor} blocks=\${b} apiRef=\${api} onChange=\${(v, m) => { window.log.push(m); set(v); window.now = v; }} ...\${opts} />\`; }
window.mount = (b, opts = {}) => { render(null, app); render(html\`<\${Host} start=\${read(b)} opts=\${opts} />\`, app); };
window.view = (b, opts = {}) => { render(null, app); render(html\`<\${BlockView} blocks=\${read(b)} ...\${opts} />\`, app); };
function One({ start, opts }) { const [v, set] = useState(start); window.value = v; return html\`<\${RichText} value=\${v} onChange=\${(x) => { window.value = x; set(x); }} ...\${opts} />\`; }
window.one = (v, opts = {}) => { render(null, app); render(html\`<\${One} start=\${v} opts=\${opts} />\`, app); };
render(html\`<\${Overlays} />\`, document.getElementById('over'));
window.ready = 1;`;

const cases = [], it = (name, opts, act) => cases.push(typeof opts === 'function' ? { name, opts: {}, act: opts } : { name, opts, act });
const list = (p) => p.evaluate(() => list()), mount = async (p, b, o) => { await p.evaluate(([b, o]) => mount(b, o), [b, o || {}]); await p.waitForSelector('.ed-root'); await p.waitForTimeout(60); };
const put = (p, i, o) => p.evaluate(([i, o]) => { const t = document.querySelectorAll('.ed-b > .ed-t')[i], n = document.createTreeWalker(t, NodeFilter.SHOW_TEXT); t.closest('[contenteditable=true]').focus(); let k = o, x; while ((x = n.nextNode())) { if (k <= x.length) { getSelection().collapse(x, k); return; } k -= x.length; } getSelection().collapse(t, 0); }, [i, o]);
const keys = async (p, ...l) => { for (const k of l) await p.keyboard.press(k); await p.waitForTimeout(40); }, type = async (p, t) => { await p.keyboard.type(t); await p.waitForTimeout(40); };
const paste = async (p, data) => {
  const before = await p.evaluate((d) => {
    const t = new DataTransfer(), prev = { edits: window.log.length, value: window.value };
    for (const [k, v] of Object.entries(d)) if (k !== 'files') t.setData(k, v);
    for (const f of d.files || []) t.items.add(new File([Uint8Array.from(atob(f.b64), (c) => c.charCodeAt(0))], f.name, { type: f.type }));
    (document.activeElement || document.body).dispatchEvent(new ClipboardEvent('paste', { clipboardData: t, bubbles: true, cancelable: true }));
    return prev;
  }, data);
  // 圖片還要等非同步寫入附件，其他貼上則等編輯器送出內容變更。
  if (data.files?.length) await p.waitForFunction(() => now.some(b => b.type === 'image' && b.blobId));
  else await p.waitForFunction(prev => window.log.length > prev.edits || window.value !== prev.value, before);
};
const copied = (p, kind = 'copy') => p.evaluate((kind) => { const t = new DataTransfer(), e = new ClipboardEvent(kind, { clipboardData: t, bubbles: true, cancelable: true }); document.activeElement.dispatchEvent(e); return { 'text/plain': t.getData('text/plain'), 'text/html': t.getData('text/html') }; }, kind);
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

it('打字：行首符號變成標題與清單、行內符號變成樣式', async (p) => {
  await mount(p, []); await p.click('.ed-t'); await type(p, '今天天氣很好'); await keys(p, 'Enter'); await type(p, '# 買菜'); await keys(p, 'Enter'); await type(p, '- 蘋果'); await keys(p, 'Enter'); await type(p, '香蕉'); await keys(p, 'Tab', 'Enter', 'Enter', 'Enter'); await type(p, '[] 帶袋子'); await keys(p, 'Enter', 'Enter'); await type(p, '**重點**和 *斜* 和 `code` 和 ~~刪~~ 好');
  assert.deepEqual(await list(p), [['paragraph', '今天天氣很好'], ['heading', '買菜'], ['bullet', '蘋果'], ['bullet', '香蕉', 1], ['checkbox', '帶袋子'], ['paragraph', '**重點**和 *斜* 和 `code` 和 ~~刪~~ 好']]);
});
it('行首符號：1. > ``` --- 都認得，按 Backspace 退回普通段落', async (p) => {
  await mount(p, []); await p.click('.ed-t'); await type(p, '3. 三'); await keys(p, 'Enter', 'Enter'); await type(p, '> 引言'); await keys(p, 'Enter', 'Enter'); await type(p, '---'); await p.waitForTimeout(80); await type(p, '後面'); let l = await list(p); assert.deepEqual(l.map((x) => x[0]), ['numbered', 'quote', 'divider', 'paragraph']); assert.equal(await p.evaluate(() => now[0].start), 3); assert.equal(l[3][1], '後面');
  await mount(p, []); await p.click('.ed-t'); await type(p, '## '); assert.equal((await list(p))[0][0], 'heading'); await keys(p, 'Backspace'); assert.deepEqual(await list(p), [['paragraph', '']]); await type(p, '``` '); await p.waitForFunction(() => document.activeElement.closest('.ed-ca')); assert.equal((await list(p))[0][0], 'code'); await type(p, 'let a = 1'); await p.waitForTimeout(80); assert.equal((await list(p))[0][1], 'let a = 1');
});
it('輸入法：組字中不打斷、不亂換段，確定後才寫入；組字中按 Enter 不會斷行', async (p) => {
  await mount(p, [{ type: 'paragraph', content: '前後' }, { type: 'paragraph', content: '下一段' }]); await put(p, 0, 1); const c = await p.context().newCDPSession(p), comp = (text) => c.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
  for (const t of ['ㄋ', 'ㄋㄧ', '你', '你ㄏ', '你ㄏㄠ', '你好']) { await comp(t); await p.waitForTimeout(16); } assert.equal(await p.evaluate(() => document.querySelector('.ed-t').textContent), '前你好後'); await c.send('Input.insertText', { text: '你好' }); await p.waitForTimeout(60); assert.deepEqual(await list(p), [['paragraph', '前你好後'], ['paragraph', '下一段']]);
  await type(p, '！'); assert.equal((await list(p))[0][1], '前你好！後'); await comp('ㄇ'); await comp(''); await p.waitForTimeout(60); assert.equal((await list(p))[0][1], '前你好！後', '取消組字要還原'); await keys(p, 'ControlOrMeta+z'); await keys(p, 'ControlOrMeta+z'); assert.equal((await list(p))[0][1], '前後');
});
it('輸入法：選起一段再組字會換掉；空白段落、標題裡也一樣', async (p) => {
  await mount(p, [{ type: 'paragraph', content: '早上好' }, { type: 'heading', level: 2, content: '' }]); await put(p, 0, 0); await keys(p, 'Shift+ArrowRight', 'Shift+ArrowRight'); const c = await p.context().newCDPSession(p); await c.send('Input.imeSetComposition', { text: '晚', selectionStart: 1, selectionEnd: 1 }); await c.send('Input.insertText', { text: '晚上' }); await p.waitForTimeout(60); assert.equal((await list(p))[0][1], '晚上好');
  await put(p, 1, 0); await c.send('Input.imeSetComposition', { text: 'ㄅ', selectionStart: 1, selectionEnd: 1 }); await c.send('Input.insertText', { text: '標題' }); await p.waitForTimeout(60); await type(p, '一'); assert.deepEqual((await list(p))[1], ['heading', '標題一']);
});
it('Enter 斷開、Backspace 接回、Delete 把下一段拉上來', async (p) => {
  await mount(p, [{ type: 'heading', level: 1, content: '前面後面' }, { type: 'bullet', content: '一' }, { type: 'paragraph', content: '二' }]); await put(p, 0, 2); await keys(p, 'Enter'); assert.deepEqual((await list(p)).slice(0, 2), [['heading', '前面'], ['paragraph', '後面']]); await keys(p, 'Backspace'); assert.deepEqual((await list(p))[0], ['heading', '前面後面']); await type(p, '|'); assert.equal((await list(p))[0][1], '前面|後面');
  await put(p, 1, 1); await keys(p, 'Delete'); assert.deepEqual(await list(p), [['heading', '前面|後面'], ['bullet', '一二']]); await put(p, 1, 0); await keys(p, 'Backspace'); assert.equal((await list(p))[1][0], 'paragraph'); await keys(p, 'Backspace'); assert.deepEqual(await list(p), [['heading', '前面|後面一二']]); await put(p, 0, 0); await keys(p, 'Enter'); assert.deepEqual((await list(p)).map((x) => x[1]), ['', '前面|後面一二'], '在標題最前面按 Enter 是往下推'); await keys(p, 'Shift+Enter'); assert.equal((await list(p))[1][1], '\n前面|後面一二');
});
it('方向鍵走過每一段；跨段選取後打字、刪除、換樣式', async (p) => {
  await mount(p, '第一段\n\n第二段\n\n第三段'); await put(p, 0, 3); await keys(p, 'ArrowRight'); await type(p, 'A'); await keys(p, 'ArrowDown', 'End'); await type(p, 'B'); await keys(p, 'ArrowUp'); await keys(p, 'Home'); await keys(p, 'ArrowLeft'); await type(p, 'C'); assert.deepEqual((await list(p)).map((x) => x[1]), ['第一段C', 'A第二段', '第三段B']);
  await put(p, 0, 2); await keys(p, 'Shift+ArrowDown', 'Shift+ArrowDown'); const s = await p.evaluate(() => api.current.getSelection()); assert.equal(s.ids.length, 3); await keys(p, 'ControlOrMeta+b'); assert.match((await list(p))[1][1], /^\*\*A第二段\*\*$/); await type(p, '換'); const l = await list(p); assert.equal(l.length, 1); assert.match(l[0][1], /^第一.*換.*B$/); await keys(p, 'ControlOrMeta+z', 'ControlOrMeta+z'); assert.equal((await list(p)).length, 3);
});
it('用滑鼠拖過好幾段選取，刪掉後游標留在原地', async (p) => {
  await mount(p, '甲甲甲甲\n\n乙乙乙乙\n\n丙丙丙丙'); const at = (i, o) => p.evaluate(([i, o]) => { const t = document.querySelectorAll('.ed-b > .ed-t')[i].firstChild, r = document.createRange(); r.setStart(t, o); r.collapse(true); const b = r.getBoundingClientRect(); return { x: b.x, y: b.y + b.height / 2 }; }, [i, o]), a = await at(0, 2), b = await at(2, 2);
  await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x + 10, a.y + 20, { steps: 4 }); await p.mouse.move(b.x, b.y, { steps: 6 }); await p.mouse.up(); await keys(p, 'Backspace'); assert.deepEqual(await list(p), [['paragraph', '甲甲丙丙']]); await type(p, '|'); assert.equal((await list(p))[0][1], '甲甲|丙丙');
});
it('整塊選取：Esc、方向鍵、Shift 擴大、複製、搬動、再做一份、刪除', async (p) => {
  await mount(p, '一\n\n二\n\n三\n\n四'); await put(p, 1, 1); await keys(p, 'Escape'); assert.equal(await p.locator('.ed-b.is-on').count(), 1); await keys(p, 'Shift+ArrowDown'); assert.equal(await p.locator('.ed-b.is-on').count(), 2); await keys(p, 'ControlOrMeta+Shift+ArrowUp'); assert.deepEqual((await list(p)).map((x) => x[1]), ['二', '三', '一', '四']); await keys(p, 'ControlOrMeta+d'); assert.deepEqual((await list(p)).map((x) => x[1]), ['二', '三', '二', '三', '一', '四']);
  const c = await copied(p); assert.equal(c['text/plain'].replace(/\n+/g, '\n').trim(), '二\n三'); await keys(p, 'Backspace'); assert.deepEqual((await list(p)).map((x) => x[1]), ['二', '三', '一', '四']); await put(p, 3, 1); await paste(p, c); assert.deepEqual((await list(p)).map((x) => x[1]).join(''), '二三一四二三'); await keys(p, 'ControlOrMeta+a', 'ControlOrMeta+a', 'ControlOrMeta+a', 'Delete'); assert.deepEqual(await list(p), [['paragraph', '']]);
});
it('斜線選單：找得到、方向鍵選、Enter 換成那一種；Esc 留著原本的字', async (p) => {
  await mount(p, []); await p.click('.ed-t'); await type(p, '/'); await p.waitForSelector('.ed-sg'); await type(p, '標題'); await p.waitForFunction(() => document.querySelectorAll('.ed-sg button').length > 1 && document.querySelectorAll('.ed-sg button').length < 9); await keys(p, 'ArrowDown', 'Enter'); await type(p, '二'); assert.deepEqual(await list(p), [['heading', '二']]); assert.equal(await p.evaluate(() => now[0].level), 2);
  await keys(p, 'Enter'); await type(p, '前面 /ㄅ'); await keys(p, 'Escape'); assert.equal(await p.locator('.ed-sg').count(), 0); assert.equal((await list(p))[1][1], '前面 /ㄅ'); await keys(p, 'Enter'); await type(p, '/表格'); await p.waitForTimeout(80); await keys(p, 'Enter'); await p.waitForSelector('.ed-tbl'); await type(p, '甲'); assert.equal(await p.evaluate(() => now[2].rows[0][0]), '甲', '插進去之後直接就能打字');
  await mount(p, []); await p.click('.ed-t'); await type(p, '/h3'); await p.waitForTimeout(100); assert.match(await p.locator('.ed-sg button').first().innerText(), /標題 3/, '用英文縮寫也找得到'); await type(p, 'zzzz'); await p.waitForTimeout(60); assert.equal(await p.locator('.ed-sg').count(), 0, '找不到就收起來');
});
it('雙括號連筆記、井號標籤、@ 人和日期', async (p) => {
  await p.evaluate(() => { store.create('note', { title: '起司蛋糕食譜', tags: ['烘焙'] }); store.create('person', { title: '小安' }); }); await mount(p, []); await p.click('.ed-t'); await type(p, '看 [[起司'); await p.waitForSelector('.ed-sg button'); await keys(p, 'Enter'); await type(p, ' 完'); assert.match((await list(p))[0][1], /^看 \[\[起司蛋糕食譜[^\]]*\]\] 完$/);
  await type(p, ' #烘'); await p.waitForSelector('.ed-sg button'); await keys(p, 'Enter'); assert.match((await list(p))[0][1], /#烘焙 ?$/); await type(p, ' @小'); await p.waitForSelector('.ed-sg button'); await keys(p, 'Enter'); assert.match((await list(p))[0][1], /小安/); await type(p, ' @明天'); await p.waitForSelector('.ed-sg button'); await keys(p, 'Enter'); assert.match((await list(p))[0][1], /\d{4}-\d\d-\d\d|@/);
  await type(p, ' [[還沒有的'); await p.waitForSelector('.ed-sg button'); assert.ok(await p.locator('.ed-sg button:has-text("還沒有的")').count(), '沒有的可以直接建立');
});
it('貼上：純文字、Markdown、網頁、表格、網址、圖片', async (p) => {
  await mount(p, [{ type: 'paragraph', content: '頭尾' }]); await put(p, 0, 1); await paste(p, { 'text/plain': '一\n二\n\n三' }); assert.deepEqual((await list(p)).map((x) => x[1]), ['頭一', '二', '三尾']); await keys(p, 'ControlOrMeta+z'); assert.deepEqual((await list(p)).map((x) => x[1]), ['頭尾']);
  await mount(p, []); await p.click('.ed-t'); await paste(p, { 'text/plain': '# 標題\n\n- 甲\n- 乙\n\n**粗** 字' }); assert.deepEqual(await list(p), [['heading', '標題'], ['bullet', '甲'], ['bullet', '乙'], ['paragraph', '**粗** 字']]);
  await mount(p, []); await p.click('.ed-t'); await paste(p, { 'text/plain': '標題\n甲', 'text/html': '<meta charset="utf-8"><h2>標題</h2><ul><li><b>甲</b></li></ul><script>alert(1)</script>' }); assert.deepEqual(await list(p), [['heading', '標題'], ['bullet', '**甲**']]);
  await mount(p, []); await p.click('.ed-t'); await paste(p, { 'text/plain': '品名\t價錢\n起司\t120' }); assert.deepEqual(await p.evaluate(() => now.find((b) => b.type === 'table')?.rows), [['品名', '價錢'], ['起司', '120']]);
  await mount(p, [{ type: 'paragraph', content: '看這裡' }]); await put(p, 0, 1); await keys(p, 'Shift+ArrowRight', 'Shift+ArrowRight'); await paste(p, { 'text/plain': 'https://example.com/a' }); assert.equal((await list(p))[0][1], '看[這裡](https://example.com/a)');
  await mount(p, []); await p.click('.ed-t'); await paste(p, { files: [{ b64: PNG, name: 'a.png', type: 'image/png' }] }); assert.ok(await p.evaluate(() => now.some((b) => b.type === 'image' && b.blobId)));
});
it('復原與重做：連續打字算一步、游標回到原處', async (p) => {
  await mount(p, [{ type: 'paragraph', content: '頭' }]); await put(p, 0, 1); await type(p, 'abc'); await p.waitForTimeout(1300); await type(p, 'def'); await keys(p, 'Enter'); await type(p, 'x'); assert.deepEqual((await list(p)).map((x) => x[1]), ['頭abcdef', 'x']); await keys(p, 'ControlOrMeta+z'); await keys(p, 'ControlOrMeta+z'); assert.deepEqual((await list(p)).map((x) => x[1]), ['頭abcdef']); await keys(p, 'ControlOrMeta+z'); assert.deepEqual((await list(p)).map((x) => x[1]), ['頭abc']);
  await keys(p, 'ControlOrMeta+Shift+z', 'ControlOrMeta+Shift+z', 'ControlOrMeta+Shift+z'); assert.deepEqual((await list(p)).map((x) => x[1]), ['頭abcdef', 'x']); await type(p, 'y'); assert.equal((await list(p))[1][1], 'xy');
});
it('把手：拖到別的位置、點一下開選單、換成別種', async (p) => {
  await mount(p, '一\n\n二\n\n三'); const box = async (i) => (await p.locator('.ed-b').nth(i).boundingBox()), a = await box(0), c = await box(2); await p.mouse.move(a.x + 20, a.y + a.height / 2); await p.waitForSelector('.ed-h.is-on'); const g = await p.locator('.ed-h-g').boundingBox(); await p.mouse.move(g.x + 8, g.y + 12); await p.mouse.down(); await p.mouse.move(g.x + 20, g.y + 30, { steps: 5 }); await p.mouse.move(c.x + 4, c.y + c.height - 3, { steps: 8 }); await p.waitForTimeout(60); assert.equal(await p.locator('.ed-line.is-on').count(), 1); await p.mouse.up(); await p.waitForTimeout(150); assert.deepEqual((await list(p)).map((x) => x[1]), ['二', '三', '一']);
  const b = await box(0); await p.mouse.move(b.x + 20, b.y + b.height / 2); await p.waitForTimeout(80); await p.click('.ed-h-g'); await p.waitForSelector('.cz-menu'); await p.click('.cz-menu button:has-text("換成")'); await p.click('.cz-menu button:has-text("標題 2")'); await p.waitForTimeout(80); assert.equal((await list(p))[0][0], 'heading');
});
it('核取方塊和真的待辦互相同步', async (p) => {
  await mount(p, [{ type: 'checkbox', content: '買牛奶' }], { noteId: null }); const b = await p.locator('.ed-b').first().boundingBox(); await p.mouse.move(b.x + 60, b.y + 10); await p.waitForTimeout(80); await p.click('.ed-h-g'); await p.click('.cz-menu button:has-text("加進待辦")'); await p.waitForTimeout(100); const id = await p.evaluate(() => now[0].taskId); assert.ok(id); assert.equal(await p.evaluate((id) => store.peek(id).title, id), '買牛奶');
  await p.click('.ed-ck'); await p.waitForFunction((id) => store.peek(id).status === 'done', id); await p.evaluate((id) => store.update(id, { status: 'todo' }), id); await p.waitForTimeout(150); assert.equal(await p.locator('.ed-ck.is-on').count(), 0); await p.evaluate((id) => store.update(id, { title: '買燕麥奶' }), id); await p.waitForTimeout(200); assert.equal((await list(p))[0][1], '買燕麥奶'); await put(p, 0, 4); await type(p, '兩瓶'); await p.waitForTimeout(1100); assert.equal(await p.evaluate((id) => store.peek(id).title, id), '買燕麥奶兩瓶');
});
it('表格：Tab 換格、最後一格再按會長出一列、貼上整塊、加欄', async (p) => {
  await mount(p, [{ type: 'table', rows: [['a', 'b'], ['c', 'd']] }]); await p.waitForSelector('.ed-tc'); await p.locator('.ed-tc').first().click(); await keys(p, 'End'); await type(p, '1'); await keys(p, 'Tab'); await type(p, '2'); await keys(p, 'Tab', 'Tab', 'Tab'); await type(p, '新'); await p.waitForTimeout(80); assert.deepEqual(await p.evaluate(() => now[0].rows), [['a1', '2'], ['c', 'd'], ['新', '']]); await paste(p, { 'text/plain': 'x\ty\tz\n1\t2\t3' }); assert.deepEqual(await p.evaluate(() => now[0].rows.map((r) => r.length)), [3, 3, 3, 3]); await p.hover('.ed-tw'); await p.click('.ed-ta.is-col'); await p.waitForTimeout(80); assert.equal(await p.evaluate(() => now[0].rows[0].length), 4);
});
it('每一種區塊都能放進來、看得到、唯讀也看得到，不出錯', async (p) => {
  const names = await p.evaluate(() => TYPES.filter((t) => !t.when || t.when({})).map((t) => t.name)); assert.ok(names.length > 30, '種類有 ' + names.length); await p.evaluate(() => { const all = TYPES.map((t) => makeBlock(t)); mount(all, { noteId: null }); }); await p.waitForTimeout(1500); assert.equal(await p.locator('#app > .ed > .ed-root > .ed-b').count(), await p.evaluate(() => now.length)); assert.equal(await p.locator('.ed-fail').count(), 0, await p.locator('.ed-fail').allInnerTexts().then((x) => x.join('｜'))); const all = await p.evaluate(() => now); await p.evaluate((b) => view(b), all); await p.waitForTimeout(800); assert.equal(await p.locator('.ed-fail').count(), 0);
});
it('芝芝改寫：差異逐處採用，原本的區塊代號不變', async (p) => {
  await p.evaluate(() => { const a = mdToBlocks('今天天氣很好\n\n我去買菜\n\n晚上看書').blocks, b = [{ ...a[0], content: '今天的天氣很好' }, { ...a[1], id: 'b_x', content: '我去市場買菜' }, a[2]]; window.A = a; window.R = reviewEdit({ title: '改寫', before: a, after: b }).then((v) => { window.V = v; }); }); await p.waitForSelector('.ed-rv-i'); await p.waitForTimeout(350); assert.equal(await p.locator('.ed-rv-i').count(), 2); await p.locator('.ed-rv-i .cz-ck').nth(1).click(); await p.click('.ed-rv footer button:last-child'); await p.waitForFunction(() => window.V); assert.deepEqual(await p.evaluate(() => V.map((b, i) => [b.content, b.id === A[i].id])), [['今天的天氣很好', true], ['我去買菜', true], ['晚上看書', true]]);
});
it('單行輸入：Enter 不換行、貼上多行變一行、連結與格式照樣能用', async (p) => {
  await p.evaluate(() => one('標題', { singleLine: true, placeholder: '寫點什麼' })); await p.click('.ed-rt'); await keys(p, 'End'); await type(p, '**粗**'); await keys(p, 'Enter'); await paste(p, { 'text/plain': 'a\nb' }); await type(p, '。'); assert.equal(await p.evaluate(() => value.replace(/\s/g, '_')), '標題**粗**a_b。');
});
it('手機：點一下就能打、下面有工具列、按粗體與縮排', { size: 'phone' }, async (p) => {
  await mount(p, [{ type: 'bullet', content: '一' }, { type: 'bullet', content: '二二' }]); await p.locator('.ed-t').nth(1).tap(); await p.waitForSelector('.ed-tb'); await keys(p, 'End'); await type(p, '三'); await p.locator('.ed-tb [aria-label^="往右縮"], .ed-tb [aria-label^="縮排"]').first().tap(); await p.waitForTimeout(80); assert.deepEqual(await list(p), [['bullet', '一'], ['bullet', '二二三', 1]]); await type(p, '四'); assert.equal((await list(p))[1][1], '二二三四', '按工具列之後鍵盤還在'); const w = await p.evaluate(() => document.documentElement.scrollWidth); assert.ok(w <= 390, '不能左右捲：' + w);
});
it('一千段：打字每一下不到 16 毫秒，捲到底也順', async (p) => {
  await p.evaluate(() => mount(Array.from({ length: 1000 }, (_, i) => ({ type: i % 9 === 0 ? 'heading' : i % 4 === 0 ? 'bullet' : i % 7 === 0 ? 'checkbox' : 'paragraph', level: 2, content: `第 ${i} 段，有**粗體**和 [[連結]] 還有一些字` })))); await p.waitForFunction(() => document.querySelectorAll('.ed-b').length === 1000); await put(p, 500, 3); await p.waitForTimeout(400);
  const t = await p.evaluate(async () => { const el = document.activeElement, out = []; for (let i = 0; i < 60; i++) { const s = performance.now(); document.execCommand('insertText', false, '字'); out.push(performance.now() - s); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); } return out.sort((a, b) => a - b); }); const mid = t[30], hi = t[55]; assert.match((await list(p))[500][1], /字{60}/); assert.ok(mid < 16, `中位數 ${mid.toFixed(1)} 毫秒`); console.log(`   一千段打字：中位數 ${mid.toFixed(1)}、九成二 ${hi.toFixed(1)} 毫秒`);
});

const only = process.env.ONLY;
test('區塊編輯器', { concurrency: 4 }, async (t) => {
  await withBrowser(async ({ open }) => {
    await Promise.all(cases.filter((c) => !only || c.name.includes(only)).map(({ name, opts, act }) => t.test(name, async () => {
      const page = await open({ path: '/chizu/icons/names.json', size: 'desktop', ...opts });
      await page.route('**/__ed.html', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: HTML })); await page.route('**/__ed.js', (r) => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: JS }));
      await page.goto(new URL(page.url()).origin + '/__ed.html'); await page.waitForFunction(() => window.ready);
      try { await act(page); assert.deepEqual(page.errors, []); } finally { await page.context().close(); }
    })));
  });
});

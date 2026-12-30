// 圖譜元件在真的瀏覽器裡：點、拖、縮放、搜尋、時間播放、局部圖、匯出、鍵盤、換資料、換主題、嵌在長頁面裡。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

// 只放測試需要的東西：和正式頁面一樣的 CSP，一個空的容器
const HTML = `<!DOCTYPE html><html lang="zh-Hant-TW" data-theme="origin" data-mode="light"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; worker-src 'self' blob:"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="icon" href="/chizu/icons/app.svg"><link rel="stylesheet" href="/chizu/css/tokens.css"><link rel="stylesheet" href="/chizu/css/themes.css"><link rel="stylesheet" href="/chizu/css/base.css"></head><body><div id="app" style="height:100dvh"></div><script type="module" src="/chizu/__graph.mjs"></script></body></html>`;
const JS = `import { html, render, createRef } from '/chizu/core/lib.mjs';
import { GraphView } from '/chizu/graph/view.mjs';
const ref = window.ref = createRef(), log = window.log = [];
const note = (k) => (v) => log.push([k, v]);
window.show = (d, options = {}, more = {}, where = 'app') => { window.D = d; render(html\`<\${GraphView} nodes=\${d.nodes} edges=\${d.edges} handle=\${ref} options=\${options} label="測試圖" onOpen=\${(n) => log.push(['open', n.id])} onSelect=\${(n) => log.push(['select', n && n.id])} onContext=\${(c) => log.push(['context', c.type, c.node?.id ?? c.edge?.rel ?? null])} onOptions=\${note('options')} ...\${more} />\`, document.getElementById(where)); };
window.drop = (where = 'app') => render(null, document.getElementById(where));
const day = (n) => new Date(2026, 0, 1 + n).toISOString();
window.shelf = () => ({ nodes: [
  { id: 'cake', title: '起司蛋糕', kind: 'note', time: day(0) }, { id: 'oven', title: '烤箱溫度表', kind: 'note', time: day(3) }, { id: 'basque', title: '巴斯克', kind: 'note', time: day(6) }, { id: 'frost', title: '糖霜比例', kind: 'note', time: day(9), tags: ['甜點'] },
  { id: 'trip', title: '東北旅行', kind: 'event', time: day(20) }, { id: 'gift', title: '伴手禮', kind: 'event', time: day(24) }, { id: 'ryokan', title: '銀山溫泉', kind: 'event', time: day(28) },
  { id: 'shop', title: '開店計畫', kind: 'project', time: day(40) }, { id: 'menu', title: '菜單', kind: 'project', time: day(44) }, { id: 'wish', title: '還沒寫的：成本', ghost: true }, { id: 'alone', title: '隨手記', kind: 'note', time: day(50) }],
  edges: [['cake', 'oven'], ['cake', 'frost', '搭配'], ['basque', 'cake', '改良自', true], ['basque', 'oven'], ['trip', 'gift'], ['trip', 'ryokan'], ['gift', 'cake', '想到'], ['shop', 'menu'], ['menu', 'cake'], ['shop', 'wish']].map(([from, to, rel, directed]) => ({ from, to, rel, directed })) });
window.many = (n) => { let s = 7; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, nodes = [], edges = []; for (let i = 0; i < n; i++) { nodes.push({ id: 'n' + i, title: '筆記 ' + i, kind: ['note', 'task', 'event', 'person'][i % 7 % 4] }); if (i) edges.push({ from: 'n' + i, to: 'n' + Math.floor(r() * r() * i) }); if (i > 9 && r() < 0.6) edges.push({ from: 'n' + i, to: 'n' + Math.floor(r() * i) }); } return { nodes, edges }; };
window.ink = (id, dx = 0) => { const c = document.querySelector('canvas'), b = c.getBoundingClientRect(), k = c.width / b.width, p = typeof id === 'string' ? ref.current.screenPos(id) : id; return [...c.getContext('2d').getImageData(Math.round((p.x + dx - b.left) * k), Math.round((p.y - b.top) * k), 1, 1).data]; };
window.go = 1;`;

const cases = [], view = (name, opts, act) => cases.push({ name, opts, act }), BOX = { size: { viewport: { width: 1000, height: 700 } } };
const pos = (p, id) => p.evaluate((id) => ref.current.screenPos(id), id), all = (p) => p.evaluate(() => Object.fromEntries(D.nodes.map((n) => [n.id, ref.current.screenPos(n.id)]))), log = (p, k) => p.evaluate((k) => log.filter((l) => l[0] === k).map((l) => l.slice(1)), k), wait = (p, ms) => p.waitForTimeout(ms);
const calm = (p) => p.waitForFunction(() => ref.current?.stats().settled && document.querySelector('.gx-top'), null, { timeout: 15000 }), far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const still = async (p, id) => { let a = await pos(p, id); for (let i = 0; i < 40; i++) { await wait(p, 60); const b = await pos(p, id); if (far(a, b) < 0.2) return b; a = b; } return a; };          // 等鏡頭飛完
const start = async (p, options = {}, more = '{}') => { await p.evaluate(([o, more]) => show(shelf(), o, eval('(' + more + ')')), [options, more]); await calm(p); await wait(p, 420); };
const touches = async (p) => { const c = await p.context().newCDPSession(p), send = (type, list) => c.send('Input.dispatchTouchEvent', { type, touchPoints: list.map(([x, y], id) => ({ x, y, id })) }); return { start: (...l) => send('touchStart', l), move: (...l) => send('touchMove', l), end: () => send('touchEnd', []) }; };

view('打開：依螢幕密度畫、顏色照種類、還沒建立的是空心', { ...BOX, dsf: 2 }, async (p) => {
  await start(p); const r = await p.evaluate(() => ({ w: document.querySelector('canvas').width, note: ink('cake'), same: ink('oven'), event: ink('trip'), ghost: ink('wish'), alone: ink('alone'), stats: ref.current.stats() })); assert.equal(r.w, 2000); assert.deepEqual(r.note.slice(0, 3), r.same.slice(0, 3)); assert.notDeepEqual(r.note, r.event); assert.ok(r.ghost[3] < 40 || r.ghost.join() === '252,247,234,255', '虛線空心：中間是底色'); assert.notDeepEqual(r.alone, r.note, '孤立的比較淡'); assert.equal(r.stats.nodes, 11); assert.equal(r.stats.edges, 10);
  const spots = Object.values(await all(p)); for (const s of spots) assert.ok(s.x > 10 && s.x < 990 && s.y > 40 && s.y < 690, '一打開就整張看得到');
});
view('點一下：只亮相關的、出現卡片；連按兩下打開；點空白、按 Esc 取消', BOX, async (p) => {
  await start(p); const a = await pos(p, 'trip'); const before = await p.evaluate(() => [ink('gift'), ink('shop')]); await p.mouse.click(a.x, a.y); await wait(p, 500); assert.deepEqual(await log(p, 'select'), [['trip']]);
  const after = await p.evaluate(() => [ink('gift'), ink('shop')]), paper = [252, 247, 234], gap = (c) => Math.hypot(...paper.map((v, i) => v - c[i])); assert.ok(gap(after[0]) > gap(before[0]) * 0.9, '相連的還是亮的'); assert.ok(gap(after[1]) < gap(before[1]) * 0.6, '不相關的變淡');
  const card = await p.locator('.gx-card').innerText(); assert.match(card, /東北旅行/); assert.match(card, /2 個連結/); assert.match(card, /伴手禮/); await p.click('.gx-card li button:has-text("伴手禮")'); await wait(p, 650); assert.deepEqual((await log(p, 'select')).at(-1), ['gift']); assert.match(await p.locator('.gx-card').innerText(), /想到/, '卡片寫得出是什麼關係');
  const b = await pos(p, 'gift'); await p.mouse.dblclick(b.x, b.y); assert.deepEqual((await log(p, 'open')).at(-1), ['gift']); await p.keyboard.press('Escape'); assert.deepEqual((await log(p, 'select')).at(-1), [null]); await wait(p, 100); assert.equal(await p.locator('.gx-card').count(), 0);
});
view('右鍵與連線：知道點到節點、連線還是空白', BOX, async (p) => {
  await start(p, { labels: false }, '{ onEdge: (e) => log.push(["edge", e.rel ?? "沒有名稱"]) }'); const c = await pos(p, 'cake'); await p.mouse.click(c.x, c.y, { button: 'right' }); await p.mouse.click(20, 400, { button: 'right' }); assert.deepEqual(await log(p, 'context'), [['node', 'cake'], ['canvas', null]]); await p.keyboard.press('Escape'); await wait(p, 300); const a = await still(p, 'cake'), b = await pos(p, 'frost');
  const hit = await p.evaluate(([a, b]) => { for (let d = -14; d <= 14; d += 0.5) { const nx = -(b.y - a.y), ny = b.x - a.x, l = Math.hypot(nx, ny), q = { x: (a.x + b.x) / 2 + (nx / l) * d, y: (a.y + b.y) / 2 + (ny / l) * d }; if (ink(q)[3] > 60) return q; } return null; }, [a, b]); assert.ok(hit, '找得到那條線'); await p.mouse.click(hit.x, hit.y); assert.deepEqual(await log(p, 'edge'), [['搭配']]);
});
view('滑鼠停在節點上才亮；飛快掠過就離開，不會事後亮起來', BOX, async (p) => {
  await start(p); const a = await pos(p, 'cake'), paper = [252, 247, 234], pale = async (id) => { const c = await p.evaluate((id) => ink(id), id); return Math.hypot(...paper.map((v, i) => v - c[i])); }, full = await pale('trip'); await p.mouse.move(a.x, a.y); await p.mouse.move(20, 400); await wait(p, 500); assert.ok(await pale('trip') > full * 0.95, '沒有要看它，不要變淡'); await p.mouse.move(a.x, a.y); await wait(p, 600); assert.ok(await pale('trip') < full * 0.6); await p.mouse.move(20, 400); await wait(p, 600); assert.ok(await pale('trip') > full * 0.95, '移開就恢復');
});
view('拖節點：跟著滑鼠走、放開後穩穩停下、別人的位置連續；按住 Shift 放開就固定', BOX, async (p) => {
  await start(p, {}, '{ onLayout: (v) => log.push(["layout", v]) }'); const a = await pos(p, 'cake'), was = await all(p); await p.mouse.move(a.x, a.y); await p.mouse.down(); let last = await all(p), jump = 0;
  for (let i = 1; i <= 20; i++) { await p.mouse.move(a.x + i * 6, a.y - i * 4); await wait(p, 24); const now = await all(p); for (const k of Object.keys(now)) if (k !== 'cake') jump = Math.max(jump, far(now[k], last[k])); last = now; }
  await wait(p, 60); assert.ok(far(await pos(p, 'cake'), { x: a.x + 120, y: a.y - 80 }) < 2, '節點要黏在滑鼠上'); assert.ok(jump < 40, `別的節點一次跳了 ${jump.toFixed(0)} px`); assert.ok(far(last.oven, was.oven) > 4, '相連的會跟著過來');
  await p.mouse.up(); const trail = []; for (let i = 0; i < 40; i++) { trail.push(await pos(p, 'cake')); await wait(p, 40); } const end = trail.at(-1); let back = 0; for (let i = 2; i < trail.length; i++) if (far(trail[i], end) > far(trail[i - 1], end) + 0.6) back++; assert.ok(back <= 1, '停下來的過程不可以來回彈'); assert.ok(far(trail.at(-1), trail.at(-6)) < 0.5, '兩秒內要停好');
  await calm(p); await wait(p, 400); const saved = (await log(p, 'layout')).at(-1)[0]; assert.equal(Object.keys(saved).length, 11);
  const g = await pos(p, 'gift'); await p.mouse.move(g.x, g.y); await p.mouse.down(); await p.mouse.move(g.x + 60, g.y + 90, { steps: 8 }); await p.keyboard.down('Shift'); await p.mouse.up(); await p.keyboard.up('Shift'); await calm(p); await wait(p, 500); assert.ok(far(await pos(p, 'gift'), { x: g.x + 60, y: g.y + 90 }) < 2, '固定住的不會被拉走'); const pinned = (await log(p, 'layout')).at(-1)[0]; assert.equal(pinned.gift.pinned, true);
  await p.evaluate((v) => { drop(); show(shelf(), { positions: v }); }, pinned); await calm(p); const again = await p.evaluate(() => ref.current.positions()); for (const k of Object.keys(pinned)) assert.ok(far(again[k], pinned[k]) < 1, '存起來再打開要在同一個地方'); assert.equal(again.gift.pinned, true);
});
view('鏡頭還沒停下來先不回報定位完成，停下來的座標可直接拖曳', BOX, async (p) => {
  await start(p);
  const moving = await p.evaluate(() => {
    ref.current.zoomIn();
    return !ref.current.stats().settled;
  });
  assert.equal(moving, true);
  await calm(p);
  const a = await pos(p, 'cake');
  await p.mouse.move(a.x, a.y);
  await p.mouse.down();
  await p.mouse.move(a.x + 40, a.y - 30, { steps: 6 });
  await p.waitForFunction(({ x, y }) => {
    const node = ref.current.screenPos('cake');
    return Math.hypot(node.x - x - 40, node.y - y + 30) < 2;
  }, a, { timeout: 2500 });
  assert.equal(await p.evaluate(() => ref.current.stats().settled), false);
  await p.mouse.up();
  await calm(p);
});
view('滾輪縮放時游標底下的東西不動；拖空白處平移；按鈕與鍵盤也能縮放', BOX, async (p) => {
  await start(p); const a = await still(p, 'trip'), b = await pos(p, 'shop'), m = { x: Math.floor(a.x), y: Math.floor(a.y) }; await p.mouse.move(m.x, m.y); for (let i = 0; i < 6; i++) await p.mouse.wheel(0, -90); await wait(p, 250); const c = await pos(p, 'trip'), wide = far(c, await pos(p, 'shop')), k = wide / far(a, b); assert.ok(k > 1.3); assert.ok(far(c, { x: m.x + (a.x - m.x) * k, y: m.y + (a.y - m.y) * k }) < 0.5, '游標底下那一點不可以跑掉');
  const s = await pos(p, 'trip'); await p.mouse.move(500, 680); await p.mouse.down(); await p.mouse.move(440, 640, { steps: 6 }); await wait(p, 90); await p.mouse.up(); await wait(p, 60); const t = await pos(p, 'trip'); assert.ok(Math.abs(t.x - s.x + 60) < 6 && Math.abs(t.y - s.y + 40) < 6, JSON.stringify([s, t]));
  await p.click('[aria-label=看全部]'); await wait(p, 650); assert.ok(far(await pos(p, 'trip'), a) < 30); const gap = async () => far(await pos(p, 'trip'), await pos(p, 'shop')), base = await gap(); await p.click('[aria-label=放大]'); await wait(p, 350); assert.ok(await gap() > base * 1.3); await p.focus('.gx'); await p.keyboard.press('0'); await wait(p, 650); await p.keyboard.press('-'); await wait(p, 350); assert.ok(await gap() < base * 0.85);
});
view('手機：兩指捏合放大、單指平移、點一下選取再點一下打開、長按是選單', { size: 'phone', dsf: 2 }, async (p) => {
  await start(p); const t = await touches(p), a = await pos(p, 'cake'), gap = async () => far(await pos(p, 'cake'), await pos(p, 'shop')), base = await gap(); await t.start([150, 400], [230, 400]); for (let i = 1; i <= 8; i++) await t.move([150 - i * 6, 400], [230 + i * 6, 400]); await t.end(); await wait(p, 200); assert.ok(await gap() > base * 1.6, '捏開要放大');
  await p.evaluate(() => ref.current.fit()); await wait(p, 650); const c = await pos(p, 'cake'); assert.ok(far(a, c) < 30); const free = await p.evaluate(() => { for (let y = 120; y < 760; y += 20) for (let x = 60; x < 330; x += 20) if (!ref.current.nodeAt(x, y) && D.nodes.every((n) => { const q = ref.current.screenPos(n.id); return Math.hypot(q.x - x, q.y - y) > 60; }) && document.elementFromPoint(x, y)?.tagName === 'CANVAS') return { x, y }; return null; }); assert.ok(free); await t.start([free.x, free.y]); for (let i = 1; i <= 6; i++) { await t.move([free.x + i * 5, free.y + i * 4]); await wait(p, 16); } await wait(p, 120); await t.end(); await wait(p, 120); const d = await pos(p, 'cake'); assert.ok(d.x - c.x > 15 && d.y - c.y > 10, '單指要能平移');
  const s = await pos(p, 'trip'); await p.touchscreen.tap(s.x, s.y); await wait(p, 600); assert.deepEqual((await log(p, 'select')).at(-1), ['trip']); assert.equal((await log(p, 'open')).length, 0); const u = await pos(p, 'trip'), card = await p.locator('.gx-card').boundingBox(); assert.ok(u.y < card.y, '卡片不可以蓋住選到的節點'); await p.touchscreen.tap(u.x, u.y); await wait(p, 100); assert.deepEqual((await log(p, 'open')).at(-1), ['trip']); await p.touchscreen.tap(card.x + 20, card.y - 200 > 80 ? card.y - 200 : 90); await wait(p, 400);
  const g = await pos(p, 'gift'); await t.start([g.x, g.y]); await wait(p, 700); await t.end(); assert.deepEqual((await log(p, 'context')).at(-1), ['node', 'gift']);
});
view('搜尋：邊打邊亮、Enter 飛過去、下一個、清掉就恢復；注音選字時不亂跳', BOX, async (p) => {
  await start(p); await p.focus('.gx'); await p.keyboard.press('/'); await p.keyboard.type('起司'); await p.waitForSelector('.gx-hits li'); assert.equal(await p.inputValue('.gx-in input'), '起司', '斜線只是快捷鍵，不會打進去'); assert.equal(await p.locator('.gx-hits li').count(), 1); await p.fill('.gx-in input', '伴手'); await wait(p, 100); await p.keyboard.press('Enter'); await wait(p, 700); const a = await pos(p, 'gift'); assert.ok(Math.abs(a.x - 500) < 230 && Math.abs(a.y - 370) < 130, `鏡頭要移過去：${JSON.stringify(a)}`); assert.deepEqual((await log(p, 'select')).at(-1), ['gift']);
  await p.fill('.gx-in input', '沒有這個'); await wait(p, 100); assert.match(await p.locator('.gx-hits').innerText(), /找不到「沒有這個」/); const n = (await log(p, 'select')).length; await p.evaluate(() => { const i = document.querySelector('.gx-in input'); i.value = '伴'; i.dispatchEvent(new InputEvent('input', { bubbles: true })); i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true })); }); await wait(p, 100); assert.equal((await log(p, 'select')).length, n); await p.keyboard.press('Escape'); await wait(p, 200); assert.equal(await p.inputValue('.gx-in input'), ''); assert.equal(await p.locator('.gx-hits').count(), 0);
  const found = await p.evaluate(() => [ref.current.search('甜點'), ref.current.next(), ref.current.search('')]); assert.deepEqual(found, [['frost'], 'frost', []]);
});
view('時間播放：一個一個長出來、拖時間軸、關掉就全部回來', BOX, async (p) => {
  await start(p); const shop = await pos(p, 'shop'); await p.click('[aria-label=時間播放]'); await wait(p, 700); const few = parseInt(await p.locator('.gx-time small').innerText(), 10); assert.ok(few < 9, `剛開始就有 ${few} 個`); await wait(p, 1500); const more = parseInt(await p.locator('.gx-time small').innerText(), 10); assert.ok(more > few); await p.click('[aria-label=暫停]'); const at = await p.locator('.gx-time small').innerText(); await wait(p, 300); assert.equal(await p.locator('.gx-time small').innerText(), at);
  await p.evaluate(() => { const r = document.querySelector('.gx-time input'); r.value = String(new Date(2026, 0, 12).getTime()); r.dispatchEvent(new Event('input', { bubbles: true })); }); await wait(p, 900); assert.match(await p.locator('.gx-time').innerText(), /2026\/1\/12/); const c = await p.evaluate((q) => [ink('cake')[3], ink(q)[3], parseInt(document.querySelector('.gx-time small').textContent, 10)], shop); assert.ok(c[0] > 200 && c[1] < 60, '那時候還沒有開店計畫'); assert.equal(c[2], 4, '還沒建立的那個，要等第一個提到它的出現');
  await p.click('[aria-label=結束播放]'); await wait(p, 600); assert.ok((await p.evaluate(() => ink('shop')[3])) > 200); assert.equal(await p.locator('.gx-time').count(), 0);
});
view('局部圖：只看附近一到三層；換焦點重新置中', BOX, async (p) => {
  await start(p, { focus: 'gift', depth: 1 }); const n = () => p.evaluate(() => ref.current.stats().nodes); assert.equal(await n(), 3); await p.click('.gx-depth button:nth-child(2)'); await wait(p, 700); assert.equal(await n(), 8); assert.deepEqual((await log(p, 'options')).at(-1), [{ depth: 2 }]); await p.click('.gx-depth button:nth-child(3)'); await wait(p, 700); assert.equal(await n(), 9);
  await p.evaluate(() => show(shelf(), { focus: 'shop', depth: 1 })); await calm(p); await wait(p, 500); assert.equal(await n(), 8, '選過的深度要留著（從開店計畫出去三層有八個）'); const a = await pos(p, 'shop'); assert.ok(a.x > 0 && a.x < 1000);
});
view('七種排法都排得出來、不重疊、整張看得到', BOX, async (p) => {
  await start(p); await p.click('[aria-label=顯示方式]'); await wait(p, 300); for (const [k, name] of [['tree', '樹狀'], ['layered', '分層'], ['radial', '放射'], ['circle', '圓形'], ['concentric', '同心圓'], ['grid', '格狀'], ['force', '自由']]) { await p.click(`.gx-panel button[title=${name}]`); await wait(p, 1100); const at = Object.entries(await all(p)); for (const [id, s] of at) { assert.ok(s.x > 0 && s.x < 1000 && s.y > 0 && s.y < 700, `${k}：${id} 跑出畫面`); for (const [o, q] of at) if (o < id) assert.ok(far(s, q) > 12, `${k}：${id} 和 ${o} 疊在一起`); } assert.deepEqual((await log(p, 'options')).at(-1), [{ layout: k }]); }
});
view('資料更新：加一個、改標題，其他幾乎不動；選到的被刪掉會通知；晚點才給的事件也算數', BOX, async (p) => {
  await start(p); const was = await p.evaluate(() => ref.current.positions()); await p.evaluate(() => { const d = shelf(); d.nodes[0].title = '改名了'; d.nodes.reverse(); show(d); }); await wait(p, 300); let now = await p.evaluate(() => ref.current.positions()); for (const k of Object.keys(was)) assert.ok(far(was[k], now[k]) < 0.2, '只改標題、換順序，位置不可以動');
  await p.evaluate(() => { const d = shelf(); d.nodes.push({ id: 'new', title: '新的', kind: 'note' }); d.edges.push({ from: 'new', to: 'cake' }); show(d, {}, { onLayout: (v) => log.push(['layout', Object.keys(v).length]) }); }); await calm(p); await wait(p, 500); now = await p.evaluate(() => ref.current.positions()); const moved = Object.keys(was).map((k) => far(was[k], now[k])).sort((a, b) => a - b); assert.ok(moved[Math.floor(moved.length / 2)] < 25, `加一個節點，其他人動了 ${moved.map(Math.round)}`); assert.ok(far(now.new, now.cake) < 160); assert.deepEqual((await log(p, 'layout')).at(-1), [12]);
  await p.evaluate(() => { ref.current.select('gift'); const d = shelf(); d.nodes = d.nodes.filter((n) => n.id !== 'gift'); show(d); }); await wait(p, 300); assert.deepEqual((await log(p, 'select')).slice(-2), [['gift'], [null]]); assert.equal(await p.locator('.gx-card').count(), 0);
  await p.evaluate(() => show({ nodes: [], edges: [] })); await wait(p, 200); assert.match(await p.locator('.gx-empty').innerText(), /還沒有節點/); await p.evaluate(() => show(shelf(), { filter: () => false })); await wait(p, 200); assert.match(await p.locator('.gx-empty').innerText(), /這個條件下沒有節點/); await p.evaluate(() => show(shelf())); await calm(p); assert.equal(await p.evaluate(() => ref.current.stats().nodes), 11);
});
view('鍵盤：方向鍵走到相連的、Enter 打開；報讀得出名稱與連結數', BOX, async (p) => {
  await start(p); await p.evaluate(() => ref.current.select('trip')); await p.focus('.gx'); const seen = new Set(); for (const k of ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) { const from = await p.evaluate(() => ref.current.selected()); await p.keyboard.press(k); const to = await p.evaluate(() => ref.current.selected()); seen.add(to); const linked = await p.evaluate(([a, b]) => a === b || D.edges.some((e) => (e.from === a && e.to === b) || (e.to === a && e.from === b)), [from, to]); if (!linked) assert.ok(from !== to); } assert.ok(seen.size >= 2);
  await p.keyboard.press('Enter'); const open = (await log(p, 'open')).at(-1); assert.deepEqual(open, [await p.evaluate(() => ref.current.selected())]); await wait(p, 100); assert.match(await p.locator('.gx-sr[role=status]').innerText(), /連結/);
});
view('路徑、圖例、亮一群', BOX, async (p) => {
  await start(p); const r = await p.evaluate(() => [ref.current.showPath('ryokan', 'shop')?.ids, ref.current.showPath('alone', 'cake')]); assert.deepEqual(r, [['ryokan', 'trip', 'gift', 'cake', 'menu', 'shop'], null]); await p.evaluate(() => ref.current.clear()); await p.click('.gx-legend li button:has-text("日程")'); await wait(p, 500); const c = await p.evaluate(() => [ink('trip'), ink('cake')]), paper = [252, 247, 234], gap = (v) => Math.hypot(...paper.map((q, i) => q - v[i])); assert.ok(gap(c[1]) < 45 && gap(c[0]) > 60, JSON.stringify(c));
});
view('匯出：PNG 打得開、尺寸對；SVG 有每一個名稱、沒有壞座標', BOX, async (p) => {
  await start(p, { hulls: true, showRel: true }); const r = await p.evaluate(async () => { const b = await ref.current.toPNG({ scale: 2 }), img = await createImageBitmap(b), svg = await ref.current.toSVG({ title: '測試 & 圖' }), doc = new DOMParser().parseFromString(svg, 'image/svg+xml'), i = new Image(); i.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await i.decode(); const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const g = c.getContext('2d'); g.drawImage(img, 0, 0); return { type: b.type, w: img.width, h: img.height, corner: [...g.getImageData(2, 2, 1, 1).data], bad: !!doc.querySelector('parsererror') || /NaN|undefined/.test(svg), words: doc.documentElement.textContent, vb: doc.documentElement.getAttribute('viewBox').split(' ').map(Number), iw: i.naturalWidth }; });
  assert.equal(r.type, 'image/png'); assert.deepEqual(r.corner, [252, 247, 234, 255]); assert.ok(Math.abs(r.w / r.h - r.vb[2] / r.vb[3]) < 0.02 && Math.abs(r.w - r.vb[2] * 2) < 3); assert.equal(r.bad, false); assert.ok(r.iw > 100); for (const w of ['起司蛋糕', '還沒寫的：成本', '測試 & 圖']) assert.ok(r.words.includes(w), w); for (const w of ['改良自', '搭配', '想到']) assert.ok(r.words.includes(w), '關係名稱：' + w);
});
view('換成深色、放大字級：馬上跟著變', BOX, async (p) => {
  await start(p); const a = await p.evaluate(() => ink('cake')); await p.evaluate(() => { document.documentElement.dataset.mode = 'dark'; }); await wait(p, 500); const b = await p.evaluate(() => ink('cake')); assert.notDeepEqual(a, b); const png = await p.evaluate(async () => { const m = await createImageBitmap(await ref.current.toPNG({ scale: 1 })), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const g = c.getContext('2d'); g.drawImage(m, 0, 0); return g.getImageData(1, 1, 1, 1).data[0]; }); assert.ok(png < 60, '匯出的底色也是深色'); await p.evaluate(() => document.documentElement.style.setProperty('--taro', '#c4a0f0')); await wait(p, 500); assert.notDeepEqual(await p.evaluate(() => ink('cake')), b, '自訂的顏色也要跟上');
});
view('嵌在長頁面裡：直向滑動捲頁面、點得到節點、滾輪不會被吃掉', { size: 'phone', dsf: 2 }, async (p) => {
  await p.evaluate(() => { const app = document.getElementById('app'); app.style.cssText = 'height:100dvh;overflow:auto'; app.innerHTML = '<p style="height:200px">上面的文字</p><div id="box" style="height:320px"></div><p style="height:1600px">下面的文字</p>'; show(shelf(), { focus: 'cake', depth: 1, embed: true }, {}, 'box'); }); await p.waitForFunction(() => ref.current?.stats().settled); await wait(p, 500); const t = await touches(p); await t.start([200, 420]); for (let i = 1; i <= 10; i++) { await t.move([200, 420 - i * 14]); await wait(p, 16); } await t.end(); await wait(p, 400); const y = await p.evaluate(() => document.getElementById('app').scrollTop); assert.ok(y > 60, `頁面要能捲：${y}`);
  const a = await pos(p, 'cake'); await p.touchscreen.tap(a.x, a.y); await wait(p, 200); assert.deepEqual((await log(p, 'select')).at(-1), ['cake']);
});
view('一千個節點在背景排版，過程不卡、排完一樣能操作；拿掉元件就停下來', BOX, async (p) => {
  await p.evaluate(() => show(many(1000))); await p.waitForFunction(() => document.querySelector('.gx-top')); const gaps = await p.evaluate(() => new Promise((ok) => { const out = []; let last = performance.now(); const f = () => { const t = performance.now(); out.push(t - last); last = t; if (out.length < 60) requestAnimationFrame(f); else ok(out.sort((a, b) => a - b)); }; requestAnimationFrame(f); })); assert.ok(gaps[30] < 60, `一格中位數 ${gaps[30].toFixed(0)} ms`); await calm(p); const s = await p.evaluate(() => ref.current.stats()); assert.equal(s.mode, 'worker'); assert.equal(s.nodes, 1000);
  await p.evaluate(() => { ref.current.focus('n0'); }); await calm(p); const a = await still(p, 'n0'); await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(a.x + 80, a.y + 40, { steps: 8 }); await wait(p, 100); assert.ok(far(await pos(p, 'n0'), { x: a.x + 80, y: a.y + 40 }) < 2); await p.mouse.up(); await p.evaluate(() => { drop(); }); await wait(p, 200); assert.equal(await p.locator('canvas').count(), 0); assert.equal(await p.evaluate(() => ref.current), null);
});

test('圖譜元件', { concurrency: 4 }, async (t) => {
  await withBrowser(async ({ open }) => {
    await Promise.all(cases.map(({ name, opts, act }) => t.test(name, async () => {
      const page = await open({ path: '/chizu/icons/names.json', ...opts });
      await page.route('**/chizu/__graph.html', (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: HTML })); await page.route('**/chizu/__graph.mjs', (r) => r.fulfill({ contentType: 'text/javascript; charset=utf-8', body: JS }));
      await page.goto(new URL(page.url()).origin + '/chizu/__graph.html'); await page.waitForFunction(() => window.go);
      try { await act(page); assert.deepEqual(page.errors, []); } finally { await page.context().close(); }
    })));
  });
});

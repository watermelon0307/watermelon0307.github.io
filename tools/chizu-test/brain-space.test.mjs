// 立體地圖：排法穩定、轉得動、找得到、鍵盤能用、看不見就停；打不開時留在平面並說明。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { layout3 } from '../../chizu/modules/brain/space-layout.mjs';

const far = (p, i, j) => Math.hypot(p[i * 3] - p[j * 3], p[i * 3 + 1] - p[j * 3 + 1], p[i * 3 + 2] - p[j * 3 + 2]);
function graph(n, m, seed = 7) {
  let s = seed; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, from = [], to = [];
  for (let k = 0; k < m; k++) { const a = Math.floor(R() * n), b = Math.floor(R() * R() * n); if (a !== b) { from.push(a); to.push(b); } }
  return { ids: Array.from({ length: n }, (_, i) => 'n' + i), from, to, group: Array.from({ length: n }, (_, i) => i % 5) };
}

test('同一份資料每次排出一樣的位置；連在一起的比較近，也不會疊在一起', () => {
  const g = graph(200, 260), a = layout3(g), b = layout3(g); assert.deepEqual([...a], [...b]);
  const linked = g.from.reduce((sum, x, k) => sum + far(a, x, g.to[k]), 0) / g.from.length; let all = 0, n = 0, closest = Infinity; for (let i = 0; i < 200; i++) for (let j = i + 1; j < 200; j++) { const d = far(a, i, j); all += d; n++; closest = Math.min(closest, d); }
  assert.ok(linked < (all / n) * 0.62, `相連的平均 ${linked.toFixed(0)}，全部平均 ${(all / n).toFixed(0)}`); assert.ok(closest > 15, `最近的兩個只隔 ${closest.toFixed(1)}`);
});
test('多了一則：原本的只動一點點，新的就在它連到的旁邊；沒有東西、只有一則也排得出來', () => {
  const g = graph(200, 260), a = layout3(g), before = Object.fromEntries(g.ids.map((id, i) => [id, [...a.slice(i * 3, i * 3 + 3)]])), more = { ...g, ids: [...g.ids, 'new'], from: [...g.from, 200], to: [...g.to, 3], group: [...g.group, 0] }, b = layout3(more, before);
  let size = 0, moved = 0; for (let i = 0; i < 200; i++) { size = Math.max(size, Math.hypot(...a.slice(i * 3, i * 3 + 3))); moved = Math.max(moved, Math.hypot(a[i * 3] - b[i * 3], a[i * 3 + 1] - b[i * 3 + 1], a[i * 3 + 2] - b[i * 3 + 2])); }
  assert.ok(moved < size * 0.35, `動了 ${moved.toFixed(0)}，整張 ${size.toFixed(0)}`); assert.ok(far(b, 200, 3) < 110); assert.equal(layout3({ ids: [], from: [], to: [] }).length, 0); assert.deepEqual([...layout3({ ids: ['a'], from: [], to: [] })].map(Math.round), [0, 0, 0]);
});
test('很多則時用分格的算法，結果一樣散得開', () => { const g = graph(1700, 2600), t = performance.now(), p = layout3(g); assert.ok(performance.now() - t < 20000); let closest = Infinity; for (let i = 0; i < 120; i++) for (let j = 0; j < 1700; j++) if (i !== j) closest = Math.min(closest, far(p, i, j)); assert.ok(closest > 8, String(closest)); });

// 把元件直接放在頁面上：n 個節點，每個都有名字
const mount = (page, n, m) => page.evaluate(async ([n, m]) => {
  const { html, render } = await import('/chizu/core/lib.mjs'), { MapBox } = await import('/chizu/modules/brain/map-box.mjs'); let s = 11; const R = () => (s = (s * 16807) % 2147483647) / 2147483647, W = window;
  const nodes = Array.from({ length: n }, (_, i) => ({ id: 'n' + i, title: `第 ${i} 則筆記`, kind: ['note', 'task', 'event', 'project'][i % 4], group: 'g' + (i % 6) })), edges = Array.from({ length: m }, () => ({ from: 'n' + Math.floor(R() * n), to: 'n' + Math.floor(R() * R() * n) }));
  const box = Object.assign(document.createElement('div'), { id: 'lab' }); box.style.cssText = 'position:fixed;inset:0;z-index:999;background:var(--bg)'; document.body.append(box); W.api = { current: null }; W.opened = []; W.space = true; Object.assign(W, { nodes, edges });
  W.draw = () => render(html`<${MapBox} space=${W.space} onSpace=${(v) => { W.space = v; W.draw(); }} nodes=${W.nodes} edges=${W.edges} handle=${W.api} options=${{ colorBy: 'auto', cluster: 0.35 }} onOpen=${(x) => W.opened.push(x.id)} label="測試" />`, box); W.draw();
}, [n, m]);
const stats = (page) => page.evaluate(() => window.api.current.stats()), ready = (page) => page.waitForFunction(() => window.api.current?.stats?.().space && window.api.current.stats().frames > 2, null, { timeout: 40000 });

test('轉、縮放、找、走訪、打開、只看周圍、切回平面', { timeout: 120000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today', reduced: true }); await page.waitForSelector('html[data-ready]'); await mount(page, 60, 90); await ready(page);
  const was = await stats(page); assert.equal(was.drift, false, '少一點動畫時不自己轉'); await page.waitForFunction(() => !window.api.current.stats().moving);
  await page.mouse.move(700, 600); await page.mouse.down(); await page.mouse.move(860, 560, { steps: 5 }); await page.mouse.up(); const turned = await stats(page); assert.ok(Math.abs(turned.yaw - was.yaw) > 0.5, '拖曳會轉'); assert.notEqual(turned.pitch, was.pitch);
  await page.mouse.wheel(0, -300); await page.waitForTimeout(200); assert.ok((await stats(page)).dist < turned.dist, '滾輪會拉近');
  // 鍵盤：方向鍵轉、Tab 走訪、Enter 打開、Esc 之後 Tab 就離開
  await page.locator('.br-space').focus(); const y0 = (await stats(page)).yaw; await page.keyboard.press('ArrowRight'); assert.ok((await stats(page)).yaw > y0); await page.keyboard.press('Tab'); const first = await page.evaluate(() => window.api.current.selected()); assert.ok(first); await page.keyboard.press('Tab'); assert.notEqual(await page.evaluate(() => window.api.current.selected()), first);
  assert.match(await page.locator('.br-space > [role=status]').innerText(), /第 \d+ 則筆記/); await page.keyboard.press('Enter'); assert.equal((await page.evaluate(() => window.opened)).length, 1); await page.keyboard.press('Escape'); await page.keyboard.press('Tab'); assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('br-space')), false, '離得開');
  // 找：打字停下來就飛過去
  await page.locator('.br-space input[type=search]').fill('第 37 則'); await page.waitForFunction(() => { const p = window.api.current.screenPos('n37'), r = document.querySelector('.br-space').getBoundingClientRect(); return Math.abs(p.x - r.left - r.width / 2) < 40 && Math.abs(p.y - r.top - r.height / 2) < 60; }); await page.keyboard.press('Escape');
  // 點一下看卡片，再只看它周圍
  await page.evaluate(() => window.api.current.focus('n37')); const at = await page.evaluate(() => window.api.current.screenPos('n37')); await page.evaluate(() => window.api.current.select(null)); await page.mouse.click(at.x, at.y); await page.waitForSelector('.br-space .gx-card'); assert.match(await page.locator('.gx-card').innerText(), /第 37 則/);
  await page.getByRole('button', { name: '只看周圍' }).click(); await page.waitForFunction(() => window.api.current.stats().nodes < 30); await page.getByRole('button', { name: '看全部' }).first().click(); await page.waitForFunction(() => window.api.current.stats().nodes === 60);
  await page.locator('.br-flat button', { hasText: '平面' }).click(); await page.waitForFunction(() => !window.api.current?.stats().space); assert.equal(await page.locator('.br-space').count(), 0); assert.deepEqual(page.errors, []);
}));
test('一千個節點：手機大小也跟得上；捲出畫面就停', { timeout: 150000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', dsf: 2, path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]'); const cpu = await page.context().newCDPSession(page); await cpu.send('Emulation.setCPUThrottlingRate', { rate: 4 }); await mount(page, 1000, 1600); await ready(page); await page.waitForTimeout(4000); const s = await stats(page);
  console.log(`一千個節點（處理器放慢四倍）：排位置 ${Math.round(s.layoutMs)} 毫秒，每一格算 ${s.paintMs.toFixed(1)} 毫秒`); assert.ok(s.paintMs < 30, `每一格要 ${s.paintMs} 毫秒`); assert.equal(s.drift, true); assert.ok(s.moving);
  await cpu.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await page.evaluate(() => { document.querySelector('#lab').style.transform = 'translateY(5000px)'; }); await page.waitForFunction(() => !window.api.current.stats().moving); const frames = (await stats(page)).frames; await page.waitForTimeout(500); assert.equal((await stats(page)).frames, frames, '看不見還在畫');
  await page.evaluate(() => { document.querySelector('#lab').style.transform = ''; }); await page.waitForFunction((n) => window.api.current.stats().frames > n + 3, frames); assert.deepEqual(page.errors, []);
}));
test('瀏覽器沒有 3D 繪圖：留在平面，說一句原因', { timeout: 60000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/#/today', init: () => { const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, ...a) { return /webgl/.test(kind) ? null : get.call(this, kind, ...a); }; } });
  await page.waitForSelector('html[data-ready]'); await mount(page, 20, 24); await page.waitForSelector('.br-flat p'); assert.match(await page.locator('.br-flat p').innerText(), /3D 繪圖.*平面/); assert.equal(await page.locator('.br-flat .is-on').innerText(), '平面'); await page.waitForFunction(() => window.api.current?.stats().nodes === 20); assert.deepEqual(page.errors, []);
}));
test('還在排的時候又多了一批（剛同步、剛匯入）：每一則都有位置，不會整張空白', { timeout: 90000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/today' }); await page.waitForSelector('html[data-ready]'); await mount(page, 5, 4); await ready(page);
  await page.evaluate(async () => { for (const n of [6, 700, 760, 820]) { window.nodes = Array.from({ length: n }, (_, i) => ({ id: 'n' + i, title: `第 ${i} 則筆記`, kind: 'note' })); window.edges = Array.from({ length: n }, (_, i) => ({ from: 'n' + i, to: 'n' + ((i * 7) % n) })); window.draw(); await new Promise((r) => setTimeout(r, 12)); } });
  await page.waitForFunction(() => Object.keys(window.api.current.positions()).length === 820 && Object.values(window.api.current.positions()).some((p) => p.some((x) => x)), null, { timeout: 40000 }); await page.waitForTimeout(900);
  assert.equal(await page.evaluate(() => Object.values(window.api.current.positions()).flat().filter((x) => !Number.isFinite(x)).length), 0); assert.deepEqual(page.errors, []);
}));

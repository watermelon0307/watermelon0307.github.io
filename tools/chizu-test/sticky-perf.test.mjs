// 一千張便利貼：平移、縮放時每一格花多少時間（印出來給人看）
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

test('一千張同時在牆上，平移和縮放都順', async () => {
  await withBrowser(async ({ open }) => {
    const page = await open({ size: 'desktop', path: '/chizu/#/sticky' }); await page.waitForFunction(() => window.__wall?.surface, null, { timeout: 9000 });
    await page.evaluate(async () => { const m = await import('/chizu/modules/sticky/data.mjs'), { store } = await import('/chizu/core/store.mjs'), { PAPERS } = await import('/chizu/modules/sticky/look.mjs'), say = ['買牛奶', '角色的夏天服裝，先找十張參考圖再挑', '[ ] 草稿\n[x] 線稿\n[ ] 上色', '週五前把報價寄出去', '漂在天上的燈塔，每一層是一段回憶']; store.tx('一千張', () => { for (let i = 0; i < 1000; i++) m.createSticky({ content: say[i % 5] + ' ' + i, color: PAPERS[i % 7][0], x: (i % 40) * 226, y: Math.floor(i / 40) * 226, due: i % 3 ? null : '2027-01-01', r: (i % 5) - 2 }); }); });
    await page.waitForFunction(() => window.__wall.surface.getDoc().nodes.length === 1000); const cdp = await page.context().newCDPSession(page); await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });     // 算 CPU 時間，不受同一台機器上別的程式影響
    const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
    const run = async (name, zoom, step) => {
      await page.evaluate((z) => { const s = window.__wall.surface; if (z) s.setView({ ...s.view, zoom: z }); else s.fit(undefined, { animate: false, ms: 0 }); }, zoom); await page.waitForTimeout(700); const a = await metrics();
      const f = await page.evaluate((step) => new Promise((done) => { const el = window.__wall.surface.el, r = el.getBoundingClientRect(), t = []; let i = 0, last = performance.now(); const go = (now) => { t.push(now - last); last = now; if (i++ >= 90) return done(t.slice(2)); el.dispatchEvent(new WheelEvent('wheel', { bubbles: true, cancelable: true, clientX: r.left + 600, clientY: r.top + 420, ...(step === 'pan' ? { deltaX: 14, deltaY: i < 45 ? 9.5 : -9.5 } : { deltaY: i < 45 ? -12 : 12, ctrlKey: true }) })); requestAnimationFrame(go); }; requestAnimationFrame(go); }), step);
      const b = await metrics(), work = (b.TaskDuration - a.TaskDuration) * 1000 / 90, sorted = [...f].sort((x, y) => x - y), avg = f.reduce((x, y) => x + y, 0) / f.length, dom = await page.evaluate(() => window.__wall.surface.stats()); console.log(`${name}：每格主執行緒 ${work.toFixed(1)} ms，格與格平均 ${avg.toFixed(1)} ms，95% 在 ${sorted[Math.floor(f.length * 0.95)].toFixed(1)} ms 內（畫面上 ${dom.dom} 張是真的紙、${dom.boxes} 張是色塊）`); return work;
    };
    const all = await run('看整面牆（一千張）・平移', 0, 'pan'), far = await run('看整面牆・縮放', 0, 'zoom'), near = await run('放大到讀得到字・平移', 0.8, 'pan'); assert.ok(all < 14 && far < 16 && near < 14, `${all} ${far} ${near}`); assert.deepEqual(page.errors, []);
  });
});

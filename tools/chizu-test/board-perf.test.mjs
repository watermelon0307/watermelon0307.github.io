// 參考板的效能：三百張 1200 萬像素的照片放在同一塊板子上，平移、縮放要順，不能把每一張都解開。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const MANY = 300;
test(`${MANY} 張大圖同一塊板子：放得下、平移縮放順、沒有整張解開`, { timeout: 240000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop' });
  const id = await page.evaluate(async (many) => {
    const { blobs } = await import('/chizu/core/blobs.mjs'), { newBoard, boxFor } = await import('/chizu/modules/board/data.mjs'), { pack } = await import('/chizu/modules/board/pack.mjs'), { store } = await import('/chizu/core/store.mjs'), kinds = [];
    // 六種照片大小，各編一張；每一筆都是自己的檔案，瀏覽器沒辦法偷懶共用
    for (let k = 0; k < 6; k++) { const w = k % 2 ? 3000 : 4000, h = k % 2 ? 4000 : 3000, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'), p = g.createLinearGradient(0, 0, w, h); p.addColorStop(0, `hsl(${k * 60} 60% 45%)`); p.addColorStop(1, `hsl(${k * 60 + 80} 70% 75%)`); g.fillStyle = p; g.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { g.fillStyle = `hsla(${i * 37} 60% 50% / .5)`; g.fillRect((i * 997) % w, (i * 613) % h, 90, 60); } kinds.push({ w, h, blob: await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.8)) }); }
    const nodes = []; for (let i = 0; i < many; i++) { const s = kinds[i % 6], blobId = await blobs.put(s.blob, { name: `照片${i}.jpg` }); nodes.push({ id: 'n_' + i, type: 'image', ...boxFor(s.w, s.h), rot: 0, z: i + 1, style: {}, data: { blobId, alt: '照片 ' + i, nw: s.w, nh: s.h, bytes: s.blob.size, mime: 'image/jpeg' } }); }
    const at = pack(nodes, { mode: 'rows', gap: 12, ratio: 1.6 }), o = newBoard({ title: '很多照片' }); store.update(o.id, { doc: { nodes: nodes.map((n) => ({ ...n, ...at.get(n.id) })), edges: [] }, count: many }); return o.id;
  }, MANY);
  const T = Date.now(); await page.evaluate((h) => import('/chizu/core/router.mjs').then((m) => m.go(h)), '#/board/' + id);
  await page.waitForFunction((n) => window.__board?.pictures.length === n, MANY); await page.waitForTimeout(200); const opened = Date.now() - T;
  await page.waitForTimeout(6000);
  // 主執行緒每一格花多少時間（畫面更新率在測試機上量不準，量工作量才公平）
  const cost = (kind, zoom) => page.evaluate(async ([k, z]) => {
    const f = window.__board.surface, frame = () => new Promise((ok) => requestAnimationFrame(ok)); if (z) f.setView({ ...f.view, zoom: z }); else f.fit(undefined, { ms: 0, animate: false }); for (let i = 0; i < 40; i++) await frame();
    const v = f.view, times = []; for (let i = 0; i < 70; i++) { const t = performance.now(); f.setView(k === 'pan' ? { ...v, x: v.x + Math.sin(i / 9) * 500 / v.zoom } : { ...v, zoom: v.zoom * (1 + 0.6 * Math.abs(Math.sin(i / 14))) }); await frame(); const p = performance.now(); await new Promise((ok) => { const c = new MessageChannel(); c.port1.onmessage = ok; c.port2.postMessage(0); }); times.push(performance.now() - p); void t; } times.sort((a, b) => a - b); return { mid: times[35], slow: times[66] };
  }, [kind, zoom]);
  const all = await cost('pan'), zoom = await cost('zoom'), near = await cost('pan', 1.2);
  const seen = await page.evaluate(() => { const l = [...document.querySelectorAll('.cv-image img')]; return { mounted: document.querySelectorAll('.cv-image').length, big: l.filter((i) => i.naturalWidth > 2600).length, loaded: l.filter((i) => i.naturalWidth > 0).length }; });
  const r = (o) => `${o.mid.toFixed(1)}（慢的 ${o.slow.toFixed(1)}）`; console.log(`打開 ${opened} 毫秒；每格主執行緒：看全部平移 ${r(all)}、縮放 ${r(zoom)}、近看平移 ${r(near)} 毫秒；畫面上 ${seen.mounted} 張、載好 ${seen.loaded}、解開原圖的 ${seen.big}`);
  assert.ok(all.mid < 12 && zoom.mid < 16 && near.mid < 12, '每格要在 16 毫秒內'); assert.ok(seen.big <= 8, '看得到又需要的才用原圖');
  // 放很大：用原圖；整塊灰階、分類都還能用
  await page.evaluate(() => { const s = window.__board; s.focus(s.pictures[4].id); }); await page.waitForFunction(() => [...document.querySelectorAll('.cv-image img')].some((i) => i.naturalWidth >= 1200), null, { timeout: 240000 });
  await page.evaluate(() => window.__board.toggleGray()); assert.deepEqual(page.errors, []);
}));

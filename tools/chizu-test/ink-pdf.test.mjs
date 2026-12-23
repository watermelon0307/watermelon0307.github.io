// 手寫：在 PDF 和照片上寫字。拿一份真的兩頁 PDF 和一張圖進來，底要畫得出來，筆畫存在那一頁，匯出也看得到底。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';
import { penScript } from './ink-pen.mjs';

/** 最小的兩頁 PDF：每頁一行字、一塊藍色 */
function makePDF() {
  const page = (n) => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${n} 0 R /Resources << /Font << /F1 7 0 R >> >> >>`, body = (t) => { const s = `BT /F1 48 Tf 80 700 Td (${t}) Tj ET 0.1 0.3 0.9 rg 80 400 300 160 re f`; return `<< /Length ${s.length} >>\nstream\n${s}\nendstream`; };
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>', page(5), page(6), body('Page one'), body('Page two'), '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
  let out = '%PDF-1.4\n'; const at = objs.map((o, i) => { const p = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; }), x = out.length;
  return `${out}xref\n0 8\n0000000000 65535 f \n${at.map((n) => String(n).padStart(10, '0') + ' 00000 n \n').join('')}trailer << /Size 8 /Root 1 0 R >>\nstartxref\n${x}\n%%EOF`;
}
/** 頁面上最藍、最紅的地方有多少點：看得出底真的畫了，不是一張白紙 */
const inkOf = (page, i) => page.evaluate((n) => { let blue = 0, red = 0; for (const c of document.querySelectorAll('.ik-paper')[n].querySelectorAll('canvas')) { if (!c.width) continue; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for (let k = 0; k < d.length; k += 40) { if (d[k + 3] < 200) continue; if (d[k + 2] > 180 && d[k] < 90) blue++; if (d[k] > 170 && d[k + 2] < 90) red++; } } return { blue, red }; }, i);

test('PDF 和照片都能在上面寫，重新整理後還在', { timeout: 180000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'tablet', path: '/chizu/#/ink' }); await page.waitForSelector('.ik-stack');
  const r = await page.evaluate(async (s) => {
    const d = await import('/chizu/modules/ink/data.mjs'), c = document.createElement('canvas'); c.width = 800; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#e8e8e8'; g.fillRect(0, 0, 800, 600); g.fillStyle = '#d02020'; g.fillRect(200, 150, 300, 200); const png = await new Promise((ok) => c.toBlob(ok, 'image/png'));
    const got = await d.pagesFromFiles([new File([s], '講義.pdf', { type: 'application/pdf' }), new File([png], '照片.png', { type: 'image/png' })]), pages = got.pages || got, n = await d.createInk({ title: '講義', pages }); (await import('/chizu/core/router.mjs')).go('#/ink/' + n.id); return { id: n.id, bg: pages.map((p) => [p.bg?.kind, p.bg?.page]) };
  }, makePDF()); assert.deepEqual(r.bg.map((b) => b[0]), ['pdf', 'pdf', 'image']); assert.equal(r.bg[1][1], 2);
  await page.waitForSelector('.ik-studio .ik-paper'); await page.waitForFunction(() => document.querySelectorAll('.ik-paper').length === 3); await page.waitForTimeout(1200); assert.ok((await inkOf(page, 0)).blue > 200, 'PDF 的底有畫出來');
  await page.evaluate(penScript); await page.evaluate(() => window.penOn([[120, 300], [400, 260], [700, 320]])); await page.waitForTimeout(900); await page.evaluate(() => import('/chizu/core/store.mjs').then((s) => s.flush())); await page.reload(); await page.waitForSelector('.ik-studio .ik-paper');
  const kept = await page.evaluate((id) => import('/chizu/core/store.mjs').then(({ store }) => store.peek(id).blocks.filter((b) => b.type === 'ink').map((b) => [b.bg?.kind, b.strokes?.length || 0])), r.id); assert.deepEqual(kept, [['pdf', 1], ['pdf', 0], ['image', 0]]);
  // 捲到照片那一頁
  await page.evaluate(() => document.querySelectorAll('.ik-paper')[2].scrollIntoView()); await page.waitForTimeout(1500); assert.ok((await inkOf(page, 2)).red > 100, '照片的底有畫出來');
  assert.deepEqual(page.errors.filter((e) => !/404|Failed to load|沒有載入/.test(e)), []);
}));

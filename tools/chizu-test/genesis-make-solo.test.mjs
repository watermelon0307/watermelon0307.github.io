// 匯出的網頁真的打開來用：資料夾（放到網站上、離線）和單一檔案（直接點開）。記一筆、重新整理還在、不連到別的地方。
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, extname } from 'node:path';
import { withBrowser, SIZES } from './browser.mjs';
import { unzip } from '../../chizu/fmt/zip.mjs';

const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain' }, dir = mkdtempSync(join(tmpdir(), 'chizu-solo-'));
let ok = 0, bad = 0; const test = async (name, fn) => { try { await fn(); ok++; console.log('✔', name); } catch (e) { bad++; process.exitCode = 1; console.log('✖', name, '\n  ', String(e.stack || e).slice(0, 700)); } };

await withBrowser(async ({ browser, open }) => {
  const home = await open({ path: '/chizu/DEV.md' });
  const made = await home.evaluate(async () => {
    await (await import('/chizu/core/store.mjs')).ready; const { createApp } = await import('/chizu/modules/genesis/apps/act.mjs'), { build } = await import('/chizu/modules/genesis/publish/pack.mjs'), id = (await createApp({ idea: '動漫收藏館，記作品、評分' })).ids[0];
    const b64 = (b) => new Promise((done) => { const r = new FileReader(); r.onload = () => done(r.result.slice(r.result.indexOf(',') + 1)); r.readAsDataURL(b); }), zip = await build(id, 'pwa', {}), one = await build(id, 'html', {}); return { zip: await b64(zip.blob), html: await b64(one.blob), names: [zip.name, one.name] };
  });
  const files = unzip(new Uint8Array(Buffer.from(made.zip, 'base64'))), page = async (to, hits) => { const ctx = await browser.newContext({ ...SIZES.phone, locale: 'zh-TW', timezoneId: 'Asia/Taipei' }), p = await ctx.newPage(); p.setDefaultTimeout(9000); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e.stack || e).slice(0, 400))); p.on('console', (m) => m.type() === 'error' && p.errors.push(m.text().slice(0, 300))); p.on('request', (q) => { if (/^(?:https?|wss?):/.test(q.url()) && !q.url().startsWith(to)) hits.push(q.url()); }); await p.goto(to); await p.waitForSelector('.gn'); return p; };
  const useIt = async (p) => { await p.click('.gn button:has-text("新增作品")'); await p.fill('.gk-form input >> nth=0', '星空故事'); await p.click('.gk-form button[type=submit]'); await p.waitForFunction(() => document.querySelector('.gn').innerText.includes('星空故事')); await p.waitForTimeout(500); }, again = async (p) => { await p.reload(); await p.waitForFunction(() => document.querySelector('.gn')?.innerText.includes('星空故事')); };

  await test('網頁資料夾：打得開、記得住、離線也能用、不連別的地方', async () => {
    assert.deepEqual(made.names, ['動漫收藏館-網頁.zip', '動漫收藏館.html']); for (const f of ['index.html', 'manifest.webmanifest', 'sw.js', 'icon-512.png', '先看這裡.txt']) assert.ok(files[f], '少了 ' + f); assert.ok(!Object.keys(files).some((f) => f.endsWith('.mjs')), '很多網站空間不認得 .mjs');
    const miss = [], hits = [], srv = createServer((q, a) => { const f = files[decodeURIComponent(q.url.split('?')[0].slice(1)) || 'index.html']; if (!f) miss.push(q.url); a.writeHead(f ? 200 : 404, { 'content-type': (TYPE[extname(q.url.split('?')[0])] || 'text/html') + '; charset=utf-8' }); a.end(f); }); await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const p = await page(`http://127.0.0.1:${srv.address().port}/`, hits);
    await useIt(p); await again(p); await p.evaluate(() => navigator.serviceWorker.ready.then(() => 1)); await p.waitForTimeout(300); srv.closeAllConnections(); await new Promise((r) => srv.close(r)); await again(p); assert.deepEqual([p.errors, hits, miss.filter((u) => u !== '/favicon.ico')], [[], [], []]); await p.context().close();
  });
  await test('單一網頁檔：直接點開就能用，重新整理還在', async () => {
    const f = join(dir, 'one.html'), hits = []; writeFileSync(f, Buffer.from(made.html, 'base64')); const p = await page('file://' + f, hits); await useIt(p); await again(p); assert.equal(await p.title(), '動漫收藏館'); assert.deepEqual([p.errors, hits], [[], []]); await p.context().close();
  });
  await test('匯出的網頁檔和資料夾也能匯回來；不是應用的檔案會說清楚', async () => { const r = await home.evaluate(async ({ html, zip }) => { const { takeFile } = await import('/chizu/modules/genesis/publish/import.mjs'), bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0)); return [await takeFile(new File([bytes(html)], 'a.html')), await takeFile(new File([bytes(zip)], 'a.zip')), await takeFile(new File(['<p>嗨</p>'], 'b.html')), await takeFile(new File(['{壞掉'], 'c.json')), await takeFile(new File(['不是壓縮檔'], 'd.zip'))]; }, made); assert.deepEqual(r, [true, true, false, false, false]); });
  await test('匯出的檔案裡沒有金鑰、連線、助手的對話', () => { const spec = JSON.parse(Buffer.from(files['app.json']).toString('utf8')); assert.equal(spec.assistant, null); for (const k of ['granted', 'connections', 'helper']) assert.ok(!(k in spec), k); });
}).finally(() => rmSync(dir, { recursive: true, force: true }));
console.log(`${ok} 過、${bad} 沒過`); setTimeout(() => process.exit(process.exitCode || 0), 50);

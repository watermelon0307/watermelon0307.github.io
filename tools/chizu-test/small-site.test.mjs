// 個人網站：產生的檔案真的能打開、不帶出不該公開的東西、預覽跟著改、放上 GitHub 之前一定先給人看一遍
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { unzip } from '../../chizu/fmt/zip.mjs';
import { overflow, withBrowser } from './browser.mjs';

const HOST = 'https://site.example', JSONS = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
const MIME = { html: 'text/html', css: 'text/css', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', xml: 'application/xml', webmanifest: 'application/manifest+json', txt: 'text/plain' };
const setup = (page) => page.evaluate(async () => {
  const [{ store, ready }, { blobs }, D, { newBlock }] = await Promise.all(['core/store.mjs', 'core/blobs.mjs', 'modules/site/data.mjs', 'fmt/blocks.mjs'].map((p) => import('/chizu/' + p))); await ready; const b = (type, content, more) => ({ ...newBlock(type), content, ...more });
  // 照片裡藏一段拍攝資訊，之後要確定沒有跟著公開
  const photo = async (color, w, h) => { const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), x = c.getContext('2d'); x.fillStyle = color; x.fillRect(0, 0, w, h); const raw = new Uint8Array(await (await new Promise((r) => c.toBlob(r, 'image/jpeg'))).arrayBuffer()), tag = new TextEncoder().encode('Exif\0\0GPS-HOME-ADDRESS'), head = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, tag.length + 2, ...tag]); return blobs.put(new Blob([head, raw.slice(2)], { type: 'image/jpeg' }), { name: 'IMG_1.jpg' }); };
  const A = await photo('#5e8aa0', 2400, 1600), B = await photo('#c2764e', 900, 1200);
  const n1 = store.create('note', { title: '慢慢走的那個下午', tags: ['散文'], blocks: [b('paragraph', '想起[[離職計畫|那件事]]，還有[[為什麼我還在用紙筆]]。'), b('heading', '後來', { level: 1 }), b('image', '', { blobId: B, caption: '坡道' })] }), n2 = store.create('note', { title: '為什麼我還在用紙筆', tags: ['散文'], blocks: [b('paragraph', '螢幕上的字太容易刪掉了，紙上的猶豫會留著。')] }), n3 = store.create('note', { title: '離職計畫', blocks: [b('paragraph', '還沒有要告訴別人')] }), n4 = store.create('note', { title: '上鎖的', sealed: { v: 1 }, blocks: [] });
  const s = D.makeSite({ title: '起司 <script>alert(1)</script>', tagline: '拍照、寫字', author: '林起', about: '住在山邊的人。', email: 'a@example.com' }), cur = () => store.peek(s.id);
  D.addWorks(cur(), [{ title: '海邊的早晨', images: [{ blob: A, alt: '日出的海' }], summary: '只在日出前後按快門。', role: '攝影', tags: ['攝影'], text: '第一段。\n\n第二段。' }]); const added = D.addNotes(cur(), [n1.id, n2.id, n4.id, n1.id]); D.addLink(cur(), { title: '訪談', url: 'https://example.com/talk' });
  return { id: s.id, added, items: cur().items };
});
const build = (page, id, patch = {}) => page.evaluate(async ({ id, patch }) => {
  const [{ store }, { buildFiles }] = await Promise.all([import('/chizu/core/store.mjs'), import('/chizu/modules/site/export.mjs')]), r = await buildFiles({ ...store.peek(id), ...patch }, { base: 'https://site.example' });
  return { skipped: r.skipped, pages: r.pages.map((p) => p.slug), files: Object.fromEntries([...r.files].map(([k, v]) => [k, typeof v === 'string' ? { text: v } : { b64: btoa(Array.from(v, (c) => String.fromCharCode(c)).join('')) }])) };
}, { id, patch });
const body = (f) => (f.text !== undefined ? Buffer.from(f.text) : Buffer.from(f.b64, 'base64'));

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/site' }); await page.waitForFunction(() => 'ready' in document.documentElement.dataset, null, { timeout: 30000 }); page.setDefaultTimeout(9000);
  const S = await setup(page), made = await build(page, S.id), F = made.files, all = Object.entries(F).map(([k, f]) => [k, body(f)]);

  await test('網站的檔案齊全，沒公開的筆記名稱、照片裡的拍攝資訊都不會跟出去', () => {
    assert.equal(S.added, 2, '上鎖的筆記與重複的不會放進去'); for (const k of ['index.html', '404.html', 'style.css', 'site.js', 'sw.js', 'robots.txt', 'sitemap.xml', 'feed.xml', 'site.webmanifest', 'icon.svg', 'icon-180.png', 'og.png', '.nojekyll']) assert.ok(F[k], '少了 ' + k);
    assert.equal(made.pages.length, 3); assert.deepEqual(made.skipped, []); for (const [k, b] of all) { assert.ok(!b.includes('離職計畫'), k + ' 寫出了沒公開的筆記名稱'); assert.ok(!b.includes('GPS-HOME'), k + ' 帶出了拍攝資訊'); if (/\.(html|svg|xml)$/.test(k)) assert.ok(!b.includes('<script>alert'), k + ' 沒有跳脫'); }
    const h = F['index.html'].text; assert.match(h, /<html lang="zh-Hant-TW"/); assert.match(h, /property="og:image" content="https:\/\/site\.example\/og\.png"/); assert.match(h, /rel="canonical" href="https:\/\/site\.example\/"/); assert.match(h, /application\/ld\+json/); assert.match(h, /srcset="img\/\w+-s\.jpg 800w/); assert.match(F['sitemap.xml'].text, /<loc>https:\/\/site\.example\/p\//);
    const note = F[`p/${S.items[1].slug}.html`].text; assert.equal((note.match(/<h1[\s>]/g) || []).length, 1, '內文的大標題要往下降一級'); assert.match(note, new RegExp(`class="wiki" href="${S.items[2].slug}\\.html"`)); assert.match(note, /<span class="wiki">那件事<\/span>/);
  });

  // 把產生的檔案當成真的網站打開
  let now = F; const ctx = page.context();
  await ctx.route(HOST + '/**', (r) => { const k = decodeURIComponent(new URL(r.request().url()).pathname).slice(1) || 'index.html', f = now[k]; return f ? r.fulfill({ status: 200, contentType: MIME[k.split('.').pop()] || 'application/octet-stream', body: body(f) }) : r.fulfill({ status: 404, body: '' }); });
  const web = await ctx.newPage(), bad = []; web.on('pageerror', (e) => bad.push(e.message)); web.on('console', (m) => m.type() === 'error' && bad.push(m.text()));

  await test('八種設計在手機與電腦上都打得開：一個大標題、圖片有說明、不左右超出、沒有錯誤', async () => {
    for (const design of ['wall', 'cases', 'magazine', 'book', 'garden', 'museum', 'resume', 'card']) {
      now = (await build(page, S.id, { design })).files;
      for (const width of [390, 1280]) { await web.setViewportSize({ width, height: 800 }); for (const path of ['/', `/p/${S.items[1].slug}.html`]) { await web.goto(HOST + path); const r = await web.evaluate(() => ({ over: document.documentElement.scrollWidth - innerWidth, h1: document.querySelectorAll('h1').length, alt: [...document.images].filter((i) => !i.hasAttribute('alt')).length, main: !!document.querySelector('main#main') })); assert.deepEqual(r, { over: 0, h1: 1, alt: 0, main: true }, `${design} ${width} ${path}`); } }
    }
    assert.deepEqual(bad, []);
  });

  await test('知識庫可以搜尋，也看得到是哪一則提到它', async () => {
    now = (await build(page, S.id, { design: 'garden' })).files; await web.goto(HOST + '/'); await web.fill('#q', '猶豫'); await web.waitForSelector('#hits a'); assert.match(await web.innerText('#hits'), /為什麼我還在用紙筆/);
    await web.click('#hits a'); await web.waitForURL('**/p/*.html'); assert.match(await web.innerText('.bk'), /慢慢走的那個下午/); await web.fill('#q', '沒有這種東西'); await web.waitForFunction(() => document.getElementById('hits').textContent === '沒有找到'); await web.close();
  });

  await test('看過一次以後，沒有網路也打得開', async () => {
    const files = (await build(page, S.id)).files, srv = createServer((q, r) => { const k = decodeURIComponent(new URL(q.url, 'http://x').pathname).slice(1) || 'index.html', f = files[k]; r.writeHead(f ? 200 : 404, { 'content-type': MIME[k.split('.').pop()] || 'application/octet-stream' }); r.end(f ? body(f) : ''); }); await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
    const own = await ctx.browser().newContext(), p = await own.newPage(), base = `http://127.0.0.1:${srv.address().port}`; await p.goto(base + '/'); await p.evaluate(() => navigator.serviceWorker.ready.then((r) => new Promise((ok) => (r.active.state === 'activated' ? ok() : r.active.addEventListener('statechange', ok))))); srv.closeAllConnections?.(); await new Promise((ok) => srv.close(ok));
    await p.goto(`${base}/p/${S.items[0].slug}.html`); assert.match(await p.innerText('h1'), /海邊的早晨/); await p.goto(base + '/'); assert.match(await p.innerText('body'), /慢慢走的那個下午/); await own.close();
  });

  await test('預覽跟著改，按裡面的作品會換頁；換設計保留內容', async () => {
    await page.evaluate((id) => import('/chizu/core/router.mjs').then((m) => m.go('#/site/' + id)), S.id); const f = page.frameLocator('.si-pv iframe'); await f.getByText('只在日出前後').or(f.getByText('海邊的早晨')).first().waitFor();
    await page.getByRole('tab', { name: '資料' }).click(); await page.getByPlaceholder('拍照、寫字，把走過的地方留下來').fill('把走過的地方留下來'); await f.getByRole('heading', { name: '把走過的地方留下來' }).waitFor();
    await f.getByText('海邊的早晨').first().click(); await f.getByText('第二段。').waitFor(); await page.getByRole('tab', { name: '設計' }).click(); await page.getByRole('radio', { name: /案例/ }).click(); await f.getByText('角色').waitFor(); assert.equal(await page.evaluate((id) => import('/chizu/core/store.mjs').then((m) => m.store.peek(id).items.length), S.id), 4); assert.deepEqual(await overflow(page), []);
  });

  await test('下載的 zip 解開就是整個網站', async () => {
    await page.locator('.si-view header .cz-btn').click(); const [d] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: '下載網站' }).click()]); assert.match(d.suggestedFilename(), /\.zip$/); const got = await unzip(new Uint8Array(await readFile(await d.path()))), names = (got instanceof Map ? [...got.keys()] : Array.isArray(got) ? got.map((f) => f.name || f.path) : Object.keys(got)); for (const k of ['index.html', 'style.css', 'sw.js', 'og.png']) assert.ok(names.includes(k), k);
    await page.getByText('下載好了').waitFor(); await page.keyboard.press('Escape'); await page.locator('.si-pub').waitFor({ state: 'detached' });
  });

  // ── 假的 GitHub ──
  const gh = { blobs: 0, trees: [], pages: false, asked: [], files: ['index.html'] };
  await page.route('https://api.github.com/**', (r) => {
    const q = r.request(), p = new URL(q.url()).pathname, m = q.method(), j = m === 'GET' ? null : q.postDataJSON(), ok = (b, status = 200) => r.fulfill({ status, headers: JSONS, body: JSON.stringify(b) }); gh.asked.push(m + ' ' + p); assert.equal(q.headers().authorization, 'Bearer ghp_test_0123456789');
    if (p === '/user') return ok({ login: 'me' }); if (p === '/repos/me/site') return ok({ full_name: 'me/site', private: false, default_branch: 'main', has_pages: gh.pages, permissions: { push: true } });
    if (p === '/repos/me/site/pages') { if (m === 'POST') { gh.pages = j.source; return ok({}, 201); } return gh.pages ? ok({ html_url: 'https://me.github.io/site/', source: gh.pages }) : ok({ message: 'Not Found' }, 404); }
    if (p.startsWith('/repos/me/site/contents')) return ok(gh.files.map((name) => ({ name, type: 'file', sha: 'x' }))); if (p.endsWith('/git/ref/heads/main')) return ok({ object: { sha: 'c0' } }); if (p.includes('/git/commits/')) return ok({ tree: { sha: 't0' } });
    if (p.endsWith('/git/blobs')) return ok({ sha: 'b' + ++gh.blobs }, 201); if (p.includes('/git/trees/')) return ok({ tree: gh.files.map((path) => ({ path })) }); if (p.endsWith('/git/trees')) { gh.trees.push(j.tree); gh.files = j.tree.filter((t) => t.sha).map((t) => t.path); return ok({ sha: 't' + gh.trees.length }, 201); } if (p.endsWith('/git/commits')) return ok({ sha: 'c1' }, 201); if (p.includes('/git/refs/')) return ok({}); return ok({ message: 'Not Found' }, 404);
  });
  const send = async (yes) => { await page.locator('.si-view header .cz-btn').click(); await page.getByRole('radio', { name: '放到 GitHub' }).click(); await page.getByRole('button', { name: '看看會公開什麼' }).click(); const box = page.locator('.si-going'); await box.waitFor(); const said = await box.innerText(); await page.getByRole('button', { name: yes ? '公開' : '取消', exact: true }).click(); return said; };

  await test('放上 GitHub：先列出對象與會公開的頁面，取消就什麼都沒送；確定後才放，之後拿掉的頁面也會刪', async () => {
    await page.evaluate(async () => { const { addConnection } = await import('/chizu/connect/index.mjs'); await addConnection('github', { config: { repo: 'me/site' }, secrets: { token: 'ghp_test_0123456789' }, allow: ['read', 'create', 'update', 'delete'] }); });
    const said = await send(false); assert.match(said, /me\/site/); assert.match(said, /已經有一個 index\.html，會被蓋掉/); assert.match(said, /海邊的早晨/); await page.waitForTimeout(200); assert.equal(gh.blobs, 0, '取消後不能送出任何東西'); await page.keyboard.press('Escape'); await page.locator('.si-pub').waitFor({ state: 'detached' });
    await send(true); await page.getByText('放上去了').waitFor(); const first = gh.trees[0].map((t) => t.path); assert.ok(first.includes('index.html') && first.includes(`p/${S.items[1].slug}.html`));
    await page.getByRole('button', { name: '打開 GitHub Pages' }).click(); await page.getByRole('button', { name: '複製網址' }).waitFor(); assert.deepEqual(gh.pages, { branch: 'main', path: '/' }); await page.keyboard.press('Escape'); await page.locator('.si-pub').waitFor({ state: 'detached' });
    const pub = await page.evaluate(async ({ id, item }) => { const { store } = await import('/chizu/core/store.mjs'), D = await import('/chizu/modules/site/data.mjs'); D.dropItem(store.peek(id), item); return store.peek(id).published; }, { id: S.id, item: S.items[1].id }); assert.equal(pub.url, 'https://me.github.io/site/');
    assert.doesNotMatch(await send(true), /會被蓋掉/); await page.getByText('放上去了').waitFor(); assert.deepEqual(gh.trees[1].filter((t) => !t.sha).map((t) => t.path).filter((x) => x.startsWith('p/')), [`p/${S.items[1].slug}.html`]);
  });
  await test('過程中沒有程式錯誤', () => assert.deepEqual(page.errors.filter((e) => !/api\.github\.com|Failed to load resource/.test(e)), []));
});

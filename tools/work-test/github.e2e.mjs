#!/usr/bin/env node
/* GitHub 倉庫 · 在真的瀏覽器裡走一遍：node tools/work-test/github.e2e.mjs
   GH_SHOTS=資料夾 存截圖；GH_VIEW=寬x高；GH_DARK=1 夜間；GH_TAG=檔名尾巴。GitHub 是假的（fake-github.mjs），其他外部網址一律擋掉。 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createReadStream, mkdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakeGitHub, SAMPLE, FULL } from './fake-github.mjs';

const ROOT = resolve(fileURLToPath(new URL('../../', import.meta.url)));
const pw = await import(process.env.PLAYWRIGHT_MODULE || 'playwright'), chromium = pw.chromium || pw.default.chromium;
const SHOTS = process.env.GH_SHOTS, DARK = process.env.GH_DARK === '1', TAG = process.env.GH_TAG || 'm', [VW, VH] = (process.env.GH_VIEW || '390x844').split('x').map(Number);
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.wasm': 'application/wasm', '.woff2': 'font/woff2' };
const srv = createServer((req, res) => {
  let f; try { f = resolve(ROOT, '.' + decodeURIComponent(new URL(req.url, 'http://x').pathname)); if (statSync(f).isDirectory()) f = join(f, 'index.html'); } catch { res.writeHead(404).end(); return; }
  if (!f.startsWith(ROOT + sep)) { res.writeHead(403).end(); return; }
  const type = MIME[extname(f)] || 'application/octet-stream';
  try { res.writeHead(200, { 'Content-Type': type + (/text|json|svg/.test(type) ? '; charset=utf-8' : ''), 'Content-Length': statSync(f).size }); createReadStream(f).pipe(res); } catch { res.writeHead(404).end(); }
});
await new Promise((done) => srv.listen(0, '127.0.0.1', done));
const BASE = 'http://127.0.0.1:' + srv.address().port, R = 'demo-user/walk-map';
const g = fakeGitHub(); g.add(R, SAMPLE, { about: '兩個人的散步地圖' }); g.add('demo-user/recipes', { 'soup.md': '# 湯\n' }, { priv: false, about: '家常菜' });

const browser = await chromium.launch({ env: { ...process.env, LANG: 'C.UTF-8', LC_ALL: 'C.UTF-8' } });
const ctx = await browser.newContext({ viewport: { width: VW, height: VH }, locale: 'zh-TW', colorScheme: DARK ? 'dark' : 'light', serviceWorkers: 'block', deviceScaleFactor: SHOTS ? 2 : 1 });
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'GET,POST,PATCH', 'access-control-expose-headers': 'x-ratelimit-remaining,x-ratelimit-reset' };
let offline = false, hold = 0;
await ctx.route((u) => u.origin !== BASE, async (route) => {
  const q = route.request(), u = new URL(q.url());
  if (!/^https?:$/.test(u.protocol)) return route.fallback();
  if (u.hostname !== 'api.github.com' || offline) return route.abort();
  if (q.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  if (hold) await sleep(hold);
  const a = g.handle(q.method(), q.url(), q.headers(), q.postData() || '');
  return a.drop ? route.abort() : route.fulfill({ status: a.status, headers: { ...cors, ...a.headers }, json: a.json });
});
const p = await ctx.newPage(), errs = []; p.setDefaultTimeout(12000);
p.on('pageerror', (e) => errs.push(String(e.message).slice(0, 300)));
await p.addInitScript((dark) => {
  if (window.top !== window) return;
  Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', { get: () => ({}), set() {} });
  sessionStorage.setItem('warmth.intro.session', '1');
  if (!sessionStorage.getItem('seeded')) {
    sessionStorage.setItem('seeded', '1');
    for (const [k, v] of Object.entries({ 'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1', 'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', 'warmth.ost': '{"on":false}', 'warmth.ui.tone': dark ? 'night' : 'mist', yowen_session: JSON.stringify({ id: 'u_github', login: 'local', nick: '測試' }) })) localStorage.setItem(k, v);
  }
}, DARK);
const boot = async () => { await p.goto(BASE + '/index.html?from=intro', { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady, null, { timeout: 60000 }); };
const api = (path, body) => p.evaluate(async ([path, body]) => { const r = await fetch(path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}); return r.json(); }, [path, body]);
const shot = async (name) => { if (!SHOTS) return; await sleep(450); await p.screenshot({ path: join(SHOTS, 'gh-' + name + '-' + TAG + '.png') }); };
const nav = async (route) => { await p.evaluate((r) => WarmthOS.nav(r, {}), route); };
const f = p.frameLocator('iframe[src*="GitHub.html"]').last(), files = p.frameLocator('iframe[src*="Files.html"]').last();
const op = (name, id) => f.locator('[data-op="' + name + '"]' + (id === undefined ? '' : '[data-id="' + id + '"]')), idle = () => f.locator('#gh[aria-busy=false]').waitFor();
const ok = (t) => console.log('  ✓ ' + t), writes = () => g.log.filter((l) => l.method !== 'GET').length;
const doc = async (title) => { const row = (await api('/api/core/files?q=' + encodeURIComponent(title))).items.find((x) => x.title === title); return api('/api/core/files/' + row.id); };
const edit = async (title, change) => { const d = await doc(title); return api('/api/core/files', { op: 'edit', id: d.id, rev: d.rev, text: change(d.body) }); };
const wide = async (what) => { const n = await f.locator('#gh').evaluate((el) => [...el.querySelectorAll('*')].filter((x) => x.getClientRects().length && !x.closest('.dw-diff,.dw-scroll,#look,svg') && (x.getBoundingClientRect().right > innerWidth + 1 || x.getBoundingClientRect().left < -1)).map((x) => x.tagName + '.' + x.className).slice(0, 5)); assert.deepEqual(n, [], what + '超出畫面'); };
const small = async (what) => { const n = await f.locator('#gh').evaluate((el) => [...el.querySelectorAll('button,a,select,summary,input:not([type=checkbox],[type=radio]),label.tick,label.opt')].filter((x) => { const b = x.getBoundingClientRect(); return b.width && (b.height < 40 || b.width < 40); }).map((x) => x.outerHTML.slice(0, 90))); assert.deepEqual(n, [], what + '點擊區太小'); };

try {
  await boot(); await nav('Files.html'); await files.locator('[data-op=github]').click();
  await f.locator('#login').waitFor(); await idle(); await wide('連接頁'); await small('連接頁'); await shot('1-connect');
  await f.locator('#login input').fill('not a token'); await f.locator('#login button').click(); await f.locator('#feedback.error', { hasText: '不是 GitHub Token' }).waitFor();
  await f.locator('#login input').fill('github_pat_' + 'x'.repeat(40)); await f.locator('#login button').click(); await f.locator('#feedback.error', { hasText: '不接受這把 Token' }).waitFor();
  await f.locator('#login input').fill(FULL); await f.locator('#login button').click(); await op('repo', R).waitFor(); await idle();
  assert.equal(await f.locator('#login').count(), 0); await wide('首頁'); await small('首頁'); await shot('2-home');
  const kept = await p.evaluate(async () => { const all = JSON.stringify([{ ...localStorage }, { ...sessionStorage }]); const dbs = (await indexedDB.databases()).map((x) => x.name); const v = dbs.find((n) => n.startsWith('warmth.mcp.vault.')); const db = await new Promise((r) => { const q = indexedDB.open(v); q.onsuccess = () => r(q.result); }); const row = await new Promise((r) => { const q = db.transaction('vault').objectStore('vault').get('secret:github'); q.onsuccess = () => r(q.result); }); const key = await new Promise((r) => { const q = db.transaction('vault').objectStore('vault').get('deviceKey'); q.onsuccess = () => r(q.result); }); db.close(); return { all, sealed: row.cipher instanceof ArrayBuffer && !new TextDecoder().decode(row.cipher).includes('github_pat'), extractable: key.extractable }; });
  assert.ok(!kept.all.includes(FULL.slice(0, 24))); assert.equal(kept.sealed, true); assert.equal(kept.extractable, false);
  ok('從虛擬檔案進來；貼錯與過期的 Token 說得清楚；連上後只有加密的一份在這台');

  await op('repo', R).click(); await op('look', 'README.md').waitFor(); await idle(); await wide('倉庫');
  assert.ok(await f.locator('[data-pick="logo.png"]').isDisabled()); assert.ok(await f.locator('[data-pick="big.txt"]').isDisabled());
  await op('look', 'README.md').click(); await f.locator('#look h2,#look h3', { hasText: '散步地圖' }).first().waitFor(); await wide('預覽'); await shot('4-preview');
  await op('mark').click(); await f.locator('[data-pick="src"]').check(); await f.locator('[data-pick="win.txt"]').check();
  await f.locator('#bar b', { hasText: '已勾 4 個' }).waitFor(); await small('倉庫'); await shot('3-repo');
  await op('dir', 'src').click(); await op('look', 'src/app.js').waitFor(); await f.locator('[data-pick="src/app.js"]').uncheck(); await p.keyboard.press('Escape');
  await f.locator('#back').click(); await f.locator('[data-pick="src"]').waitFor(); assert.equal(await f.locator('[data-pick="src"]').evaluate((x) => x.indeterminate), true); await f.locator('[data-pick="src"]').check();
  await f.locator('#search').fill('route'); await op('look', 'src/lib/route.js').waitFor(); assert.equal(await f.locator('.pickrow').count(), 1); await f.locator('#search').fill(''); await op('dir', 'src').waitFor();
  await op('bring').click(); await f.locator('.result', { hasText: '新增 4 個' }).waitFor(); await wide('結果'); await shot('5-brought');
  assert.equal((await doc('win.txt')).body, SAMPLE['win.txt']); assert.equal((await doc('GH·walk-map')).kind, 'folder');
  ok('看檔案、預覽、勾檔案或整個資料夾、搜尋，帶進虛擬檔案');

  // 到虛擬檔案打開那個資料夾（從那裡可以分享給 TA）
  await f.locator('.result [data-op=folder]').click(); await files.locator('h2', { hasText: 'GH·walk-map' }).waitFor(); await files.locator('[data-op=share]').waitFor(); await shot('6-files');
  await edit('app.js', (t) => t.replace('出門', '回家').replace('start();\n', 'start();\n// 明天再走一段\n')); await edit('win.txt', (t) => t.replace('第二行', '第二行改了').replace(/\r/g, ''));
  const src = (await doc('src')).id; await api('/api/core/files', { op: 'create', kind: 'text', id: 'githubtest0001', parent: src, title: 'keys.js', text: 'export const token = "' + FULL + '";\n' });
  await api('/api/core/files', { op: 'create', kind: 'text', id: 'githubtest0002', parent: src, title: 'notes.md', text: '# 筆記\n<img src=x onerror="top.hacked=1">\n' });
  await nav('GitHub.html'); await f.locator('#back').click(); await f.locator('.tag.on', { hasText: '4 個有改動' }).waitFor(); await shot('7-linked');
  await op('changes').click(); await f.locator('#ship').waitFor(); await idle(); await wide('改動'); await small('改動');
  assert.deepEqual(await f.locator('.change .tick b').allInnerTexts(), ['src/app.js', 'src/keys.js', 'src/notes.md', 'win.txt']);
  const bad = f.locator('.change.bad'); await bad.locator('.error', { hasText: '第 1 行（你現在用的 Token）' }).waitFor(); assert.ok(await bad.locator('input').isDisabled());
  await f.locator('.change', { hasText: 'win.txt' }).locator('.stat', { hasText: '+1' }).waitFor();
  await f.locator('.change', { hasText: 'app.js' }).locator('summary').click(); await f.locator('.dw-diff .da', { hasText: '回家' }).waitFor(); await shot('8-diff');
  await f.locator('.change', { hasText: 'notes.md' }).locator('summary').click(); await f.locator('.dw-diff .da', { hasText: 'onerror' }).waitFor(); assert.equal(await p.evaluate(() => window.hacked), undefined);
  await f.locator('.change', { hasText: 'notes.md' }).locator('input').uncheck(); assert.equal(await f.locator('.dw-diff').count(), 2, '重畫後打開的差異還開著');
  ok('改動逐檔列出；有金鑰的不能勾；差異照文字顯示');

  // 沒寫說明不能推；程式點的不算；推到新分支
  const ship = op('ask'); await ship.scrollIntoViewIfNeeded(); await ship.click(); await f.locator('#missing', { hasText: '提交說明' }).waitFor();
  await f.locator('#message').fill('把出門改成回家'); await f.locator('#name').fill('main'); await ship.click(); await f.locator('#missing', { hasText: '不能和原本的一樣' }).waitFor();
  await f.locator('#name').fill('warmth-walk'); await shot('9-ship');
  await ship.evaluate((el) => el.click()); assert.equal(await f.locator('dialog[open]').count(), 0, '程式觸發的點擊不能推');
  await ship.click(); await f.locator('dialog[open] dl', { hasText: 'warmth-walk' }).waitFor(); await wide('確認'); await shot('10-confirm');
  assert.equal(writes(), 0, '按確認之前不送任何寫入'); await op('ship').evaluate((el) => el.click()); await sleep(200); assert.equal(writes(), 0);
  const before = g.refs(R).main; await op('ship').click(); await f.locator('.done', { hasText: '推上去了' }).waitFor(); assert.equal(await f.locator('#feedback').innerText(), ''); await wide('完成'); await shot('11-done');
  assert.equal(g.refs(R).main, before); assert.equal(g.text(R, 'warmth-walk', 'win.txt'), '第一行\r\n第二行改了\r\n第三行\r\n'); assert.ok(!g.files(R, 'warmth-walk')['src/keys.js'] && !g.files(R, 'warmth-walk')['src/notes.md']);
  assert.equal(g.commit(g.refs(R)['warmth-walk']).message, '把出門改成回家'); assert.equal(await f.locator('.done a').first().getAttribute('href'), 'https://github.com/' + R + '/compare/main...warmth-walk');
  ok('寫了說明、按了確認才推，預設到新分支；原本的分支沒動，沒勾的沒送');

  // 遠端改過同一個檔案：停下來，拿最新的，自己的留在版本紀錄
  g.edit(R, 'warmth-walk', { 'README.md': '# 別人改的\n' }); await edit('README.md', () => '# 我改的\n');
  await f.locator('.done [data-op=changes]').click(); await f.locator('.card.bad', { hasText: 'README.md' }).waitFor(); await idle(); await shot('12-clash');
  assert.equal(await f.locator('#message').inputValue(), '', '推完之後說明要重寫'); await op('theirs').click(); await f.locator('.card.bad', { hasText: 'README.md' }).waitFor({ state: 'detached' }); await idle(); const mine = await doc('README.md'); assert.equal(mine.body, '# 別人改的\n'); assert.equal(mine.history.length, 2);
  // 看完差異之後才有人推：不送，重新比對
  await edit('win.txt', (t) => t.replace('第三行', '第三行也改')); await f.locator('#reload').click(); await f.locator('.change', { hasText: 'win.txt' }).waitFor(); await idle();
  await f.locator('.change', { hasText: 'notes.md' }).locator('input').uncheck(); await f.locator('#message').fill('第三行'); await f.locator('[name=mode][value=same]').check(); await op('ask').click(); await f.locator('#missing', { hasText: '請先勾選確認' }).waitFor();
  await f.locator('#sure').check(); await op('ask').click(); g.edit(R, 'warmth-walk', { 'soon.txt': '剛剛推的\n' }); const n = writes();
  await op('ship').click(); await f.locator('.warnbox', { hasText: '什麼都沒有送出' }).waitFor(); await idle(); assert.equal(writes(), n); assert.equal(await f.locator('#message').inputValue(), '第三行');
  ok('遠端也改過的不蓋掉；確認前一刻有人推送就停，說明文字留著');

  offline = true; await f.locator('#reload').click(); await f.locator('.card', { hasText: '沒辦法和 GitHub 比對' }).waitFor(); await idle(); offline = false;
  await op('again').click(); await f.locator('#ship').waitFor(); await idle(); await f.locator('#back').click(); await op('account').waitFor(); await idle();
  // 讀到一半離開這一頁：請求停掉；回來自己接著讀
  {
    const seen = g.log.length; hold = 1500; await f.locator('#reload').click(); await sleep(200); await nav('Files.html'); await f.locator('#gh[aria-busy=false]').waitFor({ state: 'attached', timeout: 1200 }); hold = 0; await sleep(300);
    await nav('GitHub.html'); await op('repo', R).waitFor(); await idle(); await op('repo', R).click(); await op('look', 'README.md').waitFor(); await idle(); assert.ok(g.log.length > seen); await f.locator('#back').click(); await op('account').waitFor(); await idle();
  }
  // 重新打開 App 還在；中斷後刪掉，帶進來的檔案留著
  await boot(); await nav('GitHub.html'); await op('account').waitFor(); await op('account').click(); await wide('Token'); await shot('13-token'); await op('logout').click(); await f.locator('#login').waitFor(); await idle();
  assert.equal(await op('changes').count(), 1); assert.equal((await doc('README.md')).body, '# 別人改的\n');
  await f.locator('#pick input').fill('https://github.com/demo-user/recipes'); await f.locator('#pick button').click(); await op('look', 'soup.md').waitFor(); assert.ok(!g.log.at(-1).token);
  await idle(); await f.locator('#back').click(); await f.locator('#login').waitFor(); await idle();
  assert.ok(!g.log.some((l) => ['DELETE', 'PUT'].includes(l.method) || l.body?.force)); const saved = await p.evaluate(() => localStorage.getItem('warmth.github.links')); assert.ok(saved.includes('walk-map') && !saved.includes('github_pat'));
  await nav('Workspace.html'); await p.frameLocator('iframe[src*="Workspace.html"]').last().locator('[data-go="GitHub.html"]').first().waitFor({ state: 'attached' });
  ok('連不上照實說；重開還在，中斷就刪掉 Token、檔案留著；不用 Token 也能看公開倉庫');
  // 「清除全部資料」連加密庫一起刪：重開後不會還連著 GitHub
  await nav('GitHub.html'); await f.locator('#login input').fill(FULL); await f.locator('#login button').click(); await op('account').waitFor(); await idle();
  await p.evaluate(() => WMCPVault.wipe()); await sleep(500); await boot(); await nav('GitHub.html'); await f.locator('#login').waitFor(); await idle();
  // 「清除全部資料」會連這裡的 Token 一起刪；註銷帳號要等 10 天、隨時可以取消，所以不動這台裝置，頁面上寫清楚去哪裡清
  assert.match(readFileSync(join(ROOT, 'os/adapters.js'), 'utf8'), /WMCPVault\.wipe\(\)/); assert.match(readFileSync(join(ROOT, 'os/social/closing.mjs'), 'utf8'), /本機資料[^\]]*「設定」清除/);
  ok('清除全部資料會刪掉 Token');
  assert.deepEqual(errs, []);
  console.log('GitHub 倉庫 e2e 通過');
} catch (e) { if (SHOTS) await p.screenshot({ path: join(SHOTS, 'gh-fail.png') }); console.error(errs); throw e; } finally { await browser.close(); srv.close(); }

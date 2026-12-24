// Live2D 桌寵：讀檔與缺檔的說明、畫圖的隔離頁真的隔離、放得進來、用到才下載而且離線也畫得出來。
// 會真的畫圖的那兩條用 repo 裡使用者自己的模型（assets/live2d/midori，只讀）；沒有那個資料夾就略過。
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, extname } from 'node:path';
import { zip } from '../../chizu/fmt/zip.mjs';
import { readLive, openPack, guess, partOf } from '../../chizu/modules/mascot/live-file.mjs';
import { withBrowser } from './browser.mjs';

const ROOT = new URL('../../', import.meta.url).pathname, OWN = join(ROOT, 'assets/live2d/midori'), text = (p) => readFileSync(join(ROOT, p), 'utf8');
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), MOC = Buffer.concat([Buffer.from('MOC3'), Buffer.from([3]), Buffer.alloc(2000, 7)]), J = (o) => Buffer.from(JSON.stringify(o));
const HEAD = { Version: 3, FileReferences: { Moc: 'Cat.moc3', Textures: ['Tex/a.png'], Motions: { Idle: [{ File: 'm/idle.motion3.json', FadeInTime: 0.5, Sound: 'meow.wav' }], Tap: [{ File: 'm/t1.motion3.json' }, { File: 'm/t2.motion3.json' }] }, Expressions: [{ Name: '笑', File: 'smile.exp3.json' }] }, Groups: [{ Name: 'EyeBlink', Ids: ['ParamEyeLOpen'] }] };
const good = () => ({ 'cat.model3.json': J(HEAD), 'cat.moc3': MOC, 'tex/A.PNG': PNG, 'm/idle.motion3.json': J({}), 'm/t1.motion3.json': J({}), 'm/t2.motion3.json': J({}), 'smile.exp3.json': J({}), 'extra/hat.exp3.json': J({}), 'readme.txt': Buffer.from('hi'), 'big.psd': Buffer.alloc(10) });
const file = (name, data, path) => { const f = new File([data], name.split('/').pop()); if (path) Object.defineProperty(f, 'webkitRelativePath', { value: path + '/' + name }); return f; };
const folder = (o, dir = '小貓') => Object.entries(o).map(([n, d]) => file(n, d, dir)), packed = (o, name = 'cat.zip') => [file(name, zip(o))];

test('zip 和整個資料夾都讀得懂；大小寫不同、沒寫進說明檔的表情也收，用不到的不留', async () => {
  for (const files of [packed(good()), packed(Object.fromEntries(Object.entries(good()).map(([k, v]) => ['外層/小貓/' + k, v]))), folder(good())]) {
    const r = await readLive(files), p = openPack(r.bytes); assert.equal(r.title, 'cat'); assert.deepEqual(r.motions, ['Idle', 'Tap 1', 'Tap 2']); assert.deepEqual(r.exps, ['笑', 'hat']); assert.equal(r.lost, 0);
    assert.equal(p.files.length, 7); assert.ok(p.files.every((f) => f.bytes instanceof ArrayBuffer && f.bytes.byteLength)); assert.ok(p.files.some((f) => f.type === 'image/png')); assert.ok(!p.files.some((f) => /txt|psd/.test(f.path)));
    const have = new Set(p.files.map((f) => f.path)), R = p.settings.FileReferences; for (const x of [R.Moc, ...R.Textures, ...R.Expressions.map((e) => e.File), ...Object.values(R.Motions).flat().map((m) => m.File)]) assert.ok(have.has(x), x); assert.ok(!JSON.stringify(p.settings).includes('meow'));
  }
});
test('缺檔、壞檔、選錯東西：說得出是什麼、下一步怎麼做', async () => {
  const says = async (files, re) => { const e = await readLive(files).then(() => null, (x) => x); assert.ok(e, String(re)); assert.match(e.message, re); assert.ok([...e.message].length < 70, e.message); }, less = (...k) => { const o = good(); for (const x of k) delete o[x]; return o; }, put = (o) => ({ ...good(), ...o });
  await says([], /沒有選到/); await says(packed(less('cat.moc3')), /少了「Cat\.moc3」。把整個模型資料夾壓成一個 zip/); await says(packed(less('tex/A.PNG')), /少了「a\.png」/); await says(packed(less('cat.model3.json')), /少了 model3\.json/);
  await says(packed(put({ 'cat.model3.json': Buffer.from('{oops') })), /讀不懂/); await says(packed(put({ 'cat.model3.json': J({ Version: 3 }) })), /不完整/); await says(packed(put({ 'cat.moc3': Buffer.from('ENCRYPTED') })), /不是正確的模型檔/);
  await says(packed({ 'old.model.json': J({}), 'old.moc': MOC }), /Cubism 2/); await says(packed({ 'a.cmo3': MOC }), /工程檔/); await says(packed({ 'inside.zip': MOC }), /還有壓縮檔/); await says(packed({ 'a.vrm': MOC }), /3D 模型/); await says(packed({ 'a.png': PNG }), /沒有 Live2D 模型/);
  await says([file('a.rar', Buffer.from('Rar!1234'))], /RAR/); await says([file('a.zip', Buffer.from('nope'))], /不是完整的 zip/); await says([file('a.zip', zip(good()).slice(0, 900))], /./);
  const r = await readLive(packed(less('m/t1.motion3.json', 'smile.exp3.json'))); assert.equal(r.lost, 2); assert.deepEqual(r.motions, ['Idle', 'Tap 2']);           // 少的是動作、表情就先略過
});
test('芝芝的樣子配到模型的動作：看得懂的先配，沒配到的用待機', () => {
  const map = guess(['Idle', 'Sleep', 'TapBody'], ['cry', 'drink']); assert.equal(map.rest.motion, 'Sleep'); assert.equal(map.cheese.exp, 'drink'); assert.equal(map.tap.motion, 'TapBody'); assert.equal(map.idle.motion, 'Idle');
  assert.deepEqual(partOf({ map }, 'read'), { motion: 'Idle', exp: '' }); assert.deepEqual(partOf({ map }, 'cheese'), { motion: 'Idle', exp: 'drink' }); assert.equal(partOf({ map }, 'happy').motion, 'TapBody'); assert.deepEqual(partOf({}, 'walk'), { motion: '', exp: '' });
});
test('eval 只開在隔離頁：主頁規則不變，那一小段程式的雜湊對得上，畫圖的程式不在開機清單', () => {
  const main = text('chizu/index.html'), outer = text('chizu/app/live2d.html'), js = text('chizu/app/live2d.js'), csp = (s) => /Content-Security-Policy" content="([^"]+)"/.exec(s)[1]; assert.ok(!/unsafe-eval/.test(csp(main).replaceAll('wasm-unsafe-eval', '')));
  const boot = /const BOOT = `([\s\S]*?)`;/.exec(js)[1].replaceAll('${TAG}', 'chizu-live2d'), hash = 'sha256-' + createHash('sha256').update(boot).digest('base64'), inner = /const RULE = "([^"]+)"/.exec(js)[1]; assert.ok(csp(outer).includes(hash), '改了 BOOT 要換 live2d.html 的雜湊：' + hash); assert.ok(inner.includes(hash));
  assert.match(csp(outer), /default-src 'none'/); assert.ok(!/unsafe-inline'[^;]*;?/.test(/script-src[^;]*/.exec(csp(outer))[0])); assert.match(inner, /default-src 'none'/); assert.ok(!/connect-src/.test(inner)); assert.match(js, /setAttribute\('sandbox', 'allow-scripts'\)/);
  const list = text('chizu/files.js'); assert.ok(!/vendor\/live2d/.test(list)); for (const f of ['app/live2d.html', 'app/live2d.js', 'app/live2d-stage.js']) assert.ok(list.includes(`"${f}"`), f);
});

const real = (e) => !/context is sandboxed|chizu\/files\.js/.test(e);                    // 測試工具擋離線功能的那段程式，在沒有來源的框裡自己會報錯；files.js 是下面故意連的
const choose = async (page, files) => { await page.locator('.ms-kinds button', { hasText: 'Live2D' }).click(); const [box] = await Promise.all([page.waitForEvent('filechooser'), page.locator('.cz-menu button, .cz-pop button', { hasText: '選 zip 檔' }).click()]); await box.setFiles(files); };
const count = (page) => page.evaluate(() => import('/chizu/modules/mascot/pet.mjs').then((m) => m.bodies().length));
test('假的模型檔：放不進來會說原因、不留下東西；隔離頁讀不到芝芝的資料也連不出去', { timeout: 200000 }, () => withBrowser(async ({ open }) => {
  const page = await open({ size: 'desktop', path: '/chizu/#/mascot/who' }); await page.waitForSelector('.ms-kinds');
  await choose(page, { name: 'cat.zip', mimeType: 'application/zip', buffer: Buffer.from(zip(good())) }); await page.locator('.ms-drop .cz-note', { hasText: /打不開|不能畫/ }).waitFor({ timeout: 40000 }); assert.equal(await count(page), 0);
  await choose(page, { name: 'cat.zip', mimeType: 'application/zip', buffer: Buffer.from('nope') }); await page.locator('.ms-drop .cz-note', { hasText: '不是完整的 zip' }).waitFor(); assert.equal(await count(page), 0);
  // 直接擺一個壞的進去（例如同步來的）：畫面說得出原因，其他地方照常
  const bytes = [...(await readLive(packed(good()))).bytes]; await page.evaluate(async (b) => { const { store } = await import('/chizu/core/store.mjs'), { blobs } = await import('/chizu/core/blobs.mjs'), { put } = await import('/chizu/modules/mascot/pet.mjs'), o = store.create('mascot', { type: 'body', form: 'live2d', title: '壞的', motions: [], exps: [], map: {}, blob: await blobs.put(new Blob([new Uint8Array(b)], { type: 'application/zip' })) }); put('body', o.id); }, bytes);
  await page.locator('.ms-cat small', { hasText: /打不開|不能畫/ }).waitFor({ timeout: 40000 }); assert.ok(await page.locator('.ms-pose').isVisible());
  const inner = page.frames().find((f) => f.url() === 'about:srcdoc'); assert.ok(inner); const got = await inner.evaluate(async () => { const t = async (fn) => { try { await fn(); return '可以'; } catch { return '不行'; } }; return { origin: self.origin, store: await t(() => localStorage.length), db: await t(() => new Promise((ok, no) => { const r = indexedDB.open('chizu'); r.onsuccess = ok; r.onerror = no; })), up: await t(() => parent.document.title), net: await t(() => fetch(new URL('/chizu/files.js', location.ancestorOrigins?.[0] || 'http://localhost').href)) }; });
  assert.deepEqual(got, { origin: 'null', store: '不行', db: '不行', up: '不行', net: '不行' });
  assert.equal(await page.evaluate(() => new Promise((ok) => setTimeout(() => { try { ok(new Function('return "主頁可以 eval"')()); } catch { ok('擋住'); } }))), '擋住');
  const say = await page.evaluate(() => { const f = document.querySelector('.ms-cat iframe'), a = f.contentWindow; return new Promise((ok) => { let n = 0; addEventListener('message', () => n++); a.postMessage({ tag: 'chizu-live2d', type: 'load' }, '*'); a.postMessage('亂寫', '*'); setTimeout(() => ok(n), 300); }); }); assert.equal(say, 0);
  assert.deepEqual(page.errors.filter(real), []);
}));

// 自己開伺服器：離線清單只留必要的幾個（全部裝完要好幾分鐘），其他照 sw.js 的規則，用到才存
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json' };
async function small() {
  const asked = [], server = http.createServer((q, s) => { const p = decodeURIComponent(q.url.split('?')[0]); asked.push(p); if (p === '/chizu/files.js') { s.writeHead(200, { 'content-type': 'text/javascript' }); return s.end(`self.FILES=${JSON.stringify({ v: 'abc123', list: { 'index.html': '1', 'app/live2d.html': '1', 'app/live2d.js': '1', 'app/live2d-stage.js': '1' } })}`); } const f = join(ROOT, p.endsWith('/') ? p + 'index.html' : p); if (!f.startsWith(ROOT) || !existsSync(f) || statSync(f).isDirectory()) { s.writeHead(404); return s.end(); } s.writeHead(200, { 'content-type': TYPES[extname(f)] || (/\.m?js$/.test(f) ? 'text/javascript' : 'application/octet-stream') }); s.end(readFileSync(f)); });
  await new Promise((ok) => server.listen(0, ok)); return { url: `http://localhost:${server.address().port}`, asked, close: () => { server.close(); server.closeAllConnections(); } };
}
const walk = (d) => readdirSync(d).flatMap((n) => { const f = join(d, n); return statSync(f).isDirectory() ? walk(f) : [f]; });
test('真的模型：畫得出來、背景透明；用到才下載，斷網重開也還在；快沒電就停在一個姿勢', { timeout: 200000, skip: !existsSync(OWN) && '沒有可以測的模型' }, () => withBrowser(async ({ browser }) => {
  const site = await small(), ctx = await browser.newContext({ viewport: { width: 1200, height: 800 }, locale: 'zh-TW', serviceWorkers: 'allow', colorScheme: 'dark' }), page = await ctx.newPage(), bad = []; page.setDefaultTimeout(30000); page.on('pageerror', (e) => bad.push(e.message));
  await page.addInitScript(() => { const b = new EventTarget(); Object.assign(b, { level: 0.9, charging: false }); window.battery = b; navigator.getBattery = async () => b; });
  try {
    await page.goto(site.url + '/chizu/?sw=1#/mascot/who'); await page.waitForSelector('.ms-kinds'); await page.evaluate(async () => { await navigator.serviceWorker.ready; if (!navigator.serviceWorker.controller) await new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok)); });
    await page.reload(); await page.waitForSelector('.ms-kinds'); assert.ok(!site.asked.some((p) => p.startsWith('/vendor/live2d')), '還沒用到就下載了');
    await choose(page, { name: 'midori.zip', mimeType: 'application/zip', buffer: Buffer.from(zip(Object.fromEntries(walk(OWN).map((f) => ['midori/' + relative(OWN, f), readFileSync(f)])), { level: 0 })) }); await page.waitForSelector('.ms-cat .mp-solid.is-ready'); assert.equal(await count(page), 1); assert.ok(await page.locator('.ms-face').first().getAttribute('src').then((s) => s.startsWith('data:image/'))); assert.equal(site.asked.filter((p) => p.startsWith('/vendor/live2d')).length >= 3, true);
    // 角落是房間的底色、中間有人：背景真的是透明的
    const look = async () => { const b = await page.locator('.ms-cat').boundingBox(), shot = (await page.screenshot({ clip: b })).toString('base64'); return page.evaluate(async (s) => { const i = new Image(); i.src = 'data:image/png;base64,' + s; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, at = (px, py) => [...d.slice((py * c.width + px) * 4, (py * c.width + px) * 4 + 3)].join(); let n = 0; for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k] - d[0]) + Math.abs(d[k + 1] - d[1]) + Math.abs(d[k + 2] - d[2]) > 60) n++; return { corner: at(3, 3), other: at(c.width - 4, 3), part: n / (d.length / 4), sum: s.length + s.slice(5000, 5200) }; }, shot); };
    const a = await look(), dark = (c) => c.split(',').every((v) => +v < 90); assert.ok(dark(a.corner) && dark(a.other), a.corner + ' / ' + a.other); assert.ok(a.part > 0.06 && a.part < 0.7, String(a.part));
    await page.waitForTimeout(500); assert.notEqual((await look()).sum, a.sum, '應該在動'); await page.evaluate(() => { window.battery.level = 0.12; window.battery.dispatchEvent(new Event('levelchange')); }); await page.waitForTimeout(1200); const calm = await look(); await page.waitForTimeout(500); assert.equal((await look()).sum, calm.sum, '快沒電應該停住');
    await ctx.setOffline(true); site.asked.length = 0; await page.reload(); await page.waitForSelector('.ms-cat .mp-solid.is-ready'); assert.deepEqual(site.asked.filter((p) => !/\/(sw|files)\.js$/.test(p)), [], '除了瀏覽器自己檢查有沒有新版，什麼都不用連'); assert.deepEqual(bad, []);
  } finally { site.close(); }
}));

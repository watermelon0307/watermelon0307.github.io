// 掃一掃：真的（測試用的）相機、畫面裡放一張二維碼給它看、相簿裡的照片；兩種解碼器都要認得。外面的網址不會自己打開，離開就放掉相機。
import assert from 'node:assert/strict';
import { account, done, sleep, WEB } from './kit.mjs';
import { start, F, face, until, on, see, to, clean, cells } from './reach-lib.mjs';
const a = await account('林予安', face('aobuta-mai.jpg')), b = await account('阿澤', face('aot-levi.jpg')), c = await account('Mio'), photo = face('aot-levi.jpg');
await start(a);
// 頁面裡的假相機：window.top.__scene 有東西就把它畫成相機畫面，沒有就用瀏覽器自己的測試相機
await a.p.addInitScript(() => {
  if (window === window.top || !navigator.mediaDevices) return; const md = navigator.mediaDevices, real = md.getUserMedia.bind(md); window.__open = 0; window.__torch = [];
  const count = (st, off) => { window.__open++; for (const k of st.getTracks()) { const stop = k.stop.bind(k); let done = false; k.stop = () => { stop(); if (!done) { done = true; window.__open--; off?.(); } }; } return st; };
  md.getUserMedia = async (o) => {
    window.__asked = o; const S = () => window.top.__scene; if (!S()) return count(await real(o)); if (S().error) throw new DOMException('x', S().error);
    const c = document.createElement('canvas'); c.width = 960; c.height = 1280; const g = c.getContext('2d');
    const draw = () => { const s = S() || {}; if (s.photo && !s.img) { s.img = new Image(); s.img.src = s.photo; } g.fillStyle = '#7c6a57'; g.fillRect(0, 0, 960, 1280); if (s.img?.naturalWidth) { const k = Math.max(960 / s.img.naturalWidth, 1280 / s.img.naturalHeight); g.globalAlpha = .75; g.drawImage(s.img, 480 - s.img.naturalWidth * k / 2, 640 - s.img.naturalHeight * k / 2, s.img.naturalWidth * k, s.img.naturalHeight * k); g.globalAlpha = 1; } if (s.on) window.top.__qr(g, s); };
    draw(); const t = setInterval(draw, 60), st = c.captureStream(20); if (S().torch) for (const k of st.getTracks()) { k.getCapabilities = () => ({ torch: true }); k.applyConstraints = async (x) => { window.__torch.push(x.advanced[0].torch); }; } return count(st, () => clearInterval(t));
  };
});
const paint = () => { window.__qr = (g, s) => { const z = s.size || 300, m = z / s.n; g.save(); g.translate(s.x || 480, s.y || 600); g.rotate(s.angle || 0); g.fillStyle = s.paper || '#fbf8f2'; g.fillRect(-z / 2 - z * .13, -z / 2 - z * .13, z * 1.26, z * 1.26); g.fillStyle = s.ink || '#1f2a38'; for (let i = 0; i < s.on.length; i++) if (s.on[i] === '1') g.fillRect(-z / 2 + (i % s.n) * m, -z / 2 + Math.floor(i / s.n) * m, m + .5, m + .5); g.restore(); }; };
await a.p.addInitScript(paint); await a.p.evaluate(paint);
const scene = (o) => a.p.evaluate((o) => { window.__scene = o; }, o), open = () => F(a).evaluate(() => window.__open), site = WEB + '/index.html';

// ---------- 讀出來的字該怎麼辦 ----------
await to(a, '#blocked', '.so-empty'); const id = b.me.id, code = b.me.code;
const said = await F(a).evaluate(async (list) => { const { readCode } = await import('./social/scan.mjs'); return list.map((t) => { const r = readCode(t); return [r.type, r.key || r.by || r.url?.host || r.code || '', Object.values(r.params || {})[0] || r.code || ''].join(' '); }); }, [
  site + '?add=' + code, WEB + '/?yw_open=/link/social/add=ABCDE23456', WEB + '/os/Social.html#u=' + id, WEB + '/os/Profile.html#u=' + id, WEB + '/?yw_open=/link/social/join=ABCDE23456', WEB + '/?yw_open=/link/social/card=ABCDE2345678', WEB + '/?list=ABCDE23456', WEB + '/?yw_open=/link/moment/' + id,
  'warmth:friend:' + code, code.slice(0, 4) + ' ' + code.slice(4).toLowerCase(), 'https://example.com/menu', 'https://127.0.0.1@example.com/?add=' + code, 'https://example.com/?add=' + code, 'javascript:alert(1)', WEB + '/os/Account.html', WEB + '/?add=<script>', '到櫃台報 37 號', 'WIFI:S:cafe;T:WPA;P:12345678;;']);
assert.deepEqual(said, [`person code ${code}`, 'person invite ABCDE23456', `page person ${id}`, `page home ${id}`, 'page join ABCDE23456', 'page card ABCDE2345678', 'page list ABCDE23456', `page moment ${id}`, `person code ${code}`, `code ${code} ${code}`,
  'url example.com ', 'url example.com ', 'url example.com ', 'text  ', `url ${new URL(WEB).host} `, `url ${new URL(WEB).host} `, 'text  ', 'text  ']); console.log('✓ 自己的碼認得是什麼，別人的網址、長得像的網址、程式碼都只當成文字或外部連結');

// ---------- 照片：兩種解碼器 ----------
const shots = await F(a).evaluate(async ({ one, two, plain }) => {
  const { decodeImage, decoder } = await import('./social/scan.mjs'), qr = window.top.__qr, make = (w, h, ...codes) => new Promise((ok) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); for (let y = 0; y < h; y += 40) for (let x = 0; x < w; x += 40) { g.fillStyle = `hsl(${(x * 7 + y * 3) % 360} 25% ${40 + (x * 13 + y * 29) % 40}%)`; g.fillRect(x, y, 40, 40); } for (const s of codes) qr(g, s); c.toBlob(ok, 'image/jpeg', .85); });
  const cases = { 一般: await make(900, 1200, { ...one, x: 450, y: 600, size: 420 }), 歪的: await make(900, 1200, { ...one, x: 420, y: 700, size: 360, angle: .5 }), 反白: await make(900, 900, { ...one, x: 450, y: 450, size: 460, paper: '#14181f', ink: '#f4f1ea' }), 大照片裡的小碼: await make(3000, 4000, { ...one, x: 2300, y: 3100, size: 300 }), 兩個: await make(1400, 1000, { ...one, x: 360, y: 500, size: 420 }, { ...two, x: 1040, y: 500, size: 420 }), 沒有: await make(800, 800) };
  const run = async (eye) => { const out = {}; for (const [k, f] of Object.entries(cases)) { const t = performance.now(); out[k] = (await decodeImage(f, eye)).map((x) => x.text).sort().join('|'); out[k + ' ms'] = Math.round(performance.now() - t); } return out; };
  const eye = await decoder(), js = { kind: eye.kind, ...(await run(eye)) }; eye.stop();
  // 內建的解碼器：這個瀏覽器沒有，用 jsQR 站在它的位子上；反白的它認不出來，要自己換 jsQR 再試
  const jsqr = (await import('../vendor/jsqr/jsqr.mjs')).default; let calls = 0;
  window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code', 'ean_13']; } async detect(c) { calls++; const px = c.getContext('2d').getImageData(0, 0, c.width, c.height), r = jsqr(px.data, px.width, px.height, { inversionAttempts: 'dontInvert' }); if (!r) return []; const l = r.location; return [{ rawValue: r.data, cornerPoints: [l.topLeftCorner, l.topRightCorner, l.bottomRightCorner, l.bottomLeftCorner] }]; } };
  const nat = await decoder(), native = { kind: nat.kind, ...(await run(nat)), used: calls > 0 }; nat.stop();
  window.BarcodeDetector = class { static async getSupportedFormats() { return ['qr_code']; } async detect() { throw new Error('壞的'); } }; const bad = await decoder(), broken = (await decodeImage(cases.一般, bad)).map((x) => x.text).join(); bad.stop(); delete window.BarcodeDetector;
  return { js, native, broken, plain };
}, { one: cells(site + '?add=' + code), two: cells('https://example.com/menu'), plain: 1 });
const both = [site + '?add=' + code, 'https://example.com/menu'].sort().join('|');
for (const k of ['js', 'native']) { const s = shots[k]; assert.equal(s.kind, k === 'js' ? 'jsqr' : 'native'); for (const n of ['一般', '歪的', '反白', '大照片裡的小碼']) assert.equal(s[n], site + '?add=' + code, k + ' ' + n); assert.equal(s.兩個, both, k + ' 兩個'); assert.equal(s.沒有, '', k + ' 沒有'); console.log('  ' + k + '：' + Object.entries(s).filter(([n]) => n.endsWith('ms')).map(([n, v]) => n.slice(0, -3) + ' ' + v + ' ms').join('、')); }
assert.ok(shots.native.used); assert.equal(shots.broken, site + '?add=' + code, '內建的壞掉就換 jsQR'); console.log('✓ 歪的、反白的、大照片裡的小碼、一張兩個，兩種解碼器都認得');

// ---------- 相機 ----------
await to(a, '#scan', '.re-scan video.on'); const size = await F(a).evaluate(() => { const v = document.querySelector('video'); return [v.videoWidth, v.muted, window.__open, window.__asked.video.facingMode.ideal, window.__asked.audio]; }); assert.ok(size[0] > 0); assert.deepEqual(size.slice(1), [true, 1, 'environment', false]);
await on(a, '.re-tool', '我的二維碼').click(); await on(a, '.so-sheet .so-qr').waitFor(); await on(a, '.so-sheet .so-ib').click(); await until(async () => !(await F(a).locator('.so-sheet').count()), '二維碼收起來');
await a.nav('Notes.dc.html'); await until(async () => (await open()) === 0, '切到別的 App 就放掉相機'); await a.nav('Social.html#blocked'); await on(a, '.so-empty').waitFor(); console.log('✓ 相機：後鏡頭、沒有聲音、看不到這一頁就馬上關');
await scene({ photo, torch: true }); await to(a, '#scan', '.re-scan video.on'); await sleep(500); await clean(a, '掃一掃', { file: process.env.SHOTS && 'scan-live' });
const torch = on(a, '.re-tool', '手電筒'); await torch.click(); await until(async () => (await torch.getAttribute('aria-pressed')) === 'true', '手電筒'); await torch.click(); await until(async () => (await torch.getAttribute('aria-pressed')) !== 'true', '關手電筒'); assert.deepEqual(await F(a).evaluate(() => window.__torch), [true, false]);
await scene({ photo, torch: true, ...cells(site + '?add=' + code), x: 430, y: 560, size: 260, angle: .12 }); await on(a, 'button', '加好友').waitFor(); await until(async () => (await open()) === 0, '認到之後放掉相機'); await until(async () => !(await F(a).locator('.re-scan').count()), '返回不會再回到掃一掃'); console.log('✓ 對著朋友的二維碼就打開他的名片，相機關掉，手電筒開得起來也關得掉');

// ---------- 外面的網址 ----------
await scene({ photo, ...cells('https://example.com/menu?table=12&from=qr'), size: 300, angle: -.08 }); await to(a, '#scan', '.so-sheet'); await see(a, 'https://example.com/menu?table=12&from=qr'); assert.equal(await F(a).locator('.re-host').innerText(), 'example.com'); assert.equal(a.ctx.pages().length, 1, '不會自己打開'); await clean(a, '外部連結', { file: process.env.SHOTS && 'scan-url' });
await on(a, '.so-sheet .so-btn', '複製').click(); await see(a, '已複製'); assert.equal(await a.p.evaluate(() => navigator.clipboard.readText()), 'https://example.com/menu?table=12&from=qr'); await on(a, '.so-sheet .so-ib').click(); await sleep(1500); assert.equal(await F(a).locator('.so-sheet').count(), 0, '同一個碼還在畫面上，不會一直跳');
await scene({ photo, ...cells('warmth:friend:ZZZZ2222'), size: 300 }); await see(a, '找不到這個人，碼可能換過了。'); await scene({ photo, ...cells('到櫃台報 37 號'), size: 300 }); await see(a, '到櫃台報 37 號'); assert.equal(await F(a).locator('.so-sheet .so-btn').count(), 1, '不是網址就只有複製'); console.log('✓ 外面的網址先把網域攤開、要人按才打開；失效的碼說清楚；一般文字可以複製');

// ---------- 相簿 ----------
const file = (list) => F(a).evaluate(async (list) => { const c = document.createElement('canvas'); c.width = 1200; c.height = 900; const g = c.getContext('2d'); g.fillStyle = '#c9d3cb'; g.fillRect(0, 0, 1200, 900); for (const s of list) window.top.__qr(g, s); return c.toDataURL('image/png').split(',')[1]; }, list).then((x) => ({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(x, 'base64') }));
const album = async (list) => { const f = await file(list), [ch] = await Promise.all([a.p.waitForEvent('filechooser'), on(a, '.re-tool', '相簿').click()]); await ch.setFiles(f); };
await scene({ error: 'NotAllowedError' }); await to(a, '#scan', '.re-blind'); await see(a, '相機沒有開放'); await clean(a, '相機沒有開放', { file: process.env.SHOTS && 'scan-denied' });
await album([]); await see(a, '這張照片裡找不到二維碼。'); await album([{ ...cells(site + '?add=' + code), x: 330, y: 450, size: 380 }, { ...cells('https://example.com/menu'), x: 870, y: 450, size: 380 }]); await on(a, '.so-sheet .so-row', 'example.com').waitFor(); await on(a, '.so-sheet .so-row', '好友').click(); await on(a, 'button', '加好友').waitFor();
for (const [e, t] of [['NotFoundError', '找不到相機'], ['NotReadableError', '相機正在忙']]) { await scene({ error: e }); await to(a, '#scan', '.re-blind'); await see(a, t); await clean(a, t, { file: process.env.SHOTS && 'scan-' + e, wide: false }); }
await to(a, '#blocked', '.so-empty'); await F(a).evaluate(() => Object.defineProperty(navigator, 'userAgent', { configurable: true, get: () => 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X)' })); await scene({ error: 'NotAllowedError' });
for (const alone of [false, true]) { await a.p.evaluate((v) => Object.defineProperty(navigator, 'standalone', { configurable: true, value: v }), alone); await to(a, '#scan', '.re-blind'); await see(a, alone ? '從多工畫面滑掉' : '網站設定'); await clean(a, 'iPhone 的說明', { file: process.env.SHOTS && 'scan-iphone' + (alone ? '-app' : ''), wide: false }); }
console.log('✓ 相機沒開放、沒有相機、正在忙都說得出原因，照樣可以從相簿選；一張兩個碼讓人挑');

assert.deepEqual(a.errors, []); await done();

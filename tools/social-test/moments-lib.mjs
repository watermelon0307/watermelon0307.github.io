// 真人朋友圈那幾支測試共用的小工具（moments*.e2e.mjs）：等事情發生、在頁面裡畫照片、真的用手指拖。
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { open as shell, sleep } from './kit.mjs';
export const PAGE = 'Moments.dc.html', L = '.mo-layer ', V = L + '.so-view:not([inert]) ';
export const F = (x) => x.frame(PAGE), ok = (t) => console.log('✓ ' + t);
/** 專案裡的頭像當成測試用的大頭照 */
export const face = (f) => 'data:image/jpeg;base64,' + readFileSync(new URL('../../avatars/' + f, import.meta.url)).toString('base64');
export const until = async (fn, word, ms = 15000) => { let last = null; for (const t = Date.now(); Date.now() - t < ms;) { const r = await Promise.resolve().then(fn).catch((e) => { last = e; return null; }); if (r) return r; await sleep(120); } throw new Error('沒有等到：' + word + (last ? '（' + last.message.slice(0, 160) + '）' : '')); };
/** 最上面那一頁裡的東西；on＝不管哪一層（面板、選單、提示），拿最後一個 */
export const at = (x, sel, hasText) => F(x).locator(V + sel, hasText ? { hasText } : undefined);
export const on = (x, sel, hasText) => F(x).locator(L + sel, hasText ? { hasText } : undefined).last();
export const line = async (l) => (await l.innerText()).replace(/\s*\n\s*/g, '|').trim();
export const toast = (x, text) => until(async () => (await on(x, '.so-toast').innerText()).includes(text), '提示「' + text + '」');
export const say = (x, sel, text) => until(async () => (await at(x, sel).allInnerTexts()).some((t) => t.includes(text)), '畫面上的「' + text + '」');
export const back = async (x) => { await at(x, '.so-bar [aria-label="返回"]').click(); await sleep(380); };
/** 開一支手機。機器很忙的時候第一次載入會逾時，再試一次 */
export async function start(x, o) { for (let n = 0; ; n++) { try { await shell(x, o); x.p.setDefaultTimeout(15000); return x; } catch (e) { if (n > 1 || !/Timeout/.test(e.message)) throw e; await x.ctx?.close().catch(() => {}); } } }
/** 打開朋友圈；friends＝切到好友那一邊 */
export async function page(x, hash = '') { await x.nav(PAGE + hash); await until(() => F(x), '朋友圈'); await F(x).waitForSelector('.mo-sw', { state: 'attached' }); }
export async function friends(x, sel = '.mo-feed') { await F(x).locator('#mroot .mo-sw button', { hasText: '好友' }).click(); await at(x, '').first().waitFor(); await F(x).waitForSelector(V.trim().replace(/ $/, '') + sel); }
/** 整支手機重開 */
export async function reload(x) { await x.p.reload(); await x.p.waitForFunction(() => window.WarmthOS && window.YowenID?.session()?.id, null, { timeout: 45000 }); await sleep(1200); }
export const pen = async (x) => { await at(x, '.mo-pen').click(); await at(x, '.mo-ink textarea').waitFor(); };
export const send = (x, label = '發布') => at(x, '.mo-send .so-btn', label).click();
/** 某一則（看它的字）；它的「更多」裡的一項 */
export const entry = (x, text) => at(x, '.mo-e', text).first();
export const act = async (x, text, label) => { await entry(x, text).locator('.mo-dots').click(); await on(x, '.so-menu button', label).click(); };
export const go = (x, key, params) => F(x).evaluate(async ([key, params]) => { const { stageOf } = await import('./social/kit.mjs'), { go } = await import('./social/go.mjs'); await go(stageOf(document.querySelector('.mo-layer .so-in')), key, params); }, [key, params]);

// ---------- 內容 ----------
const INK = { 紅: '#b5544d', 綠: '#3f7d5b', 藍: '#3d64a8', 黃: '#d9b24a' };
/** 在瀏覽器裡畫照片：[['紅', 1200, 900], …] → 可以交給檔案選擇的檔案 */
export const photos = (x, list) => Promise.all(list.map(async ([ink, w, h]) => ({ name: ink + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(await x.p.evaluate(([c0, w, h]) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = c0; g.fillRect(0, 0, w, h); g.fillStyle = 'rgba(255,255,255,.7)'; g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) / 4, 0, 7); g.fill(); return c.toDataURL('image/jpeg', .9).split(',')[1];
}, [INK[ink], w, h]), 'base64') })));
/** 在瀏覽器裡錄一段影片（一直在變的色塊），大過一段上傳的大小，才測得到分段 */
export const clip = async (x) => ({ name: '操場.webm', mimeType: 'video/webm', buffer: Buffer.from(await x.p.evaluate(async () => {
  const c = document.createElement('canvas'); c.width = 640; c.height = 480; const g = c.getContext('2d'), r = new MediaRecorder(c.captureStream(24), { mimeType: 'video/webm;codecs=vp8', videoBitsPerSecond: 8e6 }), bits = []; let n = 0; r.ondataavailable = (e) => { bits.push(e.data); n += e.data.size; };
  const t0 = performance.now(), draw = setInterval(() => { for (let y = 0; y < 480; y += 12) for (let i = 0; i < 640; i += 12) { g.fillStyle = `hsl(${Math.random() * 360} 60% 50%)`; g.fillRect(i, y, 12, 12); } }, 40); r.start(200);
  while ((n < 7e5 || performance.now() - t0 < 2500) && performance.now() - t0 < 12000) await new Promise((ok) => setTimeout(ok, 100)); clearInterval(draw); await new Promise((ok) => { r.onstop = ok; r.stop(); });
  const u = new Uint8Array(await new Blob(bits).arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s);
}), 'base64') });
/** 畫面上的照片照順序是哪幾張（看左上角的顏色） */
export const inks = (x, sel) => F(x).evaluate(async ([sel, INK]) => Promise.all([...document.querySelectorAll(sel)].map(async (im) => {
  await im.decode(); const c = document.createElement('canvas'); c.width = c.height = 1; const g = c.getContext('2d'); g.drawImage(im, 2, 2, 4, 4, 0, 0, 1, 1); const p = g.getImageData(0, 0, 1, 1).data, far = (hex) => [1, 3, 5].reduce((n, i, k) => n + Math.abs(parseInt(hex.slice(i, i + 2), 16) - p[k]), 0);
  return Object.keys(INK).sort((a, b) => far(INK[a]) - far(INK[b]))[0];
})), [sel, INK]);
/** 按「相簿」挑檔案，等每一張都傳好 */
export async function album(x, list, n = list.length) {
  const [ch] = await Promise.all([x.p.waitForEvent('filechooser'), at(x, '.mo-tools button', '相簿').click()]); await ch.setFiles(list);
  await until(() => F(x).evaluate(([v, n]) => document.querySelectorAll(v + '.mo-shots [data-k]').length === n && !document.querySelector(v + '.mo-shots :is(.up, .bad)'), [V, n]), n + ' 張照片傳好', 30000);
}
export const media = async (x, buffer, mime = 'image/jpeg', info = {}) => { const id = randomUUID(); await x.rpc('media_put', { p_id: id, p_data: 'data:' + mime + ';base64,' + buffer.toString('base64'), p_info: { name: 'x', part: 0, of: 1, ...info } }); return id; };
export const post = async (x, d) => { const id = randomUUID(); await x.rpc('moment_post', { p_id: id, p_data: d }); return id; };
export const refuse = async (p, code) => assert.rejects(p, (e) => { assert.match(e.message, code); return true; });

// ---------- 手指 ----------
export async function finger(x) { const cdp = await x.ctx.newCDPSession(x.p); return (type, px, py) => cdp.send('Input.dispatchTouchEvent', { type: 'touch' + type, touchPoints: type === 'End' ? [] : [{ x: px, y: py }] }); }
/** 按住、拖過去、放開 */
export async function drag(x, from, to, hold = 420) {
  const touch = await finger(x), mid = async (l) => { const b = await l.boundingBox(); return [b.x + b.width / 2, b.y + b.height / 2]; }, [x0, y0] = await mid(from), [x1, y1] = await mid(to);
  await touch('Start', x0, y0); await sleep(hold); for (let i = 1; i <= 10; i++) { await touch('Move', x0 + (x1 - x0) * i / 10, y0 + (y1 - y0) * i / 10); await sleep(30); } await sleep(160); await touch('End');
}

/** 霧與夜、手機與平板都沒有切字、按不到、看不清楚。換色調的漸變在很忙的機器上會拖比較久，有問題就等它停下來再看一次 */
export async function clean(x, name, { wide = true } = {}) {
  const check = async (why) => { let bad = await x.audit(PAGE); if (bad.length) { await sleep(900); bad = await x.audit(PAGE); } assert.deepEqual(bad, [], why); }, two = async (w) => { for (const t of ['night', 'mist']) { await x.tone(t); await check(name + '，' + w + (t === 'mist' ? '霧' : '夜')); } };
  await two(''); if (!wide) return; await x.size(820, 1180); await sleep(350); await two('平板'); await x.size(390, 844); await sleep(350);
}

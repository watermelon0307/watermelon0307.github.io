// 共同記憶、交換日記、時間膠囊的測試材料：在瀏覽器裡畫幾張像照片的圖，放進聊天室。
import { randomUUID } from 'node:crypto';
/** 在頁面裡畫：'sea' 'fire' 'cafe' 'snow' 'hill' 'train' → [{ data, w, h }] */
export const scenes = (page, names) => page.evaluate((names) => {
  const rnd = (seed) => { let n = seed; return () => { n = (n * 16807) % 2147483647; return n / 2147483647; }; };
  const make = (w, h, fn, seed) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'), r = rnd(seed); fn(g, w, h, r); const px = g.getImageData(0, 0, w, h); for (let i = 0; i < px.data.length; i += 4) { const n = (r() - .5) * 14; px.data[i] += n; px.data[i + 1] += n; px.data[i + 2] += n; } g.putImageData(px, 0, 0); return { data: c.toDataURL('image/jpeg', .84), w, h }; };
  const sky = (g, w, h, ...cs) => { const k = g.createLinearGradient(0, 0, 0, h); cs.forEach((c, i) => k.addColorStop(i / (cs.length - 1), c)); g.fillStyle = k; g.fillRect(0, 0, w, h); };
  const soft = (g, b, fn) => { g.save(); g.filter = 'blur(' + b + 'px)'; fn(); g.restore(); };
  const art = {
    sea: () => make(960, 640, (g, w, h, r) => { sky(g, w, h, '#8fa9c2', '#c9cfd2', '#efd2b4', '#d8b397'); soft(g, 10, () => { g.fillStyle = '#fbe6c8'; g.beginPath(); g.arc(w * .66, h * .52, 42, 0, 7); g.fill(); }); g.fillStyle = '#5d7a90'; g.fillRect(0, h * .58, w, h * .42); for (let i = 0; i < 260; i++) { const y = h * .58 + r() * h * .42, k = (y - h * .58) / (h * .42); g.fillStyle = 'rgba(247,221,190,' + (.1 + r() * .35) * (1 - k * .6) + ')'; g.fillRect(w * .66 + (r() - .5) * w * (.12 + k * .7), y, 10 + r() * 60 * (k + .3), 1.5 + k * 3); } soft(g, 3, () => { g.fillStyle = '#3f4d57'; g.beginPath(); g.moveTo(0, h * .58); g.lineTo(w * .2, h * .5); g.lineTo(w * .36, h * .575); g.fill(); }); }, 11),
    fire: () => make(720, 960, (g, w, h, r) => { sky(g, w, h, '#0f1626', '#1d2740', '#3a3b52'); const burst = (x, y, R, c) => { for (let i = 0; i < 90; i++) { const a = r() * 6.283, l = R * (.55 + r() * .45); g.strokeStyle = c; g.globalAlpha = .25 + r() * .6; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x + Math.cos(a) * l * .35, y + Math.sin(a) * l * .35); g.quadraticCurveTo(x + Math.cos(a) * l * .8, y + Math.sin(a) * l * .8, x + Math.cos(a) * l, y + Math.sin(a) * l + l * .12); g.stroke(); } g.globalAlpha = 1; soft(g, 26, () => { g.fillStyle = c; g.globalAlpha = .5; g.beginPath(); g.arc(x, y, R * .3, 0, 7); g.fill(); }); }; burst(w * .56, h * .3, 230, '#f4c98a'); burst(w * .26, h * .46, 130, '#e58f8a'); burst(w * .82, h * .52, 110, '#9fc3e8'); g.fillStyle = '#0b0f19'; g.fillRect(0, h * .84, w, h * .16); for (let i = 0; i < 26; i++) { const x = r() * w, k = 26 + r() * 22; g.beginPath(); g.arc(x, h * .85, k * .42, 0, 7); g.fill(); g.fillRect(x - k * .6, h * .87, k * 1.2, 90); } }, 23),
    cafe: () => make(900, 900, (g, w, h, r) => { sky(g, w, h, '#c9b8a2', '#a98d72', '#8a6f58'); soft(g, 30, () => { for (let i = 0; i < 16; i++) { g.fillStyle = ['#f3dfbd', '#dcb98a', '#7c8f86', '#e8cfae'][i % 4]; g.globalAlpha = .55; g.beginPath(); g.arc(r() * w, r() * h * .5, 30 + r() * 70, 0, 7); g.fill(); } g.globalAlpha = 1; }); g.fillStyle = '#6b4f3b'; g.fillRect(0, h * .62, w, h * .38); soft(g, 16, () => { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(w * .48, h * .8, 210, 44, 0, 0, 7); g.fill(); }); g.fillStyle = '#efe9df'; g.beginPath(); g.ellipse(w * .46, h * .78, 200, 46, 0, 0, 7); g.fill(); g.fillStyle = '#f8f4ec'; g.beginPath(); g.moveTo(w * .3, h * .56); g.lineTo(w * .62, h * .56); g.quadraticCurveTo(w * .6, h * .78, w * .46, h * .78); g.quadraticCurveTo(w * .32, h * .78, w * .3, h * .56); g.fill(); g.fillStyle = '#4b2f20'; g.beginPath(); g.ellipse(w * .46, h * .56, 142, 26, 0, 0, 7); g.fill(); g.fillStyle = '#d9b48c'; g.beginPath(); g.ellipse(w * .45, h * .56, 90, 14, .1, 0, 7); g.fill(); }, 37),
    snow: () => make(960, 700, (g, w, h, r) => { sky(g, w, h, '#a9b4c2', '#ccd3da', '#e6e9ec'); for (let i = 0; i < 7; i++) { const x = i * 150 - 40, k = 200 + r() * 160; g.fillStyle = ['#7d8792', '#6b747f', '#8a8f96'][i % 3]; g.fillRect(x, h * .72 - k, 140, k); for (let y = 0; y < 4; y++) for (let q = 0; q < 3; q++) if (r() > .4) { g.fillStyle = '#f2d9a5'; g.fillRect(x + 18 + q * 40, h * .72 - k + 24 + y * 52, 18, 26); } g.fillStyle = '#eef1f4'; g.fillRect(x - 6, h * .72 - k - 10, 152, 14); } g.fillStyle = '#eceff2'; g.fillRect(0, h * .7, w, h * .3); soft(g, 1.5, () => { for (let i = 0; i < 340; i++) { g.fillStyle = 'rgba(255,255,255,' + (.4 + r() * .6) + ')'; g.beginPath(); g.arc(r() * w, r() * h, 1 + r() * 4, 0, 7); g.fill(); } }); g.fillStyle = '#3f4650'; for (const x of [w * .47, w * .52]) { g.beginPath(); g.arc(x, h * .72, 11, 0, 7); g.fill(); g.fillRect(x - 13, h * .735, 26, 62); } }, 41),
    hill: () => make(720, 900, (g, w, h, r) => { sky(g, w, h, '#b9cfdd', '#dbe5e6', '#eef0e4'); ['#a9bfb4', '#8aa893', '#6a8c71'].forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 20) g.lineTo(x, h * (.52 + i * .13) + Math.sin(x / (130 - i * 20) + i * 2) * (46 - i * 8)); g.lineTo(w, h); g.fill(); }); for (let i = 0; i < 420; i++) { g.fillStyle = ['#f0c9d0', '#f7e3e4', '#e7a9b7'][i % 3]; g.globalAlpha = .7; g.beginPath(); g.arc(w * .72 + (r() - .5) * 380 * Math.sqrt(r()), h * .3 + (r() - .5) * 330 * Math.sqrt(r()), 4 + r() * 12, 0, 7); g.fill(); } g.globalAlpha = 1; g.strokeStyle = '#5a4a44'; g.lineWidth = 20; g.beginPath(); g.moveTo(w * .74, h * .78); g.quadraticCurveTo(w * .7, h * .5, w * .74, h * .34); g.stroke(); }, 53),
    train: () => make(1080, 640, (g, w, h, r) => { sky(g, w, h, '#e9c9a4', '#dfa98c', '#8f8aa0'); soft(g, 5, () => { for (let i = 0; i < 40; i++) { g.fillStyle = ['#5f6b62', '#4c5650', '#737f70'][i % 3]; const x = r() * w; g.fillRect(x, h * .56 - r() * 60, 30 + r() * 120, 400); } }); g.fillStyle = '#2f343d'; g.fillRect(0, 0, w, 46); g.fillRect(0, h - 120, w, 120); g.fillRect(0, 0, 60, h); g.fillRect(w - 60, 0, 60, h); g.fillRect(w * .5 - 14, 0, 28, h); }, 67)
  };
  return names.map((n) => art[n]());
}, names);
/** 直接放進聊天室的共享空間 → [{ id, w, h }] */
export async function blobs(who, room, shots) { const out = []; for (const s of shots) { const id = randomUUID(); await who.rpc('mini_blob_put', { p_room: room, p_id: id, p_data: s.data, p_name: 'photo.jpg' }); out.push({ id, w: s.w, h: s.h }); } return out; }
export const put = async (who, room, app, kind, item, id = randomUUID(), ver = null) => (await who.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: ver })).item;
export const mark = (who, id, kind, value = true) => who.rpc('mini_mark', { p_id: id, p_kind: kind, p_value: value });
/** 直接改資料庫（只有測試用：把時間往回撥）。連的是這次測試自己開的那一個資料庫 */
export async function sql(text, ...args) {
  const { createRequire } = await import('node:module'), pg = createRequire(process.env.SOCIAL_DEPS || import.meta.url)('pg');
  const c = new pg.Client({ database: process.env.DEV_DB }); await c.connect(); try { return (await c.query(text, args)).rows; } finally { await c.end(); }
}

// ---------- 測試共用 ----------
import { readFileSync } from 'node:fs';
import { sleep, open as shell } from './kit.mjs';
const L = 'Mini.html';
/** 等到這個條件成立（在頁面裡跑的函式）；沒等到就說是哪一件事沒發生 */
export async function until(frame, what, fn, arg, ms = 9000) { try { await frame.waitForFunction(fn, arg, { timeout: ms, polling: 120 }); console.log('  ✓ ' + what); } catch { throw new Error('沒有等到：' + what); } }
export function check(ok, what, more = '') { if (!ok) throw new Error('不對：' + what + (more !== '' ? '（' + (typeof more === 'string' ? more : JSON.stringify(more)) + '）' : '')); console.log('  ✓ ' + what); }
/** 這件事一定要失敗，而且是這個原因 */
export async function refused(promise, code, what) { let e = null; try { await promise; } catch (x) { e = x; } check(e && String(e.message).includes(code), what, e ? e.message : '竟然成功了'); }
/** 這個畫面在霧和夜都檢查一次。提示條會蓋住底下的東西，等它自己消失再看 */
export async function audits(x, what, tones = ['mist', 'night']) { await x.frame(L).waitForFunction(() => !document.querySelector('.so-toast.on'), null, { timeout: 12000 }); await sleep(350); for (const t of tones) { await x.tone(t); const bad = await x.audit(L); check(!bad.length, what + '，' + ({ mist: '霧', night: '夜' }[t] || t) + '檢查沒有問題', bad.join('；')); } await x.tone('mist'); }
/** 開一個小程式，回傳那個畫框。同一頁換個網址，外殼只會換 # 後面，舊的畫面還留在底下，所以每次都重新載入 */
export async function go(x, room, app, item) {
  await x.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '') + '&n=' + Math.random()); const f = x.frame(L); await f.evaluate(() => { window.__old = 1; location.reload(); }).catch(() => {});
  await f.waitForFunction(() => { const v = [...document.querySelectorAll('.so-view')].at(-1); return !window.__old && v && !v.inert && !!v.querySelector('.so-in')?.children.length && !v.querySelector('.so-wait'); }, null, { timeout: 20000 }); await sleep(450); return f;
}
/** 打開外殼。機器忙的時候載入會超過工具給的 7 秒，就關掉再開一次；開好之後每個動作多等一下（檢查的內容不變） */
export async function open(x, o) { for (let i = 0; ; i++) { try { await shell(x, o); break; } catch (e) { if (i > 2 || e.name !== 'TimeoutError') throw e; await x.ctx?.close().catch(() => {}); } } x.p.setDefaultTimeout(16000); return x; }
export const top = (f) => f.locator('.so-view').last();
export const panel = (f) => f.locator('.so-sheet').last();
export const press = (at, name) => at.getByRole('button', { name, exact: false }).last().click();
export const menu = async (f, name) => { await top(f).getByRole('button', { name: '更多' }).last().click(); await f.getByRole('menuitem', { name }).click(); };
export const back = async (f) => { await f.evaluate(() => window.WOS.handleBack()); await sleep(420); };
/** 畫好的圖當成要選的檔案 */
export const file = (shot, name = 'photo.jpg') => ({ name, mimeType: 'image/jpeg', buffer: Buffer.from(shot.data.split(',')[1], 'base64') });
/** 按下去會跳出系統的選檔視窗：選這些檔案 */
export async function choose(x, act, files) { const wait = x.p.waitForEvent('filechooser'); await act(); await (await wait).setFiles(files); }
/** 按下去會存一個檔案：拿到內容 */
export async function saved(x, act) { const wait = x.p.waitForEvent('download', { timeout: 40000 }); await act(); return readFileSync(await (await wait).path()); }
export const setDate = (box, value) => box.evaluate((el, v) => { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); }, value);
/** 出錯的時候留下每一邊的畫面 */
export const guard = (name, ...people) => { for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, async (e) => { console.log('✗', e?.message, String(e?.stack || '').split('\n').find((t) => /m5.*e2e/.test(t)) || ''); for (const [i, x] of people.entries()) await x.shot?.(name + '-fail-' + i).catch(() => {}); process.exit(1); }); };

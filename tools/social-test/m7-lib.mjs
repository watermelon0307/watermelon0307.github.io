// 旅行手帳、好友足跡的測試共用：把專案裡的風景圖變成有拍攝時間的照片、像人一樣從系統選檔、一個畫面檢查幾種色調。
import { readFileSync } from 'node:fs';
import { sleep, open } from './kit.mjs';
const BG = new URL('../../assets/vnskin/emptybox/bg/', import.meta.url);
/** 在 JPEG 前面加一段 EXIF（只有 DateTimeOriginal），taken 寫 '2026:12:14 07:42:10' */
function withExif(jpeg, taken) {
  const t = Buffer.alloc(8 + 18 + 18 + 20); t.write('II*\0', 0, 'latin1'); t.writeUInt32LE(8, 4);
  const entry = (at, tag, type, n, v) => { t.writeUInt16LE(tag, at); t.writeUInt16LE(type, at + 2); t.writeUInt32LE(n, at + 4); t.writeUInt32LE(v, at + 8); };
  t.writeUInt16LE(1, 8); entry(10, 0x8769, 4, 1, 26); t.writeUInt16LE(1, 26); entry(28, 0x9003, 2, 20, 44); t.write(taken + '\0', 44, 'latin1');
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), t]), head = Buffer.from([0xff, 0xe1, 0, 0]); head.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([jpeg.subarray(0, 2), head, body, jpeg.subarray(2)]);
}
/** 一張 1600 寬的 JPEG；taken 給了就寫進拍攝時間；tall 裁成直的 */
export async function photo(a, name, taken, tall) {
  const src = 'data:image/webp;base64,' + readFileSync(new URL(name + '.webp', BG)).toString('base64');
  const url = await a.p.evaluate(async ([src, tall]) => { const i = new Image(); i.src = src; await i.decode(); const c = document.createElement('canvas'), r = tall ? 3 / 4 : 4 / 3, w = Math.min(i.width, i.height * r), h = w / r; c.width = tall ? 1200 : 1600; c.height = c.width / r; c.getContext('2d').drawImage(i, (i.width - w) / 2, (i.height - h) / 2, w, h, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .88); }, [src, !!tall]);
  const jpeg = Buffer.from(url.split(',')[1], 'base64'); return { name: name.split('/').at(-1) + '.jpg', mimeType: 'image/jpeg', buffer: taken ? withExif(jpeg, taken) : jpeg };
}
/** 打開外殼。整台機器很忙的時候，第一次常常來不及，再試一次 */
export async function start(a, o) { for (let i = 0; ; i++) { try { await open(a, o); a.p.setDefaultTimeout(15000); return a; } catch (e) { if (i > 4 || e.name !== 'TimeoutError') throw e; await a.ctx?.close().catch(() => {}); } } }
/** 在外殼裡打開一頁，等它真的出現（機器忙的時候要好幾秒）；wait：再等這個東西畫出來 */
export async function visit(x, url, wait) { await x.nav(url); const part = url.split('#')[0]; for (let i = 0; i < 160 && !x.frame(part); i++) await sleep(150); const f = x.frame(part); if (!f) throw new Error('沒有打開：' + part); if (wait) await f.waitForSelector(wait, { timeout: 20000 }); else await sleep(600); return f; }
/** 按下去會跳出系統的選檔視窗：選這些檔案 */
export async function choose(a, press, files) { const wait = a.p.waitForEvent('filechooser'); await press(); await (await wait).setFiles(files); }
/** 按下去會存一個檔案：拿到檔名和內容 */
export async function saved(a, press) { const wait = a.p.waitForEvent('download', { timeout: 20000 }); await press(); const d = await wait; return { name: d.suggestedFilename(), data: readFileSync(await d.path()) }; }
/** 等到這個條件成立（頁面裡的函式）；沒等到就說是哪一件事沒發生 */
export async function until(frame, what, fn, arg, ms = 18000) { try { await frame.waitForFunction(fn, arg, { timeout: ms, polling: 120 }); } catch { throw new Error('沒有等到：' + what); } }
export function check(ok, what, more = '') { if (!ok) throw new Error('不對：' + what + (more !== '' ? '（' + (typeof more === 'string' ? more : JSON.stringify(more)) + '）' : '')); console.log('  ✓ ' + what); }
/** 這個畫面在這幾種色調下都檢查一次（超出、切字、按不到、對比）。提示條會蓋住底下的東西，等它自己消失再看；機器很忙的時候換色調的過場還沒走完，停下來了還是不對才算 */
export async function audits(x, what, tones = ['mist', 'night']) { await x.frame('Mini.html').waitForFunction(() => !document.querySelector('.so-toast.on'), null, { timeout: 20000 }); await sleep(250); for (const t of tones) { await x.tone(t); let bad = await x.audit('Mini.html'); for (let i = 0; bad.length && i < 3; i++) { await sleep(600); bad = await x.audit('Mini.html'); } check(!bad.length, what + '，' + ({ mist: '霧', night: '夜' }[t] || t) + '檢查沒有問題', bad.join('；')); } await x.tone('mist'); }
/** 最上面那一頁、那一張面板 */
export const top = (f) => f.locator('.so-view').last();
export const panel = (f) => f.locator('.so-sheet').last();
export const more = async (f, name) => { await top(f).getByRole('button', { name: '更多' }).click(); await f.getByRole('menuitem', { name }).click(); };
export const shut = async (f) => { await panel(f).getByRole('button', { name: '關閉' }).click(); await sleep(350); };
/** 今天前後幾天，照瀏覽器那邊的日曆算：'2026-12-23' */
export const dayKey = (a, by = 0) => a.p.evaluate((by) => { const d = new Date(); d.setDate(d.getDate() + by); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-'); }, by);
/** 出錯的時候留下兩邊的畫面 */
export const guard = (name, ...people) => process.on('uncaughtException', async (e) => { console.log('✗', e.message, (e.stack || '').split('\n').find((x) => /m7.*e2e/.test(x)) || ''); for (const [i, x] of people.entries()) await x.shot(name + '-fail-' + i).catch(() => {}); process.exit(1); });

// 共同坑單、觀影清單、閱讀清單的測試共用：開外殼、打開小程式、等對方那邊自己更新、每個畫面換色調檢查。
import { randomUUID } from 'node:crypto';
import { open, sleep } from './kit.mjs';
const two = (n) => String(n).padStart(2, '0');
/** 今天前後幾天：'2026-12-23' */
export const key = (by = 0) => { const d = new Date(); d.setDate(d.getDate() + by); return [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join('-'); };
/** 打開外殼；整台機器很忙的時候第一次常常來不及，再試一次 */
async function one(a, o) { for (let i = 0; ; i++) { try { await open(a, o); a.p.setDefaultTimeout(20000); return a; } catch (e) { if (i > 5 || e.name !== 'TimeoutError') throw e; await a.ctx?.close().catch(() => {}); } } }
export async function start(...l) { for (const [a, o] of l) await one(a, o); }
export const F = (x) => x.frame('Mini.html');
let nth = 0;   // 網址一樣的話外殼不會再開一次，所以每次都加一個不同的尾巴
export async function go(x, room, app, item) { await x.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '') + '&t=' + ++nth); for (let i = 0; !F(x) && i < 150; i++) await sleep(200); await until(F(x), app + ' 打開了', (k) => location.hash.includes('app=' + k) && !!document.querySelector('.so-view:last-of-type .so-body > *'), app, 45000); await sleep(350); return F(x); }
/** 等到頁面裡這個條件成立；沒等到就說是哪一件事沒發生 */
export async function until(f, what, fn, arg, ms = 22000) { try { await f.waitForFunction(fn, arg, { timeout: ms, polling: 120 }); } catch { throw new Error('沒有等到：' + what); } console.log('  ✓ ' + what); }
export async function poll(what, fn, ms = 22000) { const t0 = Date.now(); for (;;) { const r = await fn(); if (r) { console.log('  ✓ ' + what); return r; } if (Date.now() - t0 > ms) throw new Error('沒有等到：' + what); await sleep(200); } }
export function check(ok, what, more = '') { if (!ok) throw new Error('不對：' + what + (more !== '' ? '（' + (typeof more === 'string' ? more : JSON.stringify(more)) + '）' : '')); console.log('  ✓ ' + what); }
/** 這個畫面在這幾種色調下都檢查一次（超出、切字、按不到、對比）。提示條會蓋住底下的東西，等它自己消失再看；過場還沒走完的，停下來還是不對才算 */
export async function audits(x, what, tones = ['mist', 'night']) {
  await F(x).waitForFunction(() => !document.querySelector('.so-toast.on'), null, { timeout: 20000 }); await sleep(250);
  for (const t of tones) { await x.tone(t); let bad = await x.audit('Mini.html'); for (let i = 0; bad.length && i < 3; i++) { await sleep(600); bad = await x.audit('Mini.html'); } check(!bad.length, what + '（' + { mist: '霧', night: '夜', sakura: '粉', mint: '薄荷' }[t] + '）', bad.slice(0, 3)); }
  if (tones.at(-1) !== 'mist') await x.tone('mist');
}
/** 最上面那一頁、那一張面板 */
export const view = (f) => f.locator('.so-view').last();
export const panel = (f) => f.locator('.so-sheet').last();
export const tap = (l, name, o = {}) => l.getByRole('button', { name, exact: typeof name === 'string', ...o }).first().click();
export const more = async (f, name) => { await view(f).getByRole('button', { name: '更多' }).click(); await f.getByRole('menuitem', { name }).click(); };
export const back = async (f) => { await view(f).locator('.so-bar > button').first().click(); await sleep(450); };
export const shut = async (f) => { await panel(f).getByRole('button', { name: '關閉' }).click(); await sleep(400); };
/** 伺服器上這個人看得到的東西 */
export const rows = async (x, room, app, kind) => (await x.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items.filter((i) => (!kind || i.kind === kind) && !i.gone);
export const mark = (i, kind, who) => i.marks.find((m) => m.k === kind && m.p === who.me.id)?.v;
export async function put(x, room, app, kind, item, id = randomUUID()) { const r = await x.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: null }); return r.item; }
/** 抓著一個東西拖一段距離 */
export async function drag(x, l, dx, dy) { await l.evaluate((el) => el.scrollIntoView({ block: 'center' })); await sleep(250); const b = await l.boundingBox(), px = b.x + b.width / 2, py = b.y + Math.min(18, b.height / 2), m = x.p.mouse; await m.move(px, py); await m.down(); for (let i = 1; i <= 8; i++) await m.move(px + dx * i / 8, py + dy * i / 8); await sleep(60); await m.up(); }
/** 出錯的時候留下兩邊的畫面。只處理第一個錯，截圖失敗也照樣結束 */
export const guard = (name, ...people) => { let hit = false; const end = async (e) => { if (hit) return; hit = true; console.log('✗', e?.message, (e?.stack || '').split('\n').find((x) => /m13.*e2e/.test(x)) || ''); for (const [i, x] of people.entries()) try { await x.shot?.(name + '-fail-' + i); } catch { /* 頁面還沒開好 */ } process.exit(1); }; process.on('uncaughtException', end); process.on('unhandledRejection', end); };
/** 走到最後：沒有任何一頁丟出錯誤 */
export const clean = (...people) => { for (const x of people) check(!x.errors.length, x.nick + '那邊沒有出過錯', x.errors); };

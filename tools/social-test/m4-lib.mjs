// 一起學習、自動化、自訂小程式的 e2e 共用：開小程式、等一件事發生、檢查畫面。
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { sleep, open as shell } from './kit.mjs';
const L = 'Mini.html';
export const id = () => randomUUID();
export const put = async (who, room, app, kind, item, key = id(), ver = null) => (await who.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: key, p_item: item, p_ver: ver })).item;
export const mark = (who, key, kind, value = true) => who.rpc('mini_mark', { p_id: key, p_kind: kind, p_value: value });
export const items = async (who, room, app, kind) => (await who.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items.filter((x) => !x.gone && (!kind || x.kind === kind));
export const words = async (who, room) => (await who.rpc('messages', { p_room: room, p_before: null, p_limit: 60 })).messages;
/** 直接改資料庫（把時間往回撥）。連的是這次測試自己開的那一個 */
export async function sql(text, ...args) { const pg = createRequire(process.env.SOCIAL_DEPS || import.meta.url)('pg'), c = new pg.Client({ database: process.env.DEV_DB }); await c.connect(); try { return (await c.query(text, args)).rows; } finally { await c.end(); } }

export function check(ok, what, more = '') { if (!ok) throw new Error('不對：' + what + (more !== '' ? '（' + (typeof more === 'string' ? more : JSON.stringify(more)).slice(0, 600) + '）' : '')); console.log('  ✓ ' + what); }
export async function until(frame, what, fn, arg, ms = 9000) { try { await frame.waitForFunction(fn, arg, { timeout: ms, polling: 120 }); console.log('  ✓ ' + what); } catch { throw new Error('沒有等到：' + what); } }
/** 伺服器那邊等到（函式回傳真的就算） */
export async function soon(what, fn, ms = 8000) { const t = Date.now(); for (;;) { const r = await fn(); if (r) { console.log('  ✓ ' + what); return r; } if (Date.now() - t > ms) throw new Error('沒有等到：' + what); await sleep(250); } }
export async function refused(promise, code, what) { let e = null; try { await promise; } catch (x) { e = x; } check(e && String(e.message).includes(code), what, e ? e.message : '竟然成功了'); }
/** 這個畫面在霧和夜都檢查一次。提示條會蓋住底下的東西，等它自己消失再看 */
export async function audits(x, what, tones = ['mist', 'night']) { await x.frame(L).waitForFunction(() => !document.querySelector('.so-toast.on'), null, { timeout: 12000 }); await sleep(350); for (const t of tones) { await x.tone(t); const bad = await x.audit(L); check(!bad.length, what + '，' + ({ mist: '霧', night: '夜' }[t] || t) + '檢查沒有問題', bad.join('；')); } await x.tone('mist'); }
/** 開一個小程式，回傳那個畫框。同一頁換個網址外殼只會換 # 後面，所以每次都重新載入 */
export async function go(x, room, app, item) {
  await x.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '') + '&n=' + Math.random()); const f = x.frame(L); await f.evaluate(() => { window.__old = 1; location.reload(); }).catch(() => {});
  await f.waitForFunction(() => { const v = [...document.querySelectorAll('.so-view')].at(-1); return !window.__old && v && !v.inert && !!v.querySelector('.so-in')?.children.length && !v.querySelector('.so-wait'); }, null, { timeout: 20000 }); await sleep(450); return f;
}
/** 機器忙的時候外殼載入會超過工具給的 7 秒，就關掉再開一次 */
export async function open(x, o) { for (let i = 0; ; i++) { try { await shell(x, o); break; } catch (e) { if (i > 2 || e.name !== 'TimeoutError') throw e; await x.ctx?.close().catch(() => {}); } } x.p.setDefaultTimeout(16000); return x; }
export const top = (f) => f.locator('.so-view').last();
export const panel = (f) => f.locator('.so-sheet:not(.out)').last();
export const press = (at, name) => at.getByRole('button', { name, exact: false }).last().click();
export const menu = async (f, name) => { await top(f).getByRole('button', { name: '更多' }).last().click(); await f.getByRole('menuitem', { name }).click(); };
export const back = async (f) => { await f.evaluate(() => window.WOS.handleBack()); await sleep(420); };
/** 畫面上真的錯誤。測試工具為了擋 service worker 會往每個框裡塞一段程式，那段在不透明來源的框裡自己就會丟錯，不是小程式的 */
export const own = (x) => x.errors.filter((e) => !/Failed to read the 'serviceWorker' property/.test(e));
/** 盒子裡面那一層（自訂小程式的內容） */
export async function inside(x) { for (let i = 0; i < 60; i++) { const f = x.p.frames().filter((y) => y.url() === 'about:srcdoc').at(-1); if (f && await f.evaluate(() => typeof window.mini === 'object' && document.readyState === 'complete').catch(() => false)) return f; await sleep(150); } throw new Error('沒有等到盒子裡的小程式'); }
/** 出錯的時候留下每一邊的畫面 */
export const guard = (name, ...people) => { for (const ev of ['uncaughtException', 'unhandledRejection']) process.on(ev, async (e) => { console.log('✗', e?.message, String(e?.stack || '').split('\n').find((t) => /m4.*e2e/.test(t)) || ''); for (const [i, x] of people.entries()) await x.shot?.(name + '-fail-' + i).catch(() => {}); process.exit(1); }); };

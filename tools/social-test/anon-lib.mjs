// 匿名箱、年度回顧的瀏覽器測試共用的幾個小工具。
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { open as start, sleep } from './kit.mjs';
export { assert, sleep };
process.env.LANG ||= 'C.UTF-8';   // 沒有設語系的機器上，Chromium 會把中文檔名換成 download
export const sql = (q) => { const r = spawnSync((process.env.PG_BIN ? process.env.PG_BIN + '/' : '') + 'psql', ['-X', '-q', '-t', '-A', '-v', 'ON_ERROR_STOP=1', '-d', process.env.DEV_DB, '-c', q], { encoding: 'utf8' }); if (r.status) throw new Error(r.stderr); return r.stdout.trim(); };
export const ok = (t) => console.log('✓ ' + t);
export const until = async (fn, what, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms;) { const r = await Promise.resolve().then(fn).catch(() => null); if (r) return r; await sleep(120); } throw new Error('等不到：' + what); };
/** 機器忙的時候外殼開得慢，再開一次 */
export const open = async (x, o) => { for (let i = 0; ; i++) try { return await start(x, o); } catch (e) { await x.ctx?.close(); if (i > 2) throw e; } };
export const F = (x) => x.frame('Social.html'), V = (x, sel, hasText) => F(x).locator('.so-view').last().locator(sel, hasText ? { hasText } : undefined), foot = (x) => V(x, '.so-foot .so-btn').last();
/** 面板、選單裡的按鈕 */
export const L = (x, sel, hasText) => F(x).locator('.so-sheet, .so-menu').last().locator(sel, hasText ? { hasText } : undefined);
export const toast = (x, word) => until(async () => (await F(x).locator('.so-toast.on').innerText({ timeout: 500 })).includes(word), '「' + word + '」的提示');
/** 霧和夜各檢查一次：切字、超出、對比、按不到 */
export const clean = async (x, what) => { for (const t of ['mist', 'night']) { await x.tone(t); assert.deepEqual(await x.audit('Social.html'), [], what + '，' + t); } await x.tone('mist'); };
/** PNG 的寬高 */
export const pngSize = (b) => { assert.equal(b.subarray(1, 4).toString(), 'PNG'); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
export const saved = async (x, click) => { const [d] = await Promise.all([x.p.waitForEvent('download', { timeout: 20000 }), click()]), list = []; for await (const c of await d.createReadStream()) list.push(c); return { name: d.suggestedFilename(), data: Buffer.concat(list) }; };

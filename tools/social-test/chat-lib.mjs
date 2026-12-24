// 聊天進階的測試共用：長按、等畫面、檢查樣子、把時間往回撥。
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { sleep } from './kit.mjs';
export const until = async (fn, word, ms = 9000) => { let last; for (const t = Date.now(); Date.now() - t < ms;) { try { const r = await fn(); if (r) return r; last = r; } catch (e) { last = e; } await sleep(90); } throw new Error('沒有等到：' + word + '（' + (last?.message || JSON.stringify(last)) + '）'); };
export const say = (who, room, body, meta = {}, kind = 'text') => who.rpc('send', { p_room: room, p_kind: kind, p_body: body, p_meta: meta, p_client_id: randomUUID() });
/** 直接看（改）測試自己的資料庫：把時間往回撥、叫一次排程工作 */
export async function database() {
  let pg; try { pg = await import('pg'); } catch { pg = createRequire(process.env.SOCIAL_DEPS || import.meta.url)('pg'); }
  const db = new (pg.Client || pg.default.Client)({ host: process.env.PGHOST, port: +process.env.PGPORT, user: process.env.PGUSER, database: process.env.DEV_DB }); await db.connect();
  return { all: async (q, v) => (await db.query(q, v)).rows, end: () => db.end() };
}
export const L = (x) => x.frame('Link.html'), S = (x) => x.frame('Social.html');
/** 打開聊天室，等我在這裡的記號拿齊了 */
export async function enter(x, room) { await x.nav('Link.html#room=' + room); await L(x).waitForFunction((id) => { const C = window.WarmthLinkExt?.S.chat; return C?.id === id && C.ch?.on && !C.loading; }, room, { timeout: 15000 }); }
export const row = (x, id) => L(x).locator('.lk-msg[data-id="' + id + '"]');
/** 真的按住那一則半秒多。回傳選單 */
export async function press(x, id) {
  const b = row(x, id).locator('[data-menu]').first(), menu = L(x).locator('dialog.lk-press[open]'); await b.scrollIntoViewIfNeeded(); await sleep(120); const r = await b.boundingBox();
  await x.p.mouse.move(r.x + Math.min(24, r.width / 2), r.y + Math.min(16, r.height / 2)); await x.p.mouse.down(); await menu.waitFor(); await x.p.mouse.up(); return menu;
}
export async function pick(x, id, name) { const menu = await press(x, id); await menu.getByRole('menuitem', { name, exact: true }).click(); await menu.waitFor({ state: 'detached' }); }
/** 按住送出鍵 */
export async function holdSend(x, name) { const r = await L(x).locator('.lk-send').boundingBox(); await x.p.mouse.move(r.x + 20, r.y + 20); await x.p.mouse.down(); await L(x).locator('.ch-float .so-menu').waitFor(); await x.p.mouse.up(); await L(x).getByRole('menuitem', { name }).click(); }
/** 霧和夜都檢查一次；wide：平板也檢查 */
export async function clean(x, part, name, wide = false) {
  const both = async (at) => { for (const t of ['night', 'mist']) { await x.tone(t); await sleep(400); assert.deepEqual(await x.audit(part), [], name + at + '，' + (t === 'mist' ? '霧' : '夜')); } };
  await both(''); if (!wide) return; await x.size(820, 1180); await both('（平板）'); await x.size(390, 844);
}
export const toast = (x, part, text) => until(() => x.frame(part).evaluate((t) => [...document.querySelectorAll('.so-toast.on')].some((e) => e.innerText.includes(t)), text), '提示「' + text + '」');
export { assert, sleep, randomUUID };

// m1（共同日程、投票、問答區）的測試共用的小東西。
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { sleep } from './kit.mjs';
export const F = (x) => x.frame('Mini.html');
/** 現在最上面那一頁（底下的還在，但是不能按） */
export const top = (x) => F(x).locator('.so-view:not([inert])').last();
export const until = async (f, what, ms = 15000) => { const t = Date.now(); let last; for (;;) { try { const v = await f(); if (v) return v; last = v; } catch (e) { last = String(e.message).split('\n')[0]; } if (Date.now() - t > ms) { throw new Error('等不到：' + what + '（最後：' + JSON.stringify(last) + '）'); } await sleep(80); } };
/** 沒過的時候留下每個人當時的畫面（until.look 裡的人） */
process.once('uncaughtException', async (e) => { for (const x of until.look || []) await x.shot('m1-沒過-' + x.nick).catch(() => {}); console.error(e); process.exit(1); });
/** 畫面上看得到這幾個字 */
export const sees = (x, text, what = text, ms) => until(async () => (await top(x).innerText()).includes(text), x.nick + ' 看得到「' + what + '」', ms);
export const start = async (x, room, app, item) => { x.p.setDefaultTimeout(15000); await x.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '')); await until(() => F(x), '小程式的頁面'); await F(x).waitForSelector('.so-view:not([inert]) .so-in > *', { timeout: 15000 }); await sleep(500); };
export const items = async (x, room, app, kind) => (await x.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items.filter((y) => !y.gone && (!kind || y.kind === kind));
export const get = async (x, id) => (await x.rpc('mini_get', { p_ids: [id] })).items[0];
export const put = async (x, room, app, kind, item, id = randomUUID()) => (await x.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: null })).item;
export const change = async (x, room, y, item) => (await x.rpc('mini_put', { p_room: room, p_app: y.app, p_kind: y.kind, p_id: y.id, p_item: item, p_ver: (await get(x, y.id)).ver })).item;
export const mark = (x, y, kind, value) => x.rpc('mini_mark', { p_id: y.id, p_kind: kind, p_value: value });
export const refused = (p, code, what) => assert.rejects(p, (e) => (String(e.message).includes(code) ? true : assert.fail(what + ' ← ' + e.message)), what);
/** 小選單裡的一項（下面可能還有一行說明，所以只比開頭） */
export const pickMenu = async (x, label) => { await F(x).locator('.so-menu').getByRole('menuitem', { name: new RegExp('^' + label) }).click(); await sleep(260); };
/** 右上角「更多」裡的一項 */
export const more = async (x, label) => { await top(x).getByLabel('更多', { exact: true }).click(); await pickMenu(x, label); };
export const button = (x, name) => top(x).getByRole('button', { name, exact: true });
export const back = async (x) => { await top(x).getByLabel('返回', { exact: true }).click(); await sleep(420); };
/** 整頁檢查要是空的。剛跳出來的提示本來就會蓋住下面幾秒，不算疊在一起 */
export const clean = async (x, what) => { await F(x).evaluate(() => document.querySelectorAll('.so-toast').forEach((n) => { n.dataset.audit = 'off'; })); const l = await x.audit('Mini.html'); assert.deepEqual(l, [], what + '：' + l.join('；')); };
/** 霧和夜、手機和平板，四種都要乾淨 */
export const everywhere = async (x, what) => { for (const [w, h] of [[390, 844], [820, 1180]]) { await x.size(w, h); for (const t of ['mist', 'night']) { await x.tone(t); await clean(x, what + '（' + (t === 'mist' ? '霧' : '夜') + ' ' + w + '）'); } } await x.tone('mist'); await x.size(390, 844); };
const two = (n) => String(n).padStart(2, '0'), day0 = new Date(); day0.setHours(0, 0, 0, 0);
const d = (n, h = 0, m = 0) => new Date(day0.getFullYear(), day0.getMonth(), day0.getDate() + n, h, m);
export const at = (n, h, m) => d(n, h, m).toISOString(), key = (n) => { const x = d(n); return x.getFullYear() + '-' + two(x.getMonth() + 1) + '-' + two(x.getDate()); }, say = (n) => { const x = d(n); return x.getMonth() + 1 + ' 月 ' + x.getDate() + ' 日'; };
export const ok = (t) => console.log('✓ ' + t);

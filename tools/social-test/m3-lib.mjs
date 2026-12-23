// m3（共享資料庫、參考板、專案管理）的測試共用的小東西。
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { sleep } from './kit.mjs';
export const P = 'Mini.html', uid = () => randomUUID();
export const until = async (f, what, ms = 9000) => { const t = Date.now(); let last; for (;;) { try { const v = await f(); if (v) return v; last = v; } catch (e) { last = String(e.message).split('\n')[0]; } if (Date.now() - t > ms) { for (const x of until.look || []) await x.shot('m3-等不到-' + x.nick).catch(() => {}); throw new Error('等不到：' + what + '（最後：' + last + '）'); } await sleep(80); } };   // until.look：等不到的時候拍哪些人的畫面
export const clean = async (x, what) => { const l = await x.audit(P); assert.deepEqual(l, [], what + '：' + l.join('；')); };
export const start = async (x, room, app, item, sel) => { await x.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '')); await x.frame(P).waitForSelector(sel, { timeout: 15000, state: 'attached' }); await sleep(700); };
export const items = async (x, room, app) => (await x.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items;
export const put = async (x, room, app, kind, item) => { const id = uid(); await x.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: null }); return id; };
/** 手指：從 from 按住（hold 毫秒）再走過 path，每一步停一下，最後放開。座標是相對於 el 的 0–1 */
export const finger = (frame, sel, from, path, { hold = 0, pause = 30, type = 'touch', id = 5 } = {}) => frame.evaluate(async ([sel, from, path, hold, pause, type, id]) => {
  const el = document.querySelector(sel), r = el.getBoundingClientRect(), at = ([x, y]) => ({ clientX: r.left + x * r.width, clientY: r.top + y * r.height }), wait = (ms) => new Promise((f) => setTimeout(f, ms)), ev = (n, k, p) => n.dispatchEvent(new PointerEvent(k, { bubbles: true, cancelable: true, pointerId: id, pointerType: type, isPrimary: true, button: k === 'pointermove' ? -1 : 0, buttons: k === 'pointerup' ? 0 : 1, ...at(p) }));
  const p0 = at(from), hit = document.elementFromPoint(p0.clientX, p0.clientY) || el; ev(hit, 'pointerdown', from); if (hold) await wait(hold); for (const p of path) { ev(hit, 'pointermove', p); await wait(pause); } ev(hit, 'pointerup', path.at(-1) || from);
}, [sel, from, path, hold, pause, type, id]);
/** 幾張看得出差別的小照片 */
export const pictures = (x, n = 3) => x.p.evaluate((n) => Array.from({ length: n }, (_, i) => { const c = document.createElement('canvas'); c.width = [640, 480, 600][i % 3]; c.height = [480, 640, 600][i % 3]; const g = c.getContext('2d'), q = g.createLinearGradient(0, 0, 0, c.height), [a, b, d] = [['#E9CDB2', '#6E90AC', '#F8E9C8'], ['#D7E0DE', '#5E7F64', '#C08A66'], ['#4A3A2C', '#2F2620', '#EFE7DA']][i % 3]; q.addColorStop(0, a); q.addColorStop(1, b); g.fillStyle = q; g.fillRect(0, 0, c.width, c.height); g.fillStyle = d; g.beginPath(); g.arc(c.width * (.35 + i * .1), c.height * .42, c.width * .16, 0, 7); g.fill(); return c.toDataURL('image/jpeg', .86); }), n).then((l) => l.map((d, i) => ({ name: '照片' + (i + 1) + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(d.split(',')[1], 'base64') })));
export async function choose(x, press, files) { const w = x.p.waitForEvent('filechooser'); await press(); await (await w).setFiles(files); }

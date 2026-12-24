// m3（共享資料庫、參考板、專案管理）的測試共用的小東西。
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import { sleep } from './kit.mjs';
export const P = 'Mini.html', uid = () => randomUUID();
export const until = async (f, what, ms = 9000) => { const t = Date.now(); let last; for (;;) { try { const v = await f(); if (v) return v; last = v; } catch (e) { last = String(e.message).split('\n')[0]; } if (Date.now() - t > ms) { for (const x of until.look || []) await x.shot('m3-等不到-' + x.nick).catch(() => {}); throw new Error('等不到：' + what + '（最後：' + last + '）'); } await sleep(80); } };   // until.look：等不到的時候拍哪些人的畫面
/** 整頁檢查要是空的。剛跳出來的提示本來就會蓋住下面幾秒，不算疊在一起 */
export const clean = async (x, what) => { await x.frame(P).evaluate(() => document.querySelectorAll('.so-toast').forEach((n) => { n.dataset.audit = 'off'; })); const l = await x.audit(P); assert.deepEqual(l, [], what + '：' + l.join('；')); };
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
/** 直接放一張照片進去（不經過畫面） */
export async function blob(x, room, file) { const id = uid(); await x.rpc('mini_blob_put', { p_room: room, p_id: id, p_data: 'data:image/jpeg;base64,' + file.buffer.toString('base64'), p_name: file.name }); return id; }
/** 兩個人的聊天之外：開一個群組 */
export const group = async (x, name, others) => (await x.rpc('group_create', { p_name: name, p_ids: others.map((o) => o.me.id) })).room;
export const day = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }, noon = (n) => new Date(day(n) + 'T12:00:00').toISOString();
export const COLS = { 'c:a': { n: '待辦', k: 'todo', o: 0 }, 'c:b': { n: '進行中', k: 'doing', o: 1 }, 'c:c': { n: '等別人', k: 'wait', o: 2 }, 'c:d': { n: '完成', k: 'done', o: 3 } };
/** 一個做到一半的專案：七張卡片，有做完的、過期的、等別人的、被擋住的，加上留言和每週進度 */
export async function halfway(a, b, room) {
  const p = await put(a, room, 'project', 'project', { title: '畢業展攝影集', body: '四十張照片，一本翻得下去的書。', pos: 1024, data: { ...COLS, start: day(-20), end: day(16), 'l:x': { n: '內容', t: 0, o: 0 }, 'l:y': { n: '印製', t: 5, o: 1 }, 'm:1': { n: '選好照片', at: day(-4), ok: 1, o: 0 }, 'm:2': { n: '送印', at: day(9), o: 1 }, ['p:' + a.me.id]: '選照片、寫序', ['p:' + b.me.id]: '排版、跟印刷廠聯絡' } }), C = {}; let n = 0;
  for (const [k, x, title, state, o] of [['pick', a, '從三百張挑到四十張', 'd', { duty: a.me.id, data: { fin: Date.now() - 4 * 864e5, est: 8, 'l:x': 1 } }], ['paper', b, '跟紙廠要紙樣', 'd', { duty: b.me.id, data: { fin: Date.now() - 864e5, est: 2, 'l:y': 1 } }], ['lay', b, '排版試做八頁', 'b', { duty: b.me.id, due: noon(2), data: { start: day(-3), est: 16, 'l:x': 1, 'k:1': { t: '先排封面', d: 1, o: 1 }, 'k:2': { t: '跨頁不要切到臉', d: 0, o: 2 } } }], ['words', a, '寫序', 'a', { duty: a.me.id, due: noon(-1), data: { est: 4, 'l:x': 1 } }], ['quote', b, '印刷廠回報價', 'c', { duty: b.me.id, due: noon(5), data: { 'l:y': 1 } }], ['proof', a, '打樣、對顏色，名字很長的卡片也要看得完：封面燙銀要另外打一次樣', 'a', { due: noon(8), data: { start: day(6), 'l:y': 1 } }], ['party', a, '開幕那天的點心', 'a', {}]]) C[k] = await put(x, room, 'project', 'card', { parent: p, title, body: '', state, pos: ++n * 1024, ...o });
  for (const q of ['lay', 'quote']) await a.rpc('mini_put', { p_room: room, p_app: 'project', p_kind: 'card', p_id: C.proof, p_item: { data: { ['b:' + C[q]]: 1 } }, p_ver: (await a.rpc('mini_get', { p_ids: [C.proof] })).items[0].ver });
  return { p, C, say: await put(b, room, 'project', 'log', { parent: C.lay, body: '封面先用河邊那張', pos: Date.now() }), week: await put(b, room, 'project', 'log', { parent: p, body: '這週選好照片了，下週開始排版。', pos: Date.now(), data: { w: day(0) } }) };
}

// 共同畫板、共同創作的測試共用：開兩台、打開小程式、等對方那邊自己更新、用滑鼠畫線、比對兩邊的畫、放幾本寫好的書。
import { randomUUID } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { open, sleep } from './kit.mjs';
import { pack, packRings } from '../../os/mini/draw/pack.mjs';

// ---------- 開兩台、等、檢查 ----------
async function one(a, o) { for (let i = 0; ; i++) try { await open(a, o); a.p.setDefaultTimeout(20000); return a; } catch (e) { if (i > 5 || e.name !== 'TimeoutError') throw e; await a.ctx?.close().catch(() => {}); } }
/** 整台機器很忙的時候第一次常常來不及，再試一次。一台開好再開下一台 */
export async function start(...l) { for (const [a, o] of l) await one(a, o); }
export const F = (x) => x.frame('Mini.html');
let nth = 0;   // 網址一樣的話外殼不會再開一次，每次加一個不同的尾巴
export async function go(x, room, app, item) { await x.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '') + '&t=' + ++nth); for (let i = 0; !F(x) && i < 150; i++) await sleep(200); await until(F(x), app + ' 打開了', (k) => location.hash.includes('app=' + k) && !!document.querySelector('.so-view:last-of-type .so-body > *'), app, 45000); await sleep(350); return F(x); }
export async function until(f, what, fn, arg, ms = 22000) { try { await f.waitForFunction(fn, arg, { timeout: ms, polling: 120 }); } catch { throw new Error('沒有等到：' + what); } console.log('  ✓ ' + what); }
export async function poll(what, fn, ms = 22000) { const t0 = Date.now(); for (;;) { const r = await fn(); if (r) { console.log('  ✓ ' + what); return r; } if (Date.now() - t0 > ms) throw new Error('沒有等到：' + what); await sleep(200); } }
export function check(ok, what, more = '') { if (!ok) throw new Error('不對：' + what + (more !== '' ? '（' + (typeof more === 'string' ? more : JSON.stringify(more)) + '）' : '')); console.log('  ✓ ' + what); }
/** 這個畫面在這幾種色調下都檢查（超出、切字、按不到、字太小、對比）。提示條會蓋住底下，等它自己消失再看 */
export async function audits(x, what, tones = ['mist', 'night']) {
  await F(x).waitForFunction(() => !document.querySelector('.so-toast.on'), null, { timeout: 20000 }); await sleep(250); const zh = { mist: '霧', night: '夜', sakura: '粉', mint: '薄荷' };
  for (const t of tones) { await x.tone(t); let bad = await x.audit('Mini.html'); for (let i = 0; bad.length && i < 3; i++) { await sleep(500); bad = await x.audit('Mini.html'); } check(!bad.length, what + '（' + zh[t] + '）', bad.slice(0, 3)); }
  if (tones.at(-1) !== 'mist') await x.tone('mist');
}
export const view = (f) => f.locator('.so-view').last(), panel = (f) => f.locator('.so-sheet').last();
export const tap = (l, name, o = {}) => l.getByRole('button', { name, exact: typeof name === 'string', ...o }).first().click();
export const more = async (f, name) => { await view(f).getByRole('button', { name: '更多', exact: true }).click(); await f.getByRole('menuitem', { name }).click(); };
export const back = async (f) => { await view(f).locator('.so-bar .so-ib').first().click(); await sleep(450); };
export const shut = async (f) => { await panel(f).getByRole('button', { name: '關閉' }).click(); await sleep(400); };
export const has = (f, text, what = text) => until(f, what, (t) => document.querySelector('.so-view:last-of-type')?.textContent.includes(t), text);
export const guard = (name, ...people) => { let hit = false; const end = async (e) => { if (hit) return; hit = true; console.log('✗', e?.message, (e?.stack || '').split('\n').find((x) => /m12.*e2e/.test(x)) || ''); for (const [i, x] of people.entries()) try { await x.shot?.(name + '-fail-' + i); } catch { /* 頁面還沒開好 */ } process.exit(1); }; process.on('uncaughtException', end); process.on('unhandledRejection', end); };
export const clean = (...people) => { for (const x of people) check(!x.errors.length, x.nick + '那邊沒有出過錯', x.errors); };

// ---------- 伺服器 ----------
export const rows = async (x, room, app, kind) => (await x.rpc('mini', { p_room: room, p_app: app, p_since: 0 })).items.filter((i) => (!kind || i.kind === kind) && !i.gone);
export const one2 = async (x, id) => (await x.rpc('mini_get', { p_ids: [id] })).items[0];
export async function put(x, room, app, kind, item, id = randomUUID()) { await x.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: null }); return id; }
export async function edit(x, room, app, kind, id, item) { return (await x.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: (await one2(x, id)).ver })).item; }
export const mark = (x, id, k, v = true) => x.rpc('mini_mark', { p_id: id, p_kind: k, p_value: v });

// ---------- 畫 ----------
/** 在紙上畫一條線：點用 0–1 的比例；提筆以前可以先做一件事 */
export async function line(x, pts, { before, wait = 0, steps = 3 } = {}) { const r = await view(F(x)).locator('.draw-sheet').boundingBox(), m = x.p.mouse; await m.move(r.x + pts[0][0] * r.width, r.y + pts[0][1] * r.height); await m.down(); for (const p of pts.slice(1)) { await m.move(r.x + p[0] * r.width, r.y + p[1] * r.height, { steps }); if (wait) await sleep(wait); } await before?.(); await m.up(); }
export const dot = async (x, p) => { const r = await view(F(x)).locator('.draw-sheet').boundingBox(); await x.p.mouse.click(r.x + p[0] * r.width, r.y + p[1] * r.height); };
export const arc = (cx, cy, rx, ry, a0 = 0, a1 = 6.283, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const t = a0 + (a1 - a0) * i / n; return [cx + Math.cos(t) * rx, cy + Math.sin(t) * ry]; });
/** 紙上這幾個位置有沒有墨水（所有圖層疊起來），0–1 的比例 → [[r,g,b,a], …] */
export const look = (x, pts) => F(x).evaluate((pts) => { const all = [...document.querySelectorAll('.so-view:last-of-type .draw-sheet canvas')], c = document.createElement('canvas'), w = (c.width = 300), h = (c.height = 400), g = c.getContext('2d'); for (const n of all) { const p = getComputedStyle(n); if (p.display === 'none' || p.visibility === 'hidden') continue; g.globalAlpha = +p.opacity; g.drawImage(n, 0, 0, w, h); } return pts.map(([a, b]) => { const d = g.getImageData(Math.max(0, Math.round(a * w) - 3), Math.max(0, Math.round(b * h) - 3), 7, 7).data; let k = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > d[k + 3]) k = i - 3; return [...d.slice(k, k + 4)]; }); }, pts);
export const inked = async (x, p) => (await look(x, [p]))[0][3] > 40;
/** 兩邊看到的畫像不像：整張縮小再比，回傳平均差多少（0–255） */
export async function apart(x, y) { const shot = (z) => F(z).evaluate(() => { const c = document.createElement('canvas'); c.width = 60; c.height = 80; const g = c.getContext('2d'); for (const n of document.querySelectorAll('.so-view:last-of-type .draw-sheet canvas')) g.drawImage(n, 0, 0, 60, 80); return [...g.getImageData(0, 0, 60, 80).data].filter((_, i) => i % 4 === 3); }), [a, b] = [await shot(x), await shot(y)]; return a.reduce((n, v, i) => n + Math.abs(v - b[i]), 0) / a.length; }

/** 一盆植物：真的筆畫資料，照順序。給牆、縮時、快照用 */
export function plant() {
  let seed = 11; const r = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }, out = [], W = { pencil: 7, pen: 6, brush: 26, marker: 46, wash: 78 }, O = { pencil: 88, pen: 100, brush: 100, marker: 62, wash: 58 }; let l = 'a1';
  const s = (t, c, pts, w, o) => out.push({ t, c, w: w || W[t], o: o || O[t], l, s: Math.floor(r() * 65000), p: pack(pts.map(([x, y, p = .55]) => [x + (r() - .5) * 2.4, y + (r() - .5) * 2.4, p])) }), fill = (c, ring) => out.push({ t: 'fill', c, w: 1, o: 100, l, s: 1, p: packRings([ring]) }), row = (t, c, a, b, w, o) => { const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14)); s(t, c, Array.from({ length: n + 1 }, (_, i) => [a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n, .55 * (.7 + .5 * Math.sin(Math.PI * i / n))]), w, o); };
  fill('#E9EEF0', [[90, 120], [780, 120], [780, 960], [90, 960]]); s('wash', '#BFD3DC', [[140, 220, .6], [300, 240, .7], [520, 210, .7], [730, 250, .6]], 170, 46); s('wash', '#D9E3DF', [[130, 520, .6], [340, 560, .7], [600, 520, .7], [740, 580, .6]], 200, 50); s('wash', '#F0DDBB', [[600, 180, .6], [640, 260, .7], [560, 330, .6]], 150, 40);
  row('pencil', '#5A6570', [90, 120], [92, 962], 8); row('pencil', '#5A6570', [780, 118], [782, 960], 8); row('pencil', '#5A6570', [86, 122], [786, 118], 8); row('pencil', '#5A6570', [434, 122], [436, 958], 7); row('marker', '#B8906A', [20, 1010], [1180, 1004], 56, 70); row('marker', '#C9A27C', [20, 1060], [1180, 1056], 70, 64);
  l = 'b2'; fill('#C4694A', [[470, 1010], [860, 1010], [812, 1330], [520, 1330]]); fill('#B45A3D', [[448, 950], [882, 950], [874, 1030], [458, 1030]]); s('wash', '#8F3F28', [[800, 980, .6], [820, 1100, .7], [780, 1290, .7]], 90, 40);
  const g = ['#3F6B4E', '#5B8A57', '#7FA65A', '#2F5745', '#9BB86B']; for (let i = 0; i < 26; i++) { const ang = -Math.PI / 2 + (i / 25 - .5) * 2.7 + (r() - .5) * .2, y0 = 960 - r() * 330 * (1 - Math.abs(i / 25 - .5)), x0 = 664 + Math.cos(ang) * 40, len = 230 + r() * 190, bend = (r() - .5) * .7; s('brush', g[i % 5], Array.from({ length: 23 }, (_, k) => { const t = k / 22, a = ang + bend * t; return [x0 + Math.cos(a) * len * t, y0 + Math.sin(a) * len * t, Math.sin(Math.PI * Math.min(1, t * .92 + .05)) ** .8 * .95]; }), 62 + r() * 34); }
  return out;
}
/** 筆畫分給幾個人、切成幾包送進資料庫。at：從開畫之後幾毫秒開始 */
export async function strokes(people, room, id, list, { at = 40000, gap = 2600, each = 14 } = {}) { let a = at, n = 0; for (let i = 0; i < list.length;) { const x = people[n++ % people.length], data = {}; let size = 0, k = 0; while (i < list.length && size < 7000 && k < each) { const s = list[i++]; data['k' + (k++).toString(36)] = { ...s, a: (a += gap) }; size += s.p.length + 90; } await put(x, room, 'draw', 'ink', { parent: id, data, state: 'done' }); } }
export const canvas = (x, room, title, data = {}, more = {}) => put(x, room, 'draw', 'canvas', { title, data: { mode: 'free', paper: 'white', size: 'tall', La1: { n: '圖層一', o: 100, z: 1 }, ...data }, ...more });

// ---------- 測試用的照片（當場算出來的 PNG，不放檔案） ----------
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; }), crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
export function png(w, h, fn) { const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const c = fn(x / w, y / h); for (let k = 0; k < 3; k++) raw[y * (w * 3 + 1) + 1 + x * 3 + k] = Math.max(0, Math.min(255, c[k])); } const part = (t, d) => { const o = Buffer.alloc(12 + d.length); o.writeUInt32BE(d.length); o.write(t, 4); d.copy(o, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; }, hd = Buffer.alloc(13); hd.writeUInt32BE(w); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2; return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part('IHDR', hd), part('IDAT', deflateSync(raw)), part('IEND', Buffer.alloc(0))]); }
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), grain = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return (s - Math.floor(s) - .5) * 10; };
export const face = (hair, cloth, wall, long) => png(300, 400, (x, y) => { const dx = x - .5, head = Math.hypot(dx / .19, (y - .4) / .2), top = Math.hypot(dx / .235, (y - .36) / .235); let c = mix(wall, wall.map((v) => v * .82), y); if (y > .66 - .1 * Math.cos(dx * 3.4) && Math.abs(dx) < .4 - Math.max(0, .75 - y) * .9) c = cloth; if (Math.abs(dx) < .07 && y > .52 && y < .7) c = [226, 188, 164]; if (top < 1 || (long && Math.abs(dx) < .235 && y > .36 && y < .72 && Math.abs(dx) > .13)) c = hair; if (head < 1 && y > .33 - Math.abs(dx) * .3) c = [238, 204, 180]; return c.map((v) => v + grain(x, y)); });
export const sea = () => png(480, 340, (x, y) => { const hz = .46; let c = y < hz ? mix([196, 214, 226], [240, 226, 206], y / hz) : mix([110, 146, 162], [52, 88, 108], (y - hz) / (1 - hz)); if (y > hz && Math.sin(y * 210 + Math.sin(x * 22) * 2) > .86) c = mix(c, [220, 232, 236], .4); if (Math.abs(x - .72) < .022 - (y - .2) * .02 && y > .18 && y < hz + .02) c = [246, 242, 234]; if (y > .8 + .06 * Math.sin(x * 5)) c = [62, 66, 60]; return c.map((v) => v + grain(x, y)); });
export async function photo(x, room, data) { const id = randomUUID(); await x.rpc('mini_blob_put', { p_room: room, p_id: id, p_data: 'data:image/png;base64,' + data.toString('base64'), p_name: '測試' }); return id; }

// ---------- 寫好的書（內容都是為了測試自己寫的） ----------
export const RAIN = [
  [0, '借傘', '雨是在末班車開走之後才停的。\n她站在月台盡頭，鞋尖滴著水，手裡握著一把不是自己的傘。傘柄上貼著一小塊膠布，寫著三個字，被水泡開了，只剩最後一個「安」。\n站務員從窗口探出頭來，問她是不是在等人。她想了一下，說：「在等雨停。」\n「已經停了。」\n「我知道。」她說，「所以不知道該不該走。」'],
  [1, '', '站務員把窗口的燈關掉一半，端出兩杯熱茶。杯子不成對，一只缺了口，他把好的那只推給她。\n「那把傘，是上星期三有人忘在這裡的。」他說，「我借給過六個人，每個人都還回來了。」\n「你怎麼知道我會還？」\n他沒有回答，只是指了指傘柄上的膠布。她湊近看，才發現那三個字底下，還壓著另外一層字。'],
  [0, '', '她用指甲慢慢把膠布掀開。\n底下是一行很小的鉛筆字：「還傘的時候，請告訴我今天發生的一件事。」\n她忽然想起來，早上出門以前，鄰居的小孩站在樓梯口，很認真地問她：雨下完了，會去哪裡？她當時趕著上班，只說了一句不知道。\n「我可以寫在這裡嗎？」她問。'],
  [1, '第七個人', '第二天早上，傘還回來了，靠在售票口旁邊，收得很整齊。\n膠布換了新的，上面沒有名字。站務員翻到背面，看到一行字，比前六個人的都長。他讀了兩遍，笑了一下，把今天的第一班車廣播晚了四秒鐘。\n沒有人發現。只有站在第三節車廂門口的她，抬頭看了一眼時鐘。']
];
export async function rain(P, room, { n = 9, data = {}, ...more } = {}) { const w = await put(P[0], room, 'cowrite', 'work', { title: '雨停之後', body: '一把傘，和七個借傘的人。', data: { type: 'novel', min: 100, max: 600, order: P.map((x) => x.me.id), cover: { art: 'rain', ink: 'dawn', n: 41 }, ...data }, pos: 1000, ...more }), ids = []; let i = 0; for (const [who, title, body] of RAIN.slice(0, n)) ids.push(await put(P[who], room, 'cowrite', 'part', { parent: w, title, body, pos: ++i * 1024 })); return { w, ids }; }
export async function harbor(P, room) {
  const w = await put(P[1], room, 'cowrite', 'work', { title: '霧港', body: '一座只有起霧的時候才找得到的港。', data: { type: 'world', cats: [{ id: 'who', n: '人物' }, { id: 'land', n: '地點' }, { id: 'thing', n: '物件' }, { id: 'law', n: '規矩' }], cover: { art: 'plain', ink: 'sea', n: 5 } }, pos: 3000 }), b = await photo(P[1], room, sea()), ids = {}; let i = 0;
  for (const [who, title, cat, body, d] of [[0, '白塔', 'land', '霧港唯一看得到海的地方。塔頂的燈不是給船看的，是給還沒決定要不要靠岸的人看的。\n每天傍晚由[[守塔人]]點燈，從來沒有人看過他上樓。塔底堆著[[鹽]]，一袋一袋，寫著日期。', { say: '港口北邊的燈塔', b }], [1, '守塔人', 'who', '沒有人知道他叫什麼名字，信封上也只寫「守塔人收」。\n他會記得每一個上岸的人穿什麼鞋子，但不會問他們從哪裡來。左手少了一根手指，自己說是「還掉的」。', { say: '看守[[白塔]]的人', aka: '阿燈' }], [0, '鹽', 'thing', '港口通用的錢。一小撮可以換一頓飯，一袋可以換一個答案。\n下雨的日子不收，所以下雨的日子大家都很客氣。'], [1, '起霧的規矩', 'law', '霧裡遇到的人，不能問名字；霧散了以後還站在你面前的，才可以。\n違反的人會被[[渡船]]載走一天，回來的時候少記得一件事。'], [0, '渡船', 'thing', '每天只開一班，時間由[[船長]]決定。船票是一句真話。'], [1, '舊郵局', 'land', '已經沒有人寄信了，可是每個星期三都會多出幾封。收件人欄寫的都是還沒到的人。'], [0, '沈知夏', 'who', '第一個在霧裡問了別人名字的人。她後來忘記的，是自己為什麼會來這裡。\n現在在[[舊郵局]]分信。', { say: '郵局的分信員' }]]) ids[title] = await put(P[who], room, 'cowrite', 'entry', { parent: w, title, body, data: { cat, ...d }, pos: ++i * 1024 });
  await put(P[1], room, 'cowrite', 'note', { parent: ids['白塔'], body: '燈要不要是綠色的？比較像在猶豫' }); return { w, ids };
}
export async function zine(P, room) {
  const w = await put(P[1], room, 'cowrite', 'work', { title: '夏天的作業', data: { type: 'free', cover: { art: 'leaf', ink: 'peach', n: 77 } }, pos: 4000 }), b = await photo(P[0], room, sea()), ids = []; let i = 0;
  for (const [who, t, title, body] of [[0, 'text', '冰箱的聲音', '七月的第二個星期，冰箱開始在半夜講話。\n不是壞掉，是那種很低、很穩的嗡嗡聲，像有人在隔壁房間說故事給小孩聽。我把椅子搬到廚房，坐著聽了一會兒，發現它每十七分鐘會停一次，停的時候整間屋子突然變得很大。\n隔天我跟你說，你說你家的也會。我們就約好，下次停的時候一起數。'], [1, 'big', '', '熱到連影子都想躲進來'], [0, 'pic', '早上六點的堤防', '走到底的時候，海還沒醒。'], [1, 'list', '還沒做完的事', '把腳踏車的鏈條上油\n去看一次通宵的電影\n學會煮一碗像樣的麵\n把去年的照片洗出來\n打電話給外婆'], [1, 'text', '午睡', '電風扇轉到第三格的時候，會有一點點喀噠聲。我都等那個聲音，等到睡著。\n醒來的時候下午四點，嘴巴裡有西瓜的味道，不記得是夢裡吃的，還是真的吃了。']]) ids.push(await put(P[who], room, 'cowrite', 'part', { parent: w, title, body, data: { t, ...(t === 'pic' ? { b, r: 1.41 } : {}) }, pos: ++i * 1024 })); return { w, ids };
}
export async function pair(P, room) {
  const w = await put(P[0], room, 'cowrite', 'work', { title: '阿澈與白', data: { type: 'oc', own: P.map((x) => x.me.id), cover: { ink: 'straw' } }, pos: 5000 }), f1 = await photo(P[0], room, face([38, 40, 52], [62, 92, 118], [214, 220, 222], false)), f2 = await photo(P[1], room, face([232, 228, 218], [176, 84, 70], [226, 214, 196], true)), E = (x, title, body, data, pos) => put(x, room, 'cowrite', 'entry', { parent: w, title, body, data, pos });
  const c = await E(P[0], '阿澈', '在碼頭邊的修錶店長大，手很穩，話很少。\n十七歲那年把店裡所有的鐘都調慢了四分鐘，因為有人說會晚到。那個人後來沒有來，鐘也一直沒有調回去。', { b: f1, say: '再等一下，四分鐘而已。', 'f:年齡': '19', 'f:生日': '十一月三日', 'f:身高': '176', 'f:職業': '修錶學徒', 'f:住在': '碼頭二樓', 'x:0': -2, 'x:1': 1, 'x:2': -3, 'x:3': 2, 'x:4': 1, like: '舊齒輪、薄荷糖、下雨前的味道', hate: '被催、電子鐘' }, 1024);
  const d = await E(P[1], '白', '總是遲到，可是每次都帶著一個好理由。', { b: f2, say: '我這不是來了嗎。', 'f:年齡': '20', 'f:職業': '送信的', 'x:0': 2, 'x:1': 3, 'x:2': -1, 'x:3': -2, 'x:4': -2, like: '甜的、搭便車', hate: '說再見', ['r:' + c]: '欠他四分鐘' }, 2048); await edit(P[0], room, 'cowrite', 'entry', c, { data: { ['r:' + d]: '等過他一次' } }); return { w, c, d };
}
export async function platform(P, room) {
  const w = await put(P[0], room, 'cowrite', 'work', { title: '第三月台', data: { type: 'script', order: P.map((x) => x.me.id), cover: { ink: 'snow' } }, pos: 6000 }), role = (x, title, body, c, pos) => put(x, room, 'cowrite', 'entry', { parent: w, title, body, data: { by: x.me.id, c }, pos }), r1 = await role(P[0], '周以寧', '二十七歲，趕末班車的人', 0, 1024), r2 = await role(P[1], '老站長', '明天就要退休了', 1, 2048), ids = []; let i = 0;
  for (const [who, t, d, body] of [[0, 'scene', { where: '第三月台', in: '外', when: '夜' }, ''], [0, 'act', {}, '末班車的尾燈越來越小。周以寧跑下樓梯，在黃線前停住，彎著腰喘氣。'], [0, 'say', { r: r1 }, '等一下！'], [1, 'act', {}, '老站長正在收折疊椅，看了一眼時鐘，把椅子又打開。'], [1, 'say', { r: r2 }, '沒有下一班了。坐吧，喘完再想。'], [0, 'say', { r: r1, h: '還在喘' }, '你怎麼不廣播一下，說門要關了？'], [1, 'say', { r: r2 }, '我廣播了。三十八年來，每天都廣播。來得及的人從來沒有聽見過。'], [0, 'say', { r: r1, h: '小聲' }, '那來不及的人呢？'], [1, 'say', { r: r2 }, '都坐過這張椅子。'], [1, 'scene', { where: '站長室', in: '內', when: '夜' }, ''], [1, 'act', {}, '桌上一個紙箱，裝著三十八年的東西。沒有很多。'], [0, 'say', { r: r1 }, '這些都不要了嗎？']]) ids.push(await put(P[who], room, 'cowrite', 'part', { parent: w, title: d.where || '', body, data: { t, ...d }, pos: ++i * 1024 })); return { w, ids, r1, r2 };
}

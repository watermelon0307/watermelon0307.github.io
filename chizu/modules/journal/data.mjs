// 手帳：一天一頁。頁面是固定的 480×680，元件記的都是這張紙上的位置，畫面多大就整張一起縮放。
// 元件：{ id, type:'text'|'photo'|'sticker'|'tape'|'ink'|'live', x, y, w, h, r 角度, … }，陣列越後面的疊在越上面。
import { computed } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { today, addDays, diffDays, timeOf, fmtDuration, dateOf } from '../../core/time.mjs';
import { occurrencesOn, tasksOn, minutesOn } from '../../core/agenda.mjs';
import { blobs } from '../../core/blobs.mjs';

export const W = 480, H = 680, LINE = 30, TOP = 100, PAD = 30;
export const PAPERS = [['plain', '白紙'], ['line', '橫線'], ['dot', '點點'], ['grid', '方格'], ['kraft', '牛皮紙'], ['pink', '櫻花色'], ['blue', '天空色'], ['night', '黑卡紙']].map(([id, name]) => ({ id, name }));
export const MOODS = [['happy', '開心'], ['love', '很幸福'], ['idle', '平平的'], ['think', '有心事'], ['sleep', '累了'], ['sad', '難過'], ['wow', '嚇一跳'], ['oops', '煩']].map(([id, name]) => ({ id, name }));
export const INK = ['#4A4038', '#C8685F', '#C98A2E', '#6E9150', '#4F86A6', '#7C6FB0', '#FFFDF7'], FONTS = [['hand', '手寫'], ['round', '圓體'], ['serif', '明體'], ['ui', '黑體']].map(([id, name]) => ({ id, name }));
export const byDate = computed(() => { const m = new Map(); for (const j of store.all('journal', { archived: false })) if (j.date) m.set(j.date, j); return m; });
export const pageOf = (d) => byDate.value.get(d) || null;
export const isBlank = (j) => !j || (!j.mood && !(j.elements || []).some((e) => e.type !== 'text' || e.text) && !(j.elements || []).length);
export const lastPaper = () => settings.get('journal.paper', 'line');
/** 攤開的兩頁：雙數天在左邊，翻頁一次翻兩天 */
export const pairOf = (d) => { const n = diffDays('2024-01-01', d); return n % 2 ? [addDays(d, -1), d] : [d, addDays(d, 1)]; };

// ── 改一頁 ──
const patch = (d, p, label, opts) => { const j = byDate.peek().get(d); return j ? store.update(j.id, p, { label, ...opts }) : store.create('journal', { date: d, title: '', paper: settings.peek('journal.paper', 'line'), elements: [], ...p }, { label }); };
export const elsOf = (d) => byDate.peek().get(d)?.elements || [];
export const setEls = (d, elements, label = '改手帳', opts) => patch(d, { elements }, label, opts);
export const setMood = (d, mood) => patch(d, { mood }, mood ? '記下心情' : '拿掉心情');
export const setPaper = (d, paper) => { settings.set('journal.paper', paper); patch(d, { paper }, '換底紙'); };
export const make = (type, p) => ({ id: shortId(), type, r: 0, ...p });
export function addEl(d, el, label) { setEls(d, [...elsOf(d), el], label); return el; }
export const editEl = (d, id, p, label, opts) => setEls(d, elsOf(d).map((e) => (e.id === id ? { ...e, ...p } : e)), label, opts);
export const dropEl = (d, id, label = '拿掉一樣東西') => setEls(d, elsOf(d).filter((e) => e.id !== id), label);
export function layer(d, id, to) { const l = elsOf(d).slice(), i = l.findIndex((e) => e.id === id); if (i < 0) return; const [e] = l.splice(i, 1); if (to === 'top') l.push(e); else l.unshift(e); setEls(d, l, to === 'top' ? '移到最上面' : '移到最下面'); }
export function copyEl(d, id) { const e = elsOf(d).find((x) => x.id === id); return e && addEl(d, { ...structuredClone(e), id: shortId(), x: Math.min(W - 40, e.x + 18), y: Math.min(H - 40, e.y + 18) }, '複製'); }
/** 下一個空的地方，對齊橫線 */
export const nextY = (d, h = LINE) => { const b = elsOf(d).filter((e) => e.type === 'text' || e.type === 'live' || e.type === 'photo').reduce((n, e) => Math.max(n, e.y + (e.h || LINE)), TOP); return Math.min(H - PAD - h, snap(b)); };
export const snap = (y) => Math.max(TOP, TOP + Math.ceil((y - TOP - 6) / LINE) * LINE);
export const textEl = (p = {}) => make('text', { x: PAD, y: TOP, w: W - PAD * 2, h: LINE, text: '', size: 21, font: 'hand', color: null, ...p });

// ── 照片 ──
export async function shrink(file) { try { const b = await createImageBitmap(file, { imageOrientation: 'from-image' }), k = Math.min(1, 1600 / Math.max(b.width, b.height)), size = { w: b.width, h: b.height }; if (k === 1 && file.size < 1.2e6) return { blob: file, ...size }; const c = Object.assign(document.createElement('canvas'), { width: Math.round(b.width * k), height: Math.round(b.height * k) }); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return { blob: (await new Promise((ok) => c.toBlob(ok, file.type === 'image/png' ? 'image/webp' : 'image/jpeg', 0.86))) || file, ...size }; } catch { throw new Error('這張圖打不開，換 JPG 或 PNG 試試'); } }
export const savePhoto = async (f) => { const r = await shrink(f); return { blobId: await blobs.put(r.blob, { name: f.name }), ratio: r.w / r.h }; };
/** 好幾張照片自動排成拼貼：先補滿空相框，剩下的一列一列排 */
export async function addPhotos(d, files) {
  const got = []; for (const f of files.slice(0, 12)) got.push(await savePhoto(f)); let l = elsOf(d).slice(); for (let i = 0; i < l.length && got.length; i++) if (l[i].type === 'photo' && !l[i].blobId) l[i] = { ...l[i], ...got.shift() };
  const n = got.length; if (n) { const y0 = nextY(d, 60), room = H - PAD - y0, free = room > 150 ? { y: y0, h: Math.min(room, n > 3 ? 360 : 260) } : { y: 200, h: 300 }, rows = n <= 3 ? [n] : n <= 6 ? [Math.ceil(n / 2), Math.floor(n / 2)] : [Math.ceil(n / 3), Math.ceil((n - Math.ceil(n / 3)) / 2), n - Math.ceil(n / 3) - Math.ceil((n - Math.ceil(n / 3)) / 2)], rh = free.h / rows.length - 12, tilt = [-3, 2, -1.5, 3, -2, 1]; let y = free.y, i = 0;
    for (const c of rows) { const row = got.splice(0, c), sum = row.reduce((a, p) => a + p.ratio, 0), h = Math.min(rh, (W - PAD * 2 - 12 * (c - 1)) / sum), wide = h * sum + 12 * (c - 1); let x = (W - wide) / 2; for (const p of row) { l.push(make('photo', { x: Math.round(x), y: Math.round(y), w: Math.round(h * p.ratio), h: Math.round(h), r: n === 1 ? -2 : tilt[i++ % 6], frame: 'white', ...p })); x += h * p.ratio + 12; } y += h + 14; } }
  setEls(d, l, files.length > 1 ? `貼上 ${files.length} 張照片` : '貼上照片');
}

// ── 那天的事：直接看行程、待辦、習慣，不用抄 ──
export const LIVE = [{ id: 'schedule', name: '行程', icon: 'calendar-blank' }, { id: 'done', name: '做完的事', icon: 'check-circle' }, { id: 'habits', name: '習慣', icon: 'island' }, { id: 'focus', name: '專注', icon: 'timer' }];
export function linesOf(of, d) {
  if (of === 'schedule') return occurrencesOn(d).slice(0, 8).map((o) => ({ k: o.allDay ? '整天' : timeOf(o.startAt), text: titleOf(o.event) }));
  if (of === 'done') { const t = tasksOn(d); return [...t.done.map((x) => ({ on: true, text: titleOf(x) })), ...(d >= today() ? [...t.due, ...t.plan] : []).map((x) => ({ on: false, text: titleOf(x) }))].slice(0, 8); }
  if (of === 'habits') return store.all('habit', { archived: false }).filter((h) => dateOf(h.createdAt) <= d || h.logs?.[d]).map((h) => ({ on: (h.logs?.[d] || 0) >= Math.max(1, +h.target || 1), text: titleOf(h) })).slice(0, 8);
  const m = minutesOn(d); return m ? [{ text: `專注了 ${fmtDuration(m)}` }] : [];
}
const EMPTY = { schedule: '這天沒有行程', done: '還沒有做完的事', habits: '還沒有習慣', focus: '這天沒有專注紀錄' }; export const emptyOf = (of) => EMPTY[of];
export const liveEl = (of, p = {}) => make('live', { of, x: PAD, y: TOP, w: 200, h: LINE * 4, size: 18, ...p });

// ── 版型 ──
const ask = (hint, y, p = {}) => textEl({ hint, y: TOP + LINE * y, ...p }), head = (text, y, p = {}) => textEl({ text, y: TOP + LINE * y, size: 24, font: 'round', w: 200, tpl: true, ...p }), photo = (x, y, w, h, r = 0, frame = 'white') => make('photo', { x, y, w, h, r, frame }), tape = (x, y, w, r, pattern, color) => make('tape', { x, y, w, h: 24, r, pattern, color }), stk = (name, x, y, s, r = 0) => make('sticker', { name, x, y, w: s, h: s, r });
export const LAYOUTS = [
  { id: 'free', name: '自由寫', make: () => [] },
  { id: 'day', name: '一天', make: () => [tape(24, TOP - 2, 92, -2, 'stripe', '#FFD66B'), head('行程', 0, { x: 40 }), liveEl('schedule', { y: TOP + LINE, h: LINE * 6 }), tape(248, TOP - 2, 124, 1, 'dot', '#B5CC95'), head('今天的事', 0, { x: 262 }), liveEl('done', { x: 252, y: TOP + LINE, h: LINE * 6 }), ask('今天過得怎麼樣？', 9, { h: LINE * 8 }), stk('coffee', 396, 580, 62, 6)] },
  { id: 'three', name: '三件好事', make: () => [head('今天的三件好事', 0, { w: 260 }), stk('heart', 32, TOP + 54, 46, -6), ask('第一件', 2, { x: 92, w: 350, h: LINE * 3 }), stk('star', 32, TOP + 204, 46, 5), ask('第二件', 7, { x: 92, w: 350, h: LINE * 3 }), stk('flower', 32, TOP + 354, 46, -4), ask('第三件', 12, { x: 92, w: 350, h: LINE * 3 })] },
  { id: 'photos', name: '照片拼貼', make: () => [photo(38, 118, 236, 178, -3), photo(264, 216, 180, 216, 3), photo(50, 330, 196, 150, 2), tape(110, 106, 92, -5, 'flower', '#F2B5BC'), tape(320, 204, 80, 6, 'grid', '#A9CBE0'), ask('這些照片是……', 14, { h: LINE * 3 }), stk('spark', 402, 126, 48)] },
  { id: 'eat', name: '吃了什麼', make: () => ['早', '午', '晚'].flatMap((t, i) => [photo(36, 112 + i * 180, 148, 148, 0, 'round'), textEl({ text: t, x: 208, y: TOP + 30 + i * 180, w: 40, size: 26, font: 'round', tpl: true }), textEl({ hint: '吃了什麼？跟誰？', x: 208, y: TOP + 60 + i * 180, w: 240, h: LINE * 3 })]).concat(stk('onigiri', 392, 110, 60, 8)) },
  { id: 'review', name: '看完了', make: () => [photo(36, 118, 150, 212, -2), textEl({ hint: '書名或片名', x: 214, y: TOP + 30, w: 236, size: 26, font: 'round', h: 38 }), stk('star', 212, 214, 34), stk('star', 250, 214, 34), stk('star', 288, 214, 34), stk('star', 326, 214, 34), textEl({ hint: '誰寫的、在哪看的', x: 214, y: TOP + 160, w: 236, h: LINE * 2 }), ask('最喜歡的一段', 9, { h: LINE * 3 }), ask('看完之後想到什麼？', 13, { h: LINE * 5 })] },
  { id: 'trip', name: '出門走走', make: () => [stk('ticket', 34, 112, 74, -8), textEl({ hint: '去了哪裡', x: 128, y: TOP + 30, w: 320, size: 28, font: 'round', h: 40 }), photo(36, 208, 200, 150, -2, 'polaroid'), photo(248, 232, 196, 146, 3, 'polaroid'), tape(92, 198, 84, -4, 'cat', '#FFD66B'), ask('路上看到的', 11, { h: LINE * 3 }), ask('下次想再去的理由', 15, { h: LINE * 3 })] },
  { id: 'letter', name: '寫給未來', make: () => [stk('letter', 386, 108, 62, 6), textEl({ hint: '給______的我', y: TOP + 30, w: 300, size: 24 }), ask('現在的我，正在煩惱……', 3, { h: LINE * 5 }), ask('希望你已經……', 9, { h: LINE * 5 }), textEl({ hint: '署名', x: 280, y: TOP + LINE * 16, w: 170, align: 'right' })] }
];
/** 換版型：上一個版型裡還沒動過的東西會收走，寫過、貼過的都留著 */
export function applyLayout(d, id) { const l = LAYOUTS.find((x) => x.id === id) || LAYOUTS[0], keep = elsOf(d).filter((e) => !(e.from && (e.type === 'text' ? e.tpl || !e.text : e.type === 'photo' ? !e.blobId : true))); patch(d, { layout: id, elements: [...l.make().map((e) => ({ ...e, from: id })), ...keep.map(({ from, ...e }) => e)] }, `換成「${l.name}」`); }
/** 這一頁的字，給工具和搜尋用 */
export const wordsOf = (j) => (j?.elements || []).filter((e) => e.type === 'text' && e.text && !e.tpl).sort((a, b) => a.y - b.y || a.x - b.x).map((e) => e.text).join('\n');
export function writeOn(d, text) { const lines = Math.max(1, text.split('\n').reduce((n, s) => n + Math.max(1, Math.ceil(s.length / 19)), 0)); const slot = elsOf(d).find((e) => e.type === 'text' && e.hint && !e.text); if (slot && slot.w > 200) { editEl(d, slot.id, { text }, '寫手帳'); return; } addEl(d, textEl({ text, y: nextY(d, lines * LINE), h: lines * LINE }), '寫手帳'); }

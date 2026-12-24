// 表單的資料。一份表單是 form；每一份回覆是資料庫（collection，system:'forms'）裡的一筆 record，
// 所以表格、搜尋、匯出、Flow 的「資料庫變動」都直接能用，不用另外做一套。
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO, toISO, dateOf, timeOf } from '../../core/time.mjs';
import { blobs } from '../../core/blobs.mjs';
import { collectionSource, defaultView } from '../../views/source.mjs';
import { uniqueName } from '../../views/fields.mjs';
import { isInput, isMany, isPick, isBlank, pickIds } from './fill/logic.mjs';
import { signSVG } from './fill/controls.mjs';
import { DEFAULT_LOOK } from './fill/look.mjs';

// ---------- 題型 ----------
export const GROUPS = [
  ['選擇', [['single', '單選', 'circle-dot'], ['multi', '複選', 'square-check'], ['select', '下拉', 'list'], ['picture', '圖片選擇', 'image'], ['rank', '排序', 'list-ordered'], ['matrix', '矩陣', 'table']]],
  ['文字', [['short', '短答', 'text-cursor-input'], ['long', '長答', 'text']]],
  ['分數與數字', [['rating', '評分', 'star'], ['scale', '量表', 'ruler'], ['slider', '滑桿', 'sliders-horizontal'], ['number', '數字', 'hash'], ['date', '日期時間', 'calendar'], ['calc', '計算題', 'calculator']]],
  ['交東西', [['file', '檔案、照片', 'paperclip'], ['sign', '簽名', 'signature']]],
  ['排版', [['text', '說明文字', 'info'], ['page', '分頁', 'rows-2']]]
];
export const TYPE = new Map(GROUPS.flatMap(([, l]) => l).map(([id, name, icon]) => [id, { id, name, icon }]));
export const options = (names) => names.map((x) => (typeof x === 'string' ? { id: 'o' + shortId(5), name: x } : { id: 'o' + shortId(5), ...x }));
const START = {
  single: () => ({ options: options(['選項 1', '選項 2']) }), picture: () => ({ options: options(['', '']) }), rank: () => ({ options: options(['選項 1', '選項 2', '選項 3']) }), matrix: () => ({ rows: options(['項目 1', '項目 2']), cols: options(['很好', '普通', '不好']) }),
  rating: () => ({ max: 5, icon: 'star' }), scale: () => ({ from: 1, to: 5, lo: '', hi: '' }), slider: () => ({ min: 0, max: 100, step: 5 }), date: () => ({ want: 'date' }), file: () => ({ accept: 'image', max: 3, mb: 10 }), calc: () => ({ formula: '', show: 'here' })
};
START.multi = START.select = START.single;
export const newQuestion = (type, patch = {}) => ({ id: 'q' + shortId(6), type, title: '', ...START[type]?.(), ...patch });
const LISTS = ['single', 'multi', 'select', 'picture', 'rank'];
/** 換題型：題目、說明、必填留著；都是選項類的，選項也留著 */
export function convert(q, type) { const keep = { id: q.id, title: q.title, ...(q.desc && { desc: q.desc }), ...(q.img && { img: q.img }), ...(q.required && type !== 'text' && type !== 'page' && type !== 'calc' && { required: true }) }, both = LISTS.includes(q.type) && LISTS.includes(type); return { ...newQuestion(type), ...keep, ...(both && { options: q.options, ...(q.other && type !== 'rank' && type !== 'picture' && { other: true }) }) }; }
/** 複製一題：換掉題目與選項的 id 以外都一樣 */
export const twin = (q) => ({ ...structuredClone(q), id: 'q' + shortId(6) });

export const createForm = (d = {}, o = {}) => store.create('form', { title: '', desc: '', mode: 'page', questions: [], rules: [], thanks: { title: '', text: '' }, back: { way: 'code' }, status: 'open', ...d, look: { ...DEFAULT_LOOK, ...d.look } }, { label: `新增表單「${d.title || '未命名'}」`, ...o });
/** 刪一題：跟它有關的條件一起拿掉，計算題用到它的地方留著並顯示算不出來 */
export const withoutQuestion = (f, id) => ({ questions: f.questions.filter((q) => q.id !== id), rules: (f.rules || []).map((r) => ({ ...r, if: r.if.filter((c) => c.q !== id), to: (r.to || []).filter((x) => x !== id) })).filter((r) => r.if.length && (r.do === 'end' || r.to.length)) });

// ---------- 題目 → 欄位 ----------
const TONES = ['cheese', 'sea', 'matcha', 'strawberry', 'taro', 'caramel', 'cocoa'];
const chips = (list, other) => [...(list || []).map((o, i) => ({ id: o.id, name: o.name || `第 ${i + 1} 個`, color: TONES[i % 7] })), ...(other ? [{ id: 'other', name: typeof other === 'string' ? other : '其他', color: 'gray' }] : [])];
const numeric = (q) => (q.money ? { type: 'currency', currency: 'TWD' } : { type: 'number', ...(q.unit && { unit: q.unit }), format: 'comma', ...(q.digits != null && { decimals: q.digits }) });
const FIELD = {
  short: (q) => ({ type: ['email', 'phone', 'url'].includes(q.format) ? q.format : 'text' }), long: () => ({ type: 'longtext' }), number: numeric, slider: numeric, scale: () => ({ type: 'number' }), calc: (q) => (q.words ? { type: 'text' } : numeric(q)),
  rating: (q) => ({ type: 'rating', max: q.max || 5 }), rank: (q) => ({ type: 'multi', options: chips(q.options) }), date: (q) => (q.want === 'time' ? { type: 'time' } : { type: 'date', time: q.want === 'datetime' }), file: (q) => ({ type: q.accept === 'image' ? 'image' : 'file' }), sign: () => ({ type: 'image' })
};
// 開給既有資料庫的表單（form.into，見 into.mjs）：id 是 title 的那一題就是那一筆的名稱，不另外長欄位
export function fieldsOf(form) {
  const names = [], add = (id, name, f) => { const n = uniqueName([...(name || '沒有題目')].slice(0, 60).join(''), names); names.push(n); return { id, name: n, ...f }; };
  return [add('f_at', '填寫時間', { type: 'date', time: true, format: 'abs' }), ...(form.questions || []).filter((q) => isInput(q) && q.id !== 'title').flatMap((q) => {
    if (q.type === 'matrix') return (q.rows || []).map((r) => add(`${q.id}_${r.id}`, `${q.title ? q.title + '：' : ''}${r.name}`, { type: q.many ? 'multi' : 'select', options: chips(q.cols) }));
    if (isPick(q)) { const extra = q.other && q.type !== 'picture'; return [add(q.id, q.title, { type: isMany(q) ? 'multi' : 'select', options: chips(q.options, extra && (q.otherName || '其他')) }), ...(extra ? [add(q.id + '_other', `${q.title}（其他）`, { type: 'text' })] : [])]; }
    return [add(q.id, q.title, FIELD[q.type](q))];
  })];
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/** 寫進既有資料庫的表單：只補還沒有的欄位和選項，資料庫原本的名稱、欄位設定都不動 */
function growCollection(form, col) {
  const want = fieldsOf(form).filter((f) => f.id !== 'f_at'), fields = col.fields.map((f) => { const more = f.options ? (want.find((x) => x.id === f.id)?.options || []).filter((o) => !f.options.some((x) => x.id === o.id)) : []; return more.length ? { ...f, options: [...f.options, ...more] } : f; });
  for (const f of want) if (!fields.some((x) => x.id === f.id)) fields.push({ ...f, name: uniqueName(f.name, fields.map((x) => x.name)) });
  if (!same(fields, col.fields)) store.update(col.id, { fields }, { undo: false, keepTime: true }); return store.peek(col.id);
}
/** 讓回覆的資料庫跟上題目：新題目加欄位；刪掉的題目如果已經有人答過，欄位留著 */
export function syncCollection(form) {
  const want = fieldsOf(form), col = form.collectionId ? store.peek(form.collectionId) : null, title = `${form.title || '未命名表單'} 的回覆`;
  if (form.into && col && !col.deletedAt) return growCollection(form, col);
  if (!col || col.deletedAt) {
    const c = store.create('collection', { title, icon: 'clipboard-list', system: 'forms', home: `#/forms/${form.id}/answers`, titleName: '誰填的', fields: want, views: [] }, { undo: false });
    store.update(c.id, { views: [{ ...defaultView(collectionSource(c.id), 'table'), sort: [{ field: 'f_at', dir: 'desc' }] }] }, { undo: false, keepTime: true }); store.update(form.id, { collectionId: c.id, into: null }, { undo: false, keepTime: true }); return store.peek(c.id);
  }
  const mine = new Set(want.map((f) => f.id)), rows = store.all('record').filter((r) => r.collectionId === col.id), rest = (col.fields || []).filter((f) => !mine.has(f.id)).filter((f) => !f.id.startsWith('q') || rows.some((r) => r.props?.[f.id] !== undefined)).map((f) => (f.id.startsWith('q') && !f.name.endsWith('（已刪）') ? { ...f, name: f.name + '（已刪）' } : f));
  const fields = [...want.map((f) => { const old = col.fields.find((x) => x.id === f.id); return old && old.type === f.type ? { ...old, ...f } : f; }), ...rest];
  if (!same(fields, col.fields) || col.title !== title) store.update(col.id, { fields, title }, { undo: false, keepTime: true }); return store.peek(col.id);
}

// ---------- 答案 ↔ 欄位的值 ----------
const keep = async (file, name) => ({ blobId: await blobs.put(file, { name }), name, size: file.size, mime: file.type });
const pngOf = async (svg, w, h) => { const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg); await img.decode(); const c = document.createElement('canvas'); c.width = w * 2; c.height = h * 2; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height); return new Promise((ok) => c.toBlob(ok, 'image/png')); };
const toBlob = async (dataURL) => (await fetch(dataURL)).blob();
// 對方填的 ↔ 資料庫存的樣子
const AS = { check: (v) => v === 'yes', tags: (v) => String(v).split(/[、,，;；\n]+/).map((x) => x.trim()).filter(Boolean), place: (v) => ({ name: String(v).trim() }) }, BACK = { check: (v) => (v ? 'yes' : 'no'), tags: (v) => [].concat(v).join('、'), place: (v) => v?.name || '' };
async function propsOf(form, answers) {
  const out = {};
  for (const q of form.questions || []) {
    const v = answers[q.id]; if (!isInput(q) || isBlank(v)) continue;
    if (q.type === 'matrix') for (const r of q.rows || []) { if (!isBlank(v[r.id])) out[`${q.id}_${r.id}`] = v[r.id]; }
    else if (isPick(q)) { const ids = pickIds(v); out[q.id] = isMany(q) ? ids : ids[0]; const said = [].concat(v).find((x) => x && typeof x === 'object')?.other; if (said) out[q.id + '_other'] = said; }
    else if (q.type === 'date') out[q.id] = q.want === 'datetime' ? toISO(new Date(v)) : v;
    else if (q.type === 'file') out[q.id] = await Promise.all(v.map(async (f) => (f.blobId ? f : keep(await toBlob(f.data), f.name))));
    else if (q.type === 'sign') out[q.id] = [await keep(await pngOf(v.typed ? typedSign(v.typed) : signSVG(v), v.w || 480, v.h || 168), v.typed ? `簽名 ${v.typed}.png` : '簽名.png')];
    else out[q.id] = v;
    if (AS[q.as]) out[q.id] = AS[q.as](out[q.id]);
  }
  return out;
}
const esc = (s) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const typedSign = (name) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 168" width="480" height="168"><text x="240" y="98" text-anchor="middle" font-size="44" font-family="Iansui, 'Kaiti TC', serif" fill="#2f2822">${esc(name)}</text></svg>`;
export function answersOf(form, props = {}) {
  const out = {};
  for (const q of form.questions || []) {
    if (!isInput(q)) continue;
    if (q.type === 'matrix') { const m = {}; for (const r of q.rows || []) { const v = props[`${q.id}_${r.id}`]; if (!isBlank(v)) m[r.id] = v; } if (Object.keys(m).length) out[q.id] = m; continue; }
    const kept = props[q.id], v = BACK[q.as] && kept !== undefined && kept !== null ? BACK[q.as](kept) : kept; if (isBlank(v)) continue;
    if (isPick(q)) { const x = (id) => (id === 'other' ? { other: props[q.id + '_other'] || '' } : id); out[q.id] = isMany(q) ? [].concat(v).map(x) : x([].concat(v)[0]); }
    else if (q.type === 'date' && q.want === 'datetime') out[q.id] = `${dateOf(v)}T${timeOf(v)}`; else if (q.type === 'sign') out[q.id] = { lines: [], images: v, typed: v[0]?.name?.match(/^簽名 (.+)\.png$/)?.[1] || '手寫' }; else out[q.id] = v;
  }
  return out;
}

// ---------- 回覆 ----------
export const VIA = { kiosk: '在這台裝置填的', code: '貼上的代碼', file: '匯入的檔案', ntfy: '自動送回', hand: '自己登記的' };
const cache = new WeakMap();
/** 一份表單的全部回覆，新的在前面：[{ id, title, at, via, ms, answers, record }] */
export function rowsOf(form) {
  const all = store.all('record', { archived: false }), hit = cache.get(form); if (hit?.all === all) return hit.rows;
  const rows = form.collectionId ? all.filter((r) => r.collectionId === form.collectionId && (!form.into || r.answer?.form === form.id)).map((record) => ({ id: record.id, title: record.title, at: record.props?.f_at || record.answer?.at || record.createdAt, via: record.answer?.via || 'hand', ms: record.answer?.ms || 0, rid: record.answer?.rid, answers: answersOf(form, { ...record.props, title: record.title }), record })).sort((a, b) => (a.at < b.at ? 1 : -1)) : [];
  cache.set(form, { all, rows }); return rows;
}
export function nameQuestion(form) { const s = (form.questions || []).filter((q) => q.type === 'short'); return s.find((q) => /姓名|名字|稱呼|你是誰|暱稱|綽號/.test(q.title || '')) || s.find((q) => q.format !== 'email' && q.format !== 'phone' && q.format !== 'url') || null; }
export const nameOf = (form, answers) => { const q = nameQuestion(form); return String((q && answers[q.id]) || '').trim().slice(0, 60); };
/** 收下一份回覆。同一份（rid 相同）再來一次不會多一筆，回傳 null。 */
export async function take(formId, { a, at, ms, r }, { via = 'kiosk', more, undo = false } = {}) {
  const form = store.peek(formId); if (!form || form.deletedAt) throw new Error('找不到這份表單，可能已經刪掉了。');
  const { title, ...props } = await propsOf(form, a), rows = rowsOf(store.peek(formId)), when = at || nowISO(); if (r && rows.some((x) => x.rid === r)) return null;
  const rec = store.tx(`《${form.title || '表單'}》收到一份回覆`, () => { const col = syncCollection(store.peek(formId)), into = store.peek(formId).into, src = collectionSource(col.id), rec = src.create({ title: title || nameOf(form, a) || `第 ${rows.length + 1} 份`, ...(!into && { f_at: when }), ...props }, { undo, more: { answer: { form: formId, rid: r || null, via, ms: ms || 0, ...(into && { at: when }) }, ...more } }); store.update(formId, { lastAnswerAt: when }, { undo: false, keepTime: true }); return rec; }, { undo });
  // 別人填的只有這一份：真的寫進這台裝置才算收下。不然剛說「收到了」就重新整理或關掉（資訊站最常這樣），那一份就不見了。正好有別的在寫時第一次會提早回來，所以等兩次
  try { await store.flush(); await store.flush(); } catch { /* 寫不進去時資料層會自己再試，並在畫面上說 */ }
  return rec;
}
/** 修改一份已經收到的回覆 */
export async function retake(form, recordId, a) { const { title, ...props } = await propsOf(form, a), rec = store.peek(recordId), own = new Set(fieldsOf(form).map((f) => f.id)), rest = Object.fromEntries(Object.entries(rec.props || {}).filter(([k]) => !own.has(k) || k === 'f_at')); return store.update(recordId, { title: title || nameOf(form, a) || rec.title, props: { ...rest, ...props } }, { label: `修改「${rec.title}」的回覆` }); }

export const formTitle = (f) => (f?.title || '').trim() || '未命名表單';
export const isClosed = (f) => f.status === 'closed' || (!!f.until && nowISO() > f.until);

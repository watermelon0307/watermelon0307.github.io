// 寫骨架的小工具：把常用的排法縮成一行。產出的就是一般的應用規格（genesis/GENESIS.md），沒有自己的格式。
import { addDays, today } from '../../../core/time.mjs';
import { stampAll } from '../../../genesis/stamp.mjs';

const plain = (v) => v && typeof v === 'object' && !Array.isArray(v);
const mix = (base, parts) => parts.reduce((a, b) => { for (const [k, v] of Object.entries(b || {})) a[k] = plain(a[k]) && plain(v) ? { ...a[k], ...v } : v; return a; }, base);

// ---------- 元件 ----------
/** 一個元件：el('button', { text:'加入' }, click(open('add')), css({ w:'full' })) */
export const el = (type, props = {}, ...more) => mix({ type, props }, more);
/** 裝得下別人的元件；空的會略過 */
export const box = (type, props = {}, inside = [], ...more) => mix({ type, props, children: inside.flat(3).filter(Boolean) }, more);
export const from = (table, q = {}) => ({ data: { table, ...q } });
export const items = (expr) => ({ data: { list: `{{${expr}}}` } });
export const bind = (to) => ({ bind: to });
export const show = (cond) => ({ show: `{{${cond}}}` });
export const css = (style) => ({ style });
export const mid = (style, more) => ({ at: { mid: { style, ...more } } });
export const aria = (text) => ({ aria: text });
export const on = (event, ...steps) => ({ on: { [event]: steps } });
export const click = (...steps) => on('click', ...steps);

// ---------- 步驟 ----------
export const go = (page, id = '{{item.id}}') => ({ do: 'go', page, ...(id ? { params: { id } } : null) });
export const to = (page) => go(page, null);
export const back = { do: 'back' }, close = { do: 'close' }, clear = { do: 'clear' };
export const open = (dialog, params) => ({ do: 'open', dialog, ...(params ? { params } : null) });
export const tell = (text) => ({ do: 'notify', text });
export const set = (name, value) => ({ do: 'set', var: name, value });
export const make = (table, values, as) => ({ do: 'create', table, values, ...(as ? { as } : null) });
export const put = (table, values, id = '{{item.id}}', as) => ({ do: 'update', table, id, values, ...(as ? { as } : null) });
export const run = (action, args) => ({ do: 'run', action, ...(args ? { args } : null) });
export const ding = { do: 'sound', name: 'done' };
export const iff = (cond, then, other) => ({ do: 'if', if: `{{${cond}}}`, then: [].concat(then), ...(other ? { else: [].concat(other) } : null) });

// ---------- 資料 ----------
/** 選項寫成「名稱|顏色|done」 */
export const options = (l) => l.map((s) => { const [name, color, done] = s.split('|'); return { id: name, name, ...(color ? { color } : null), ...(done ? { done: true } : null) }; });
export const F = (id, name, type = 'text', more) => ({ id, name, type, ...more });
export const pick = (id, name, l, more) => ({ id, name, type: 'select', options: options(l), ...more });
// 附件只收哪一種檔案：手機選檔案時照這個先篩過
export const SOUND = 'audio/*', FILM = 'video/*', SOLID = '.glb,.stl,.obj';
export const link = (id, name, table, many = false) => ({ id, name, type: 'relation', relation: { table, many } });
/** 一張表。seed：這些是內容（題目、清單），不是示範用的假資料，做應用時一定會放進去 */
export const T = (id, name, icon, titleName, fields, rows = [], seed = false) => ({ id, name, icon, titleName, fields, rows, ...(seed ? { seed: true } : null) });
export const V = (id, name, type = 'text', value = '', keep = false) => ({ id, name, type, value, ...(keep ? { keep } : null) });
export const day = (n = 0) => addDays(today(), n);

// ---------- 頁 ----------
export const P = (id, title, icon, children, more) => ({ id, title, icon, children: children.flat(3).filter(Boolean), ...more });
/** 一筆資料的頁：最下面有刪除 */
export const record = (id, table, what, children, more) => P(id, '{{record.title}}', 'file-text', [...children, el('button', { text: `刪除這${what}`, icon: 'trash-2', kind: 'plain', size: 's' }, css({ align: 'start', mt: 16 }), click({ do: 'delete', table, id: '{{params.id}}', confirm: `要刪除這${what}嗎？` }, back))], { of: table, nav: false, width: 'narrow', ...more });
/** 新增用的對話框 */
export const adder = (id, title, table, fields, submit = '加入', after = []) => ({ id, title, children: [el('form', { table, fields, submit }, on('done', ...after, close, tell('已加入「{{event.item.title}}」')))] });
export const plus = (text, dialog, more) => el('float', { icon: 'plus', text }, click(open(dialog)), more);
const lacks = (table, date, { state, done } = {}) => `${table}.rows${state ? ` | where:"${state}",${done.map((d) => `"${d}"`).join(',')}` : ''} | where:"${date}","" | count`;
/** 算不進「今年」的那幾筆：一句話說有幾筆，點了就能補日期（對話框用 filler 做） */
export const undated = (table, date, { state, done, unit = '筆', dialog = 'undated' } = {}) => el('button', { text: `有 {{${lacks(table, date, { state, done })}}} ${unit}沒有日期，沒有算進來`, icon: 'calendar-plus', kind: 'plain', size: 's' }, css({ align: 'start' }), show(lacks(table, date, { state, done })), click(open(dialog)));
export const filler = (table, date, name, { state, done, dialog = 'undated' } = {}) => ({ id: dialog, title: '補上日期', children: [el('text', { text: `填好「${name}」就會算進來。`, size: 's' }), box('repeat', { gap: 16, empty: '都補好了' }, [box('row', { gap: 12, justify: 'between', wrap: false }, [el('text', { text: '{{item.title}}' }, css({ grow: true })), el('date', {}, bind(`item.${date}`), aria(name), css({ w: 176 }))])], from(table, { filter: { ...(state ? { [state]: done[0] === '是' ? true : done } : null), [date]: 'empty' }, sort: [{ field: 'createdAt', dir: 'desc' }] }))] });
/** 還沒有資料時：一句話加一顆按鈕 */
export const first = (table, title, action, dialog, art = 'create') => el('empty', { title, art, action }, show(`${table}.count == 0`), click(open(dialog)));

/** 一份骨架：meta 給人看與比對用，make 做出規格 */
export const template = (meta, make) => ({ helper: null, ...meta, make: () => stampAll({ format: 'chizu-app/1', name: meta.name, desc: meta.desc, icon: meta.icon, color: meta.color, version: '1.0.0', author: '芝芝', nav: { type: 'bottom' }, theme: { id: 'auto' }, vars: [], dialogs: [], actions: [], automations: [], ...make(), assistant: meta.helper ? { name: meta.helper[0], greeting: meta.helper[1], prompt: meta.helper[2], suggest: meta.helper.slice(3), can: { read: true, create: true, update: true, delete: false, external: false } } : null }) });

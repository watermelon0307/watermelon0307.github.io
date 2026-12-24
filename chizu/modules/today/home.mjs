// 首頁的版面：有哪幾套、各放了哪些小工具、多大、什麼順序。首頁的畫面和芝芝的工具都走這一份，結果才會一樣。
// 會改到東西的都回 { message, undo }：畫面拿去跳提示，工具拿去附「復原」。沒有東西要改就只回 { message, same: true }。
import { signal } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { same } from '../../core/find.mjs';
import { widgetList, modules } from '../../core/registry.mjs';

const D = (o) => o.map(([id, size]) => ({ id: 'today.' + id, size }));
export const PRESETS = [
  { id: 'day', name: '平日', icon: 'sun', items: D([['tasks', 'm'], ['schedule', 'm'], ['week', 'l'], ['notes', 'm'], ['habits', 'm'], ['inbox', 's'], ['focus', 's'], ['projects', 's']]) },
  { id: 'morning', name: '晨間', icon: 'sun-horizon', items: D([['schedule', 'm'], ['tasks', 'm'], ['habits', 'm'], ['focus', 'm']]) },
  { id: 'work', name: '工作', icon: 'briefcase', items: D([['tasks', 'm'], ['projects', 'm'], ['schedule', 'm'], ['inbox', 'm'], ['notes', 'm'], ['focus', 'm']]) },
  { id: 'study', name: '學習', icon: 'student', items: D([['focus', 'm'], ['tasks', 'm'], ['notes', 'm'], ['schedule', 'm'], ['habits', 'l']]) },
  { id: 'night', name: '睡前', icon: 'moon', items: D([['done', 'm'], ['tomorrow', 'm'], ['habits', 'm'], ['inbox', 'm']]) }
];
export const SIZE = { s: '小', m: '中', l: '大' };

// ---------- 讀 ----------
export const layouts = () => settings.get('today.layouts', PRESETS);
export const isAuto = () => settings.get('today.auto', false);
// 依時間自動換（要自己打開）
const byClock = (d = new Date()) => { const h = d.getHours() + d.getMinutes() / 60, wk = d.getDay() % 6 !== 0; return h >= 21.5 || h < 4 ? 'night' : h < 9 ? 'morning' : wk && h < 18 ? 'work' : 'day'; };
export const AUTO_HINT = '早上晨間、平日白天工作、晚上睡前，其他時間平日';
export const currentLayout = () => { const L = layouts(), id = (isAuto() && byClock()) || settings.get('today.layout', 'day'); return L.find((x) => x.id === id) || L[0]; };

/** 給人看的名稱；兩個模組的小工具同名時補上是哪一個功能的（兩個「倒數」） */
export const labelOf = (w) => (widgetList().some((x) => x !== w && x.title === w.title) ? `${w.title}（${modules.get(w.module)?.name}）` : w.title);
export const widgetOf = (id) => widgetList().find((w) => w.id === id) || null;
export const onBoard = (l = currentLayout()) => l.items.map((i) => widgetOf(i.id)).filter(Boolean);

// ---------- 改 ----------
export const saveLayout = (id, patch) => settings.set('today.layouts', layouts().map((l) => (l.id === id ? { ...l, ...(typeof patch === 'function' ? patch(l) : patch) } : l)));
const itemsOf = (l) => layouts().find((x) => x.id === l.id)?.items || [], setItems = (l, fn) => saveLayout(l.id, (x) => ({ items: fn(x.items) }));
const insert = (items, it, at = items.length) => { const rest = items.filter((i) => i.id !== it.id); return [...rest.slice(0, at), it, ...rest.slice(at)]; };
// 復原只退這一步：中間又動過別的，那些要留著，所以每一種改法都寫好自己怎麼退，不是整份設定倒回去
const step = (message, go, undo) => { go(); return { message, undo }; };
const already = (message) => ({ message, same: true });
// 芝芝剛放上去的那一個：首頁會捲過去亮一下，不然它在最下面，看不到做了什麼
export const just = signal(null);

/** at：排在第幾個（從 0 起），不給就放最後 */
export function putWidget(l, w, { size, at } = {}) {
  if (itemsOf(l).some((i) => i.id === w.id)) return already(`首頁上已經有「${labelOf(w)}」了`);
  const s = w.sizes.includes(size) ? size : w.sizes.includes('m') ? 'm' : w.sizes[0];
  return step(`「${labelOf(w)}」放到首頁了`, () => setItems(l, (items) => insert(items, { id: w.id, size: s }, at ?? undefined)), () => setItems(l, (items) => items.filter((i) => i.id !== w.id)));
}
export function takeWidget(l, id) {
  const at = itemsOf(l).findIndex((i) => i.id === id), it = itemsOf(l)[at], w = widgetOf(id);
  return step(`已拿掉「${w ? labelOf(w) : '小工具'}」`, () => setItems(l, (items) => items.filter((i) => i.id !== id)), () => it && setItems(l, (items) => insert(items, it, at)));
}
export function sizeWidget(l, w, size) {
  const was = itemsOf(l).find((i) => i.id === w.id)?.size, to = (v) => () => setItems(l, (items) => items.map((i) => (i.id === w.id ? { ...i, size: v } : i)));
  return was === size ? already(`「${labelOf(w)}」本來就是${SIZE[size]}的`) : step(`「${labelOf(w)}」改成${SIZE[size]}的了`, to(size), to(was));
}
export function moveWidget(l, w, at) {
  const was = itemsOf(l).findIndex((i) => i.id === w.id), to = (n) => () => setItems(l, (items) => { const it = items.find((i) => i.id === w.id); return it ? insert(items, it, n) : items; });
  return was === at ? already(`「${labelOf(w)}」本來就在那裡`) : step(`「${labelOf(w)}」移到第 ${at + 1} 個了`, to(at), to(was));
}
export const isPreset = (l) => PRESETS.some((p) => p.id === l.id);
export function resetLayout(l) { const was = itemsOf(l); return step(`「${l.name}」恢復預設排法了`, () => setItems(l, () => PRESETS.find((p) => p.id === l.id).items), () => setItems(l, () => was)); }

const nowOn = () => { const id = settings.peek('today.layout', 'day'), auto = settings.peek('today.auto', false); return () => { settings.set('today.layout', id); settings.set('today.auto', auto); }; };
export const goLayout = (l) => step(`首頁換成「${l.name}」了`, () => { settings.set('today.auto', false); settings.set('today.layout', l.id); }, nowOn());
/** 關掉的時候停在現在這一套，不要突然換掉 */
export const setAuto = (on) => step(on ? '首頁會依時間自動切換' : '首頁不會自己切換了', () => { const now = currentLayout().id; settings.set('today.auto', on); if (!on) settings.set('today.layout', now); }, nowOn());

const nameFor = (name, but) => { const n = String(name || '').trim().slice(0, 12); if (!n) throw new Error('版面要有名字。'); if (layouts().some((l) => l.id !== but?.id && same(l.name, n))) throw new Error(`已經有「${n}」這個版面了，換個名字。`); return n; };
/** 新的版面：先照現在這一套排好，或直接給要放哪些 */
export const newLayout = (name, items = currentLayout().items) => { const id = shortId(6); settings.set('today.layouts', [...layouts(), { id, name, icon: 'squares-four', items: items.map((i) => ({ ...i })) }]); settings.set('today.layout', id); return id; };
export function addLayout(name, items) {
  const n = nameFor(name), back = nowOn(); let id;
  return step(`多了「${n}」版面`, () => { id = newLayout(n, items); settings.set('today.auto', false); }, () => { settings.set('today.layouts', layouts().filter((l) => l.id !== id)); back(); });
}
export const renameLayout = (l, name) => { const n = nameFor(name, l); return step(`「${l.name}」改叫「${n}」了`, () => saveLayout(l.id, { name: n }), () => saveLayout(l.id, { name: l.name })); };
export function dropLayout(l) {
  if (layouts().length < 2) throw new Error('至少要留一個版面。');
  const at = layouts().findIndex((x) => x.id === l.id), was = layouts()[at], back = nowOn();
  return step(`已刪除「${l.name}」版面`, () => { const rest = layouts().filter((x) => x.id !== l.id); settings.set('today.layouts', rest); if (settings.peek('today.layout', 'day') === l.id) settings.set('today.layout', rest[0].id); }, () => { settings.set('today.layouts', [...layouts().slice(0, at), was, ...layouts().slice(at)]); back(); });
}

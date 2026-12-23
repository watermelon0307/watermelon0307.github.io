// 我的應用有哪些、照什麼順序。側欄、今日頁、桌面、工具都用這一份。
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { foldText } from '../../../core/find.mjs';

const ORDER = 'genesis.order', PINS = 'genesis.pins';
const sorted = (list, order) => { const at = new Map(order.map((id, i) => [id, i])); return [...list].sort((a, b) => (at.get(a.id) ?? 1e9) - (at.get(b.id) ?? 1e9) || String(b.createdAt).localeCompare(String(a.createdAt))); };
/** 排過順序的應用；新做的排在還沒排過的最前面。在元件裡呼叫會跟著更新 */
export const myApps = () => sorted(store.all('app', { archived: false }), settings.get(ORDER, []));
export const peekApps = () => sorted(store.all('app', { archived: false }), settings.peek(ORDER, []));
export const setOrder = (ids) => settings.set(ORDER, ids);
export const pinned = () => settings.get(PINS, []).map((id) => store.get(id)).filter((a) => a && !a.deletedAt);
export const isPinned = (id) => settings.get(PINS, []).includes(id);
export const togglePin = (id) => settings.set(PINS, (l = []) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
/** 名稱或編號 → 應用。找不到時丟出說得清楚的錯 */
export function findApp(x) {
  const list = peekApps(), t = foldText(String(x || '').trim()), hit = list.find((a) => a.id === x) || (t && (list.find((a) => foldText(a.title) === t) || list.find((a) => foldText(a.title).includes(t) || t.includes(foldText(a.title)))));
  if (hit) return hit; if (!list.length) throw new Error('還沒有做過應用。可以先說想做什麼。'); throw new Error(`找不到「${x}」。現在有：${list.slice(0, 12).map((a) => a.title).join('、')}`);
}

// 模板市場的內容：六個官方精選＋六十套，另加使用者自己存的與匯入的（kind:'flowtpl'）。每一個都是能直接執行的流程。
import { store } from '../../core/store.mjs';
import { fromJSON, blankFlow, layout } from '../model.mjs';
import { needsOf, filled } from './kit.mjs';
import { LIFE } from './life.mjs';
import { NOTES } from './notes.mjs';
import { STUDY } from './study.mjs';
import { MEDIA } from './media.mjs';
import { DEV } from './dev.mjs';
import { SYNC } from './sync.mjs';

export const SHELVES = [
  { id: 'life', name: '生活與時間', icon: 'sun', tone: 'cheese' }, { id: 'notes', name: '筆記與知識', icon: 'notebook-text', tone: 'matcha' }, { id: 'study', name: '學習與課業', icon: 'graduation-cap', tone: 'taro' },
  { id: 'media', name: '創作與多媒體', icon: 'film', tone: 'strawberry' }, { id: 'dev', name: '專案與開發', icon: 'code', tone: 'gray' }, { id: 'sync', name: '同步與維護', icon: 'cloud-upload', tone: 'sea' }
];
// 官方精選的順序照規格：早安芝芝、晚安芝芝、知識花園、影音魔法、起司保險箱、學習工坊、開發助手、靈感收集器
const FRONT = ['good-morning', 'good-night', 'knowledge-garden', 'video-magic', 'cheese-safe', 'study-workshop', 'dev-helper', 'inspiration'];
const all = [...LIFE, ...NOTES, ...STUDY, ...MEDIA, ...DEV, ...SYNC], rest = all.filter((t) => !FRONT.includes(t.id));
export const TEMPLATES = [...FRONT.map((id) => all.find((t) => t.id === id)), ...rest];

// ---------- 自己的模板 ----------
const SHELF_OF = { 生活管理: 'life', 生活: 'life', 工作: 'life', 知識管理: 'notes', 學習計畫: 'study', 學習: 'study', 影音創作: 'media', 創作: 'media', 開發: 'dev', 資料同步: 'sync', 資料: 'sync' };
/** 使用者存的模板（物件庫裡的 flowtpl）→ 和內建模板一樣的樣子。沒有要填的空，連線和資料夾要自己重選 */
export function ownTemplate(o) {
  const make = () => { const { flow } = fromJSON(o.flow); return layout(blankFlow({ ...flow, id: undefined, title: o.title || flow.title, desc: o.desc || flow.desc, icon: o.icon || flow.icon, tags: o.tags?.length ? o.tags : flow.tags || [], enabled: false, granted: [], templateId: o.id })); };
  return { id: o.id, no: null, name: o.title, title: o.title || '未命名的模板', sub: '自己存的', desc: o.desc || '', about: '', group: SHELF_OF[o.tags?.[0]] || 'life', icon: o.icon || 'workflow', official: false, own: true, vars: [], make, get needs() { try { return (this._needs ||= needsOf(make())); } catch { return []; } } };
}
export const ownTemplates = () => store.all('flowtpl', { archived: false }).map(ownTemplate);
export const findTemplate = (id) => TEMPLATES.find((t) => t.id === id) || (store.peek(id)?.kind === 'flowtpl' ? ownTemplate(store.peek(id)) : null);
export { filled };

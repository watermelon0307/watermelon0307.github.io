// 七種介面模式。換模式只換「首頁佈局、側邊欄、手機底欄、首頁的快捷鍵」，資料一筆都不動。
// 每個模式自己記得被改過的樣子：離開時存進 mode.keep，下次回來是上次的樣子。自由模式就是使用者自己排的那一套。
import { settings } from '../../core/settings.mjs';
import { PRESETS, layouts } from './layout.mjs';

const nav = (main, life = [], studio = ['chat', 'flow', 'apps']) => [{ id: 'main', name: '', items: ['today', ...main] }, ...(life.length ? [{ id: 'life', name: '生活空間', items: life }] : []), { id: 'studio', name: '芝芝工作室', items: studio }];
export const MODES = [
  { id: 'free', name: '自由', icon: 'squares-four', desc: '自己排功能與版面' },
  { id: 'study', name: '學生', icon: 'graduation-cap', desc: '課表、作業、考試', layout: 'study', nav: nav(['calendar', 'tasks', 'notes', 'focus', 'projects'], ['habits', 'planner', 'journal', 'health']), bar: ['today', 'calendar', 'apps', 'me'], keys: ['task', 'event', 'note', 'focus'] },
  { id: 'work', name: '工作', icon: 'briefcase', desc: '專案、待辦、知識庫', layout: 'work', nav: nav(['projects', 'tasks', 'calendar', 'h:know', 'inbox'], ['planner', 'focus', 'ledger']), bar: ['today', 'tasks', 'apps', 'me'], keys: ['task', 'event', 'project', 'note'] },
  { id: 'health', name: '健康', icon: 'heart-pulse', desc: '用藥、睡眠、飲水', layout: 'health', nav: nav(['health', 'habits', 'calendar', 'journal'], ['tasks', 'notes', 'focus']), bar: ['today', 'health', 'apps', 'me'], keys: ['health', 'event', 'task', 'journal'] },
  { id: 'life', name: '生活', icon: 'home', desc: '手帳、習慣、收支', layout: 'life', nav: nav(['journal', 'habits', 'ledger', 'calendar', 'tasks'], ['health', 'eat', 'notes', 'focus']), bar: ['today', 'journal', 'apps', 'me'], keys: ['journal', 'ledger', 'task', 'note'] },
  { id: 'make', name: '創作', icon: 'palette', desc: '靈感、素材、作品', layout: 'make', nav: nav(['inbox', 'sticky', 'board', 'projects', 'notes'], ['focus', 'tasks', 'calendar', 'journal']), bar: ['today', 'notes', 'apps', 'me'], keys: ['sticky', 'note', 'project', 'task'] },
  { id: 'min', name: '極簡', icon: 'minus', desc: '今日、待辦、日程', layout: 'min', nav: nav(['tasks', 'calendar'], [], ['apps']), bar: ['today', 'calendar', 'tasks', 'me'], keys: ['task', 'event'] }
];
const PUT = ['today.layout', 'today.auto', 'nav.tree', 'nav.bar', 'today.keys'];
export const modeNow = () => settings.get('mode', 'free');
export const modeOf = (id) => MODES.find((m) => m.id === id) || MODES[0];
const snap = () => Object.fromEntries(PUT.map((k) => [k, settings.peek(k)]).filter(([, v]) => v !== undefined));
const put = (o) => { for (const k of PUT) settings.set(k, o[k]); };
const fresh = (m) => (m.id === 'free' ? {} : { 'today.layout': m.layout, 'nav.tree': m.nav, 'nav.bar': m.bar, 'today.keys': m.keys });
/** 換模式，回傳復原 */
export function pickMode(id) {
  const m = MODES.find((x) => x.id === id), at = settings.peek('mode', 'free'); if (!m || at === id) return null;
  const was = snap(), kept = settings.peek('mode.keep', {}), lay = settings.peek('today.layouts'), next = kept[id] || fresh(m);
  settings.set('mode.keep', { ...kept, [at]: was });
  // 這套佈局被刪掉過的話放回來
  if (m.layout && !layouts().some((l) => l.id === next['today.layout'])) { next['today.layout'] = m.layout; settings.set('today.layouts', [...layouts().filter((l) => l.id !== m.layout), PRESETS.find((l) => l.id === m.layout)]); }
  put(next); settings.set('mode', id === 'free' ? undefined : id);
  return () => { put(was); settings.set('mode', at === 'free' ? undefined : at); settings.set('mode.keep', kept); settings.set('today.layouts', lay); };
}
/** 這個模式改過頭了，回到一開始的樣子 */
export function resetMode() { const m = modeOf(settings.peek('mode', 'free')), was = snap(), lay = settings.peek('today.layouts'); put(fresh(m)); if (m.layout && lay) settings.set('today.layouts', lay.map((l) => (l.id === m.layout ? PRESETS.find((p) => p.id === l.id) : l))); return () => { put(was); settings.set('today.layouts', lay); }; }
// 「切換成學生模式」「換到工作模式」
const WORD = new RegExp(`^(?:請|幫我|麻煩)*(?:把)?(?:介面|版面|首頁)?(?:切換|換|改|開啟|打開|進入|變)(?:成|到|為)?(${MODES.map((m) => m.name).join('|')})(?:的)?模式[吧。！!]*$`);
export const matchMode = (s) => { const m = WORD.exec(s.trim()); return m ? { args: { mode: MODES.find((x) => x.name === m[1]).id }, score: 0.96 } : null; };

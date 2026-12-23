// 商店的貨架：第一方外掛、訂閱的目錄，加上芝芝本來就有的主題、流程、技能、小應用，收成同一種格子。
// 每一格：{ key, id, name, desc, icon, cats, tone, from:'chizu'|'feed'|'own'|'built', href, theme?, app? }
import { store } from '../../core/store.mjs';
import { moduleList, isOn } from '../../core/registry.mjs';
import { allThemes } from '../../core/theme.mjs';
import { PACKS } from '../../ext/packs/index.mjs';
import { allExts } from '../../ext/run.mjs';
import { feeds, newerOf } from '../../ext/feeds.mjs';

export const CATS = [
  { id: 'widget', name: '小工具', icon: 'layers', tone: 'cheese', line: '放在今日頁的小格子' }, { id: 'theme', name: '主題', icon: 'palette', tone: 'strawberry', line: '整個芝芝換一身顏色' }, { id: 'template', name: '模板', icon: 'stamp', tone: 'caramel', line: '拿來就能寫' },
  { id: 'flow', name: '自動化', icon: 'workflow', tone: 'cheese', line: '流程，和流程裡能用的步驟' }, { id: 'skill', name: 'AI 技能', icon: 'graduation-cap', tone: 'taro', line: '教芝芝怎麼做一件事' }, { id: 'block', name: '編輯器區塊', icon: 'blocks', tone: 'sea', line: '寫筆記時插進去的東西' },
  { id: 'files', name: '匯入匯出', icon: 'arrow-left-right', tone: 'matcha', line: '從別的地方搬來，或帶走' }, { id: 'source', name: '資料來源', icon: 'table-properties', tone: 'sea', line: '把外面的資料讀進來' }, { id: 'calendar', name: '日曆', icon: 'calendar-days', tone: 'matcha', line: '日曆上多幾種日子' }, { id: 'canvas', name: '畫布', icon: 'grid-3x3', tone: 'taro', line: '新畫布的起點' },
  { id: 'mascot', name: '桌寵造型', icon: 'cat', tone: 'cheese', line: '給芝芝換帽子' }, { id: 'mcp', name: 'MCP 連接', icon: 'plug', tone: 'cocoa', line: '讓芝芝用外面的工具' }, { id: 'language', name: '語言包', icon: 'languages', tone: 'gray', line: '換成別的語言' }, { id: 'app', name: '小應用', icon: 'app-window', tone: 'strawberry', line: '用不到的關掉，選單就乾淨了' }
];
export const catOf = (id) => CATS.find((c) => c.id === id) || null;
const toCats = (kinds) => [...new Set(kinds.map((k) => (k === 'importer' || k === 'exporter' ? 'files' : k)))], toneOf = (cats) => catOf(cats[0])?.tone || 'gray', pack = (p, from, more) => { const cats = toCats(p.kinds); return { key: `${from}:${p.id}`, id: p.id, name: p.name, desc: p.desc, icon: p.icon || 'puzzle', cats, tone: toneOf(cats), from, href: '#/store/ext/' + p.id, ...more }; };

/** 裝得起來的：第一方、訂閱的、自己從檔案裝的 */
export function packs() {
  const own = allExts(), seen = new Set(PACKS.map((p) => p.id)), out = PACKS.map((p) => pack(p, 'chizu'));
  for (const f of feeds()) for (const i of f.items) if (!seen.has(i.id)) { seen.add(i.id); out.push(pack(i, 'feed', { feed: f, source: i })); }
  for (const r of own) if (!seen.has(r.extId)) out.push(pack({ id: r.extId, name: r.title, desc: r.desc, icon: r.icon, kinds: r.kinds }, 'own')); const have = new Map(own.map((r) => [r.extId, r])); return out.map((x) => ({ ...x, rec: have.get(x.id) || null }));
}
/** 芝芝本來就有的。要讀別的模組，所以分開載入 */
export async function builtIns() {
  const tryLoad = (p, or) => p.catch((e) => { console.warn('商店有一部分讀不到', e); return or; }), [flow, skills] = await Promise.all([tryLoad(import('../../flow/templates/index.mjs'), { TEMPLATES: [] }), tryLoad(import('../../ai/skills-builtin.mjs'), { BUILTIN_SKILLS: [] })]);
  return [...flow.TEMPLATES.map((t) => ({ key: 'flow:' + t.id, name: t.title, desc: t.sub || t.desc, icon: t.icon, cats: ['flow'], tone: 'cheese', from: 'built', href: '#/flow/market/' + t.id })), ...skills.BUILTIN_SKILLS.map((s) => ({ key: 'skill:' + s.id, name: s.title, desc: s.desc, icon: s.icon || 'graduation-cap', cats: ['skill'], tone: 'taro', from: 'built', href: '#/agents/skills/' + s.id }))];
}
export const themes = () => allThemes().map((t) => ({ key: 'theme:' + t.id, name: t.name, desc: t.desc, icon: 'palette', cats: ['theme'], tone: 'strawberry', from: /^x-/.test(t.id) ? 'chizu' : 'built', theme: t }));
export const apps = () => moduleList().filter((m) => m.group === 'small').map((m) => ({ key: 'app:' + m.id, id: m.id, name: m.name, desc: m.desc, icon: m.icon, cats: ['app'], tone: m.tint, from: 'built', app: m, on: isOn(m.id) }));
/** 有新版的 */
export const updates = () => allExts().map((r) => ({ rec: r, to: newerOf(r, PACKS) })).filter((x) => x.to);
export const hasExt = () => store.all('ext').length > 0;

// 設定的八個分類。每個功能的設定自己登記一節（module.mjs 的 settings），用 cat 說放哪一類：
//   直接攤在分類頁裡的（預設），或 page: true 只放一列、點進去才看（個別功能、快捷鍵這種長的）
import { modules, isOn, regSig } from '../../core/registry.mjs';

// links：不是設定、但在找這一類時會想去的頁面（沒開的功能不列）；first 放在最上面
export const CATS = [
  { id: 'jar', title: '芝芝的起司罐', note: '個人資料、記憶、回覆偏好', icon: 'cheese', words: '認識 助手' },
  { id: 'style', title: '個人化', note: '主題、字體、背景、桌寵', icon: 'palette', words: '外觀 顏色 深色' },
  { id: 'ui', title: '介面與操作', note: '側邊欄、首頁、快捷鍵', icon: 'panels-top-left', words: '各功能' },
  { id: 'alerts', title: '通知與提醒', note: '日程、待辦、健康提醒', icon: 'bell' },
  { id: 'ai', title: 'AI 與語音', note: '模型、音色、技能、工具', icon: 'sparkles', words: '助手 MCP', first: true, links: [{ mod: 'agents', icon: 'cpu', title: '模型', sub: '連線、備援、本機模型', href: '#/agents/models' }, { mod: 'agents', icon: 'users-three', title: '助手', sub: '個性、知識範圍、可用工具', href: '#/agents/helpers' }, { mod: 'agents', icon: 'graduation-cap', title: '技能', sub: '匯入、撰寫、啟用', href: '#/agents/skills' }, { mod: 'agents', icon: 'plug', title: '工具與連接', sub: 'MCP 服務與授權', href: '#/agents/connect' }, { mod: 'agents', icon: 'chart-column', title: '用量', sub: '次數、token、上限', href: '#/agents/usage' }] },
  { id: 'privacy', title: '隱私與安全', note: '資料權限、金鑰、本機模式', icon: 'shield-check', links: [{ mod: 'agents', icon: 'list-checks', title: '動作與工具權限', sub: '新增、刪除、分享、外部連線', href: '#/agents/perms' }, { mod: 'dev', icon: 'list', title: '操作紀錄', sub: '誰讀了、改了什麼', href: '#/dev/log' }] },
  { id: 'data', title: '資料與同步', note: '備份、匯出、時光機、垃圾桶', icon: 'hard-drive', first: true, links: [{ mod: 'sync', icon: 'cloud-arrow-up', title: '同步與備份', sub: '備份檔、多台裝置、匯入匯出', href: '#/sync' }, { mod: 'history', icon: 'clock-counter-clockwise', title: '時光機', sub: '退回某一步、某一天', href: '#/history' }, { mod: 'trash', icon: 'trash', title: '垃圾桶', sub: '30 天內可以找回', href: '#/trash' }] },
  { id: 'account', title: '帳號與會員', note: '虹幣、訂閱、裝置管理', icon: 'user', words: '登入 商城' }
];
export const sections = () => { regSig.value; return [...modules.values()].filter((m) => m.required || isOn(m.id)).flatMap((m) => (m.settings || []).map((s) => ({ cat: 'ui', ...s, from: m }))).sort((a, b) => (a.order || 50) - (b.order || 50)); };
export const catOf = (id) => CATS.find((c) => c.id === id);
export const linksOf = (c) => (c.links || []).filter((l) => isOn(l.mod));
// 網址 #/settings/<分類或某一節> → { cat, sec }；sec 有值、而且是 page 的才自己一頁
export function whereIs(id) { const cat = catOf(id); if (cat) return { cat, sec: null }; const sec = sections().find((s) => s.id === id); return sec ? { cat: catOf(sec.cat) || CATS[2], sec } : null; }
const has = (q, ...t) => t.some((x) => x && x.toLowerCase().includes(q));
// 找設定：分類、每一節、要去的頁面一起找
export function find(q) {
  const out = []; for (const c of CATS) { if (has(q, c.title, c.note, c.words)) out.push({ id: c.id, icon: c.icon, title: c.title, sub: c.note, href: '#/settings/' + c.id }); }
  for (const s of sections()) if (has(q, s.title, s.words, s.from.id !== 'settings' && s.from.name, s.from.id !== 'settings' && s.from.keywords)) out.push({ id: s.id, icon: s.icon, title: s.title, sub: catOf(s.cat)?.title, href: '#/settings/' + s.id });
  for (const c of CATS) for (const l of linksOf(c)) if (has(q, l.title, l.sub)) out.push({ id: l.href, icon: l.icon, title: l.title, sub: c.title, href: l.href });
  return out;
}

// 說的話 → 首頁的哪一套版面、哪幾個小工具、排在哪裡。只有工具用得到，開機不載入。
import { same, has } from '../../core/find.mjs';
import { widgetList, modules } from '../../core/registry.mjs';
import { num } from '../../nl/number.mjs';
import { layouts, labelOf, widgetOf } from './home.mjs';

const bare = (s) => String(s || '').replace(/[「」『』"]/g, '').trim();

// 平常會怎麼叫這幾套（上班＝工作）；自己取的名字優先
const CALLED = { day: /^(?:平日|平常|日常|一般|普通|預設)$/, morning: /^(?:晨間|早晨|早上|早安|清晨)$/, work: /^(?:工作|上班|辦公)$/, study: /^(?:學習|讀書|念書|唸書|用功)$/, night: /^(?:睡前|晚上|夜晚|晚安|就寢)$/ };
export function findLayout(said) {
  const full = bare(said), short = full.replace(/(?:的|那一?套|首頁|版面|模式|配置)+$/, '').trim(), L = layouts(); if (!full) return null;
  return L.find((l) => same(l.name, full) || same(l.name, short)) || L.find((l) => CALLED[l.id]?.test(short)) || null;
}

// 首頁自己的小工具，平常還會怎麼叫
const ALSO = {
  'today.tasks': '待辦 任務 待辦事項 待辦清單', 'today.schedule': '日程 行程 日曆 行事曆 今日行程', 'today.week': '週曆 本週 這週 日曆 行事曆', 'today.month': '日曆 月曆 行事曆', 'today.tomorrow': '明日 明天的安排', 'today.notes': '筆記',
  'today.inbox': '靈感 收集箱', 'today.projects': '專案', 'today.habits': '打卡 習慣打卡', 'today.focus': '番茄鐘 專注計時 計時器', 'today.done': '完成 做完的', 'today.pins': '釘選 常用'
};
const short = (s) => String(s).replace(/^(?:今天|今日|最近|我)的(?=.)/, ''), long = (s) => [...s].length > 1;
/** 說的是哪一個 → 最像的那幾個。通常一個；「記帳」有三個就回三個 */
export function findWidgets(said, pool = widgetList()) {
  const q = bare(said).replace(/(?:的)?(?:小工具|小卡片?|卡片|區塊|那一?塊)$/, ''); if (!q) return [];
  const exact = pool.filter((w) => w.id === q || same(labelOf(w), q)); if (exact.length) return exact;
  const also = (w) => `${ALSO[w.id] || ''} ${w.keywords || ''}`.split(/\s+/).filter(Boolean), mod = (w) => (w.module === 'today' ? '' : modules.get(w.module)?.name || '');
  for (const like of [
    (w) => same(w.title, q) || same(short(w.title), short(q)), (w) => also(w).some((k) => same(k, q)), (w) => mod(w) && same(mod(w), q),
    (w) => long(q) && (has(w.title, q) || (long(short(w.title)) && has(q, short(w.title)))), (w) => long(q) && has(mod(w), q)
  ]) { const l = pool.filter(like); if (l.length) return l; }
  return [];
}
/** 名字對不上，但說明裡有提到的：只拿來說「相近的有」，不會直接放上去 */
export const nearWidgets = (said) => { const q = bare(said); return long(q) ? widgetList().filter((w) => has(w.desc, q)).slice(0, 3) : []; };

/** 「最前面」「第 2 個」「習慣後面」「往前」→ 排在第幾個（從 0 起，不算自己）；看不懂回 null */
export function spotOf(words, items, id) {
  const rest = items.filter((i) => i.id !== id), was = items.findIndex((i) => i.id === id), w = bare(words).replace(/\s/g, '').replace(/^首頁的?/, '');
  if (/^最(?:上|前|左)|^(?:開頭|頂端|頂部|置頂)/.test(w)) return 0; if (/^最(?:下|後|底)|^(?:結尾|末尾|底部|底下)/.test(w)) return rest.length;
  const n = /^第(.+?)(?:個|格|位)?$/.exec(w); if (n) { const k = num(n[1]); return k > 0 ? Math.min(k - 1, rest.length) : null; }
  if (/^(?:往|向)?(?:上|前)(?:移|挪|面)?(?:一?[格個位點])?$/.test(w)) return Math.max(0, was - 1); if (/^(?:往|向)?(?:下|後)(?:移|挪|面)?(?:一?[格個位點])?$/.test(w)) return Math.min(rest.length, was + 1);
  const m = /^(.+?)的?(前面|上面|後面|下面|旁邊|之前|之後)$/.exec(w), near = m && findWidgets(m[1], rest.map((i) => widgetOf(i.id)).filter(Boolean))[0]; if (!near) return null;
  return rest.findIndex((i) => i.id === near.id) + (/前|上/.test(m[2]) ? 0 : 1);
}

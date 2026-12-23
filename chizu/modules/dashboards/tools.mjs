// 給芝芝用的動作：組一個儀表板
import { METRICS, TEMPLATES, metricOf } from './metrics.mjs';
import { RANGES } from './range.mjs';

const WORDS = [['health', /健康|睡眠|身體/], ['project', /專案|進度/], ['study', /學習|讀書|念書|課業|考試|成績/], ['week', /一?週|每天|生活|日常/]], TIME = [['today', /今天/], ['month', /這個?月|本月|每月/], ['quarter', /這季|本季/], ['year', /今年|年度/], ['week', /這週|本週|一週|每週/]];
export function matchDashboard(text) { if (/打開|開啟|看看|看一下|回到|刪|關/.test(text)) return null; const m = /(?:做|建立?|新增|弄|組|產生|給我|開(?=一|個|新))(?:一個|一份|一張|個|張|新的)?\s*(.{0,14}?)的?\s*(?:儀表板|數據板|dashboard)/i.exec(text.trim()); if (!m) return null; const w = m[1].trim(), t = WORDS.find(([, re]) => re.test(w))?.[0] || 'week', range = TIME.find(([, re]) => re.test(w))?.[0]; return { args: { template: t, ...(range && { range }), ...(w && w.length > 1 && !TIME.some(([, re]) => w.replace(re, '') === '') && { title: w }) }, score: 0.95 }; }
export async function create({ title, template, blocks, range }) {
  const { createBoard, block, healthOn } = await import('./data.mjs');                // 會帶進整套圖表，真的要組才載入
  const want = (blocks || []).filter((id) => metricOf(id)), t = TEMPLATES.find((x) => x.id === template), list = want.length ? want : (t || TEMPLATES[0]).blocks.map((b) => (Array.isArray(b) ? b[0] : b)); if (blocks?.length && !want.length) throw new Error(`沒有這些圖。可以用的有：${METRICS.filter((m) => !m.private).map((m) => m.id).join('、')}`);
  if (list.some((id) => metricOf(id).private) && !healthOn()) throw new Error('健康的數字要先由你在儀表板裡打開權限：打開「儀表板」，選「健康」模板，按「打開」。'); const b = createBoard(want.length ? null : (t || TEMPLATES[0]).id, { ...(title?.trim() ? { title: title.trim().slice(0, 40) } : want.length ? { title: '我的數字' } : {}), ...(RANGES.some((r) => r.v === range && r.v !== 'custom') && { range }), ...(want.length && { blocks: want.map((id) => block(id)) }) });
  return { message: `「${b.title}」組好了，有 ${b.blocks.length} 塊`, ids: [b.id], open: '#/dashboards/' + b.id, undo: true, data: { 儀表板編號: b.id, 問題: b.blocks.map((x) => metricOf(x.metric).ask()) } };
}
export { metricOf };
const S = { type: 'string' };
export const dashboardTools = [{ name: 'create_dashboard', title: '組一個儀表板', icon: 'gauge', perm: 'create', keywords: '統計 報表 數據 圖表 看板', desc: `把使用者的待辦、專注、記帳、習慣、專案、日程放在一頁看。用 template 或自己挑 blocks（最多 8 個，挑真的會回答他問題的就好）。可以用的：${METRICS.filter((m) => !m.private).map((m) => `${m.id}（${m.ask()}）`).join('、')}。`, params: { type: 'object', properties: { title: { ...S, title: '名稱' }, template: { ...S, enum: TEMPLATES.map((t) => t.id), title: '模板' }, blocks: { type: 'array', maxItems: 8, items: { ...S, enum: METRICS.map((m) => m.id) }, title: '要放的圖' }, range: { ...S, enum: ['today', 'week', 'month', 'quarter', 'year'], title: '時間範圍' } } }, brief: (a) => a.title || TEMPLATES.find((t) => t.id === a.template)?.name || '儀表板', match: (t) => matchDashboard(t), run: (a) => create(a) }];

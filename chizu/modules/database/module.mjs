// 資料庫：自己設計欄位、關聯與視圖。視圖本身在 views/，這裡是首頁、建立、匯入、備份與工具。
import { kindInfo, defineModule, titleOf, nameOfId } from '../../core/registry.mjs';
import { isId } from '../../core/preview.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { dateOf } from '../../core/time.mjs';

// 搜尋結果、連結卡片上的副標：「書單・在讀・村上春樹」。只讀簡單的值，不載入整套欄位邏輯。
const glance = (o) => { const c = store.peek(o.collectionId); if (!c) return ''; const words = (c.fields || []).filter((f) => !f.hidden).map((f) => { const v = o.props?.[f.id]; if (v === undefined || v === null || v === '') return ''; if (isId(v)) return store.has(v) ? nameOfId(v) : ''; if (['select', 'status'].includes(f.type)) return f.options?.find((x) => x.id === v)?.name || ''; return f.type === 'text' ? String(v).slice(0, 24) : f.type === 'date' ? dateOf(v) : ''; }).filter(Boolean).slice(0, 2); return [titleOf(c), ...words].join('・'); };
const valuesText = (o) => { const c = store.peek(o.collectionId), f = new Map((c?.fields || []).map((x) => [x.id, x])); return [o.title, ...Object.entries(o.props || {}).map(([k, v]) => { const x = f.get(k); return x?.options ? [].concat(v).map((id) => x.options.find((p) => p.id === id)?.name || '').join(' ') : x && ['relation', 'person', 'file', 'image', 'json'].includes(x.type) ? '' : [].concat(v).filter((t) => typeof t === 'string' && t.length < 4000).join(' '); }).filter(Boolean)].join('\n'); };
const create = () => import('./create.mjs');

export default defineModule({
  id: 'database', name: '資料庫', en: 'Database', icon: 'database', tint: 'sea', group: 'tool', order: 2, base: import.meta.url, desc: '自己設計欄位、關聯與視圖', keywords: '表格 欄位 關聯 rollup',
  kinds: [
    { ...kindInfo('record'), sub: glance, text: valuesText },
    { ...kindInfo('collection'), sub: (o) => `${store.all('record').reduce((n, r) => n + (r.collectionId === o.id), 0)} 筆`, text: (o) => [o.title, o.desc, ...(o.fields || []).map((f) => f.name)].filter(Boolean).join('\n') }
  ],
  tools: () => import('./tools.mjs').then((m) => m.databaseTools),
  commands: [
    { id: 'database.new', title: '新增資料庫', icon: 'database', keywords: '建立 資料表 表格 管理 記錄', run: async () => (await create()).newBlank() },
    { id: 'database.template', title: '從範本建立資料庫', icon: 'layout-grid', keywords: '模板 書單 食譜 客戶 遊戲開發', run: async () => (await create()).openTemplates() },
    { id: 'database.import', title: '匯入表格', icon: 'import', keywords: 'csv excel xlsx json markdown 試算表', run: async () => (await create()).openImport() }
  ],
  finders: [{ id: 'database', title: '資料庫裡的', order: 4, run: async (q) => { const t = q.trim(); if (t.length < 2 || !store.all('collection').length) return []; const [{ mentioned }, { findRows }] = await Promise.all([import('./tools.mjs'), import('./work.mjs')]), hit = mentioned(t); const rows = findRows(t, hit).map((r) => ({ ...r, run: () => go(r.hash) })); return hit && rows.length < 5 && !hit.c.readonly ? [...rows, { id: 'add-' + hit.c.id, icon: 'plus', title: `在「${titleOf(hit.c)}」新增一筆`, sub: '', run: async () => { const { collectionSource } = await import('../../views/source.mjs'), s = collectionSource(hit.c.id); s.open(s.create({})); } }] : rows; } }],
  // 規格裡的「遊戲開發資料庫」就是範例；人物用範例裡的小安和阿哲
  samples: ({ day, ids, create: make }) => seedGame({ day, ids, make }),
  load: () => import('./view.mjs')
});
function seedGame({ day, ids, make }) {
  const o = (id, name, color, done) => ({ id, name, color, ...(done ? { done } : null) }), F = (id, name, type, more) => ({ id, name, type, ...more }), V = (id, type, name, more) => ({ id, type, name, sort: [], filter: { op: 'and', rules: [] }, show: [], opts: {}, ...more });
  const col = make('collection', { title: '遊戲開發資料庫', icon: 'game-controller', template: 'gamedev', fields: [F('f_cat', '分類', 'select', { options: [o('art', '美術', 'strawberry'), o('plan', '策劃', 'sea'), o('scene', '場景', 'matcha'), o('dev', '開發', 'taro')] }), F('f_state', '狀態', 'status', { options: [o('todo', '待處理', 'gray'), o('doing', '進行中', 'cheese'), o('done', '已完成', 'matcha', true)] }), F('f_prog', '進度', 'progress'), F('f_who', '負責人', 'person'), F('f_due', '期限', 'date', { due: true }), F('f_pic', '參考圖', 'image'), F('f_note', '說明', 'longtext')],
    views: [V('v_all', 'table', '全部', { show: ['f_cat', 'f_state', 'f_prog', 'f_who', 'f_due'] }), V('v_board', 'board', '看板', { group: 'f_state', show: ['f_cat', 'f_prog', 'f_due'] }), V('v_cards', 'gallery', '卡片', { cover: 'f_pic', show: ['f_cat', 'f_prog'] })] });
  [['角色模型', 'art', 'doing', 60, 12, ids.zhe, '主角先做，三個比例都要試。頭髮分兩層，動起來才自然。'], ['世界觀設定', 'plan', 'done', 100, -2, ids.an, '一座慢了一刻鐘的城。鐘聲每天只準兩次。'], ['主城場景', 'scene', 'todo', 0, 20, ids.an, '先排動線，再補燈光。廣場要看得到鐘樓。'], ['戰鬥特效', 'dev', 'doing', 35, 9, ids.zhe, '紫色系，命中時停頓兩格。']].forEach(([title, c, s, p, d, w, note], i) => make('record', { collectionId: col.id, title, order: (i + 1) * 1024, props: { f_cat: c, f_state: s, f_prog: p, f_due: day(d), ...(w ? { f_who: [w] } : null), f_note: note } }));
}

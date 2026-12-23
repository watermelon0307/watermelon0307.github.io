// 專案範本。日期寫「第幾天開始、做幾天」，建立時照使用者的開始和期限等比例拉長或縮短。
// 一件：[代號, 標題, 第幾天, 幾天, { after:'先做完的代號', in:'母項代號', min:預估分鐘, list:[檢查清單], high }]；標題開頭的 ◆ 是里程碑。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, addDays, diffDays } from '../../core/time.mjs';
import { DEFAULT_COLUMNS, columnsOf, tasksOf } from './data.mjs';

const cols = (doing, extra) => [DEFAULT_COLUMNS[0], { ...DEFAULT_COLUMNS[1], name: doing }, ...(extra ? [extra] : []), DEFAULT_COLUMNS[2]], WAIT = (name) => ({ id: 'wait', name, color: 'taro', status: 'waiting' });
export const TEMPLATES = [
  { id: 'software', name: '軟體開發', icon: 'code', color: '#A9CBE0', days: 42, columns: cols('進行中', { id: 'review', name: '檢查中', color: 'sea' }), tasks: [
    ['need', '寫下要解決什麼問題、給誰用', 0, 3, { min: 90 }], ['scope', '選出第一版一定要有的功能', 3, 2, { after: 'need', high: 1 }], ['draft', '畫主要畫面的草圖', 5, 4, { after: 'scope', min: 180 }], ['data', '決定資料格式和架構', 5, 3, { after: 'scope' }], ['setup', '建好專案、版本管理和自動測試', 8, 2, { after: 'data' }],
    ['core', '做出最核心的流程', 10, 9, { after: 'setup draft', high: 1 }], ['ui', '把畫面接上', 14, 8, { after: 'draft' }], ['alpha', '◆ 自己可以用了', 22, 1, { after: 'core ui' }], ['try', '請三個人試用，記下卡住的地方', 23, 4, { after: 'alpha' }], ['fix', '修好試用發現的問題', 27, 8, { after: 'try' }], ['doc', '寫使用說明', 31, 4, {}],
    ['ship', '◆ 上線', 41, 1, { after: 'fix doc', list: ['備份資料', '確認金鑰沒有寫在程式裡', '準備好退回上一版的方法'] }]] },
  { id: 'game', name: '遊戲製作', icon: 'game-controller', color: '#B8B0DF', days: 90, columns: cols('製作中', { id: 'test', name: '測試中', color: 'sea' }), tasks: [
    ['idea', '一頁企劃：玩家在做什麼、為什麼好玩', 0, 4, { high: 1 }], ['proto', '用方塊做出核心玩法', 4, 12, { after: 'idea', high: 1 }], ['fun', '◆ 確定玩起來好玩', 16, 1, { after: 'proto' }], ['world', '世界觀與角色設定', 5, 12, { after: 'idea' }], ['art', '美術風格定稿', 17, 9, { after: 'world' }], ['level', '做出第一個完整關卡', 17, 22, { after: 'fun' }],
    ['hero', '主角模型和動作', 26, 20, { after: 'art' }], ['sound', '音樂和音效', 38, 18, {}], ['menu', '選單、存檔、設定', 40, 14, { after: 'level' }], ['demo', '◆ 試玩版', 58, 1, { after: 'level hero menu' }], ['play', '找五個沒玩過的人試玩', 59, 7, { after: 'demo', list: ['不要在旁邊教', '記下他們停下來的地方', '問最喜歡哪一段'] }], ['tune', '調整難度和手感', 66, 14, { after: 'play' }], ['page', '商店頁、截圖和預告片', 68, 12, {}], ['out', '◆ 發行', 89, 1, { after: 'tune page' }]] },
  { id: 'video', name: '影片企劃', icon: 'video-camera', color: '#E9A9A0', days: 21, columns: cols('進行中', WAIT('等素材')), tasks: [
    ['topic', '決定主題，用一句話說完', 0, 1, { min: 30 }], ['ref', '找資料和參考影片', 1, 3, { after: 'topic' }], ['script', '寫腳本', 4, 4, { after: 'ref', min: 240, high: 1 }], ['board', '畫分鏡', 8, 2, { after: 'script' }], ['prep', '準備場地和器材', 9, 2, { after: 'board', list: ['電池充飽', '記憶卡清空', '試錄收音'] }], ['shoot', '拍攝', 11, 2, { after: 'prep' }], ['cut', '粗剪', 13, 3, { after: 'shoot' }], ['rough', '◆ 粗剪給人看過', 16, 1, { after: 'cut' }], ['polish', '配樂、字幕、調色', 17, 3, { after: 'rough' }], ['cover', '封面和標題', 17, 2, {}], ['up', '◆ 上片', 20, 1, { after: 'polish cover' }]] },
  { id: 'study', name: '讀書計畫', icon: 'book-open', color: '#B5CC95', days: 56, columns: cols('在讀', { id: 'again', name: '要再複習', color: 'strawberry' }), tasks: [
    ['goal', '寫下要考到或學會什麼', 0, 1, { min: 20 }], ['split', '把範圍分成四份', 0, 2, { after: 'goal', min: 40 }], ['p1', '讀第一份', 2, 9, { after: 'split' }], ['p2', '讀第二份', 11, 9, { after: 'p1' }], ['t1', '◆ 第一次模擬考', 20, 1, { after: 'p2' }], ['w1', '整理錯題', 21, 3, { after: 't1' }], ['p3', '讀第三份', 22, 9, {}], ['p4', '讀第四份', 31, 9, { after: 'p3' }], ['t2', '◆ 第二次模擬考', 41, 1, { after: 'p4' }], ['w2', '再整理一次錯題', 42, 3, { after: 't2' }], ['all', '整個複習一輪', 44, 9, { after: 'w2' }], ['last', '只看錯題和重點', 53, 2, { after: 'all' }], ['exam', '◆ 考試', 55, 1, { after: 'last', list: ['准考證和證件', '看好路線', '前一天早點睡'] }]] },
  { id: 'moving', name: '搬家', icon: 'package', color: '#DDB48A', days: 30, columns: cols('進行中', WAIT('等回覆')), tasks: [
    ['need', '列出預算和一定要有的條件', 0, 2, { min: 40 }], ['see', '看房，每間都拍照、記缺點', 1, 7, { after: 'need', list: ['水壓和熱水', '手機訊號', '晚上吵不吵', '曬衣服的地方'] }], ['sign', '◆ 簽約', 9, 1, { after: 'see' }], ['mover', '找三家搬家公司估價', 10, 4, { after: 'sign' }], ['bill', '辦新家的網路、水電和瓦斯', 10, 5, { after: 'sign' }], ['less', '不帶走的先丟掉、送人、賣掉', 8, 12, {}], ['pack', '打包', 19, 8, { after: 'less', list: ['不常用的先裝', '廚房', '衣服', '第一晚要用的放同一箱', '每箱寫上房間'] }], ['tell', '通知改地址', 20, 4, { list: ['銀行', '公司或學校', '保險', '網購地址'] }], ['day', '◆ 搬家日', 27, 1, { after: 'pack mover' }], ['clean', '舊家打掃、點交、拿回押金', 28, 1, { after: 'day' }], ['open', '拆箱，先整理床和浴室', 28, 2, { after: 'day' }]] },
  { id: 'event', name: '活動籌備', icon: 'confetti', color: '#FFD983', days: 45, columns: cols('進行中', WAIT('等回覆')), tasks: [
    ['goal', '決定目的、人數和預算', 0, 3, { high: 1 }], ['place', '找場地', 3, 6, { after: 'goal' }], ['fixed', '◆ 日期和場地確定', 9, 1, { after: 'place' }], ['guest', '邀請講者或表演者', 10, 9, { after: 'fixed' }], ['page', '報名頁和宣傳圖', 11, 6, { after: 'fixed' }], ['share', '開始宣傳', 17, 18, { after: 'page' }], ['food', '餐點、器材和布置', 20, 12, {}], ['flow', '寫流程表、分工', 31, 5, { after: 'guest' }], ['dry', '彩排', 42, 1, { after: 'flow food' }], ['day', '◆ 活動當天', 43, 1, { after: 'dry', list: ['提早兩小時到', '試麥克風和投影', '準備急救包', '拍照'] }], ['thank', '寄感謝信、結算收支', 44, 1, { after: 'day' }]] },
  { id: 'thesis', name: '論文', icon: 'graduation-cap', color: '#C9B8A6', days: 180, columns: cols('進行中', WAIT('等老師回覆')), tasks: [
    ['topic', '和老師談定題目', 0, 10, { high: 1 }], ['read', '讀文獻、整理筆記', 6, 32, {}], ['method', '決定研究方法', 34, 16, { after: 'read' }], ['plan', '◆ 計畫書口試', 52, 1, { after: 'method' }], ['data', '收集資料', 54, 35, { after: 'plan' }], ['run', '分析資料', 88, 24, { after: 'data' }], ['write', '寫論文', 60, 88, {}], ['c1', '緒論', 60, 12, { in: 'write' }], ['c2', '文獻探討', 72, 18, { in: 'write' }], ['c3', '研究方法', 90, 14, { in: 'write' }], ['c4', '研究結果', 112, 18, { in: 'write', after: 'run' }], ['c5', '討論與結論', 130, 18, { in: 'write', after: 'c4' }], ['draft', '◆ 初稿交給老師', 149, 1, { after: 'c5' }], ['fix', '照意見修改', 150, 15, { after: 'draft' }], ['form', '檢查格式、引用和相似度', 160, 7, {}], ['oral', '◆ 學位口試', 171, 1, { after: 'fix form' }], ['last', '修改定稿、上傳、繳交', 172, 8, { after: 'oral', list: ['老師簽名', '電子檔上傳', '紙本裝訂', '離校手續'] }]] }
];
export const templateOf = (id) => TEMPLATES.find((t) => t.id === id || t.name === id) || null;
const scaler = (t, start, due) => { const k = due ? Math.max(0, diffDays(start, due)) / (t.days - 1) : 1; return (day, len) => { const a = Math.round(day * k), b = Math.max(a, Math.round((day + len - 1) * k)); return [addDays(start, a), addDays(start, b)]; }; };
/** 套下去會是什麼樣子：幾件、幾個里程碑、做到哪一天 */
export function planOf(id, { start = today(), due } = {}) { const t = templateOf(id); if (!t) return null; const at = scaler(t, start, due), rows = t.tasks.map(([key, title, day, len, o = {}]) => ({ key, title: title.replace(/^◆ /, ''), milestone: title.startsWith('◆'), start: at(day, len)[0], due: at(day, len)[1], ...o })); return { rows, tasks: rows.filter((r) => !r.milestone).length, milestones: rows.filter((r) => r.milestone).length, end: rows.reduce((d, r) => (r.due > d ? r.due : d), start) }; }
export function applyTemplate(projectId, id, { start, due, label } = {}) {
  const p = store.peek(projectId), t = templateOf(id); if (!p || !t) throw new Error(t ? '找不到這個專案' : `沒有「${id}」這個範本`); const has = tasksOf(projectId), from = start || (p.start && p.start > today() ? p.start : today()), end = due || p.due, plan = planOf(id, { start: from, due: end && end > from ? end : null });
  return store.tx(label || `套用「${t.name}」範本`, () => {
    if (!has.length) store.update(projectId, { columns: t.columns.map((c) => ({ ...c })) }); const first = columnsOf(store.peek(projectId))[0].id, base = has.reduce((n, x) => Math.max(n, x.order || 0), 0), ids = {};
    plan.rows.forEach((r, i) => { ids[r.key] = store.create('task', { title: r.title, projectId, columnId: first, start: r.milestone ? null : r.start, due: r.due, order: base + (i + 1) * 1024, estimate: r.min || null, priority: r.high ? 'high' : 'normal', ...(r.milestone && { milestone: true }), ...(r.list && { checklist: r.list.map((title) => ({ title, completed: false })) }) }).id; });
    for (const r of plan.rows) { const patch = { ...(r.after && { blockedBy: r.after.split(' ').map((k) => ids[k]) }), ...(r.in && { parentId: ids[r.in] }) }; if (Object.keys(patch).length) store.update(ids[r.key], patch); }
    return Object.values(ids);
  });
}
export function createProject({ title, desc = '', icon, color, start, due, template, tasks = [] }) {
  const t = template && templateOf(template), from = start || today(); let p;
  const ids = store.tx(`建立專案「${title}」`, () => { p = store.create('project', { title: title.trim(), desc, icon: icon || t?.icon || 'kanban', color: color || t?.color || null, start: from, due: due || (t ? planOf(t.id, { start: from }).end : null) }); const made = t ? applyTemplate(p.id, t.id, { start: from, due }) : []; return [...made, ...addTasks(p.id, tasks)]; });
  return { project: store.peek(p.id), ids };
}
/** 一次加好幾件：字串，或 { title, due, start, estimate, assignee, priority, milestone, parent } */
export function addTasks(projectId, list, more = {}) {
  const p = store.peek(projectId), items = list.map((x) => (typeof x === 'string' ? { title: x } : x)).filter((x) => x.title?.trim()); if (!items.length) return []; const first = columnsOf(p)[0].id, base = tasksOf(projectId).reduce((n, x) => Math.max(n, x.order || 0), 0);
  return store.tx(items.length === 1 ? `新增「${items[0].title}」` : `在「${titleOf(p)}」新增 ${items.length} 件`, () => { const names = new Map(tasksOf(projectId).map((t) => [t.title, t.id])); return items.map(({ parent, after, ...x }, i) => { const made = store.create('task', { columnId: first, order: base + (i + 1) * 1024, ...x, title: x.title.trim(), projectId, parentId: (parent && (store.peek(parent) ? parent : names.get(parent))) || null, ...(after && { blockedBy: [].concat(after).map((a) => (store.peek(a) ? a : names.get(a))).filter(Boolean) }), ...more }); names.set(made.title, made.id); return made.id; }); });
}

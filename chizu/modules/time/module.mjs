import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), N = (title, extra) => ({ type: 'integer', title, minimum: 1, ...extra }), obj = (properties, required) => ({ type: 'object', properties, ...(required && { required }) }), DATE = { description: 'YYYY-MM-DD，不填就是今天' }, AT = { description: 'HH:mm，24 小時制' };
const heavy = () => import('./tools.mjs'), T = (name, title, perm, icon, desc, params, more = {}) => ({ name, title, perm, icon, desc, params, ...more, run: async (a) => (await heavy()).run[name](a), match: async (t) => (await heavy()).match[name]?.(t) || null, ...(['update', 'delete'].includes(perm) && { preview: async (a) => (await heavy()).preview[name]?.(a) }) });
const LINK = { project: S('專案', { description: '專案的名稱或編號' }), task: S('待辦', { description: '待辦的標題或編號' }), category: S('分類', { enum: ['學習', '工作', '生活', '創作', '娛樂', '其他'] }) }, WHICH = { id: S('紀錄編號'), title: S('做了什麼', { description: '用內容找' }), date: S('哪一天', DATE), at: S('那段時間裡的一個時刻', AT) };

export default defineModule({
  id: 'time', name: '時間帳本', en: 'Time', icon: 'clock-clockwise', tint: 'matcha', group: 'tool', order: 13, base: import.meta.url, desc: '時間花在哪裡、工時與報告', keywords: '工時 時間分析 週報 計時 補記 工時單 時間軸 timesheet',
  commands: [
    { id: 'time.start', title: '開始計時', icon: 'play', keywords: '手動計時 工時 記時間', run: () => go('#/time') }, { id: 'time.add', title: '補記一段時間', icon: 'clock-counter-clockwise', keywords: '補登 工時 時間', run: () => import('./entry.mjs').then((m) => m.openEntry(null)) },
    { id: 'time.report', title: '這週的時間花在哪', icon: 'chart-bar', keywords: '週報 月報 時間分析 統計', run: () => go('#/time/report') }, { id: 'time.sheet', title: '工時單', icon: 'receipt', keywords: '匯出 請款 時薪 excel', run: () => import('./export.mjs').then((m) => m.openSheet({})) }
  ],
  tools: [
    T('log_time', '補記時間', 'create', 'clock-counter-clockwise', '記下一段已經過去的時間（做了什麼、多久）。使用者說「剛剛開會開了一小時」「下午兩點到四點寫報告」時用。還沒發生的事請用 create_event。', obj({ title: S('做了什麼'), minutes: N('幾分鐘', { maximum: 1440 }), start: S('從幾點', AT), end: S('到幾點', AT), date: S('哪一天', DATE), ...LINK, note: S('備註') }), { core: true, keywords: '工時 補登 花了 做了 記時間', brief: (a) => `記下「${a.title || a.task || a.project || '一段時間'}」${a.minutes ? ` ${a.minutes} 分鐘` : a.start ? ` ${a.start}–${a.end || ''}` : ''}` }),
    T('start_timer', '開始計時', 'create', 'play', '開始手動計時（不倒數、不會響），適合記工時。要倒數或專心做事請用 start_focus。', obj({ title: S('在做什麼'), ...LINK }), { keywords: '計時 工時', brief: (a) => `開始計時${a.title ? `：${a.title}` : ''}` }),
    T('stop_timer', '停止計時', 'create', 'square', '停掉正在跑的手動計時，把時間記下來。', obj({}), { keywords: '停止 結束計時', brief: () => '停止計時並記下來' }),
    T('edit_time', '修改時間紀錄', 'update', 'pencil-simple', '修改一段時間紀錄。先用 id，或用 title、date、at 找到是哪一段；只填要改的。', obj({ ...WHICH, new_title: S('改成在做什麼'), new_date: S('改到哪一天', DATE), start: S('改成從幾點', AT), end: S('改成到幾點', AT), minutes: N('改成幾分鐘'), ...LINK, note: S('備註') }), { brief: (a) => `修改「${a.title || a.at || '這段'}」的時間紀錄` }),
    T('delete_time', '刪除時間紀錄', 'delete', 'trash', '刪掉一段時間紀錄。', obj(WHICH), { brief: (a) => `刪除「${a.title || a.at || '這段'}」的時間紀錄` }),
    T('time_report', '看時間花在哪裡', 'read', 'chart-bar', '一段期間的時間分布：總時數、分類、專案、計畫和實際、最常專注的時段。只講事實，不評價使用者。', obj({ range: S('期間', { enum: ['today', 'yesterday', 'week', 'last_week', 'month', 'last_month'] }), from: S('從哪天', DATE), to: S('到哪天', DATE), project: S('只看哪個專案') }), { core: true, keywords: '工時 週報 月報 時間分析 花多少時間' }),
    T('set_time_budget', '訂時數預算', 'update', 'hourglass', '替專案訂時數上限，或替某一類時間、專注訂每週想要的時數。', obj({ project: S('專案'), category: S('分類', { enum: ['學習', '工作', '生活', '創作', '娛樂', '其他', '專注'] }), hours: { type: 'number', title: '幾小時', minimum: 0.5 }, per: S('多久算一次', { enum: ['day', 'week', 'month', 'total'] }), at_least: { type: 'boolean', title: '至少要有', description: 'true 是「至少」，不填是「不超過」' } }, ['hours']), { keywords: '預算 上限 目標 時數', brief: (a) => `${a.project || a.category || '專注'}訂 ${a.hours} 小時` })
  ],
  widgets: [{ id: 'time.today', title: '今天的時間', desc: '記下多久、花在哪一類', icon: 'clock-clockwise', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.Today) }]
});

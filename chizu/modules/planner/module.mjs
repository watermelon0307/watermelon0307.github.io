import { defineModule } from '../../core/registry.mjs';

const obj = (properties, required = []) => ({ type: 'object', properties, required }), S = (title, description) => ({ type: 'string', title, ...(description && { description }) }), DATE = '日期 YYYY-MM-DD';
const LEVEL = { type: 'string', title: '範圍', enum: ['year', 'quarter', 'month', 'week'], description: 'year 年、quarter 季、month 月、week 週；沒說就看期限決定' };
const run = (name) => (args, ctx) => import('./tools.mjs').then((m) => m.run[name](args, ctx)), look = (name) => (args, ctx) => import('./tools.mjs').then((m) => m.look[name](args, ctx));
const T = (name, title, perm, icon, desc, params, more = {}) => ({ name, title, perm, icon, desc, params, run: run(name), ...(['update', 'delete'].includes(perm) && { preview: look(name) }), ...more });
const say = (re, make, score = 0.9) => (text) => { const m = re.exec(text.trim()); return m ? { args: make(m, text) || {}, score } : null; };
const GO = (id, title, icon, hash, keywords) => ({ id: 'planner.' + id, title, icon, keywords, run: () => import('../../core/router.mjs').then((r) => r.go(hash)) });
const W = (id, title, desc, icon, sizes) => ({ id: 'planner.' + id, title, desc, icon, sizes, load: () => import('./widgets.mjs').then((m) => m[id]) });
const WEEKS = '(?:週|周|星期|禮拜)';

export default defineModule({
  id: 'planner', name: '計畫', en: 'Planner', icon: 'target', tint: 'matcha', group: 'core', order: 7, base: import.meta.url, desc: '年、季、月、週、日與 OKR', keywords: '目標 OKR SMART 規劃 季度',
  tools: [
    T('create_goal', '建立目標', 'create', 'target', '建立一個目標。使用者說想達成什麼（考試、學會什麼、存錢、作品）時用。title 寫要做到什麼；知道總量就給 target 和 unit；一週幾次給 per_week；key_results 是好幾個一起看的結果。', obj({ title: S('目標'), why: S('做到的樣子或為什麼'), level: LEVEL, due: S('什麼時候前', DATE), target: { type: 'number', title: '總量' }, unit: S('單位'), per_week: { type: 'integer', title: '一週幾次', minimum: 1, maximum: 7 }, key_results: { type: 'array', title: '關鍵結果', items: obj({ title: S('結果'), target: { type: 'number', title: '做到多少' }, unit: S('單位') }, ['title', 'target']) }, parent: S('上一層的目標') }, ['title']),
      { keywords: 'OKR SMART 年度 季度', match: say(/^(?:幫我)?(?:新增|建立|訂|設定?|定)(?:一?個)?(?:(今年|年度|這一?季|季度?|這個?月|月|這一?週|週)的?)?目標[：:，,\s]*(.+)$/, (m) => ({ title: m[2], ...(m[1] && { level: /年/.test(m[1]) ? 'year' : /季/.test(m[1]) ? 'quarter' : /月/.test(m[1]) ? 'month' : 'week' }) }), 0.96) }),
    T('break_down_goal', '把目標拆小', 'create', 'list-tree', '把一個目標拆成下一層的期間（四季、三個月、每一週）或直接變成一串待辦。', obj({ goal: S('目標名稱或 id'), into: { type: 'string', title: '拆成', enum: ['goals', 'tasks'], description: 'goals 分到下一層的期間；tasks 變成待辦' } }, ['goal']),
      { match: say(/^(?:幫我)?(?:把)?(?:目標)?[「『]?(.+?)[」』]?(?:這個)?目標?(?:拆小|拆開|拆成(待辦|幾步|月|季)?)/, (m) => ({ goal: m[1], ...(/待辦|幾步/.test(m[2] || '') && { into: 'tasks' }) }), 0.6) }),
    T('plan_week', '排這一週', 'update', 'calendar-range', '挑這一週重要的事排進空檔。tasks 沒給就自動挑三件；style 是排法。會避開已經有的行程、休息日和一天的上限。', obj({ week: S('哪一週裡的任何一天', DATE), tasks: { type: 'array', title: '要排的待辦', items: { type: 'string' } }, style: { type: 'string', title: '排法', enum: ['spread', 'pack', 'weekdays'], description: 'spread 平均分散、pack 集中早點做完、weekdays 只排平日' } }),
      { match: say(new RegExp(`^(?:幫我|請)?(?:排|規劃|安排|計畫)(?:好|一下)?(?:(下)(?:一|個)?|這|本)(?:一|個)?${WEEKS}(?:的?(?:計畫|事|行程))?$`), (m) => ({ next: !!m[1] })) }),
    T('plan_day', '排好今天', 'update', 'sun', '用一件大的、三件中的、五件小的挑出那天要做的，並放進空檔。', obj({ date: S('哪一天', DATE) }), { match: say(/^(?:幫我|請)?(?:排|規劃)(?:好|一下)?(今天|明天)(?:的?計畫)?$/, (m) => ({ day: m[1] }), 0.72) }),
    T('backward_plan', '從截止日倒推', 'create', 'flag', '給截止日和一共要幾小時，算出每天要做多少並排進日曆；排不下會說差幾小時。只有工作總量、沒有分階段時用這個。', obj({ title: S('什麼事'), deadline: S('截止日', DATE), hours: { type: 'number', title: '一共幾小時', minimum: 0.25 }, per_day: { type: 'number', title: '一天最多幾小時' }, dry: { type: 'boolean', title: '先算不要排' } }, ['title', 'deadline', 'hours']),
      { match: say(new RegExp('^(?:幫我)?(?:倒推|反推)[：:，,\\s]*(.+)$'), (m) => ({ text: m[1] }), 0.93) }),
    T('weekly_review', '每週回顧', 'create', 'notebook-pen', '整理這一週做了什麼，存成一則回顧筆記。', obj({ good: S('哪裡順利'), stuck: S('哪裡卡住'), next: S('下週想先做什麼') }), { match: say(new RegExp(`^(?:幫我|來|開始)?(?:做|寫)?(?:每${WEEKS}|這${WEEKS}|本${WEEKS}|上${WEEKS})的?(?:回顧|週報回顧)$`), () => ({})) }),
    T('low_energy_day', '今天少做一點', 'update', 'feather', '使用者說很累、不舒服、沒力氣時用：今天只留最少的，其餘待辦和彈性行程往後挪，並把今天記成低負擔。', obj({ date: S('哪一天', DATE) }), { keywords: '累 休息 不舒服 低能量', match: say(/^(?:我)?(?:今天)?(?:好|很|真的?很?|太|有點)(?:累|疲憊|沒力|不舒服)(?:了|，.*|,.*)?$|^(?:今天|改成)(?:想)?(?:低負擔|休息一下|少做一點)/, () => ({}), 0.9) })
  ],
  commands: [
    GO('new', '新目標', 'target', '#/planner/new', '目標 OKR SMART 計畫'), GO('week', '排這一週', 'calendar-range', '#/planner/plan', '每週計畫 週計畫'), GO('day', '排今天', 'sun', '#/planner/day', '每日計畫 1-3-5 時間塊'),
    GO('back', '從截止日倒推', 'flag', '#/planner/back', '反向排程 期限'), GO('sim', '試算完成日', 'chart-line', '#/planner/sim', '模擬 計畫模擬器 如果'), GO('review', '每週回顧', 'notebook-pen', '#/planner/review', 'GTD 週回顧'),
    { id: 'planner.easy', title: '今天很累，少做一點', icon: 'feather', keywords: '低負擔 休息', run: () => import('./moves.mjs').then((m) => m.openEasy()) }
  ],
  widgets: [W('goals', '目標', '這一季和這個月做到哪裡', 'target', ['s', 'm', 'l']), W('focus', '這週三件', '這週最重要的三件事', 'star', ['s', 'm'])],
  settings: [{ id: 'planner', title: '規劃', icon: 'target', order: 13, load: () => import('./settings.mjs') }],
  samples: (kit) => import('./samples.mjs').then((m) => m.samples(kit))
});

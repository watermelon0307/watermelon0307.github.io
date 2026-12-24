// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

const obj = (properties, required = []) => ({ type: 'object', properties, required }), S = (title, description) => ({ type: 'string', title, ...(description && { description }) }), DATE = '日期 YYYY-MM-DD';
const LEVEL = { type: 'string', title: '範圍', enum: ['year', 'quarter', 'month', 'week'], description: 'year 年、quarter 季、month 月、week 週；沒說就看期限決定' };
const run = (name) => (args, ctx) => import('./tools.mjs').then((m) => m.run[name](args, ctx)), look = (name) => (args, ctx) => import('./tools.mjs').then((m) => m.look[name](args, ctx));
const T = (name, title, perm, icon, desc, params, more = {}) => ({ name, title, perm, icon, desc, params, run: run(name), ...(['update', 'delete'].includes(perm) && { preview: look(name) }), ...more });
const say = (re, make, score = 0.9) => (text) => { const m = re.exec(text.trim()); return m ? { args: make(m, text) || {}, score } : null; };
const WEEKS = '(?:週|周|星期|禮拜)';
// 像在說這件事，才載入真正讀日期和數量的那一份
const hear = (hint, name) => (text) => (hint.test(text) ? import('./hear.mjs').then((m) => m[name](text)) : null);
const levelIn = (w) => (!w ? {} : { level: /年/.test(w) ? 'year' : /季/.test(w) ? 'quarter' : /月/.test(w) ? 'month' : 'week' }), SPAN = '(今年|年度|這一?季|季度?|這個?月|月|這一?週|週)的?';
const goalSaid = say(new RegExp(`^(?:幫我)?(?:新增|建立|訂|設定?|定)(?:一?個)?(?:${SPAN})?目標[：:，,\\s]*(.+)$`), (m) => ({ title: m[2], ...levelIn(m[1]) }), 0.96);
// 「建立 OKR：提升日文能力」「用 OKR 訂一個提升日文能力的目標」「把提升日文能力訂成 OKR」
const OKRS = [new RegExp(`^(?:請|麻煩|幫我|我想|我要)*(?:新增|建立|訂定?|設定?|定|寫|擬|列|做|開)(?:一?[個份組])?(?:新的?)?(?:${SPAN})?(?:目標)?\\s*OKR(?:目標)?(?:[：:，,是為\\s]+(.*))?$`, 'i'), new RegExp(`^(?:${SPAN})?\\s*OKR\\s*[：:]\\s*(.+)$`, 'i'), new RegExp(`^(?:請|麻煩|幫我)*(?:用|以)\\s*OKR\\s*(?:的?(?:方式|方法|架構))?(?:來)?(?:訂定?|設定?|定|寫|建立|規劃)(?:一?個)?(?:${SPAN})?(.+?)(?:的?目標)?$`, 'i'), new RegExp(`^(?:請|麻煩|幫我)*(?:把|將)(?:${SPAN})?(.+?)(?:訂|寫|做|設|改|整理)(?:成|為)\\s*(?:一?個)?\\s*OKR$`, 'i')];
function okrSaid(text) {
  const s = text.trim().replace(/[。.!！]+$/, ''), m = /OKR/i.test(s) && !/[？?嗎]$|是什麼|怎麼|如何|範例|介紹|文章/.test(s) && OKRS.map((re) => re.exec(s)).find(Boolean); if (!m) return null;
  const title = (m[2] || '').replace(/^[「『]|[」』]$/g, '').trim(), args = { okr: true, ...levelIn(m[1]) }; return title ? { args: { title, ...args }, score: 0.97 } : { args, score: 0.95, ask: [{ field: 'title', text: '想做到什麼？例如「提升日文能力」' }] };
}

export const tools = [
  T('create_goal', '建立目標', 'create', 'target', '建立一個目標。使用者說想達成什麼（考試、學會什麼、存錢、作品）時用。title 寫要做到什麼；知道總量就給 target 和 unit；一週幾次給 per_week；key_results 是好幾個一起看的結果。', obj({ title: S('目標'), why: S('做到的樣子或為什麼'), level: LEVEL, due: S('什麼時候前', DATE), target: { type: 'number', title: '總量' }, unit: S('單位'), per_week: { type: 'integer', title: '一週幾次', minimum: 1, maximum: 7 }, key_results: { type: 'array', title: '關鍵結果', items: obj({ title: S('結果'), target: { type: 'number', title: '做到多少' }, unit: S('單位') }, ['title', 'target']) }, parent: S('上一層的目標'), okr: { type: 'boolean', title: '用 OKR 的寫法', description: '一個方向配兩三個看得到的結果；沒給 key_results 就先放一份底稿' } }, ['title']),
    { keywords: 'OKR SMART 年度 季度 關鍵結果', match: (t) => okrSaid(t) || goalSaid(t) }),
  T('break_down_goal', '把目標拆小', 'create', 'list-tree', '把一個目標拆成下一層的期間（四季、三個月、每一週）或直接變成一串待辦。還沒有這個目標也可以：會先定下來，再放一份常見的步驟當底稿。', obj({ goal: S('目標名稱或 id'), into: { type: 'string', title: '拆成', enum: ['goals', 'tasks'], description: 'goals 分到下一層的期間；tasks 變成待辦' }, due: S('什麼時候要好（還沒有這個目標時）', DATE) }, ['goal']),
    { keywords: '拆解 步驟 拆成待辦', match: hear(/拆|分解|分成|切成/, 'hearSplit') }),
  T('plan_week', '排這一週', 'update', 'calendar-range', '挑這一週重要的事排進空檔。tasks 沒給就自動挑三件；style 是排法。會避開已經有的行程、休息日和一天的上限。', obj({ week: S('哪一週裡的任何一天', DATE), tasks: { type: 'array', title: '要排的待辦', items: { type: 'string' } }, style: { type: 'string', title: '排法', enum: ['spread', 'pack', 'weekdays'], description: 'spread 平均分散、pack 集中早點做完、weekdays 只排平日' } }),
    { match: say(new RegExp(`^(?:幫我|請)?(?:排|規劃|安排|計畫)(?:好|一下)?(?:(下)(?:一|個)?|這|本)(?:一|個)?${WEEKS}(?:的?(?:計畫|事|行程))?$`), (m) => ({ next: !!m[1] })) }),
  T('plan_day', '排好今天', 'update', 'sun', '用一件大的、三件中的、五件小的挑出那天要做的，並放進空檔。', obj({ date: S('哪一天', DATE) }), { match: say(/^(?:幫我|請)?(?:排|規劃)(?:好|一下)?(今天|明天)(?:的?計畫)?$/, (m) => ({ day: m[1] }), 0.72) }),
  T('backward_plan', '從截止日倒推', 'create', 'flag', '給截止日和一共要幾小時，算出每天要做多少並排進日曆；排不下會說差幾小時。只有工作總量、沒有分階段時用這個。', obj({ title: S('什麼事'), deadline: S('截止日', DATE), hours: { type: 'number', title: '一共幾小時', minimum: 0.25 }, per_day: { type: 'number', title: '一天最多幾小時' }, dry: { type: 'boolean', title: '先算不要排' } }, ['title', 'deadline', 'hours']),
    { keywords: '倒推 反推 往回排', match: hear(/往回|往前推|倒著|倒推|[回逆反]推/, 'hearBack') }),
  T('simulate_plan', '試算完成日', 'read', 'chart-line', '假設每天做多久、多做或少做一點、哪幾天休息，算出還沒做完的事哪一天會做完、比現在早或晚幾天。只算給人看，不動到資料。', obj({ goal: S('只算哪個目標或專案', '名稱或 id；沒給就算全部還沒做完的待辦'), per_day: { type: 'number', title: '每天固定做幾小時', minimum: 0.1, maximum: 24 }, extra: { type: 'integer', title: '每天比現在多做幾分鐘（負的是少做）' }, hours: { type: 'number', title: '一共要幾小時', description: '還沒寫成待辦、只知道總量時用', minimum: 0.1 }, rest: { type: 'array', title: '星期幾休息（1 是週一）', items: { type: 'integer', minimum: 1, maximum: 7 } }, skip: { type: 'array', title: '先不做哪幾件', items: { type: 'string' } } }),
    { keywords: '模擬 計畫模擬器 如果 假設 多久做完 來得及', match: hear(/多久|幾天|多少天|幾週|哪一?天|什麼時候|何時|來得及/, 'hearSim') }),
  T('weekly_review', '每週回顧', 'create', 'notebook-pen', '整理這一週做了什麼，存成一則回顧筆記。', obj({ good: S('哪裡順利'), stuck: S('哪裡卡住'), next: S('下週想先做什麼') }), { match: say(new RegExp(`^(?:幫我|來|開始)?(?:做|寫)?(?:每${WEEKS}|這${WEEKS}|本${WEEKS}|上${WEEKS})的?(?:回顧|週報回顧)$`), () => ({})) }),
  T('low_energy_day', '今天少做一點', 'update', 'feather', '使用者說很累、不舒服、沒力氣時用：今天只留最少的，其餘待辦和彈性行程往後挪，並把今天記成低負擔。', obj({ date: S('哪一天', DATE) }), { keywords: '累 休息 不舒服 低能量', match: say(/^(?:我)?(?:今天)?(?:好|很|真的?很?|太|有點)(?:累|疲憊|沒力|不舒服)(?:了|，.*|,.*)?$|^(?:我)?(?:今天|改成)(?:只?想|要|好想)?(?:好好)?(?:低負擔|休息|少做一點|放空|耍廢|躺平|偷懶|不想做事|什麼都不想做)(?:一下|一天|就好|一點)?(?:了)?$/, () => ({}), 0.95) })
];

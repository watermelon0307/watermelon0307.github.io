import { defineModule } from '../../core/registry.mjs';

// 工具的內容都在 tools.mjs，離線規則在 create/match.mjs；這裡只放定義，用到才載入
const T = (name) => (args, ctx) => import('./tools.mjs').then((m) => m.run[name](args, ctx));
const P = (name) => (args, ctx) => import('./tools.mjs').then((m) => m.preview[name]?.(args, ctx) ?? null);
const M = (name) => (text, ctx) => import('./create/match.mjs').then((m) => m.match[name]?.(text, ctx) ?? null);
const open = (fn) => () => import('./open.mjs').then(fn);
const s = (description, more) => ({ type: 'string', description, ...more }), n = (description) => ({ type: 'integer', description }), list = (description, items = { type: 'string' }) => ({ type: 'array', description, items });
const DAY = 'YYYY-MM-DD', AT = 'ISO 8601，要帶時差，例如 2026-08-18T16:00:00+08:00；整天的用 YYYY-MM-DD', SCOPE = s('重複的日程要動哪幾次：one 這一次、following 這次和之後、all 全部', { enum: ['one', 'following', 'all'] });
const WHICH = { id: s('日程的 id'), query: s('不知道 id 時用名稱找'), date: s(`重複的日程是哪一次（${DAY}）`) };
const REMIND = list('提醒', { type: 'object', properties: { offsetMinutes: n('提前幾分鐘，0 是開始時'), text: s('提醒時要說的話'), channel: s('怎麼提醒', { enum: ['notification', 'pet', 'voice', 'alarm'] }) } });
const EVENT = {
  title: s('名稱'), startAt: s(`開始。${AT}`), endAt: s(`結束。${AT}；整天的寫最後一天`), timezone: s('IANA 時區，例如 Asia/Taipei；不寫就用使用者的'), allDay: { type: 'boolean', description: '是不是整天' }, description: s('備註'),
  category: s('分類', { enum: ['study', 'work', 'life', 'create', 'fun', 'other'] }), priority: s('優先', { enum: ['low', 'normal', 'high', 'critical'] }), flexibility: s('fixed 固定、flexible 可以挪、tentative 還沒確定', { enum: ['fixed', 'flexible', 'tentative'] }),
  recurrence: { type: 'object', description: '重複規則，例如 {"freq":"weekly","interval":1,"byWeekday":[3]}（1 是週一、7 是週日）；freq 可以是 daily、weekly、monthly、yearly，可加 until 或 count' }, exceptionDates: list(`重複裡不要的日期 ${DAY}`), skipHolidays: { type: 'boolean', description: '重複遇到國定假日（含補假）就跳過' },
  location: s('地點'), url: s('會議連結'), participants: list('參加的人的名字'), participantGroups: list('名片夾的群組名稱，把整組人一次加進來'), reminders: REMIND, followUp: { type: 'object', description: '追蹤：{"enabled":true,"intervalMinutes":30,"maxAttempts":2}' }, checklist: list('要準備的東西'),
  linkedNotes: list('關聯的筆記 id'), linkedTasks: list('關聯的待辦 id'), linkedProjects: list('關聯的專案 id'), calendarId: s('行事曆 id'), visibility: s('誰看得到', { enum: ['private', 'people', 'shared'] }), locked: { type: 'boolean', description: '鎖住時間不讓別的安排移動它' },
  constraints: { type: 'object', description: '彈性的日程可以挪動的範圍，重新安排時只會放在裡面：{"from":"YYYY-MM-DD","to":"YYYY-MM-DD","notBefore":"HH:mm","notAfter":"HH:mm","avoidWeekdays":[6,7]}，要哪幾項就寫哪幾項（避開的星期 1 是週一）' }, travelMinutes: n('從前一件的地點過去要幾分鐘，0 是不用算；不寫就照設定'),
  flows: list('這件日程開始、結束或標記完成時要跑的自動化（要先啟用）', { type: 'object', properties: { when: s('什麼時候', { enum: ['start', 'end', 'done'] }), flow: s('自動化的名稱或 id') } })
};
const obj = (properties, required) => ({ type: 'object', properties, ...(required ? { required } : null) }), CLASH = s('撞到其他日程時：ask 先問、keep 照排、find_free 找空檔、skip 不建立', { enum: ['ask', 'keep', 'find_free', 'skip'] });
const tool = (name, title, perm, desc, params, more) => ({ name, title, perm, desc, params, run: T(name), match: M(name), ...(['update', 'delete', 'share', 'external'].includes(perm) || more?.look ? { preview: P(name) } : null), ...more });

const tools = [
  tool('create_event', '新增日程', 'create', '新增一個日程。可以給 text（使用者的原話，例如「明天下午三點開會」），或直接給欄位。使用者沒說清楚幾點時不要自己決定，先問。', obj({ text: s('使用者的原話，會自己讀出日期、時間、重複、提醒、要準備的'), date: s(`text 沒說日期、或日期有兩種意思時，用哪一天（${DAY}）`), start: s('text 沒說幾點時用幾點（HH:mm）'), ...EVENT, onConflict: CLASH }), { look: true, brief: (a) => `新增日程「${a.title || a.text || ''}」` }),
  tool('create_batch_events', '批量新增日程', 'create', '一次新增很多個日程，例如課表、整學期的考試。', obj({ events: list('每一筆日程', obj(EVENT, ['title', 'startAt'])), text: s('或給一整段文字（課表、公告），會自己找出每一筆') }), { look: true, bulk: (a) => a.events?.length || 2, brief: (a) => (a.events ? `新增 ${a.events.length} 個日程` : '從文字新增日程') }),
  tool('get_event', '取得日程內容', 'read', '讀一個日程的完整內容。', obj(WHICH)),
  tool('update_event', '修改日程', 'update', '修改日程的欄位。只給要改的；重複的日程要說清楚動哪幾次。', obj({ ...WHICH, changes: obj(EVENT), scope: SCOPE }, ['changes']), { brief: (a) => `修改日程${a.query ? `「${a.query}」` : ''}` }),
  tool('delete_event', '刪除日程', 'delete', '把日程移到垃圾桶，可以復原。', obj({ ...WHICH, scope: SCOPE }), { brief: (a) => `刪除日程${a.query ? `「${a.query}」` : ''}` }),
  tool('search_events', '搜尋日程', 'read', '找日程。可以用名稱、地點、人、分類和日期範圍；問「這週有什麼」「下一堂課幾點」都用這個。', obj({ query: s('名稱、地點、備註裡的字'), from: s(`從哪天（${DAY}）`), to: s(`到哪天（${DAY}）`), category: s('分類'), status: s('scheduled、started、done、cancelled'), upcoming: { type: 'boolean', description: '只要還沒結束的，例如問「下一堂課」' }, limit: n('最多幾筆，預設 30') })),
  tool('find_free_slots', '尋找空閒時間', 'read', '找空的時間，會避開已經排的、吃飯睡覺和休息時間。', obj({ durationMinutes: n('需要多久'), from: s(`從哪天（${DAY}）`), to: s(`到哪天（${DAY}）`), after: s('不早於 HH:mm'), before: s('不晚於 HH:mm'), avoidWeekend: { type: 'boolean', description: '不要週末' }, limit: n('要幾個，預設 5') })),
  tool('detect_conflicts', '偵測時間衝突', 'read', '看一段時間裡有沒有互相撞到、或前後兩個地點來不及過去的日程，也可以問某個時間會不會撞到。', obj({ from: s(`從哪天（${DAY}）`), to: s(`到哪天（${DAY}）`), startAt: s(`想排的開始。${AT}`), endAt: s(`想排的結束。${AT}`), location: s('想排的地點；有寫就順便看路上來不來得及') })),
  tool('suggest_schedule', '生成排程方案', 'create', '把幾件要做的事排進空檔。不寫 create 只會給三種方案（平均分配、集中完成、保留週末），什麼都還沒建立；使用者選好了，再帶同樣的事和 create 叫一次，才會真的排進日程。', obj({ items: list('要排的事', obj({ title: s('名稱'), minutes: n('一共要多久'), deadline: s(`最晚哪天（${DAY}）`), maxBlock: n('一次最多幾分鐘') }, ['title', 'minutes'])), text: s('或給一段描述'), from: s(`從哪天開始排（${DAY}），預設今天`), to: s(`最晚排到哪天（${DAY}），預設七天內`), create: s('使用者選了哪一種就建立哪一種：spread 平均分配、pack 集中完成、weekdays 保留週末；不寫就只給方案', { enum: ['spread', 'pack', 'weekdays'] }) }), { look: true, dry: (a) => !a.create, bulk: (a) => (a.create ? a.items?.length || 2 : 1), brief: (a) => (a.create ? '把方案排進日程' : '把事情排進空檔') }),
  tool('reschedule_event', '重新安排日程', 'update', '把日程改到別的時間。沒說要改到什麼時候，就自己找最近的空檔。', obj({ ...WHICH, startAt: s(`新的開始。${AT}`), endAt: s(`新的結束。${AT}`), scope: SCOPE, onConflict: { ...CLASH, enum: ['ask', 'keep', 'find_free'] } }), { brief: (a) => `重新安排${a.query ? `「${a.query}」` : ''}` }),
  tool('set_reminders', '設定提醒', 'update', '改一個日程的提醒。', obj({ ...WHICH, reminders: REMIND, scope: SCOPE }, ['reminders']), { brief: (a) => `改提醒${a.query ? `「${a.query}」` : ''}` }),
  tool('start_event', '標記開始', 'update', '標記日程開始進行。', obj(WHICH), { brief: () => '標記開始' }),
  tool('complete_event', '標記完成', 'update', '標記日程已經完成。', obj(WHICH), { brief: () => '標記完成' }),
  tool('cancel_event', '取消日程', 'update', '取消這一次，不會刪掉紀錄。重複的只取消那一次。', obj(WHICH), { brief: () => '取消這一次' }),
  tool('snooze_event', '延後提醒', 'update', '延後幾分鐘。可以挪的日程會往後移，固定的只延後提醒。', obj({ ...WHICH, minutes: n('延後幾分鐘，預設 10') }), { brief: (a) => `延後 ${a.minutes || 10} 分鐘` }),
  tool('link_event_object', '關聯其他資料', 'update', '把日程連到筆記、待辦、專案或其他內容。', obj({ ...WHICH, objectId: s('要連的內容 id'), objectQuery: s('不知道 id 時用名稱找'), rel: s('關係，預設「相關」') })),
  tool('sync_calendar', '同步日曆', 'external', '和已經連接的外部日曆同步（訂閱網址、Google 日曆、CalDAV）。', obj({ calendarId: s('只同步哪一個；不寫就全部') })),
  tool('undo_event_change', '撤銷日程修改', 'update', '復原最近一次日程的修改。', obj({ id: s('只看哪一個日程；不寫就是最近一次') })),
  // 畫面上做得到的其他動作
  tool('plan_backward', '從截止日往回排', 'create', '知道截止日，把前面每一個階段排進空檔。', obj({ title: s('是什麼事'), deadline: s(`截止日（${DAY}）`), stages: list('每一階段；不寫就照是什麼事（考試、報告、影片、活動、旅行）用常見的分法', obj({ title: s('做什麼'), hours: { type: 'number', description: '幾小時' }, days: n('或幾天') }, ['title'])) }, ['title', 'deadline']), { look: true, bulk: () => 6, brief: (a) => `從截止日往回排${a.title ? `「${a.title}」` : ''}` }),
  tool('rearrange_schedule', '重排一天', 'update', '臨時有事時，把一段時間裡的日程挪到別的空檔。', obj({ from: s(`從什麼時候開始沒空。${AT}`), until: s(`到什麼時候。${AT}`) }, ['from', 'until']), { bulk: () => 6 }),
  tool('shift_events', '批量改期', 'update', '一次把很多日程往前或往後挪。', obj({ query: s('名稱裡的字'), from: s(`從哪天（${DAY}）`), to: s(`到哪天（${DAY}）`), after: s('只動這個時刻以後的（HH:mm）'), before: s('只動這個時刻以前的（HH:mm）'), days: n('挪幾天，負的是往前'), minutes: n('挪幾分鐘，負的是往前') }), { bulk: () => 6, brief: () => '一次挪很多個日程' }),
  tool('copy_events', '複製日程', 'create', '把一個日程、一天或一整週複製到別天。', obj({ id: s('只複製這一個'), from: s(`從哪天（${DAY}）`), days: n('複製幾天，一週是 7'), to: s(`貼到哪天開始（${DAY}）`) }, ['to']), { look: true, bulk: (a) => (a.days > 1 ? 6 : 1) }),
  tool('review_schedule', '日程回顧', 'read', '看一段時間完成了多少、時間花在哪。', obj({ from: s(`從哪天（${DAY}）`), to: s(`到哪天（${DAY}）`) })),
  tool('schedule_capacity', '看每天多滿', 'read', '看接下來每天排了多少、還剩多少時間。', obj({ from: s(`從哪天（${DAY}）`), days: n('看幾天，預設 7') })),
  tool('export_calendar', '匯出日程', 'read', '匯出成 .ics 檔，手機、Google、Outlook 都能加入。預設是給別人看的：設成「只有我」的只寫時間和「忙碌」，不帶提醒。', obj({ from: s(`從哪天（${DAY}）`), to: s(`到哪天（${DAY}）`), id: s('只匯出這一個'), full: { type: 'boolean', description: '使用者說是自己要用的才開：寫完整內容、帶鬧鐘' } })),
  tool('import_calendar', '匯入日程', 'create', '匯入 .ics 的內容。重複的會略過。', obj({ ics: s('.ics 檔的文字內容') }, ['ics']), { look: true, bulk: (a) => (String(a.ics || '').match(/BEGIN:VEVENT/g) || []).length }),
  tool('create_formula_event', '用公式加日程', 'create', '日期照節日、別的日程或專案期限算出來的日程，例如「端午節前 7 天訂粽子」「畢業專題截止前 3 個工作天寄給老師」。基準的日期改了，這個日程會跟著改。', obj({ title: s('要記什麼'), baseType: s('照什麼算', { enum: ['festival', 'event', 'project', 'date'] }), base: s(`節日、日程或專案的名稱；照某一天算的寫 ${DAY}`), n: n('差多少，之前寫負的'), unit: s('單位', { enum: ['day', 'workday', 'week', 'month'] }), weekend: s('算到假日時：keep 照算、before 提前到上班日、after 延到上班日', { enum: ['keep', 'before', 'after'] }), time: s('幾點（HH:mm）；不寫就是整天') }, ['title', 'base', 'n']), { look: true, brief: (a) => `新增日程「${a.title}」` }),
  tool('estimate_finish', '算哪天做得完', 'read', '照專案剩下的待辦和最近兩週的速度，算出大概哪天做得完、和期限差幾天。', obj({ project: s('專案的名稱或 id；只有一個專案時可以不寫'), perDayMinutes: n('一天能做幾分鐘；不寫就照最近的速度') })),
  tool('travel_mode', '旅行模式', 'update', '切換到旅行當地的時區看日程，或切回來。', obj({ timezone: s('當地的 IANA 時區；不寫就是結束旅行') }), { brief: (a) => (a.timezone ? '開始旅行模式' : '結束旅行模式') })
];

const cmd = (id, title, icon, keywords, run, keys) => ({ id: 'calendar.' + id, title, icon, keywords, run, keys });
const lab = (id, title, desc, icon, sizes) => ({ id: 'calendar.' + id, title, desc, icon, sizes, load: () => import('./extras/widgets.mjs').then((m) => m[id]) });
export default defineModule({
  id: 'calendar', name: '日程', en: 'Calendar', icon: 'calendar-dots', tint: 'sea', group: 'core', order: 3, base: import.meta.url, desc: '行事曆、提醒、找空檔、農曆節氣', keywords: '行事曆 日曆 起司日曆 schedule',
  kinds: [{ kind: 'calsnap', name: '日程快照', icon: 'camera', linkable: false, recent: false, route: () => '#/calendar', text: (o) => o.title, when: (o) => o.createdAt, defaults: { title: '', from: null, to: null, items: [] } },
    { kind: 'calpoll', name: '日程投票', icon: 'list-checks', linkable: false, recent: false, route: () => '#/calendar', text: (o) => [o.title, o.place, o.note].filter(Boolean).join('\n'), when: (o) => o.createdAt, defaults: { title: '', place: '', note: '', options: [], votes: [], eventId: null } }],
  tools,
  commands: [
    cmd('new', '新增日程', 'calendar-plus', '行程 約會 會議 event', open((m) => m.openCreate()), 'alt+shift+e'), cmd('free', '找空檔', 'calendar-search', '空閒 有空 什麼時候', open((m) => m.openPlan('free'))), cmd('split', '把事情拆進行程', 'split', '排程 時間塊 計畫', open((m) => m.openPlan('split'))),
    cmd('rearrange', '臨時有事，重新安排', 'calendar-sync', '改期 重排', open((m) => m.openPlan('rearrange'))), cmd('sync', '日曆的匯入與同步', 'refresh-cw', 'ics google outlook apple 訂閱', open((m) => m.openExtra('sync'))), cmd('scan', '掃 QR 加日程', 'qr-code', '掃描 活動 海報', open((m) => m.openExtra('scan'))),
    cmd('formula', '用公式算日期', 'function-square', '節日前幾天 工作天 倒推 截止前', open((m) => m.openExtra('formula'))), cmd('deadline', '算算哪天做得完', 'hourglass', '專案 期限 進度 速度 來得及', open((m) => m.openExtra('deadline'))), cmd('review', '日程回顧', 'chart-column', '這週 時間花在哪 原本 實際', open((m) => m.openExtra('review')))
  ],
  widgets: [lab('radar', '空檔', '接下來幾天哪裡有空', 'radar', ['s', 'm', 'l']), lab('next', '下一件事', '還有多久、在哪裡、要帶什麼', 'timer', ['s', 'm']), lab('load', '每天多滿', '這週每天排了多少', 'gauge', ['m', 'l'])],
  settings: [{ id: 'calendar', title: '日程', icon: 'calendar-dots', order: 12, load: () => import('./settings.mjs') }],
  onBoot: () => import('./boot.mjs').then((m) => m.boot())
});

// 從一句話裡讀出「什麼時候跑」。先看事件（匯入影片後、開會前十分鐘），再看時間（每天早上七點）。
//   readWhen(text, ctx) → { trigger, cut:[從, 到], said, ask, notes } 或 null（整句都沒說什麼時候）
//   ask 是還不確定的地方：{ kind:'time'|'half'|'day'|'before'|'repeat', part, … }，由 questions.mjs 變成選項，不在這裡亂猜。
import { parseWhen } from '../../nl/index.mjs';
import { G, R, NUM, NAME, URL, LENGTH, num, minutes, sheet, find, strike, fold } from './words.mjs';

const AFTER = '(?:之?後|以後|的?時候?|就|，|,)';                                       // 事件後面要有這些字才算「什麼時候」，不然只是在說要做的事
const EVERY = '(?:每次|每當|當|只要|一|如果|若)?(?:我)?';
const FILE_WORD = '(?:影片|視頻|錄影|影音|圖片|照片|相片|截圖|參考圖|素材|圖|音檔|音訊|錄音|語音|podcast|pdf|教材|講義|文件|檔案|附件)';
const fileTypes = (w) => (R`影片|視頻|錄影`.test(w) ? ['video'] : R`影音`.test(w) ? ['video', 'audio'] : R`圖|照片|相片`.test(w) ? ['image'] : R`素材`.test(w) ? ['image'] : R`音檔|音訊|錄音|語音|podcast`.test(w) ? ['audio'] : R`pdf`.test(w) ? ['pdf'] : R`教材|講義|文件`.test(w) ? ['pdf', 'doc'] : []);
const PLACES = '(?:公司|家裡|家|學校|辦公室|健身房|超市|圖書館|咖啡廳|醫院|車站|機場|工作室|教室|宿舍|捷運站)';
const NOTE_WORD = '(?:讀書筆記|課堂筆記|會議[記紀]錄|筆記|靈感|日記)';
const noteTags = (w) => { const t = String(w || ''); return R`靈感`.test(fold(t)) ? ['靈感'] : R`讀書筆記`.test(fold(t)) ? ['讀書'] : R`課堂筆記`.test(fold(t)) ? ['課堂'] : R`會議`.test(fold(t)) ? ['會議'] : R`日記`.test(fold(t)) ? ['日記'] : []; };
const eventFilter = (w) => { const f = fold(w || ''); return R`上課|課`.test(f) ? { category: 'study' } : R`考試`.test(f) ? { query: '考' } : R`會議|開會`.test(f) ? { query: '會' } : R`看診`.test(f) ? { query: '診' } : {}; };
const EVENT_WORD = '(?:行程|日程|會議|活動|開會|上課|課程|考試|看診|約會)';
const keysOf = (s) => fold(s).replace(/⌘|cmd|command|ctrl|control/g, 'mod').replace(/option|⌥/g, 'alt').replace(/⇧/g, 'shift').replace(/\s*\+\s*/g, '+').trim();
const GIT = { issue: 'issues', pr: 'pull_request', 'pull request': 'pull_request', release: 'release', commit: 'push', push: 'push', star: 'star' };
const gitEvent = (w) => GIT[w] || (R`議題`.test(w) ? 'issues' : R`合併`.test(w) ? 'pull_request' : R`版本|發布`.test(w) ? 'release' : R`推送|提交`.test(w) ? 'push' : null);

// 事件：[樣子, 轉成觸發器]。寫得越明確的越前面
const EVENTS = [
  [G`(?:每天)?(?:第一次)?(?:打開|開啟|啟動|進入)\s*(?:芝芝|chizu|app|程式)\s*${AFTER}`, (h) => ({ type: 'app.open', guard: R`每天|第一次`.test(h.m[0]) ? { perDay: 1 } : {} })],
  [G`(?:當)?${NAME}\s*(?:這條)?的?(?:流程|自動化|工作流)?\s*(?:跑完|執行完|做完|完成|成功|失敗|出錯)了?\s*${AFTER}`, (h, ctx) => ({ type: 'flow.done', flowId: idOf(ctx.flows, h.raw(1)), status: R`失敗|出錯`.test(h.m[0]) ? 'failed' : 'completed', $name: h.raw(1) })],
  [G`(?:當)?(?:我)?(?:說出?|喊|講|(?:對|跟)芝芝說)\s*${NAME}\s*(?:之?後|的?時候?|就|，|,)?`, (h) => ({ type: 'voice', phrase: h.raw(1) })],
  [G`(?:我)?按下?\s*((?:(?:ctrl|control|cmd|command|alt|option|shift|⌘|⌥|⇧)\s*\+\s*)+[a-z0-9])\s*(?:之?後|的?時候?|就|，|,)?`, (h) => ({ type: 'hotkey', keys: keysOf(h.m[1]) })],
  [G`(?:用?手機)?(?:碰到?|刷|感應到?|掃描?|靠近)(?:一下)?\s*(?:nfc\s*(?:標籤|貼紙|卡片?)?|感應(?:標籤|貼紙|卡片?))\s*${AFTER}`, () => ({ type: 'nfc' })],
  [G`(?:手機|平板|電腦|裝置)?(?:的)?(?:電量|電池|電)\s*(?:低於|剩下?|少於|不到|只剩)\s*(${NUM})\s*(?:%|趴)?\s*(?:以下)?\s*${AFTER}?`, (h) => ({ type: 'device', what: 'battery', below: num(h.m[1]) })],
  [G`(?:手機|平板|電腦|裝置)?(?:接上電源|開始充電|插上?電|充電)\s*${AFTER}`, () => ({ type: 'device', what: 'charging' })],
  [G`(?:重新)?(?:連上網路|連上\s*wifi|恢復連線|有網路|連線恢復)\s*${AFTER}`, () => ({ type: 'device', what: 'online' })],
  [G`(?:斷網|斷線|離線|沒有?網路|網路斷掉?)\s*${AFTER}`, () => ({ type: 'device', what: 'offline' })],
  [G`${EVERY}離開(${PLACES}|${NAME})\s*${AFTER}`, (h) => ({ type: 'location', on: 'leave', ...placeOf(h) })],
  [G`${EVERY}(?:到了?|抵達|回到|走到|靠近)(${PLACES}|${NAME})\s*${AFTER}`, (h) => ({ type: 'location', on: 'arrive', ...placeOf(h) })],
  [G`${EVERY}(?:github|repo|儲存庫|專案)?\s*(?:上|裡)?(?:有人|有|收到|出現)?(?:新增|開了?|建立|發了?|推送)?(?:新的?)?\s*(issue|pr|pull request|release|commit|push|star|議題|合併請求|新版本|推送|提交)s?\s*(?:被?建立|合併|更新|發布)?\s*${AFTER}`, (h) => ({ type: 'github', events: [gitEvent(h.m[1])].filter(Boolean) })],
  [G`${EVERY}(?:有人|([^，,。\s]{1,12}?))(?:寄|發|傳|寫)(?:來|了)?(?:一封)?(?:e-?mail|電子郵件|郵件|信件?)(?:給我|過來|來|進來)了?\s*${AFTER}`, (h) => ({ type: 'mail', query: (h.raw(1) || '').replace(/^(?:每次|每當|當|只要|如果|一)+/, '') })],
  [G`${EVERY}(?:收到|有)(?:一封)?(?:新的?)?(?:來自)?([^，,。\s]{0,16}?)(?:寄來)?的?(?:新的?)?(?:電子)?(?:信件?|郵件|email|e-mail|gmail|mail)\s*(?:進來)?${AFTER}`, (h) => ({ type: 'mail', query: mailQuery(h) })],
  [G`${EVERY}(?:${URL}|[^，,。\s]{0,12}?)\s*(?:的)?\s*(?:rss|部落格|網誌|頻道|專欄|電子報|訂閱(?:的網站|來源)?)\s*(?:有|出|更新|發布|發)(?:了|現)?(?:新的?)?(?:文章|內容|東西|消息|影片|集數|一集)?\s*${AFTER}?`, (h) => ({ type: 'rss', url: h.raw(1) || '' })],
  [G`${EVERY}(?:有|出現|發布|更新)了?新的?(?:文章|貼文|新聞|報導)\s*${AFTER}`, () => ({ type: 'rss', url: '' })],
  [G`(?:待辦|任務|作業|報告|工作|事項)*(?:快要?)?(?:到期|截止|期限)日?的?(?:之?前)\s*的?\s*${LENGTH}(?:前)?(?:的?時候)?`, (h) => ({ type: 'task.due', beforeMinutes: minutes(h.m[1], h.m[2]) })],
  [G`(?:待辦|任務|作業|報告|工作|事項)+(?:快要?)?(?:到期|截止)(?:的)?(?:之?前)\s*(?=提醒|通知|叫|告訴|跟)`, () => ({ type: 'task.due', beforeMinutes: 1440, $ask: { kind: 'before', of: 'task' } })],
  [G`(?:待辦|任務|作業|報告|工作|事項)+(?:快要|要|快)(?:到期|截止)了?\s*${AFTER}`, () => ({ type: 'task.due', beforeMinutes: 1440, $ask: { kind: 'before', of: 'task' } })],
  [G`(?:待辦|任務|作業|報告|工作|事項)+(?:到期|截止|過期|逾期)了?(?:的?當天)?\s*${AFTER}`, () => ({ type: 'task.due', beforeMinutes: 0 })],
  [G`${EVERY}(${EVENT_WORD})(?:快?要?開始)?(?:之?前)\s*的?\s*${LENGTH}(?:前)?(?:的?時候)?`, (h) => ({ type: 'event.start', beforeMinutes: minutes(h.m[2], h.m[3]), ...eventFilter(h.m[1]) })],
  [G`${EVERY}(${EVENT_WORD})(?:快?要?開始)?(?:之?前)\s*(?=先|自動|提醒|通知|叫|告訴|跟|幫|把|整理|準備|列|，|,)`, (h) => ({ type: 'event.start', beforeMinutes: 10, ...eventFilter(h.m[1]), $ask: { kind: 'before', of: 'event' } })],
  [G`${EVERY}(${EVENT_WORD})(?:一?開始)\s*${AFTER}`, (h) => ({ type: 'event.start', beforeMinutes: 0, ...eventFilter(h.m[1]) })],
  // 說「標記、打勾」或「日程完成」是自己按的；「會議完成後」說的是時間到了、開完了，算結束
  [G`${EVERY}(?:(${EVENT_WORD})(?:被)?(?:標記(?:成|為)?|勾選?|打勾)完成了?|標記(${EVENT_WORD})(?:為|成)?完成了?|(日程|行程)完成了?|(?:標記)?完成了?(?:一[個件])?(日程|行程))\s*${AFTER}`, (h) => ({ type: 'event.done', ...eventFilter(h.m[1] || h.m[2]) })],
  [G`${EVERY}(?:(${EVENT_WORD})(?:結束|開完|上完|完成)了?|(開完會|下課|散會|上完課))\s*${AFTER}`, (h) => ({ type: 'event.end', ...eventFilter(h.m[1] || (R`課`.test(h.m[2] || '') ? '課' : '會議')) })],
  [G`${EVERY}(?:有)?(?:匯入|匯進|上傳|加入|放進來?|新增|拖進來?|存入|存了?|下載|收到|拍了?|錄完?|錄了?)(?:了|好)?(?:一[個支部段張份則首])?(?:新的?)?\s*(${FILE_WORD})(?:檔案?)?(?:進來|到芝芝)?\s*${AFTER}`, (h) => ({ type: 'file.added', types: fileTypes(h.m[1]) })],
  [G`${EVERY}(?:有)?(?:新的?)?(${FILE_WORD})(?:檔案?)?(?:匯入|上傳|加入|放進來|進來)\s*${AFTER}`, (h) => ({ type: 'file.added', types: fileTypes(h.m[1]) })],
  [G`${EVERY}有新的?(${FILE_WORD})(?:檔案?)?\s*${AFTER}`, (h) => ({ type: 'file.added', types: fileTypes(h.m[1]) })],
  [G`${EVERY}(?:修改|更新|編輯|改了?|動到)了?(?:${NAME})?(?:這[則篇])?的?筆記(?:內容)?\s*${AFTER}`, (h, ctx) => ({ type: 'note.updated', noteId: idOf(ctx.notes, h.raw(1)) || null, $name: h.raw(1) })],
  [G`${EVERY}(?:${NAME})?(?:這[則篇])?筆記(?:被)?(?:修改|更新|編輯|改)(?:過|了)?\s*${AFTER}`, (h, ctx) => ({ type: 'note.updated', noteId: idOf(ctx.notes, h.raw(1)) || null, $name: h.raw(1) })],
  [G`${EVERY}(?:有)?(?:新增|建立|寫完|寫好|寫了?|存|記下|加入|多了?)了?(?:一[則篇個份條])?(?:新的?)?(?:${NAME}(?:標籤|資料夾)?的)?(${NOTE_WORD})\s*${AFTER}`, (h) => ({ type: 'note.created', tags: h.raw(1) ? [h.raw(1)] : noteTags(h.m[2]) })],
  [G`${EVERY}(?:有新的?(${NOTE_WORD})|新的?(${NOTE_WORD})(?:建立|寫好|出現))\s*${AFTER}`, (h) => ({ type: 'note.created', tags: noteTags(h.m[1] || h.m[2]) })],
  [G`${EVERY}(?:完成|做完|勾掉|打勾)了?(?:一[個件項])?(?:${NAME}(?:專案)?的?)?(?:待辦|任務|工作|事項|事情)(?:事項)?\s*${AFTER}`, (h, ctx) => ({ type: 'task.done', projectId: idOf(ctx.projects, h.raw(1)) || null, $name: h.raw(1) })],
  [G`${EVERY}(?:待辦|任務)(?:事項)?(?:被)?(?:完成|做完|打勾|標記完成)了?\s*${AFTER}`, () => ({ type: 'task.done' })],
  [G`${EVERY}(?:(?:新增|建立|加入|多了?)了?(?:一[個件項])?(?:新的?)?|有新的?)(?:待辦|任務)(?:事項)?\s*${AFTER}`, () => ({ type: 'task.created' })],
  [G`${EVERY}${NAME}(?:資料庫|資料表|表格)?(?:裡|中)?(?:有)?(新增|多了?|更新|修改|變動|變更|改變|刪除)了?(?:一筆)?(?:新的?)?(?:資料|紀錄|內容|項目|欄位)?\s*${AFTER}`, (h, ctx) => ({ type: 'record.changed', collectionId: idOf(ctx.collections, h.raw(1)) || '', on: R`新增|多`.test(h.m[2]) ? 'create' : R`刪除`.test(h.m[2]) ? 'delete' : R`更新|修改`.test(h.m[2]) ? 'update' : 'any', $name: h.raw(1) })],
  [G`(?:收到)?\s*(?:webhook|ntfy)\s*(?:通知|訊息|事件|呼叫)?\s*(?:之?後|的?時候?|就|，|,)?`, () => ({ type: 'webhook', topic: '' })],
  [G`(?:我)?(?:按一下|點一下|按下?按鈕|手動(?:執行|觸發)?|需要的?時候?(?:自己按)?|想要的?時候?|要用的?時候?)\s*(?:就|再|才|，|,)?`, () => ({ type: 'manual' })]
];
const idOf = (list, name) => { if (!name) return ''; const f = fold(name); return (list || []).find((x) => fold(x.title || x.name || '') === f)?.id || ''; };
const placeOf = (h) => ({ $place: h.raw(2) || h.raw(1) });
// 「收到信時」前面可能夾著寄件人或主題：「收到老師的信」「收到帳單的郵件」
const mailQuery = (h) => h.raw(1).replace(/^(?:一封|新的?|任何|的)+/, '').replace(/的$/, '').trim();

// ---------- 時間 ----------
const PART = '(?:一大早|清晨|早上|早晨|上午|中午|正午|下午|傍晚|晚上|晚間|夜裡|深夜|半夜|凌晨|午夜|早|晚)';
const ROUTINE = '(?:睡前|睡覺前|就寢前|起床後?|下班[前後]|上班前|放學後|晚餐後|午休|出門前)';
const CLOCK = `(?:${PART})?的?\\s*(?:\\d{1,2}\\s*:\\s*\\d{2}(?:\\s*[ap]m)?|\\d{1,2}\\s*[ap]m|(?:\\d{1,2}|[零〇一二兩三四五六七八九十]{1,3})\\s*點(?:\\s*(?:半|整(?![理合個])|一刻|三刻|(?:\\d{1,2}|[零〇一二三四五六七八九十]{1,3})\\s*分?(?![\\d一-龥]*[個天次件則])))?)`;
const CLOCKS = `${CLOCK}(?:\\s*(?:和|跟|與|及|還有|、|,|，)\\s*(?=${PART}|\\d{1,2}\\s*:|(?:\\d{1,2}|[一二三四五六七八九十]{1,3})\\s*點)${CLOCK})*`;
const WD = '[一二三四五六日天]';
const WEEKDAYS = `(?:\\s*(?:週|星期|禮拜)?${WD}(?!次|[記誌報常期])(?:\\s*(?:[、,，]|和|跟|與|及|到|至|~|-)?\\s*(?:週|星期|禮拜)?${WD}(?![次點記誌報常期]))*)`;
const WEEK = '(?:週|星期|禮拜)';
const DAY_OF_MONTH = '(?:第?\\s*(?:\\d{1,2}|[一二三四五六七八九十]{1,3})\\s*(?:號|日)(?:\\s*(?:、|,|，|和|跟|與)\\s*(?:\\d{1,2}|[一二三四五六七八九十]{1,3})\\s*(?:號|日))*)';
const REPEAT = [
  `每個?(?:平日|工作日|工作天|上班日|週間)`, `(?:平日|工作日|上班日)`, `每個?(?:週末|假日)`, `週末(?=\\s*的?(?:${PART}|\\d))`,
  `每隔?\\s*(?:${NUM}\\s*個?)?${WEEK}的?${WEEKDAYS}?`, `每逢${WEEK}${WEEKDAYS}`, `每個${WEEK}${WEEKDAYS}`, `隔週的?${WEEKDAYS}?`,
  `每隔?\\s*(?:${NUM})?\\s*個?月的?\\s*(?:第[一二三四1-4]個?${WEEK}${WD}|最後一個?${WEEK}${WD}|最後一天|月底|底|月初|初|第一天|${DAY_OF_MONTH})?`,
  `每個?季度?的?\\s*(?:第一天|最後一天|初|底)?`, `每年的?\\s*(?:\\d{1,2}\\s*\\/\\s*\\d{1,2}|(?:\\d{1,2}|[一二三四五六七八九十]{1,3})\\s*月\\s*(?:\\d{1,2}|[一二三四五六七八九十]{1,3})\\s*[日號])?`,
  `每隔?\\s*${NUM}\\s*天`, `(?:每一?天|每日(?!記|誌)|天天)`, `每個?(?=${PART})`
].join('|');
const PHRASE = G`(?:在|於|到了?)?\s*(${REPEAT})(?:\s*的?\s*(${CLOCKS}|${PART}?${ROUTINE}|${PART}))?\s*(?:左右|整(?![理合個天年週]))?(?:的時候|時(?!間))?`;
// 「週末不用」「除了週日以外」：從重複的日子裡拿掉幾天
const OFF = G`[，,]?\s*(?:但是?|不過)?(?:(?:除了|跳過|不含)\s*(?:每?${WEEK}([一二三四五六日天]+)|週末|假日)(?:以外|之外)?(?:都?不(?:要|用|必)?跑?)?|(?:週末|假日|${WEEK}([一二三四五六日天]+))(?:的話)?就?(?:都?不(?:要|用|必)(?:跑|執行|提醒|通知|叫)?我?|不跑|休息|除外))`;
export function offDays(sh) { const h = find(sh, OFF); if (!h) return []; strike(sh, h.at, h.end); const w = h.m[1] || h.m[2]; return w ? [...w].map((c) => '一二三四五六日'.indexOf(c.replace('天', '日')) + 1) : [6, 7]; }
export function without(t, off) {
  if (!off.length || t.type !== 'repeat' || !['day', 'week'].includes(t.every) || t.interval) return t;
  const days = (t.every === 'week' ? t.days : [1, 2, 3, 4, 5, 6, 7]).filter((d) => !off.includes(d)); return days.length ? { ...t, every: 'week', days } : t;
}
const HOURLY = G`(?:(平日|工作日|上班日|上班時間)的?)?(?:\s*(?:從)?(${CLOCK})\s*(?:到|至|~|-)\s*(${CLOCK})(?:之?間|期間)?[，,]?)?\s*每(?:隔|過)?\s*(${NUM})?\s*個?(半)?\s*(分鐘?|小時|鐘頭|刻鐘)(?:整點)?`;
const ONCE = G`(?:在|於)?\s*((?:今天|今晚|明天|明早|明晚|後天|大後天|(?:下?個?|這個?|本)${WEEK}${WD}|\d{1,2}\s*\/\s*\d{1,2}|(?:\d{1,2}|[一二三四五六七八九十]{1,3})\s*月\s*(?:\d{1,2}|[一二三四五六七八九十]{1,3})\s*[日號]|${NUM}\s*天後)的?\s*(${CLOCK}))`;
const SOON = G`(?:^|[，。,；;\s])(?:在|過|再過?)?\s*((${NUM})\s*(個?半?(?:小時|鐘頭)|分鐘?|刻鐘))\s*(?:之?後|以後)的?\s*[，,]?`;
const ONCE_DAY = G`((?:${NUM}\s*天後|明天|明早|明晚|今晚|後天|下?個?${WEEK}${WD}|\d{1,2}\s*\/\s*\d{1,2})(?:${PART})?)的?(?=[^，,。]{0,3}(?:提醒|通知|叫)我)`;
const BARE = G`(?:^|[，。,；;\s])(?:在)?(${CLOCK})(?=\s*(?:提醒|通知|叫|幫|自動|整理|備份|把|告訴|跟|寄|傳|產生|生成|執行|跑|就|，|,|$))`;

const hhmm = (h, m = 0) => `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
const split = (t) => t.split(':').map(Number);
const uniq = (l) => [...new Set(l)];
// 讀一個時刻。「七點半」沒說早晚時 half 會有兩個候選
const HAS_PART = R`${PART}`, LEAD_PART = R`^${PART}`, EACH_CLOCK = G`${CLOCK}`;
function readClock(s, ctx, part = '') {
  const w = parseWhen((HAS_PART.test(s) ? '' : part) + s, ctx); if (!w?.time) return null;
  const vague = w.questions?.find((q) => q.field === 'start'), written = /\d\s*:\s*\d{2}/.test(s);    // 寫成 8:30 的就照 24 小時制，不必再問
  return { time: w.time, half: vague && !written ? vague.options.map((o) => o.value) : null };
}
// 「早上七點和九點」：後面沒說早晚的，跟著前一個
function readClocks(s, ctx) {
  let part = '';
  return [...s.matchAll(EACH_CLOCK)].map(([t]) => { part = LEAD_PART.exec(t)?.[0] || part; return readClock(t, ctx, part); }).filter(Boolean);
}
/** 規則引擎的重複規則 → 觸發器（還沒有時間） */
function fromRule(r) {
  const n = r.interval || 1, step = n > 1 ? { interval: n } : {};
  if (r.freq === 'daily') return { type: 'repeat', every: 'day', ...step };
  if (r.freq === 'weekly') return { type: 'repeat', every: 'week', days: r.byWeekday?.length ? r.byWeekday : [], ...step };
  if (r.freq === 'monthly' && r.byMonth?.length) return { type: 'schedule', $cron: `${dom(r)} ${r.byMonth.join(',')} *` };
  if (r.freq === 'monthly' && r.byWeekday?.length) return { type: 'schedule', $cron: `* * ${r.byWeekday[0] % 7}${r.bySetPos?.[0] === -1 ? 'L' : '#' + (r.bySetPos?.[0] || 1)}` };
  if (r.freq === 'monthly' && r.byMonthDay?.length > 1) return { type: 'schedule', $cron: `${dom(r)} * *` };
  if (r.freq === 'monthly') return { type: 'repeat', every: 'month', monthDay: r.byMonthDay?.[0] ?? null, ...step };
  if (r.freq === 'yearly' && r.byMonth?.length) return { type: 'schedule', $cron: `${dom(r)} ${r.byMonth[0]} *` };
  return { type: 'repeat', every: 'day' };
}
const dom = (r) => (r.byMonthDay || [1]).map((d) => (d === -1 ? 'L' : d)).join(',');
export function setTime(trigger, time) {
  const [h, m] = split(time), { $cron, ...t } = trigger;
  if (t.type === 'schedule') return { ...t, cron: `${m} ${h} ${$cron || t.cron.trim().split(/\s+/).slice(2).join(' ')}` };
  if (t.type === 'once') return { ...t, at: t.at.slice(0, 11) + time + t.at.slice(16) };
  return { ...t, time };
}
// 換成日期引擎認得的說法
const PLAIN = [[R`^每個?$`, '每天'], [R`每個?假日|^週末`, '每個週末'], [R`工作天`, '工作日'], [R`隔週(?!一)`, '每兩週'], [R`每個(?=${WEEK})`, '每']];
const plain = (s) => PLAIN.reduce((t, [re, to]) => t.replace(re, fold(to)), s);

function readRepeat(sh, ctx) {
  const h = find(sh, PHRASE); if (!h) return null;
  const w = parseWhen(plain(h.m[1]), ctx), notes = []; if (!w?.recurrence && !w?.questions) return null;
  const rule = w.recurrence || w.questions?.[0]?.options?.[0]?.value; if (!rule) return null;
  let t = fromRule(rule), ask = null; const loose = h.m[2] ? null : looseClock(sh, h.end), clocks = readClocks(loose?.m[1] || h.m[2] || '', ctx), part = clocks.length ? '' : partOf(h.m[2] || '');
  if (clocks.length) {
    const first = clocks[0], same = clocks.every((c) => split(c.time)[1] === split(first.time)[1]);
    if (clocks.length > 1 && same && t.type === 'repeat' && !t.interval && t.every !== 'month') t = { type: 'schedule', cron: `${split(first.time)[1]} ${uniq(clocks.map((c) => split(c.time)[0])).sort((a, b) => a - b).join(',')} * * ${t.every === 'week' ? t.days.map((d) => d % 7).join(',') : '*'}` };
    else { t = setTime(t, first.time); if (clocks.length > 1) notes.push(`一條流程只能有一個時間表，先排 ${first.time}；${clocks.slice(1).map((c) => c.time).join('、')} 那次請再建立一條。`); }
    if (first.half && clocks.length === 1) ask = { kind: 'half', times: first.half };
  } else ask = { kind: 'time', part };
  if (t.type === 'repeat' && t.every === 'week' && !t.days.length) ask = { kind: 'day', unit: 'week', part, time: t.time || null };
  if (t.type === 'repeat' && t.every === 'month' && t.monthDay == null) ask = { kind: 'day', unit: 'month', part, time: t.time || null };
  return { trigger: t, cut: [h.at, h.end], also: loose ? [loose.at, loose.end] : null, said: R`^每個?$`.test(h.m[1]) ? '每天' : h.raw(1), ask, notes };
}
// 「每日晨間簡報 07:00」：時刻寫在後面。只認寫成 07:00 的，「每天提醒我三點開會」的三點是內容
const LOOSE = G`^[^，,。；;]{0,12}?[\s，,]((?:[01]?\d|2[0-3]):[0-5]\d)(?!\d)`;
function looseClock(sh, from) { const m = LOOSE.exec(sh.s.slice(from)); LOOSE.lastIndex = 0; return m ? { m, at: from + m.indices[1][0], end: from + m.indices[1][1] } : null; }
const PARTS = [[R`起床|出門`, 'wake'], [R`清晨|早|上午|上班前`, 'morning'], [R`中午|正午|午休`, 'noon'], [R`傍晚|下班|放學`, 'dusk'], [R`下午`, 'afternoon'], [R`睡|就寢`, 'bed'], [R`凌晨|半夜|午夜|深夜`, 'night'], [R`晚`, 'evening']];
const partOf = (s) => PARTS.find(([re]) => re.test(s))?.[1] || '';

function readHourly(sh, ctx) {
  const h = find(sh, HOURLY); if (!h) return null; const notes = [];
  let step = minutes(h.m[4] || (h.m[5] ? '半' : '1'), h.m[6]); if (!step) return null; if (h.m[4] && h.m[5]) step += 30;
  const hours = h.m[2] ? [readClock(h.m[2], ctx), readClock(h.m[3], ctx)].map((c) => c && split(c.time)[0]) : R`上班時間`.test(h.m[1] || '') ? [9, 18] : null;
  const days = h.m[1] ? '1-5' : '*', within = hours && hours.every(Number.isFinite) ? hours.join('-') : null;
  let cron;
  if (step < 60) { const ok = 60 % step === 0 ? step : [30, 20, 15, 10, 5].find((x) => x <= step) || 5; if (ok !== step) notes.push(`每 ${step} 分鐘排不進整點，先用每 ${ok} 分鐘。`); cron = `*/${ok} ${within || '*'} * * ${days}`; }
  else { const n = Math.round(step / 60), ok = 24 % n === 0 ? n : [12, 8, 6, 4, 3, 2, 1].find((x) => x <= n); if (ok * 60 !== step) notes.push(`每 ${step % 60 ? step + ' 分鐘' : n + ' 小時'}排不進一天，先用每 ${ok} 小時。`); cron = `0 ${within ? (ok > 1 ? `${within}/${ok}` : within) : ok > 1 ? `*/${ok}` : '*'} * * ${days}`; }
  return { trigger: { type: 'schedule', cron }, cut: [h.at, h.end], said: h.raw(), ask: null, notes };
}
function readOnce(sh, ctx) {
  const h = find(sh, ONCE);
  if (h) { const w = parseWhen(h.m[1], ctx); if (w?.date && w.time) return { trigger: { type: 'once', at: iso(w.date, w.time, ctx) }, cut: [h.at, h.end], said: h.raw(1), ask: null, notes: [] }; }
  const s = find(sh, SOON); if (s) { const n = minutes(s.m[2], s.m[3].replace(/半/, '')); if (n) return { trigger: { type: 'once', at: later(n + (/半/.test(s.m[3]) ? 30 : 0), ctx) }, cut: [s.m.indices[1][0], s.end], said: s.raw(1) + '後', ask: null, notes: [] }; }
  const d = find(sh, ONCE_DAY);
  if (d) { const w = parseWhen(d.m[1], ctx); if (w?.date) return { trigger: { type: 'once', at: iso(w.date, '09:00', ctx) }, cut: [d.at, d.end], said: d.raw(1), ask: { kind: 'time', part: partOf(d.m[1]), once: true }, notes: [] }; }
  const b = find(sh, BARE); if (!b) return null; const c = readClock(b.m[1], ctx); if (!c) return null;
  return { trigger: { type: 'repeat', every: 'day', time: c.time }, cut: [b.m.indices[1][0], b.m.indices[1][1]], said: b.raw(1), ask: { kind: 'repeat', time: c.time }, notes: [] };
}
function later(min, ctx) { const z = /([+-])(\d{2}):?(\d{2})$/.exec(ctx.now), shift = z ? (z[1] === '-' ? -1 : 1) * (Number(z[2]) * 60 + Number(z[3])) : 0, d = new Date(Date.parse(ctx.now) + (min + shift) * 6e4).toISOString(); return iso(d.slice(0, 10), d.slice(11, 16), ctx); }
const iso = (date, time, ctx) => `${date}T${time}:00${/([+-]\d{2}:?\d{2}|Z)$/.exec(ctx.now)?.[1] || ''}`;

function readEvent(sh, ctx) {
  for (const [re, make] of EVENTS) {
    const h = find(sh, re); if (!h) continue; const { $ask = null, $name = '', $place = '', ...trigger } = make(h, ctx);
    for (const k of Object.keys(trigger)) if (trigger[k] === null || trigger[k] === undefined) delete trigger[k];
    return { trigger, cut: [h.at, h.end], said: h.raw().replace(/[，,]$/, ''), ask: $ask, notes: [], name: $name, place: $place };
  }
  return null;
}
const QUOTED = G`${NAME}`, HAS_REPEAT = R`每(?:天|日|個?平日|個?月|年|${WEEK})`;
/** ctx：{ now, tz, flows, notes, projects, collections }，後四個是 [{ id, title }]，用來把名字換成編號。 */
export function readWhen(text, ctx) {
  const sh = typeof text === 'string' ? sheet(text) : text, event = readEvent(sh, ctx);
  // 「每天早上七點，如果有新的待辦…」：同時說了固定時間和事件，以固定時間為主；但「每天第一次打開芝芝時」是事件
  const open = { raw: sh.raw, s: sh.s.replace(QUOTED, (q) => ' '.repeat(q.length)) };    // 名稱裡的「每日」不是時間
  if (event && (event.trigger.type === 'app.open' || !HAS_REPEAT.test(open.s))) return event;
  return readHourly(open, ctx) || readRepeat(open, ctx) || event || readOnce(open, ctx);
}

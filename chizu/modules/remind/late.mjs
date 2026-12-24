// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
const obj = (properties, required = []) => ({ type: 'object', properties, required }), S = (title, description) => ({ type: 'string', title, ...(description && { description }) });
const run = (name) => (args, ctx) => import('./tools.mjs').then((m) => m.run[name](args, ctx)), look = (name) => (args) => import('./tools.mjs').then((m) => m.look[name](args)), hear = (name) => (text, ctx) => import('./say.mjs').then((m) => m[name](text, ctx));
const T = (name, title, perm, icon, desc, params, match, more = {}) => ({ name, title, perm, icon, desc, params, match: hear(match), run: run(name), ...(['update', 'delete'].includes(perm) && { preview: look(name) }), ...more });
const TIME = S('幾點', '24 小時制 HH:mm'), DAYS = { type: 'array', title: '每週哪幾天', items: { type: 'integer', minimum: 1, maximum: 7 }, description: '1 是週一、7 是週日；不給就只響一次' }, DATE = S('哪一天', 'YYYY-MM-DD，只響一次的才需要'), WHICH = S('哪一個', '時刻（07:00）、名稱或 id；all 是全部'), NAME = S('名稱', '例如 起床、吃藥');
const SOUND = { type: 'string', title: '聲音', enum: ['bell', 'box', 'wood', 'dawn', 'beep'], description: 'bell 兩聲鈴、box 音樂盒、wood 木琴、dawn 慢慢變大聲、beep 嗶嗶嗶' };

export const tools = [
  T('set_alarm', '設鬧鐘', 'create', 'alarm-clock', '設一個會響的鬧鐘。使用者要起床、要「鬧鐘」時用；只是要提醒一件事請用日程或待辦。已經有同一個時刻的會直接打開它。芝芝開著才會響，回覆時要說。', obj({ time: TIME, days: DAYS, date: DATE, title: NAME, sound: SOUND, snooze: { type: 'integer', title: '幾分鐘後再響', minimum: 1, maximum: 60 } }, ['time']), 'matchSet', { keywords: '鬧鐘 叫我起床 鬧鈴', brief: (a) => `設鬧鐘 ${a.time || ''}${a.title ? `「${a.title}」` : ''}` }),
  T('list_alarms', '看鬧鐘', 'read', 'alarm-clock', '列出所有鬧鐘：幾點、哪幾天、開著還是關著、下一次什麼時候響。', obj({}), 'matchAlarms', { keywords: '鬧鐘 幾點 下一個' }),
  T('toggle_alarm', '開關鬧鐘', 'update', 'alarm-clock', '打開或關掉一個鬧鐘。once 是只有下一次不響，之後照舊。', obj({ which: WHICH, on: { type: 'boolean', title: '打開' }, once: { type: 'boolean', title: '只有這一次' } }, ['on']), 'matchToggle', { keywords: '鬧鐘 關掉 打開 取消' }),
  T('change_alarm', '修改鬧鐘', 'update', 'alarm-clock', '改一個鬧鐘的時刻、哪幾天、名稱或聲音。', obj({ which: WHICH, time: TIME, days: DAYS, date: DATE, title: NAME, sound: SOUND }), 'matchChange', { keywords: '鬧鐘 改時間' }),
  T('delete_alarm', '刪除鬧鐘', 'delete', 'alarm-clock', '把一個鬧鐘移到垃圾桶。', obj({ which: WHICH }), 'matchDrop'),
  T('list_reminders', '接下來的提醒', 'read', 'bell', '列出接下來會提醒的事（日程、待辦、習慣、喝水、帳單、到期…）和下一個鬧鐘。day 不給是七天。', obj({ day: { type: 'string', title: '哪一天', enum: ['today', 'tomorrow', 'week'] }, from: S('哪裡來的', '功能名稱，例如 日程、待辦') }), 'matchReminders', { keywords: '提醒 有哪些 接下來' }),
  T('skip_reminder', '這次不提醒', 'update', 'bell-off', '某一則提醒只有下一次不要響，之後照舊。what 不給就是最近的那一則。', obj({ what: S('哪一則', '提醒的名稱') }), 'matchSkip'),
  T('delay_reminder', '延後提醒', 'update', 'clock', '把某一則提醒往後延 minutes 分鐘，或改到 to。what 不給就是最近的那一則。', obj({ what: S('哪一則', '提醒的名稱'), minutes: { type: 'integer', title: '延後幾分鐘', minimum: 1, maximum: 10080 }, to: S('改到什麼時候', 'YYYY-MM-DD HH:mm') }), 'matchDelay'),
  T('pause_reminders', '暫停提醒', 'update', 'bell-off', '使用者想休息、不想被吵時用：先安靜一段時間，急的、標成重要的和鬧鐘還是會響；收著的到時候一次告訴他。off 是恢復提醒。until 可以寫「今天」「這兩天」「兩小時」「到下午三點」，沒說就到明天早上。', obj({ until: S('到什麼時候', '今天、這兩天、兩小時、到下午三點'), off: { type: 'boolean', title: '恢復提醒' } }), 'matchPause', { keywords: '安靜 勿擾 休息 不要吵 恢復提醒', brief: (a) => (a.off ? '恢復提醒' : '先安靜一陣子') }),
  T('export_alarms', '鬧鐘加進手機行事曆', 'read', 'calendar-plus', '把開著的鬧鐘（reminders 為 true 時也包含這七天的提醒）存成 .ics 檔，手機的行事曆打開就會自己提醒，芝芝關著也沒關係。', obj({ reminders: { type: 'boolean', title: '也放進這七天的提醒' } }), 'matchExport')
];

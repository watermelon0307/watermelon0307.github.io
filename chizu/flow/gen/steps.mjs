// 讀得懂的資料來源與去處，各自對應到哪一種節點、欄位怎麼填。生成、修改（「加上天氣」）用的是同一份。
//   一份「材料」part = { label:'今天的行程', text:'{{calendar.text}}', brief:'{{calendar.count}} 個行程', count:'{{calendar.count}}', list:'{{calendar.events}}', from:'calendar' }
import { nodeType } from '../registry.mjs';

export const RANGE_NAME = { today: '今天', tomorrow: '明天', yesterday: '昨天', week: '這週', next7: '接下來 7 天', last7: '過去 7 天', month: '這個月', lastMonth: '上個月' };
const has = (type) => !!nodeType(type);
const pick = (range, allowed, def) => (allowed.includes(range) ? range : def);
const AHEAD = ['today', 'tomorrow', 'week', 'next7', 'month'], PAST = ['today', 'yesterday', 'week', 'last7', 'month', 'lastMonth'];
const days = { today: 1, yesterday: 2, week: 7, last7: 7, next7: 7, month: 31, lastMonth: 62 };
const connectionId = (ctx, service) => ctx.connections?.find((c) => c.service === service)?.id || '';

// 每一種來源：(讀到的, ctx) → { type, id, name, params, label, out:{ text, count, list }, unit }
const SOURCES = {
  calendar: (s) => { const range = pick(s.range === 'last7' ? 'week' : s.range, AHEAD, 'today'); return { type: 'calendar.get_events', id: 'calendar', name: `讀取${RANGE_NAME[range]}的行程`, params: { range, ...(s.category && { category: s.category }), ...(s.query && { query: s.query }) }, label: `${RANGE_NAME[range]}的行程`, out: { list: 'events' }, unit: '個行程' }; },
  // 待辦沒有「只看明天」：拿全部，過期和快到期的本來就排在前面
  tasks: (s) => { const scope = (s.said && { today: 'today', week: 'week', last7: 'week' }[s.range]) || (s.all || ['tomorrow', 'next7', 'month'].includes(s.range) ? 'all' : ['week', 'last7'].includes(s.range) ? 'week' : 'today'); return { type: 'tasks.get_pending', id: 'tasks', name: scope === 'week' ? '讀取這週的待辦' : scope === 'all' ? '讀取還沒做完的待辦' : '讀取今天的待辦', params: { scope, ...(s.projectId && { projectId: s.projectId }) }, label: scope === 'week' ? '這週的待辦' : scope === 'all' ? '還沒做完的待辦' : '今天的待辦', out: { list: 'pending' }, unit: '件待辦' }; },
  overdue: () => ({ type: 'tasks.get_pending', id: 'tasks', name: '讀取過期的待辦', params: { scope: 'overdue' }, label: '過期的待辦', out: { list: 'overdue' }, unit: '件過期' }),
  done: (s) => (has('tasks.done') ? { type: 'tasks.done', id: 'done', name: `讀取${RANGE_NAME[pick(s.range, PAST, 'week')]}做完的事`, params: { range: pick(s.range, PAST, 'week'), ...(s.projectId && { projectId: s.projectId }) }, label: '做完的事', out: { list: 'done' }, unit: '件做完' } : { ...SOURCES.tasks({ ...s, all: true }), name: '讀取待辦進度' }),
  weather: (s, ctx) => { const n = s.range === 'tomorrow' ? 2 : ['week', 'next7'].includes(s.range) ? 7 : 1; return { type: 'weather.forecast', id: 'weather', name: n === 2 ? '查明天的天氣' : n > 2 ? '查這幾天的天氣' : '查今天的天氣', params: { place: ctx.place || '', days: n }, label: '天氣', out: { list: 'forecast' } }; },
  slots: (s) => { const range = pick(s.range, AHEAD, 'today'); return { type: 'calendar.free_slots', id: 'slots', name: `找${RANGE_NAME[range]}的空檔`, params: { range, minutes: 60 }, label: '空檔', out: { list: 'slots' }, unit: '段空檔' }; },
  birthdays: (s) => ({ type: 'people.birthdays', id: 'birthdays', name: s.range === 'today' ? '看今天誰生日' : '看快到的生日', params: { days: s.range === 'today' ? 0 : s.range === 'tomorrow' ? 1 : days[s.range] || 14 }, label: '生日', out: { list: 'people' }, unit: '個生日' }),
  subs: (s) => ({ type: 'subs.renewals', id: 'subs', name: '看快扣款的訂閱', params: { days: days[s.range] || 7 }, label: '快扣款的訂閱', short: '訂閱', out: { list: 'items' }, unit: '筆扣款' }),
  habits: () => ({ type: 'habits.today', id: 'habits', name: '看今天的習慣', params: {}, label: '今天的習慣', out: { list: 'left' }, unit: '個還沒做' }),
  cards: () => ({ type: 'cards.due', id: 'cards', name: '看該複習的卡片', params: { limit: 50 }, label: '該複習的卡片', out: { list: 'cards' }, unit: '張要複習' }),
  focus: (s) => { const range = pick(s.range, PAST, 'today'); return { type: 'focus.stats', id: 'focus', name: `統計${RANGE_NAME[range]}的專注時間`, params: { range }, label: `${RANGE_NAME[range]}的專注時間`, out: { count: 'minutes', list: 'groups' }, unit: '分鐘專注' }; },
  ledger: (s) => { const range = pick(s.range, PAST, 'month'); return { type: 'ledger.summary', id: 'ledger', name: `統計${RANGE_NAME[range]}的花費`, params: { range }, label: `${RANGE_NAME[range]}的花費`, out: { count: 'total', list: 'groups' } }; },
  storage: () => ({ type: 'storage.report', id: 'storage', name: '看空間用量', params: {}, label: '空間用量', out: { count: 'percent', list: 'groups' } }),
  orphans: () => ({ type: 'notes.search', id: 'notes', name: '找沒有連結的筆記', params: { orphan: true, limit: 50, detail: 'title' }, label: '還沒有連結的筆記', short: '孤立筆記', out: { list: 'notes' }, unit: '則孤立筆記' }),
  notes: (s, ctx) => { const span = s.range ? { days: days[s.range] || 7 } : {}; return { type: 'notes.search', id: 'notes', name: s.tag ? `找「${s.tag}」筆記` : s.range ? `讀取${RANGE_NAME[s.range]}的筆記` : '讀取筆記', params: { ...span, ...(s.tag && { tags: [s.tag] }), limit: ctx.wide ? 200 : 30 }, label: s.range ? `${RANGE_NAME[s.range]}的筆記` : '筆記', out: { list: 'notes' }, unit: '則筆記' }; },
  ideas: (s) => ({ type: 'notes.search', id: 'notes', name: '讀取靈感', params: { tags: ['靈感'], ...(s.range && { days: days[s.range] || 7 }), limit: 30 }, label: '靈感', out: { list: 'notes' }, unit: '則靈感' }),
  inbox: () => (has('inbox.list') ? { type: 'inbox.list', id: 'inbox', name: '讀取收件箱', params: { limit: 50 }, label: '收件箱', out: { list: 'items' }, unit: '筆還沒整理' } : null),
  project: (s) => ({ ...SOURCES.tasks({ ...s, all: true }), name: s.projectName ? `讀取「${s.projectName}」的待辦` : '讀取專案的待辦', label: s.projectName ? `「${s.projectName}」還沒做完的` : '還沒做完的' }),
  files: (s) => ({ type: 'file.list', id: 'files', name: '列出檔案', params: { ...(s.range && { days: days[s.range] || 7 }), limit: 50 }, label: '檔案', out: { list: 'files' }, unit: '個檔案' }),
  rss: (s, ctx) => ({ type: 'rss.read', id: 'feed', name: '讀取新文章', params: { url: s.url || '', limit: ctx.limit || 10, days: 2 }, label: '新文章', out: { list: 'items' }, unit: '篇文章' }),
  web: (s) => ({ type: 'http.request', id: 'web', name: '連到網址', params: { method: 'GET', url: s.url || '', anyStatus: true }, label: '網頁內容', out: { count: 'status', list: 'data' } }),
  github: (s, ctx) => { const w = String(s.what || ''), kind = /issue|議題/i.test(w) ? ['list_issues', 'issues', '讀取 GitHub 的 issue', '個 issue'] : /pr|pull|合併/i.test(w) ? ['list_pulls', 'pulls', '讀取 GitHub 的 PR', '個 PR'] : /release|版本/i.test(w) ? ['list_releases', 'releases', '讀取 GitHub 的版本', '個版本'] : ['list_commits', 'commits', '讀取 GitHub 的提交', '次提交']; return { type: 'service.github.' + kind[0], id: 'github', name: kind[2], params: { connection: connectionId(ctx, 'github'), ...(s.repo && { repo: s.repo }), ...(kind[0] === 'list_commits' && { days: days[s.range] || ctx.span || 1 }), limit: 30 }, label: 'GitHub 更新', out: { list: kind[1] }, unit: kind[3] }; }
};
export const sourceKinds = Object.keys(SOURCES);
/** 讀到的一個來源 → 節點要怎麼寫；這台做不到的回 null。 */
export const sourceSpec = (s, ctx) => SOURCES[s.kind]?.(s, ctx) || null;
/** 節點加進去之後，後面的步驟怎麼引用它 */
export function partOf(spec, id) {
  const count = `{{${id}.${spec.out.count || 'count'}}}`;
  return { kind: spec.id, label: spec.label, short: spec.short || spec.label.replace(/^(?:今天|明天|昨天|這週|這個月|上個月|過去 7 天|接下來 7 天|還沒做完|該複習)的/, ''), text: `{{${id}.text}}`, count, brief: spec.unit ? `${count} ${spec.unit}` : '', list: `{{${id}.${spec.out.list}}}`, from: id };
}

// ---------- 觸發器帶來的東西 ----------
const NOTE = { kind: 'note', label: '這則筆記', text: '{{trigger.title}}\n\n{{trigger.text}}', title: '{{trigger.title}}', id: '{{trigger.noteId}}' };
const TASK = { kind: 'task', label: '這件待辦', text: '{{trigger.title}}', brief: '{{trigger.task.projectTitle | default:""}}', title: '{{trigger.title}}', id: '{{trigger.taskId}}' };
const EVENT = { kind: 'event', label: '這個行程', brief: '{{trigger.startAt | date:"HH:mm"}} 開始　{{trigger.location | default:""}}', text: '{{trigger.title}}\n時間：{{trigger.startAt | date:"M月D日 HH:mm"}}\n地點：{{trigger.location | default:"沒有寫"}}', title: '{{trigger.title}}', id: '{{trigger.eventId}}' };
const SUBJECTS = {
  'note.created': NOTE, 'note.updated': NOTE, 'task.created': TASK, 'task.done': TASK, 'task.due': { ...TASK, brief: '期限 {{trigger.task.due | date:"M月D日"}}' }, 'event.start': EVENT, 'event.end': EVENT, 'event.done': EVENT,
  'file.added': { kind: 'file', label: '這個檔案', text: '', title: '{{trigger.name}}', file: '{{trigger.fileId}}' },
  mail: { kind: 'mail', label: '這封信', text: '主旨：{{trigger.subject}}\n寄件人：{{trigger.from}}\n\n{{trigger.text}}', title: '{{trigger.subject}}' },
  rss: { kind: 'rss', label: '這篇文章', text: '{{trigger.title}}\n{{trigger.link}}\n\n{{trigger.text}}', title: '{{trigger.title}}', link: '{{trigger.link}}' },
  github: { kind: 'github', label: '這則動態', text: '{{trigger.title}}\n{{trigger.url}}\n\n{{trigger.text}}', title: '{{trigger.title}}', link: '{{trigger.url}}' },
  'record.changed': { kind: 'record', label: '這筆資料', text: '{{trigger.title}}\n{{trigger.change}}', title: '{{trigger.title}}', id: '{{trigger.recordId}}' },
  webhook: { kind: 'webhook', label: '收到的內容', text: '{{trigger.title}}\n{{trigger.text}}', title: '{{trigger.title}}' },
  'flow.done': { kind: 'flow', label: '那次執行', text: '「{{trigger.name}}」{{trigger.status}} {{trigger.error}}', title: '{{trigger.name}}' }
};
export const subjectOf = (trigger) => SUBJECTS[trigger.type] || null;
// 句子裡的「任務」「筆記」其實就是觸發器帶來的那一個：「完成任務時，把任務名稱加到…」
export const SAME = { note: ['notes', 'ideas'], task: ['tasks', 'done'], event: ['calendar'], file: ['files'], rss: ['rss'], github: ['github', 'project'], record: [] };

// ---------- 訊息要送去哪個服務 ----------
const SENDS = {
  discord: ['service.discord.send_message', (t) => ({ content: t })], telegram: ['service.telegram.send_message', (t) => ({ text: t })], ntfy: ['service.ntfy.send', (t, title) => ({ title, message: t })],
  flomo: ['service.flomo.send_memo', (t) => ({ content: t })], memos: ['service.memos.create_memo', (t) => ({ content: t })], obsidian: ['service.obsidian.write_note', (t, title) => ({ path: `${title}.md`, content: t })],
  'google-drive': ['service.gdrive.write_file', (t, title) => ({ path: `${title}.md`, content: t })], notion: ['service.notion.create_page', (t, title) => ({ title, content: t })]
};
const ALIAS = { 'google-drive': 'gdrive', 'google-calendar': 'gcal', 'home-assistant': 'homeassistant' };
export const SERVICE_NAME = { discord: 'Discord', telegram: 'Telegram', notion: 'Notion', obsidian: 'Obsidian', flomo: 'flomo', memos: 'Memos', slack: 'Slack', line: 'LINE', 'home-assistant': 'Home Assistant', 'google-drive': 'Google 雲端硬碟', 'google-calendar': 'Google 日曆', ntfy: 'ntfy', gmail: 'Gmail', github: 'GitHub', webdav: 'WebDAV' };
/** 傳到某個服務的節點；沒有這個服務的動作回 null */
export function sendSpec(service, text, title, ctx) {
  const [type, make] = SENDS[service] || []; if (!type) return null;
  return { type, params: { connection: connectionId(ctx, ALIAS[service] || service), ...make(text, title) }, name: `傳到 ${SERVICE_NAME[service]}`, id: service.replace(/[^a-z]/g, '') };
}
export { connectionId };

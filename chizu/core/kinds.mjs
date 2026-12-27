// 共用物件種類：每一種資料長什麼樣子、點了去哪一頁。
// 很多功能會一起用到的都寫在這裡（今日、日曆、看板、圖譜、芝芝、自動化看的是同一份），只有自己用的種類留在自己的模組。
//
// 所有物件都有：id kind title icon color cover tags[] spaceId folderId links[{to,rel}] props{} pinned archived locked visibility
//               createdAt updatedAt deletedAt version syncStatus source　（core/store.mjs 會補齊）
// 日期 'YYYY-MM-DD'、時刻 'HH:mm'、時間點是帶時差的 ISO。
import { defineKind } from './registry.mjs';
import { fmtRelDay, fmtRange, dateOf, fmtDuration } from './time.mjs';

const plain = (md) => String(md || '').replace(/[#>*_`~\[\]!|-]+/g, ' ').replace(/\s+/g, ' ').trim();
const blocksText = (bs = []) => bs.map((b) => [typeof b.content === 'string' ? b.content : '', b.children ? blocksText(b.children) : ''].join(' ')).join('\n');

// ── 待辦 ──
// status: todo doing waiting done cancelled｜priority: low normal high critical
// due 期限日、dueTime 期限時刻、start 打算哪天做、plannedAt 排進日曆的時間點、estimate 預估分鐘、spentMinutes 已花的
// parentId 母項、checklist[{title,completed}]、projectId ＋ columnId 看板位置、repeat 重複規則（和日程的 recurrence 同格式）、doneLog[{due,at}]
// assignee 負責人（person 的 id 或名字）、reminders[{offsetMinutes,channel}]、energy: low|mid|high、firstStep 第一步、blockedBy[ids]、matrix {urgent,important}（沒設就從期限與重要度推）
export const TASK_STATUS = [{ id: 'todo', name: '還沒開始', color: 'cocoa' }, { id: 'doing', name: '進行中', color: 'cheese' }, { id: 'waiting', name: '等別人', color: 'taro' }, { id: 'done', name: '完成', color: 'matcha' }, { id: 'cancelled', name: '不做了', color: 'cocoa' }];
export const PRIORITIES = [{ id: 'critical', name: '重要', icon: 'flag' }, { id: 'high', name: '高', icon: 'flag' }, { id: 'normal', name: '普通', icon: 'flag' }, { id: 'low', name: '低', icon: 'flag' }];
// ── 日程（照規格的 JSON）──
// startAt endAt timezone allDay category priority status: scheduled started done cancelled｜flexibility: fixed flexible tentative｜busy: busy free tentative
// recurrence exceptionDates overrides extraDates location url participants[{name,personId?,answer?}] reminders followUp checklist linkedNotes linkedTasks linkedProjects attachments calendarId
export const CATEGORIES = [{ id: 'study', name: '學習' }, { id: 'work', name: '工作' }, { id: 'life', name: '生活' }, { id: 'create', name: '創作' }, { id: 'fun', name: '娛樂' }, { id: 'other', name: '其他' }];
export const catName = (id) => CATEGORIES.find((c) => c.id === id)?.name || '其他';

export function defineCoreKinds() {
  [
    { kind: 'task', name: '待辦', icon: 'check-circle', color: 'cheese', route: (o) => '#/tasks/' + o.id, when: (o) => (o.due ? (o.dueTime ? `${o.due}T${o.dueTime}` : o.due) : null), text: (o) => [o.title, o.note, ...(o.checklist || []).map((c) => c.title)].join('\n'), sub: (o) => [o.status === 'done' ? '已完成' : o.due ? fmtRelDay(o.due) + (o.dueTime ? ' ' + o.dueTime : '') : '', o.estimate ? fmtDuration(o.estimate) : ''].filter(Boolean).join('・'),
      defaults: { status: 'todo', priority: 'normal', note: '', due: null, dueTime: null, start: null, plannedAt: null, estimate: null, spentMinutes: 0, parentId: null, projectId: null, columnId: null, checklist: [], repeat: null, doneLog: [], doneAt: null, assignee: null, reminders: [], order: 0, category: null } },
    { kind: 'event', name: '日程', icon: 'calendar-blank', color: 'sea', route: (o) => `#/calendar/${dateOf(o.startAt)}/${o.id}`, when: (o) => (o.allDay ? dateOf(o.startAt) : o.startAt), text: (o) => [o.title, o.description, o.location, ...(o.checklist || []).map((c) => c.title), ...(o.participants || []).map((p) => p.name || p)].filter(Boolean).join('\n'), sub: (o) => `${fmtRelDay(dateOf(o.startAt))}${o.allDay ? '・整天' : ' ' + fmtRange(o.startAt, o.endAt)}`,
      defaults: { description: '', calendarId: 'main', timezone: null, allDay: false, category: 'other', priority: 'normal', status: 'scheduled', flexibility: 'fixed', busy: 'busy', recurrence: null, exceptionDates: [], overrides: {}, extraDates: [], location: null, url: null, participants: [], reminders: [], followUp: { enabled: false, intervalMinutes: 30, maxAttempts: 2 }, checklist: [], linkedNotes: [], linkedTasks: [], linkedProjects: [], attachments: [] } },
    { kind: 'calendar', name: '行事曆', icon: 'calendar-dots', linkable: false, defaults: { hidden: false, readonly: false, feed: null } },
    // 筆記：blocks 是內容（見 editor/），type 見 notes 模組的十八種；excerpt 是列表用的前兩行（存檔時算好）
    { kind: 'note', name: '筆記', icon: 'note', color: 'taro', bare: (o) => !o.secret && o.excerpt, route: (o) => '#/notes/' + o.id, text: (o) => [o.title, blocksText(o.blocks), o.markdown ? plain(o.markdown) : '', o.excerpt].filter(Boolean).join('\n'), sub: (o) => (o.excerpt || '').slice(0, 60),
      defaults: { type: 'block_document', blocks: [], status: 'draft', excerpt: '', attachments: [], customProperties: {}, secret: false } },
    { kind: 'folder', name: '資料夾', icon: 'folder', route: (o) => '#/notes/folder/' + o.id, defaults: { parentId: null, order: 0 } },
    // 專案：columns 是看板欄位（最後一欄 done:true），views 是存下來的視圖設定
    { kind: 'project', name: '專案', icon: 'kanban', color: 'caramel', route: (o) => '#/projects/' + o.id, when: (o) => o.due, text: (o) => [o.title, o.desc].join('\n'), sub: (o) => o.desc || '',
      defaults: () => ({ desc: '', status: 'active', start: null, due: null, goalId: null, budget: null, columns: [{ id: 'todo', name: '待處理', color: 'cocoa' }, { id: 'doing', name: '進行中', color: 'cheese' }, { id: 'done', name: '已完成', color: 'matcha', done: true }], views: [] }) },
    // 目標：level year|quarter|month|week、period '2026'｜'2026-Q4'｜'2026-12'、method okr|smart|plain、keyResults[{id,title,start,target,current,unit}]
    { kind: 'goal', name: '目標', icon: 'target', color: 'strawberry', route: (o) => '#/planner/goal/' + o.id, when: (o) => o.due, text: (o) => [o.title, o.why, ...(o.keyResults || []).map((k) => k.title)].filter(Boolean).join('\n'), defaults: { level: 'quarter', period: null, method: 'plain', keyResults: [], parentId: null, status: 'active', why: '', due: null } },
    // 習慣：schedule {type:'daily'|'weekdays'|'weekly', days:[1..7], times:3}、target 一天幾次（或多少）、unit、logs{'YYYY-MM-DD':數量}
    { kind: 'habit', name: '習慣', icon: 'plant', color: 'matcha', route: (o) => '#/habits/' + o.id, defaults: { schedule: { type: 'daily' }, target: 1, unit: '次', logs: {}, reminders: [], order: 0, cue: '', paused: false } },
    // 專注與工時：type focus|break|manual|track
    { kind: 'session', name: '專注紀錄', icon: 'timer', linkable: false, when: (o) => o.startAt, route: () => '#/focus', defaults: { type: 'focus', startAt: null, endAt: null, minutes: 0, taskId: null, projectId: null, category: null, note: '' } },
    // 收件箱：type text|link|image|voice|file|mail|chat|qr、state new|kept、suggest 建議分到哪（規則或 AI 算的）、doneTo 變成了哪個物件
    { kind: 'inbox', name: '收件箱', icon: 'tray', color: 'caramel', linkable: false, bare: (o) => plain(o.content) || o.url, route: (o) => '#/inbox/' + o.id, text: (o) => [o.title, o.content, o.url, o.ocr].filter(Boolean).join('\n'), sub: (o) => plain(o.content).slice(0, 60), defaults: { content: '', type: 'text', from: null, url: null, files: [], state: 'new', suggest: null, doneTo: null, remindAt: null } },
    // 房間：art 哪一種樣子、desc、pages[網址] 常去的地方、open 進門先看什麼、look 外觀、sound 聲音、quiet 收著提醒、focus 進門開始專注幾分鐘、when 幾點提醒進去、last 上次離開時的樣子
    { kind: 'space', name: '房間', icon: 'door-open', linkable: false, route: (o) => '#/spaces/' + o.id },
    // 資料庫：fields 見 views/（欄位型別與視圖），record 的值放 props[欄位id]。collection.system 有值的是某個功能的內建資料庫
    { kind: 'collection', name: '資料庫', icon: 'database', color: 'sea', route: (o) => o.home || '#/database/' + o.id, defaults: { fields: [], views: [], template: null, system: null, appId: null, home: null } },
    { kind: 'record', name: '資料', icon: 'cards', linkable: true, route: (o) => (o.home ? `${o.home}/${o.id}` : `#/database/${o.collectionId}/${o.id}`), text: (o) => [o.title, ...Object.values(o.props || {}).flat().filter((v) => typeof v === 'string' && v.length < 4000)].join('\n'), defaults: { collectionId: null, order: 0 } },
    { kind: 'sticky', name: '便利貼', icon: 'note', color: 'cheese', bare: (o) => plain(o.content), route: (o) => (o.wallId ? `#/sticky/${o.wallId}?at=${o.id}` : '#/sticky'), when: (o) => o.due || o.start, text: (o) => [o.title, o.content].filter(Boolean).join('\n'), defaults: { content: '', style: 'cream', wallId: null, x: 0, y: 0, w: 200, h: 200, r: 0, z: 0, start: null, due: null, assignee: null, taskId: null } },
    { kind: 'person', name: '人物', icon: 'user', color: 'strawberry', route: (o) => '#/contacts/' + o.id, text: (o) => [o.title, o.nick, o.note, o.company].filter(Boolean).join('\n'), when: () => null, defaults: { nick: '', birthday: null, birthdayLunar: false, phones: [], emails: [], company: '', role: '', note: '' } },
    { kind: 'place', name: '地點', icon: 'map-pin', color: 'matcha', route: (o) => '#/objects/' + o.id, text: (o) => [o.title, o.address, o.note].filter(Boolean).join('\n'), defaults: { address: '', lat: null, lng: null, note: '' } },
    // 影音：blobId 或 url、mediaType audio|video|image、transcript[{t,end,text,who}]、chapters[{t,title}]、marks[{t,text}]、subtitles[{lang,items}]
    { kind: 'media', name: '影音', icon: 'film-strip', color: 'sea', route: (o) => '#/media/' + o.id, text: (o) => [o.title, o.note, ...(o.transcript || []).map((l) => l.text)].filter(Boolean).join('\n'), defaults: { blobId: null, url: null, mediaType: 'video', duration: 0, transcript: [], chapters: [], marks: [], subtitles: [], note: '' } },
    // 記憶卡：deck 卡組、due 下次複習日、fsrs 排程狀態
    // 檔案：內容在 blobs，這裡記名稱與放在哪；圖片、錄音這類夾在別的內容裡的不用另外建
    { kind: 'file', name: '檔案', icon: 'file', color: 'sea', route: (o) => '#/files/' + o.id, text: (o) => [o.title, o.note].filter(Boolean).join('\n'), defaults: { blobId: null, mime: '', size: 0, folder: null, note: '' } },
    { kind: 'deck', name: '卡組', icon: 'cards-three', color: 'taro', route: (o) => '#/cards/' + o.id, defaults: { desc: '', perDay: 20 } },
    { kind: 'card', name: '記憶卡', icon: 'cards', color: 'taro', linkable: false, route: (o) => `#/cards/${o.deckId}/${o.id}`, text: (o) => [o.front, o.back].join('\n'), defaults: { deckId: null, front: '', back: '', hint: '', due: null, srs: null, noteId: null } },
    { kind: 'journal', name: '手帳', icon: 'notebook', color: 'strawberry', route: (o) => '#/journal/' + (o.date || o.id), when: (o) => o.date, text: (o) => [o.title, ...(o.elements || []).map((e) => e.text || '')].filter(Boolean).join('\n'), defaults: { date: null, layout: 'plain', paper: 'plain', elements: [], mood: null } },
    { kind: 'expense', private:true, noSearch:true, linkable:false, name: '收支', icon: 'receipt', color: 'matcha', route: (o) => '#/ledger/' + o.id, when: (o) => o.date, text: (o) => [o.title, o.shop, o.note].filter(Boolean).join('\n'), sub: (o) => [o.type === 'move' ? '轉帳' : o.type === 'in' ? '收入' : '支出', `${o.currency === 'TWD' ? '$' : o.currency + ' '}${(+o.amount || 0).toLocaleString('en-US')}`, o.date && fmtRelDay(o.date)].filter(Boolean).join('・'), defaults: { type: 'out', amount: 0, currency: 'TWD', category: null, account: null, date: null, shop: '', note: '', receipt: null, projectId: null } },
    // 葉幣：n 正的是得到、負的是換東西；習慣島、專注小島、Mofutopia 共用
    { kind: 'leaf', name: '葉子', icon: 'leaf', color: 'matcha', linkable: false, noSearch: true, when: () => null, route: () => '#/habits', defaults: { n: 0, from: '', date: null } }
  ].forEach((k) => defineKind({ shared: true, ...k }));
}
defineCoreKinds();

// 共用物件種類：每一種資料長什麼樣子、點了去哪一頁。
// 很多功能會一起用到的都寫在這裡（今日、日曆、看板、圖譜、芝芝、自動化看的是同一份），只有自己用的種類留在自己的模組。
//
// 所有物件都有：id kind title icon color cover tags[] spaceId folderId links[{to,rel}] props{} pinned archived locked visibility
//               createdAt updatedAt deletedAt version syncStatus source　（core/store.mjs 會補齊）
// 日期 'YYYY-MM-DD'、時刻 'HH:mm'、時間點是帶時差的 ISO。
import { defineKind } from './registry.mjs';
import { fmtRelDay, fmtRange, dateOf, fmtDuration } from './time.mjs';

const plain = (md) => String(md || '').replace(/[#>*_`~\[\]!|-]+/g, ' ').replace(/\s+/g, ' ').trim();
const blocksText = (bs) => (Array.isArray(bs) ? bs.filter((b) => b && typeof b === 'object') : []).map((b) => [typeof b.content === 'string' ? b.content : '', b.children ? blocksText(b.children) : ''].join(' ')).join('\n');

// ── 待辦 ──
// status: todo doing waiting done cancelled｜priority: low normal high critical
// due 期限日、dueTime 期限時刻、start 打算哪天做、plannedAt 排進日曆的時間點、estimate 預估分鐘、spentMinutes 已花的
// parentId 母項、checklist[{title,completed}]、projectId ＋ columnId 看板位置、repeat 重複規則（和日程的 recurrence 同格式）、doneLog[{due,at}]
// assignee 負責人（person 的 id 或名字）、reminders[{offsetMinutes,channel}]、energy: low|mid|high、firstStep 第一步、blockedBy[ids]、matrix {urgent,important}（沒設就從期限與重要度推）
export const TASK_STATUS = [{ id: 'todo', name: '還沒開始', color: 'cocoa' }, { id: 'doing', name: '進行中', color: 'cheese' }, { id: 'waiting', name: '等別人', color: 'taro' }, { id: 'done', name: '完成', color: 'matcha' }, { id: 'cancelled', name: '不做了', color: 'cocoa' }];
export const PRIORITIES = [{ id: 'critical', name: '重要', icon: 'flag' }, { id: 'high', name: '高', icon: 'flag' }, { id: 'normal', name: '普通', icon: 'flag' }, { id: 'low', name: '低', icon: 'flag' }];
// ── 日程（照規格的 JSON）──
// startAt endAt timezone allDay category priority status: scheduled started done cancelled｜flexibility: fixed flexible tentative｜busy: busy free tentative
// recurrence exceptionDates overrides extraDates location url participants[{name,email?,role?,personId?,reply?}] reminders followUp checklist linkedNotes linkedTasks linkedProjects attachments calendarId
export const CATEGORIES = [{ id: 'study', name: '學習' }, { id: 'work', name: '工作' }, { id: 'life', name: '生活' }, { id: 'create', name: '創作' }, { id: 'fun', name: '娛樂' }, { id: 'other', name: '其他' }];
export const catName = (id) => CATEGORIES.find((c) => c.id === id)?.name || '其他';

export function defineCoreKinds() {
  [
    { kind: 'task', name: '待辦', icon: 'check-circle', color: 'cheese', route: (o) => '#/tasks/' + o.id, when: (o) => (o.due ? (o.dueTime ? `${o.due}T${o.dueTime}` : o.due) : o.plannedAt || o.start || null), text: (o) => [o.title, o.note, ...(o.checklist || []).map((c) => c.title)].join('\n'), sub: (o) => [o.status === 'done' ? '已完成' : o.due ? fmtRelDay(o.due) + (o.dueTime ? ' ' + o.dueTime : '') : o.start ? fmtRelDay(o.start) : '', o.estimate ? fmtDuration(o.estimate) : ''].filter(Boolean).join('・'),
      defaults: { status: 'todo', priority: 'normal', note: '', due: null, dueTime: null, start: null, plannedAt: null, estimate: null, spentMinutes: 0, parentId: null, projectId: null, columnId: null, checklist: [], repeat: null, doneLog: [], doneAt: null, assignee: null, reminders: [], order: 0, category: null } },
    { kind: 'event', name: '日程', icon: 'calendar-blank', color: 'sea', route: (o) => `#/calendar/${dateOf(o.startAt)}/${o.id}`, when: (o) => (o.allDay ? dateOf(o.startAt) : o.startAt), text: (o) => [o.title, o.description, o.location, ...(o.checklist || []).map((c) => c.title), ...(o.participants || []).map((p) => p.name || p)].filter(Boolean).join('\n'), sub: (o) => `${fmtRelDay(dateOf(o.startAt))}${o.allDay ? '・整天' : ' ' + fmtRange(o.startAt, o.endAt)}`,
      defaults: { description: '', calendarId: 'main', timezone: null, allDay: false, category: 'other', priority: 'normal', status: 'scheduled', flexibility: 'fixed', busy: 'busy', recurrence: null, exceptionDates: [], overrides: {}, extraDates: [], location: null, url: null, participants: [], reminders: [], followUp: { enabled: false, intervalMinutes: 30, maxAttempts: 2 }, checklist: [], linkedNotes: [], linkedTasks: [], linkedProjects: [], attachments: [] } },
    { kind: 'calendar', name: '行事曆', icon: 'calendar-dots', linkable: false, defaults: { hidden: false, readonly: false, feed: null } },
    // 筆記：blocks 是內容（見 editor/），type 見 notes 模組的十八種；excerpt 是列表用的前兩行（存檔時算好）
    { kind: 'note', name: '筆記', icon: 'note', color: 'taro', route: (o) => '#/notes/' + o.id, text: (o) => [o.title, blocksText(o.blocks), o.markdown ? plain(o.markdown) : '', o.excerpt].filter(Boolean).join('\n'), sub: (o) => (o.excerpt || '').slice(0, 60),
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
    { kind: 'session', name: '專注紀錄', icon: 'timer', linkable: false, recent: false, text: (o) => o.title || `${o.minutes || 0} 分鐘${o.note ? '・' + plain(o.note) : ''}`, when: (o) => o.startAt, route: () => '#/time', defaults: { type: 'focus', startAt: null, endAt: null, minutes: 0, taskId: null, projectId: null, category: null, note: '' } },
    // 收件箱：type text|link|image|voice|file|mail|chat|qr、state new|done、doneTo 變成了哪些物件 [id]、remindAt 之後再看的時間、ocr 圖片裡的字
    { kind: 'inbox', name: '收件箱', icon: 'tray', color: 'caramel', linkable: false, route: (o) => '#/inbox/' + o.id, text: (o) => [o.title, o.content, o.url, o.ocr].filter(Boolean).join('\n'), sub: (o) => plain(o.content).slice(0, 60), defaults: { content: '', type: 'text', from: null, url: null, files: [], state: 'new', doneTo: null, doneAt: null, remindAt: null, ocr: '' } },
    { kind: 'space', name: '空間', icon: 'squares-four', linkable: false, route: (o) => '#/spaces/' + o.id },
    // 資料庫：fields 見 views/（欄位型別與視圖），record 的值放 props[欄位id]。collection.system 有值的是某個功能的內建資料庫
    { kind: 'collection', name: '資料庫', icon: 'database', color: 'sea', route: (o) => o.home || '#/database/' + o.id, defaults: { fields: [], views: [], template: null, system: null, appId: null, home: null } },
    { kind: 'record', name: '資料', icon: 'cards', linkable: true, route: (o) => (o.home ? `${o.home}/${o.id}` : `#/database/${o.collectionId}/${o.id}`), text: (o) => [o.title, ...Object.values(o.props || {}).flat().filter((v) => typeof v === 'string' && v.length < 4000), blocksText(o.blocks)].join('\n'), defaults: { collectionId: null, order: 0 } },
    { kind: 'sticky', name: '便利貼', icon: 'note', color: 'cheese', route: (o) => (o.wallId ? `#/sticky/${o.wallId}?at=${o.id}` : '#/sticky'), when: (o) => o.due || o.start, text: (o) => [o.title, o.content].filter(Boolean).join('\n'), defaults: { content: '', style: 'cream', wallId: null, x: 0, y: 0, w: 200, h: 200, r: 0, z: 0, start: null, due: null, assignee: null, taskId: null } },
    { kind: 'person', name: '人物', icon: 'user', color: 'strawberry', route: (o) => '#/contacts/' + o.id, text: (o) => [o.title, o.nick, o.note, o.company].filter(Boolean).join('\n'), when: () => null, defaults: { nick: '', birthday: null, birthdayLunar: false, phones: [], emails: [], company: '', role: '', note: '' } },
    { kind: 'place', name: '地點', icon: 'map-pin', color: 'matcha', route: (o) => '#/objects/' + o.id, text: (o) => [o.title, o.address, o.note].filter(Boolean).join('\n'), defaults: { address: '', lat: null, lng: null, note: '' } },
    // 檔案與影音：blobId 或 url、mediaType audio|video|image|file（圖片和其他檔案在檔案櫃看；有 boxes 的圖片是圖片字幕）、folders[資料夾id]、transcript[{t,end,text,who}]、chapters[{t,title}]、marks[{t,text}]、subtitles[{lang,items}]
    { kind: 'media', name: '檔案', icon: 'film-strip', iconFor: (o) => ({ audio: 'audio-lines', image: 'image', file: 'file', subs: 'captions' })[o.mediaType], color: 'sea', route: (o) => (o.mediaType === 'subs' ? '#/subtitles/' : o.mediaType === 'image' && o.boxes ? '#/subtitles/image/' : ['image', 'file'].includes(o.mediaType) ? '#/files/' : '#/media/') + o.id, text: (o) => [o.title, o.note, ...(o.transcript || []).map((l) => l.text), ...['chapters', 'marks', 'screen'].flatMap((k) => (o[k] || []).map((x) => x.title || x.text)), o.digest?.summary].filter(Boolean).join('\n'), defaults: { blobId: null, url: null, mediaType: 'video', duration: 0, transcript: [], chapters: [], marks: [], subtitles: [], note: '' } },
    // 記憶卡：deck 卡組、due 下次複習日、fsrs 排程狀態
    { kind: 'deck', name: '卡組', icon: 'cards-three', color: 'taro', route: (o) => '#/cards/' + o.id, defaults: { desc: '', perDay: 20 } },
    { kind: 'card', name: '記憶卡', icon: 'cards', color: 'taro', linkable: false, recent: false, route: (o) => `#/cards/${o.deckId}/${o.id}`, text: (o) => [o.front, o.back].join('\n'), defaults: { deckId: null, front: '', back: '', hint: '', due: null, srs: null, noteId: null } },
    { kind: 'journal', name: '手帳', icon: 'notebook', color: 'strawberry', route: (o) => '#/journal/' + (o.id || o.date), when: (o) => o.date, text: (o) => [o.title, ...(o.elements || []).flatMap((e) => [e.text, e.cap, ...Object.values(e.notes || {}), ...Object.values(e.cells || {})])].filter((s) => s && typeof s === 'string').join('\n'), defaults: { date: null, bookId: null, style: 'cream', layout: 'cream.day', paper: 'ivory', elements: [], mood: null, place: '', tags: [] } },
    // 健康紀錄：預設私密，芝芝、搜尋摘要、匯出都不碰
    { kind: 'health', name: '健康紀錄', icon: 'heartbeat', private: true, linkable: false, recent: false, text: () => '', route: (o) => (o.type === 'visit' ? '#/health/visits/' + o.id : '#/health'), when: (o) => o.date, defaults: { type: 'water', date: null, value: null, note: '' } },
    { kind: 'expense', name: '收支', icon: 'receipt', color: 'matcha', route: (o) => '#/ledger/' + o.id, when: (o) => o.date, text: (o) => [o.title, o.shop, o.note, o.category].filter(Boolean).join('\n'), defaults: { type: 'out', amount: 0, currency: 'TWD', category: null, account: null, date: null, shop: '', note: '', receipt: null, projectId: null } }
  ].forEach((k) => defineKind({ shared: true, ...k }));
}
defineCoreKinds();

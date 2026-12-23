// 學習與課業：21～30，另有官方的「學習工坊」
import { template, n, daily, weekly, iff, write, part, parts, save, tell, openNote, V, DAY } from './kit.mjs';

const deck = { id: 'deck', label: '哪個卡組', type: 'object', kinds: ['deck'], hint: '不選就是全部卡組。' };

export const STUDY = [
  template({
    id: 'study-workshop', title: '學習工坊', sub: '每日複習安排', desc: '每天早上看要複習的卡片、快到期的作業和今天的空檔，排出適合的複習時間。', group: 'study', icon: 'graduation-cap', official: true,
    vars: [V.time('07:30'), V.project('作業放在哪個專案')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('cards', 'cards.due', '看要複習的卡片', { limit: 100 }), n('work', 'tasks.get_pending', '讀取這週的作業', { scope: 'week', projectId: v.project || '' }), n('slots', 'calendar.free_slots', '找今天的空檔', { range: 'today', minutes: 30 }),
      n('plan', 'ai.generate', '排今天的複習', write('排今天的複習安排。把卡片複習放在最近的空檔，一次不超過 25 分鐘；作業依期限排先後，快到期的先做。寫成時間表，每行一段，最後用一句話說今天大概要花多久。', parts(part('要複習的卡片', '{{cards.text}}'), part('作業', '{{work.text}}'), part('今天的空檔', '{{slots.text}}'))), ['cards', 'work', 'slots']),
      n('note', 'note.create', '存成筆記', save(`複習安排 ${DAY}`, '{{plan.text}}'), 'plan'), n('notify', 'notification.send', '通知我', tell('今天的複習排好了', '{{cards.count}} 張卡片、{{work.count}} 件作業', openNote()), 'note')
    ] })
  }),
  template({
    id: 'daily-words', no: 21, title: '每日單字', sub: '生成當日複習清單', desc: '每天告訴你今天該複習哪些單字，沒有就不打擾。', group: 'study', icon: 'languages',
    vars: [deck, V.number('limit', '一天最多幾張', 20, { max: 200 }), V.time('08:00')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('cards', 'cards.due', '挑出今天要複習的', { deckId: v.deck || '', limit: Number(v.limit) }), n('check', 'logic.if', '如果有要複習的', iff('{{cards.count}}', 'gt', 0), 'cards'), n('notify', 'notification.send', '提醒我複習', tell('今天有 {{cards.count}} 張要複習', '{{cards.text}}', '#/cards'), 'check:true')
    ] })
  }),
  template({
    id: 'mistakes', no: 22, title: '錯題回顧', sub: '挑選需要複習的錯題', desc: '每週從錯題筆記出幾題考你，答案放在最後面。', about: '把錯題記成筆記並加上「錯題」標籤。', group: 'study', icon: 'circle-help',
    vars: [V.tag('錯題'), V.number('count', '出幾題', 5, { max: 30 }), V.day(6), V.time('10:00')],
    steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [
      n('notes', 'notes.search', '讀取錯題筆記', { tags: [v.tag], limit: 30, detail: 'full' }), n('check', 'logic.if', '如果有錯題', iff('{{notes.count}}', 'gt', 0), 'notes'), n('quiz', 'ai.quiz', '重新出題', { input: '{{notes.text}}', count: Number(v.count) }, 'check:true'),
      n('note', 'note.create', '存成筆記', save(`錯題回顧 ${DAY}`, '{{quiz.text}}', {}, { tags: ['錯題回顧'] }), 'quiz'), n('notify', 'notification.send', '通知我', tell('這週的錯題回顧好了', '{{quiz.count}} 題，做完再看解答', openNote()), 'note')
    ] })
  }),
  template({
    id: 'exam-countdown', no: 23, title: '考試倒數', sub: '提醒考試與準備事項', desc: '行事曆上有考試時，每天告訴你還剩幾天、今天可以準備什麼。', about: '把考試記在行事曆，名稱裡有「考」這個字就會認得。', group: 'study', icon: 'hourglass',
    vars: [{ id: 'word', label: '名稱裡有這個字就算考試', type: 'text', default: '考', required: true }, V.time('07:30')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('exams', 'calendar.get_events', '找這個月的考試', { range: 'month', query: v.word }), n('check', 'logic.if', '如果有考試', iff('{{exams.count}}', 'gt', 0), 'exams'), n('slots', 'calendar.free_slots', '找今天的空檔', { range: 'today', minutes: 45 }, 'check:true'),
      n('plan', 'ai.generate', '寫今天可以準備的', write('先寫每場考試還剩幾天（今天是 {{current_date}}），再依遠近建議今天可以準備什麼，配合空檔。最多五行。', parts(part('考試', '{{exams.text}}'), part('今天的空檔', '{{slots.text}}'))), 'slots'), n('notify', 'notification.send', '通知我', tell('考試倒數', '{{plan.text}}', '#/calendar'), 'plan')
    ] })
  }),
  template({
    id: 'homework', no: 24, title: '作業追蹤', sub: '整理作業截止日期', desc: '每天放學後列出這週要交的作業，過期的排最前面。', group: 'study', icon: 'square-check',
    vars: [V.project('作業放在哪個專案'), V.time('17:00')],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('work', 'tasks.get_pending', '讀取這週要交的', { scope: 'week', projectId: v.project || '' }), n('check', 'logic.if', '如果有要交的', iff('{{work.count}}', 'gt', 0), 'work'), n('notify', 'notification.send', '告訴我', tell('這週有 {{work.count}} 件要交', '{{work.text}}', '#/tasks'), 'check:true')
    ] })
  }),
  template({
    id: 'class-notes', no: 25, title: '課堂整理', sub: '整理課堂筆記', desc: '下課後把今天的課堂筆記整理成重點、名詞解釋和要回家做的事。', about: '行事曆上的課要選「學習」分類，課堂筆記加上「課堂」標籤。', group: 'study', icon: 'notebook-pen',
    vars: [V.tag('課堂'), V.folder()],
    steps: (v) => ({ trigger: { type: 'event.end', category: 'study' }, nodes: [
      n('notes', 'notes.search', '讀取今天的課堂筆記', { tags: [v.tag], days: 1, detail: 'full', limit: 10 }), n('check', 'logic.if', '如果有筆記', iff('{{notes.count}}', 'gt', 0), 'notes'),
      n('tidy', 'ai.generate', '整理重點', write('整理成課堂重點：這堂課在講什麼（一句話）、重點、名詞解釋、還不懂的地方、要做的作業。', parts(part('課程', '{{trigger.title}}'), part('筆記', '{{notes.text}}'))), 'check:true'), n('note', 'note.create', '存成筆記', save(`{{trigger.title}} 重點 ${DAY}`, '{{tidy.text}}', v, { tags: ['課堂重點'] }), 'tidy')
    ] })
  }),
  template({
    id: 'language-weekly', no: 26, title: '語言週報', sub: '統計語言學習進度', desc: '每週統計學了多久、還有幾張卡要複習、寫了哪些語言筆記，並建議下週重點。', group: 'study', icon: 'languages',
    vars: [V.tag('日文', '語言筆記的標籤'), V.day(7), V.time('20:30')],
    steps: (v) => ({ trigger: weekly(v.day, v.time), nodes: [
      n('focus', 'focus.stats', '統計這週的專注時間', { range: 'week' }), n('cards', 'cards.due', '看還要複習的卡片', { limit: 200 }), n('notes', 'notes.search', '讀取這週的語言筆記', { tags: [v.tag], days: 7, limit: 30 }),
      n('report', 'ai.generate', '寫語言週報', write('寫一份語言學習週報：花了多少時間、新學了什麼、哪些卡片還沒複習、下週建議練習的三件事。數字照資料寫。', parts(part('專注時間', '{{focus.text}}'), part('要複習的卡片', '{{cards.text}}'), part('這週的筆記', '{{notes.text}}'))), ['focus', 'cards', 'notes']),
      n('note', 'note.create', '存成筆記', save(`語言週報 ${DAY}`, '{{report.text}}', {}, { tags: ['週報'] }), 'report'), n('notify', 'notification.send', '通知我', tell('語言週報好了', '這週專注 {{focus.minutes}} 分鐘，還有 {{cards.count}} 張要複習', openNote()), 'note')
    ] })
  }),
  template({
    id: 'textbook', no: 27, title: '教材摘要', sub: '從教材提取重點', desc: '匯入 PDF 或文件後，自動寫好重點和名詞解釋。', about: '掃描成圖片的 PDF 讀不到文字，要先做文字辨識。', group: 'study', icon: 'file-text', vars: [V.folder()],
    steps: (v) => ({ trigger: { type: 'file.added', types: ['pdf', 'doc'] }, nodes: [
      n('file', 'file.read', '讀出文件內容', { fileId: '{{trigger.fileId}}' }), n('summary', 'ai.summarize', '抓出重點', { input: '{{file.text}}', length: 'detail' }, 'file'), n('facts', 'ai.extract', '挑出名詞解釋', { input: '{{file.text}}', what: 'facts' }, 'file'),
      n('note', 'note.create', '存成筆記', save('{{trigger.name}} 重點', '## 重點\n{{summary.text}}\n\n## 名詞解釋\n{{facts.text}}', v, { tags: ['教材'] }), ['summary', 'facts']), n('notify', 'notification.send', '通知我', tell('教材重點好了', '{{trigger.name}}', openNote()), 'note')
    ] })
  }),
  template({
    id: 'spaced-review', no: 28, title: '間隔複習', sub: '更新知識卡片複習安排', desc: '每天把要複習的卡片排進第一個空檔，時間到了就會提醒。', group: 'study', icon: 'repeat',
    vars: [deck, V.time('07:00'), V.number('minutes', '一次複習幾分鐘', 25, { min: 5, max: 120 })],
    steps: (v) => ({ trigger: daily(v.time), nodes: [
      n('cards', 'cards.due', '看今天要複習的', { deckId: v.deck || '', limit: 200 }), n('slots', 'calendar.free_slots', '找今天的空檔', { range: 'today', minutes: Number(v.minutes) }), n('check', 'logic.if', '如果要複習而且有空', iff('{{cards.count}}', 'gt', 0, [{ left: '{{slots.count}}', op: 'gt', right: 0 }]), ['cards', 'slots']),
      n('event', 'event.create', '排進行事曆', { title: '複習 {{cards.count}} 張卡片', start: '{{slots.slots[0].startAt}}', end: `${v.minutes} 分鐘後`, category: 'study' }, 'check:true'), n('notify', 'notification.send', '通知我', tell('複習時間排好了', '{{slots.slots[0].startAt | date:"HH:mm"}} 複習 {{cards.count}} 張', '#/calendar'), 'event')
    ] })
  }),
  template({
    id: 'timetable-sync', no: 29, title: '課表同步', sub: '更新電子課表', desc: '每週從學校的 Google 日曆抓課表，寫進芝芝的行事曆，已經有的不會重複。', about: '需要先連接 Google 日曆。學校給的是訂閱網址（.ics）時，到「日曆」的訂閱直接貼上就好，不必用這條。', group: 'study', icon: 'calendar-check',
    vars: [V.link('gcal', '用哪個 Google 日曆'), { id: 'calendar', label: '哪一本日曆', type: 'text', hint: '不填就是主要日曆。' }, V.day(7), V.time('18:00')],
    steps: (v) => ({ mode: 'approval', trigger: weekly(v.day, v.time), nodes: [
      n('classes', 'service.gcal.list_events', '讀取下週的課', { connection: v.link, range: 'next7', calendar: v.calendar || '' }), n('each', 'logic.foreach', '每一堂課', { list: '{{classes.events}}', max: 60 }, 'classes'),
      n('event', 'event.create', '寫進行事曆', { title: '{{item.title}}', start: '{{item.start}}', end: '{{item.end}}', category: 'study', location: '{{item.location | default:""}}', dedupe: 'day' }, [], { parent: 'each' }), n('notify', 'notification.send', '通知我', tell('課表更新好了', '下週有 {{classes.count}} 堂', '#/calendar'), 'each')
    ] })
  }),
  template({
    id: 'make-quiz', no: 30, title: 'AI 出題', sub: '根據選定教材生成練習題', desc: '選一份教材，按一下就出一份練習題，附解答。', group: 'study', icon: 'pencil',
    vars: [{ id: 'file', label: '哪份教材', type: 'file', required: true }, V.number('count', '幾題', 10, { max: 30 }), V.folder()],
    steps: (v) => ({ mode: 'manual', trigger: { type: 'manual' }, nodes: [
      n('file', 'file.read', '讀取教材', { fileId: v.file }), n('quiz', 'ai.quiz', '出練習題', { input: '{{file.text}}', count: Number(v.count) }, 'file'), n('note', 'note.create', '存成筆記', save(`練習題 ${DAY}`, '{{quiz.text}}', v, { tags: ['練習題'] }), 'quiz'), n('notify', 'notification.send', '通知我', tell('練習題出好了', '一共 {{quiz.count}} 題', openNote()), 'note')
    ] })
  })
];

// 學院：課表、作業、考試、語言練習、教材。開機只載入這份設定。
import { defineModule } from '../../core/registry.mjs';
import samples from './samples.mjs';                                                  // 放範例要在同一個復原步驟裡完成，不能等到用時才載入
const str = (description) => ({ type: 'string', description }), num = (description) => ({ type: 'integer', description }), list = (description, items = { type: 'string' }) => ({ type: 'array', description, items }), obj = (properties, required = []) => ({ type: 'object', properties, required });
const lazy = (name) => async (a, c) => (await import('./tools.mjs')).run(name, a, c);
const tool = (name, title, icon, perm, desc, params, more = {}) => ({ name, title, icon, perm, desc, params, match: async (t, c) => (await import('./tools.mjs')).match(name, t, c), run: lazy(name), ...more });
const go = (h) => () => import('../../core/router.mjs').then((m) => m.go(h));
const slot = obj({ day: num('星期幾，1 是星期一、7 是星期日'), from: str('開始時間 HH:mm'), to: str('結束時間 HH:mm'), periods: str('第幾節，例如 3-4；有 from、to 就不用給'), parity: { type: 'string', enum: ['every', 'odd', 'even'], description: '每週、單週、雙週' }, room: str('教室') }, ['day']);
const vars = [{ id: 'course', label: '科目', type: 'text' }, { id: 'topic', label: '今天的主題', type: 'text' }];
const block = (type, content = '', more) => ({ id: 'b_' + Math.random().toString(36).slice(2, 10), type, content, indent: 0, ...more }), h = (t) => block('heading', t, { level: 2 }), p = () => block('paragraph'), li = () => block('bullet'), td = () => block('checkbox', '', { checked: false });

export default defineModule({
  id: 'academy', name: '學院', en: 'Academy', icon: 'graduation-cap', tint: 'taro', group: 'learn', order: 1, base: import.meta.url, desc: '課表、作業、考試、語言與教材', keywords: 'JLPT TOPIK 日文 韓文 英文 考試 作業 課表 錯題 教材 讀書 自習 面試 口說',
  kinds: [
    { kind: 'course', name: '科目', icon: 'graduation-cap', color: 'taro', route: (o) => '#/academy/course/' + o.id, text: (o) => [o.title, o.teacher, o.goal, o.materials].filter(Boolean).join('\n'), sub: (o) => [o.teacher, o.room].filter(Boolean).join('・'), defaults: { teacher: '', room: '', goal: '', materials: '', grades: [], order: 0 } },
    { kind: 'textbook', name: '教材', icon: 'book-open', color: 'sea', route: (o) => '#/academy/read/' + o.id, text: (o) => [o.title, ...(o.parts || []).slice(0, 80).map((x) => x.text + (x.note ? '\n' + x.note : ''))].join('\n'), sub: (o) => `${(o.parts || []).length} 段`, defaults: { parts: [], lang: 'zh', courseId: null, blobId: null, readAt: null } },
    { kind: 'paper', name: '試卷', icon: 'file-check', color: 'caramel', route: (o) => '#/academy/paper/' + o.id, when: (o) => o.doneAt, text: (o) => [o.title, ...(o.questions || []).map((q) => q.q)].join('\n'), sub: (o) => (o.state === 'done' ? `答對 ${o.result?.right ?? 0}／${o.questions?.length || 0}` : `還沒交，共 ${o.questions?.length || 0} 題`), defaults: { questions: [], answers: {}, flags: {}, state: 'open', used: 0 } },
    { kind: 'mistake', name: '錯題', icon: 'rotate-ccw', color: 'strawberry', linkable: false, recent: false, route: () => '#/academy/mistakes', text: (o) => [o.title, o.q?.explain].filter(Boolean).join('\n'), defaults: { state: 'open', step: 0, wrong: 1, due: null } },
    { kind: 'talk', name: '對話練習', icon: 'messages-square', color: 'berry', route: (o) => '#/academy/talk/' + o.id, text: (o) => [o.title, ...(o.lines || []).map((l) => l.text)].join('\n'), sub: (o) => (o.feedback ? '有回饋' : '練到一半'), defaults: { mode: 'talk', lines: [], feedback: null } }
  ],
  commands: [
    { id: 'academy-today', title: '今天要讀什麼', icon: 'graduation-cap', keywords: '讀書 學習 學院', run: go('#/academy') },
    { id: 'academy-timetable', title: '課表', icon: 'table-2', keywords: '上課 教室 節次', run: go('#/academy/timetable') },
    { id: 'academy-exam', title: '考試與錯題', icon: 'file-check', keywords: '模擬考 倒數 錯題本', run: go('#/academy/exams') },
    { id: 'academy-work', title: '新增作業', icon: 'file-text', keywords: '功課 報告', run: () => import('./forms.mjs').then((m) => m.workForm()) },
    { id: 'academy-read', title: '匯入教材', icon: 'book-open', keywords: 'PDF 課文 講解 掃描', run: go('#/academy/read?add=1') },
    { id: 'academy-talk', title: '口語與面試練習', icon: 'messages-square', keywords: '對話 模擬面試 speaking', run: go('#/academy/talk') }
  ],
  tools: [
    tool('add_course', '新增科目', 'graduation-cap', 'create', '新增一門課；給 classes 就一起排進課表（每週固定的日程）。', obj({ title: str('科目名稱'), teacher: str('老師'), room: str('教室'), goal: str('目標'), materials: str('教材'), classes: list('上課時間', slot) }, ['title']), { brief: (a) => `新增科目「${a.title}」${a.classes?.length ? `，每週 ${a.classes.length} 堂` : ''}` }),
    tool('add_assignment', '新增作業', 'file-text', 'create', '記一份作業，可以附上期限和小步驟。', obj({ title: str('作業內容'), course: str('科目名稱'), due: str('期限 YYYY-MM-DD，或「下週三」這種說法'), dueTime: str('幾點前交 HH:mm'), note: str('備註'), steps: list('拆成的小步驟') }, ['title']), { brief: (a) => `作業「${a.title}」${a.due ? `，${a.due} 交` : ''}` }),
    tool('add_exam', '新增考試', 'file-check', 'create', '記一場考試：日期、時間、範圍。會出現在日曆與倒數。', obj({ title: str('考試名稱'), course: str('科目名稱'), date: str('日期 YYYY-MM-DD，或「下週三」'), time: str('開始時間 HH:mm'), place: str('考場'), scope: list('範圍，一項一個') }, ['title', 'date']), { brief: (a) => `考試「${a.title}」，${a.date}` }),
    tool('study_plan', '排讀書計畫', 'calendar-check', 'create', '從考試前一天往回排讀書時段，避開日程。', obj({ exam: str('考試名稱'), minutesPerDay: num('一天讀幾分鐘，預設 45'), days: list('哪幾天讀，1～7', { type: 'integer' }), part: { type: 'string', enum: ['any', 'am', 'pm', 'eve'], description: '早上、下午或晚上' }, scope: list('範圍') }, ['exam']), { preview: lazy('study_plan:preview'), brief: (a) => `排「${a.exam}」的讀書計畫` }),
    tool('make_quiz', '出題', 'list-checks', 'create', '從一則筆記、一份教材或一段文字出題，或從語言題庫抽題，做成一份試卷。', obj({ from: str('筆記或教材的標題、id'), text: str('一段文字'), lang: { type: 'string', enum: ['ja', 'ko', 'en'], description: '語言題庫' }, level: str('級數：N5～N1、1～6、A2～C1'), skill: { type: 'string', enum: ['vocab', 'grammar', 'reading', 'listening'], description: '題型' }, count: num('幾題，預設 10') }), { brief: () => '出一份練習題' }),
    tool('start_exam', '開始考試', 'timer', 'create', '用語言題庫開一份計時的模擬考並打開。', obj({ lang: { type: 'string', enum: ['ja', 'ko', 'en'] }, level: str('級數'), count: num('幾題，預設 20'), minutes: num('幾分鐘，0 是不計時') }, ['lang']), { brief: (a) => `開始${a.level || ''}模擬考` }),
    tool('explain_text', '講解課文', 'book-open-text', 'read', '講解一段外文：意思、句型、單字。沒有模型時只列句型與單字表裡查得到的字。', obj({ text: str('要講解的文字') }, ['text']), { brief: () => '講解這段文字' }),
    tool('change_class', '停課或調課', 'calendar-clock', 'update', '只改某一天的那一堂課：停課、換時間、換教室。', obj({ course: str('科目名稱'), date: str('原本上課的日期'), cancel: { type: 'boolean', description: '這一堂停課' }, newDate: str('改到哪一天'), from: str('新的開始時間 HH:mm'), to: str('新的結束時間 HH:mm'), room: str('新的教室') }, ['course', 'date']), { preview: lazy('change_class:preview'), brief: (a) => `「${a.course}」${a.cancel ? '停課' : '調課'}` }),
    tool('log_grade', '記成績', 'chart-no-axes-column', 'create', '記下一次考試或作業的成績。', obj({ course: str('科目名稱'), title: str('哪一次，例如期中考'), score: { type: 'number', description: '得分' }, max: { type: 'number', description: '滿分，預設 100' }, weight: { type: 'number', description: '佔學期成績的百分比' } }, ['course', 'score']), { brief: (a) => `「${a.course}」${a.title || ''} ${a.score} 分` }),
    tool('today_study', '今天要讀什麼', 'graduation-cap', 'read', '今天的課、要交的作業、最近的考試、要複習的數量，以及上次讀到哪裡。', obj({ date: str('哪一天，預設今天') })),
    tool('study_report', '這一週讀了什麼', 'chart-pie', 'read', '一週的讀書時間、各科分配、完成的作業與試卷。', obj({ date: str('那一週裡的任何一天，預設本週') }))
  ],
  widgets: [
    { id: 'academy-classes', title: '今天的課', desc: '時間、教室，下一堂在哪裡', icon: 'table-2', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.ClassesWidget) },
    { id: 'academy-countdown', title: '考試倒數', desc: '最近的考試還有幾天', icon: 'hourglass', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.CountdownWidget) }
  ],
  templates: [
    { id: 'academy-class-note', title: '課堂筆記', desc: '重點、不懂的、作業', icon: 'notebook-pen', kind: 'note', group: '學習', vars, make: (v) => ({ title: [v.course || '課堂筆記', v.topic].filter(Boolean).join('：'), tags: ['課堂'], blocks: [h('今天的重點'), li(), h('還不懂的'), li(), h('作業與下次要帶的'), td()] }) },
    { id: 'academy-review-note', title: '考前整理', desc: '範圍、公式、容易錯的', icon: 'list-checks', kind: 'note', group: '學習', vars: [{ id: 'exam', label: '哪一場考試', type: 'text' }], make: (v) => ({ title: `${v.exam || '考試'}整理`, tags: ['考試'], blocks: [h('範圍'), td(), h('一定會考的'), li(), h('我常錯的'), li(), h('考前最後看一眼'), p()] }) }
  ],
  samples
});

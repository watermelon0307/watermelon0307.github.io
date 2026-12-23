// 學院：課表、作業、考試、語言練習、教材。開機只載入這份設定。
import { defineModule } from '../../core/registry.mjs';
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
  commands: () => import('./late.mjs').then((m) => m.commands),
  tools: () => import('./late.mjs').then((m) => m.tools),
  widgets: [
    { id: 'academy-classes', title: '今天的課', desc: '時間、教室，下一堂在哪裡', icon: 'table-2', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.ClassesWidget) },
    { id: 'academy-countdown', title: '考試倒數', desc: '最近的考試還有幾天', icon: 'hourglass', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.CountdownWidget) }
  ],
  templates: [
    { id: 'academy-class-note', title: '課堂筆記', desc: '重點、不懂的、作業', icon: 'notebook-pen', kind: 'note', group: '學習', vars, make: (v) => ({ title: [v.course || '課堂筆記', v.topic].filter(Boolean).join('：'), tags: ['課堂'], blocks: [h('今天的重點'), li(), h('還不懂的'), li(), h('作業與下次要帶的'), td()] }) },
    { id: 'academy-review-note', title: '考前整理', desc: '範圍、公式、容易錯的', icon: 'list-checks', kind: 'note', group: '學習', vars: [{ id: 'exam', label: '哪一場考試', type: 'text' }], make: (v) => ({ title: `${v.exam || '考試'}整理`, tags: ['考試'], blocks: [h('範圍'), td(), h('一定會考的'), li(), h('我常錯的'), li(), h('考前最後看一眼'), p()] }) }
  ],
  samples: { load: () => import('./samples.mjs').then((m) => m.default) }
});

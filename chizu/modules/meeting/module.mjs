// 會議：開會前排議程，開會中看時間、隨手記，開會後變成待辦。畫面和規則打開才載。
import { defineModule } from '../../core/registry.mjs';
import { effect } from '../../core/lib.mjs';
import { store, ready } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { wordsOf } from './logic.mjs';
import { say } from './words.mjs';

const S = { type: 'string' }, load = () => import('./tools.mjs'), meeting = { ...S, description: '會議的 id 或名稱；沒給就是正在看的、正在開的、或時間最近的那一場' }, anyLive = () => store.all('meeting', { archived: false }).some((m) => m.state === 'live');
const ITEM = { type: 'object', required: ['title'], properties: { title: S, minutes: { type: 'integer', minimum: 1, maximum: 600, description: '談幾分鐘' }, who: { ...S, description: '誰報告' } } }, ITEMS = { type: 'array', items: ITEM, description: '照順序的議程' };
const tool = (name, title, desc, perm, properties, more = {}) => ({ name, title, desc, perm, icon: 'users-three', keywords: '會議 開會', params: { type: 'object', properties, ...(more.required && { required: more.required }) }, run: async (a, ctx) => (await load())[name](a, ctx), ...more });
// 沒有會議在開的時候，頂端那一顆不用載
let open; const running = new Promise((ok) => { open = ok; });

export default defineModule({
  id: 'meeting', name: '會議', en: 'Meeting', icon: 'users-three', tint: 'sea', group: 'ai', order: 6, base: import.meta.url, desc: '議程、計時、投票、決定與行動事項', keywords: '會議 會議室 開會 議程 會議紀錄 紀要 決議 投票 提問 白板 逐字稿 週會',
  kinds: [{ kind: 'meeting', name: '會議', icon: 'users-three', color: 'sea', route: (o) => '#/meeting/' + o.id, text: wordsOf, defaults: { state: 'plan', people: [], agenda: [], prep: [], entries: [], polls: [], asks: [], recordings: [] } }],
  commands: [
    { id: 'meeting.new', title: '新會議', icon: 'users-three', keywords: '開會 議程 排會議', run: () => go('#/meeting/new') },
    { id: 'meeting.decisions', title: '翻會議的決定', icon: 'gavel', keywords: '決議 為什麼 原因', run: () => go('#/meeting/decisions') }
  ],
  tools: [
    tool('start_meeting', '開始會議', '現在就開一場會議並開始計時；給了 date 就是先排好、放進日曆，不會開始計時。快到時間的那一場會直接打開，不會重複建立。', 'create', { title: S, goal: { ...S, description: '開完要得到什麼' }, agenda: ITEMS, people: { type: 'array', items: S, description: '參加的人的名字' }, date: { ...S, description: 'YYYY-MM-DD；現在就開就不要給' }, start: { ...S, description: 'HH:mm' }, minutes: { type: 'integer', minimum: 5, maximum: 1440, description: '排多久' }, place: S }, { match: (t) => say.start(t), brief: (a) => `${a.date ? '排' : '開始'}會議${a.title ? `「${a.title}」` : ''}` }),
    tool('add_agenda', '加議程', '在一場會議的議程最後面加項目。', 'create', { meeting, items: ITEMS }, { icon: 'list-plus', required: ['items'], match: (t) => say.agenda(t), brief: (a) => `加 ${a.items?.length || 0} 項議程` }),
    tool('record_decision', '記下決定', '把會議做的決定記下來，連同當時的原因。原因沒有說就不要編。', 'create', { meeting, text: { ...S, description: '決定了什麼，一句話' }, why: { ...S, description: '為什麼這樣決定' } }, { icon: 'gavel', required: ['text'], match: (t) => say.decision(t, anyLive()), brief: (a) => `記下決定：${a.text}` }),
    tool('add_action_item', '記下要做的事', '記下會議說好要做的事、誰負責、什麼時候前。task 是 true 才會同時加進待辦。', 'create', { meeting, title: { ...S, description: '要做什麼' }, who: { ...S, description: '負責的人的名字；自己就寫「我」' }, due: { ...S, description: 'YYYY-MM-DD' }, task: { type: 'boolean' } }, { icon: 'circle-check', required: ['title'], match: (t) => say.action(t), brief: (a) => `記下要做的事：${a.title}` }),
    tool('meeting_summary', '會議紀要', '讀一場會議的紀錄：決定、要做的事、投票、沒回答的問題，有錄音的話附逐字稿。只讀，不會改。', 'read', { meeting }, { icon: 'file-text', match: (t) => say.summary(t), brief: () => '整理會議紀要' })
  ],
  widgets: [{ id: 'meeting.next', title: '下一場會議', desc: '什麼時候、還有什麼沒準備', icon: 'users-three', sizes: ['s', 'm'], load: () => import('./widget.mjs') }],
  slots: { status: { load: () => running.then(() => import('./status.mjs')), order: 1 } },
  onBoot() { ready.then(() => { const off = effect(() => { if (anyLive()) { open(); queueMicrotask(() => off()); } }); }); },
  samples: async (ctx) => (await import('./samples.mjs')).addMeetingSamples(ctx)
});

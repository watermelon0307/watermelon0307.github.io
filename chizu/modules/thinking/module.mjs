import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const T = { type: 'string' }, load = () => import('./ways.mjs');
export default defineModule({
  id: 'thinking', name: '思考室', en: 'Thinking', icon: 'lightbulb', tint: 'cheese', group: 'small', order: 25, base: import.meta.url, desc: '換個角度想：六頂帽子、反問、類比', keywords: '腦力激盪 思考 靈感雷達 五個為什麼 第一性原理 心智導圖 決定 想不通',
  // way 用哪一種問法；steps [{ q, a, hat?, more:[{ q, a }] }]；at 停在第幾題；state open 還在想｜done 收成筆記了；tree 是自由發散的一行一個、縮排代表層級
  kinds: [{ kind: 'thought', name: '思考', icon: 'lightbulb', color: 'cheese', route: (o) => (o.noteId && o.state === 'done' ? '#/notes/' + o.noteId : '#/thinking/' + o.id), text: (o) => [o.title, ...(o.steps || []).flatMap((s) => [s.a, ...(s.more || []).map((m) => m.a)]), o.tree, o.gist].filter(Boolean).join('\n'), defaults: { title: '', way: 'why5', steps: [], at: 0, state: 'open', tree: '', gist: '', noteId: null } }],
  tools: [{ name: 'start_thinking', title: '開始想一件事', icon: 'lightbulb', perm: 'create', keywords: '想一想 思考 五個為什麼 六頂帽子 反方 腦力激盪', desc: '使用者要自己把一件事想清楚時，幫他選一種問法並打開。way：why5 五個為什麼（找原因）、hats 六頂帽子（做決定）、first 第一性原理（打掉重想）、invert 反過來想（避開失敗）、ten 十年後看（放不下、猶豫）、against 跟反方說話（檢查想法）、free 自由發散（要很多點子）。問題由畫面一題一題問，不要替他回答。',
    params: { type: 'object', required: ['topic'], properties: { topic: { ...T, description: '要想的事，用使用者的話' }, way: { ...T, enum: ['why5', 'hats', 'first', 'invert', 'ten', 'against', 'free'] } } },
    brief: (a) => `開始想：${a.topic}`, match: async (t) => (await load()).match(t), run: async (a) => (await load()).fromTool(a) }],
  commands: [{ id: 'thinking.new', title: '想一件事', icon: 'lightbulb', keywords: '思考 腦力激盪', run: () => go('#/thinking') }]
});

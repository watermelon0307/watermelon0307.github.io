import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

export default defineModule({
  id: 'thinking', name: '思考室', en: 'Thinking', icon: 'lightbulb', tint: 'cheese', group: 'small', order: 25, base: import.meta.url, desc: '換個角度想：六頂帽子、反問、類比', keywords: '腦力激盪 思考 靈感雷達 五個為什麼 第一性原理 心智導圖 決定 想不通',
  // way 用哪一種問法；steps [{ q, a, hat?, more:[{ q, a }] }]；at 停在第幾題；state open 還在想｜done 收成筆記了；tree 是自由發散的一行一個、縮排代表層級
  kinds: [{ kind: 'thought', name: '思考', icon: 'lightbulb', color: 'cheese', route: (o) => (o.noteId && o.state === 'done' ? '#/notes/' + o.noteId : '#/thinking/' + o.id), text: (o) => [o.title, ...(o.steps || []).flatMap((s) => [s.a, ...(s.more || []).map((m) => m.a)]), o.tree, o.gist].filter(Boolean).join('\n'), defaults: { title: '', way: 'why5', steps: [], at: 0, state: 'open', tree: '', gist: '', noteId: null } }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'thinking.new', title: '想一件事', icon: 'lightbulb', keywords: '思考 腦力激盪', run: () => go('#/thinking') }]
});

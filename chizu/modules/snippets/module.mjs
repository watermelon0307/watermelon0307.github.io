// 程式碼筆記：常用的片段和指令。開機只載入這份設定。
import { defineModule } from '../../core/registry.mjs';

const cmds = (l) => (Array.isArray(l) ? l : []).map((c) => [c?.cmd, c?.say].filter(Boolean).join(' ')).join('\n');
const D = () => import('./data.mjs'), M = () => import('./make.mjs');

export default defineModule({
  id: 'snippets', name: '程式碼筆記', en: 'Snippets', icon: 'code', tint: 'sea', group: 'make', order: 8, base: import.meta.url, desc: '常用的程式碼和指令：找得到、填好就能貼', keywords: 'code 程式 片段 snippet 指令 終端機 terminal gist',
  kinds: [{ kind: 'snippet', name: '程式碼片段', icon: 'code', color: 'sea', route: (o) => '#/snippets/' + o.id, text: (o) => [o.title, o.note, o.code, cmds(o.cmds), ...(o.tags || [])].filter(Boolean).join('\n'), sub: (o) => o.note || (o.type === 'set' ? cmds(o.cmds) : String(o.code || '')).trim().split('\n')[0].slice(0, 80), defaults: { type: 'code', lang: '', code: '', note: '', cmds: [], blanks: [], vals: {}, gist: null, used: 0, usedAt: null } }],
  commands: [
    { id: 'snippets.new', title: '新增程式碼片段', icon: 'code', keywords: 'snippet 指令 存程式', run: () => M().then((m) => m.openNew()) },
    { id: 'snippets.gist', title: '從 Gist 拿程式碼', icon: 'cloud-download', keywords: 'github gist 匯入', run: () => import('./gist-sheet.mjs').then((m) => m.openImport()) }
  ],
  // 在搜尋列打片段的名字就能直接複製，不用先進到這一頁
  finders: [{ id: 'snippets', title: '複製程式碼', order: 9, run: (q) => D().then((m) => m.quick(q)) }],
  tools: () => import('./tools.mjs').then((m) => m.list),
  widgets: [{ id: 'snippets.quick', title: '常用程式碼', desc: '最近用過的片段，按一下就複製', icon: 'code', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.Quick) }],
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});

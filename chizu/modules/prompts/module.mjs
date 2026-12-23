import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';

const L = () => import('./logic.mjs');

export default defineModule({
  id: 'prompts', name: '提示詞庫', en: 'Prompts', icon: 'quotes', tint: 'cheese', group: 'small', order: 7, base: import.meta.url, desc: '常用的說法、空格與版本', keywords: 'prompt 咒語 指令 範本 圖像 影片',
  kinds: [{ kind: 'prompt', name: '提示詞', icon: 'quotes', color: 'cheese', route: (o) => '#/prompts/' + o.id, text: (o) => [o.title, o.desc, o.body, o.neg, ...(o.tags || [])].filter(Boolean).join('\n'), sub: (o) => o.desc || String(o.body || '').replace(/\s+/g, ' ').slice(0, 60), defaults: { desc: '', body: '', cat: 'other', tags: [], fav: false } }],
  commands: [
    { id: 'prompts.use', title: '用提示詞', icon: 'quotes', keywords: '叫出 填空 常用 範本', run: async (ctx) => (await import('./pick.mjs')).openPick({ insert: ctx?.insert }) },
    { id: 'prompts.new', title: '新增提示詞', icon: 'pencil-line', keywords: '寫 prompt', run: () => go('#/prompts/new') },
    { id: 'prompts.import', title: '匯入提示詞', icon: 'upload', keywords: '檔案 JSON CSV Markdown', run: async () => { go('#/prompts'); (await import('./io.mjs')).importFiles((id) => go('#/prompts/' + id)); } }
  ],
  // 在搜尋列打提示詞的名字：直接填空格送出，不用先進到這一頁
  finders: [{ id: 'prompts', title: '用提示詞', order: 8, run: async (q) => { const t = q.trim(); if (t.length < 2) return []; const { search, catOf } = await L(); return search(t, { limit: 4 }).filter((p) => has(p.title, t)).map((p) => ({ id: 'use-' + p.id, icon: catOf(p.cat).icon, title: p.title, sub: '填空格後送給芝芝', run: async () => (await import('./pick.mjs')).openPick({ id: p.id }) })); } }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  samples: { load: async () => { const { STARTERS } = await import('./starters.mjs'); return ({ create }) => STARTERS.forEach((d, i) => create('prompt', { ...structuredClone(d), fav: i === 0 || i === 4 })); } }
});

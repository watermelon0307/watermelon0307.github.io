import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), L = () => import('./logic.mjs'), find = async (key) => { const o = (await L()).findPrompt(key); if (!o) throw new Error(`提示詞庫裡找不到「${key}」。可以先用「找提示詞」看看有哪些`); return o; };
const unquote = (t) => String(t || '').trim().replace(/^[「『"“]|[」』"”]$/g, '').trim();
const brief = async (p) => { const { holes, catOf } = await L(); return { id: p.id, 名稱: p.title, 說明: p.desc || undefined, 分類: catOf(p.cat).name, 空格: holes(p.body, p.neg || '', p.params || '').map((h) => h.name), 收藏: p.fav || undefined }; };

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
  tools: [
    { name: 'search_prompts', title: '找提示詞', perm: 'read', icon: 'quotes', keywords: 'prompt 範本 咒語', desc: '在使用者的提示詞庫裡找。不填關鍵字就列出最近用的。找到之後用 use_prompt 填好空格來用。', params: { type: 'object', properties: { query: S('關鍵字'), category: S('分類', { description: '寫作、整理、學習、程式、圖像、影片、模型設定、其他，或使用者自己的分類' }), limit: { type: 'integer', title: '幾份', minimum: 1, maximum: 50, default: 10 } } },
      match: (t) => { const s = t.trim(), a = /^(?:幫我)?(?:找|搜尋|查)(?:一下)?(?:有沒有)?(.{1,20}?)的?提示詞[？?。]?$/.exec(s); if (a) return { args: { query: unquote(a[1]).replace(/^(?:關於|有關)/, '') }, score: 0.86 }; return /^(?:看|打開|列出)?(?:我的)?提示詞(?:庫)?(?:裡?有(?:什麼|哪些))?[？?。]?$/.test(s) ? { args: {}, score: 0.8 } : null; },
      async run({ query = '', category, limit = 10 }) { const { search, cats } = await L(), cat = category && cats().find((c) => c.id === category || c.name === category)?.id; if (category && !cat) throw new Error(`沒有「${category}」這個分類。現在有：${cats().map((c) => c.name).join('、')}`); const l = search(query, { cat, limit }); return { message: l.length ? `找到 ${l.length} 份提示詞` : '沒有找到提示詞', ids: l.map((p) => p.id), open: '#/prompts', data: await Promise.all(l.map(brief)) }; } },
    { name: 'use_prompt', title: '用提示詞', perm: 'read', icon: 'quotes', desc: '把一份提示詞填好空格，回傳可以照著做的完整文字。有空格沒填時會列出來，先問使用者再繼續。', params: { type: 'object', required: ['prompt'], properties: { prompt: S('提示詞的編號或名稱'), values: { type: 'object', title: '空格要填什麼', description: '例如 {"主題":"黑洞","語氣":"輕鬆"}' } } },
      match: (t) => { const m = /^(?:用|套用|叫出)提示詞[：: ]?(.{1,40})$/.exec(t.trim()); return m ? { args: { prompt: unquote(m[1]) }, score: 0.9 } : null; },
      async run({ prompt, values = {} }) { const { holes, finalText, used } = await L(), p = await find(prompt), need = holes(p.body, p.neg || '', p.params || '').filter((h) => !values[h.name] && !h.value).map((h) => h.name); used(p.id); return { message: need.length ? `「${p.title}」還要填：${need.join('、')}` : `已填好「${p.title}」`, ids: [p.id], open: '#/prompts/' + p.id, data: { 文字: finalText(p, values), 還沒填: need } }; } },
    { name: 'save_prompt', title: '存成提示詞', perm: 'create', icon: 'quotes', keywords: '新增 prompt 範本', desc: '把一段好用的提示詞存進提示詞庫。會變的地方寫成 {{名稱}}，可以選的寫 {{語氣|輕鬆、正式}}。', params: { type: 'object', required: ['body'], properties: { title: S('名稱'), body: S('內容'), desc: S('一句說明'), category: S('分類'), tags: { type: 'array', items: { type: 'string' }, title: '標籤' }, negative: S('不要出現的（圖像、影片）') } }, brief: (a) => a.title || String(a.body || '').slice(0, 40),
      match: (t) => { const m = /^(?:幫我)?(?:把這段)?(?:存成|記成|新增|加一份)提示詞[：:]\s*([\s\S]{4,})$/.exec(t.trim()); return m ? { args: { body: m[1].trim() }, score: 0.92 } : null; },
      async run(a) { const { createPrompt, cats, addCat } = await L(), cat = a.category ? cats().find((c) => c.name === a.category || c.id === a.category)?.id || addCat(a.category) : 'other', o = createPrompt({ title: a.title, body: a.body, desc: a.desc || '', cat, tags: a.tags || [], neg: a.negative || '' }); return { message: `存成提示詞「${o.title}」`, ids: [o.id], open: '#/prompts/' + o.id }; } },
    { name: 'update_prompt', title: '改提示詞', perm: 'update', icon: 'quotes', desc: '修改一份提示詞，舊的內容會留在版本紀錄。', params: { type: 'object', required: ['prompt', 'body'], properties: { prompt: S('提示詞的編號或名稱'), body: S('新的內容'), title: S('新的名稱'), note: S('這次改了什麼') } },
      async preview({ prompt, body, title }) { const p = await find(prompt); return { changes: [...(title && title !== p.title ? [{ title: p.title, field: '名稱', from: p.title, to: title }] : []), { title: p.title, field: '內容', from: p.body, to: body }] }; },
      async run({ prompt, body, title, note }) { const p = await find(prompt), { savePrompt } = await L(); await savePrompt(p.id, { body, ...(title ? { title } : {}) }, note || '芝芝改的'); return { message: `改好「${title || p.title}」了，舊的留在版本紀錄`, ids: [p.id], open: '#/prompts/' + p.id }; } }
  ],
  samples: { load: async () => { const { STARTERS } = await import('./starters.mjs'); return ({ create }) => STARTERS.forEach((d, i) => create('prompt', { ...structuredClone(d), fav: i === 0 || i === 4 })); } }
});

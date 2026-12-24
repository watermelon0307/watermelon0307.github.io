import { defineModule, titleOf, routeOf } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';

const S = (title, description) => ({ type: 'string', title, ...(description && { description }) }), low = (s) => String(s || '').trim().toLowerCase();
const all = async () => { const [d, p] = await Promise.all([import('./data.mjs'), import('./packs.mjs')]); return { d, list: [...d.mine(), ...p.ready()], build: p.build }; };
const pick = (list, q) => { const s = low(q); return list.find((t) => t.id === q) || list.find((t) => low(t.title) === s) || (s.length > 1 && list.find((t) => low(t.title).includes(s) || s.includes(low(t.title)))) || null; };
const thing = (q, kinds) => { const s = low(q), l = store.everything().filter((o) => kinds.has(o.kind)); return l.find((o) => o.id === q) || l.find((o) => low(titleOf(o)) === s) || (s.length > 1 && l.find((o) => low(titleOf(o)).includes(s))) || null; };
export default defineModule({
  id: 'templates', name: '模板工廠', en: 'Templates', icon: 'stamp', tint: 'cheese', group: 'system', order: 8, base: import.meta.url, desc: '把任何頁面存成模板，下次直接用', keywords: '模板 範本 重複使用 套用 樣板',
  kinds: [{ kind: 'template', name: '模板', icon: 'stamp', color: 'cheese', linkable: false, shared: true, route: () => '#/templates', text: (o) => [o.title, o.desc].join('\n'), sub: (o) => o.desc || '', defaults: { desc: '', of: 'note', root: null, items: [], base: null, uses: 0, usedAt: null } }],
  tools: [
    { name: 'list_templates', title: '看模板', perm: 'read', keywords: '模板 範本', desc: '列出可以用的模板（自己的和現成的）和裡面有什麼。', params: { type: 'object', properties: {} }, match: (t) => (/^(有(什麼|哪些)|看|列出)(我的)?(模板|範本)/.test(t.trim()) ? { args: {}, score: 0.93 } : null), async run() { const { d, list, build } = await all(), l = list.map((t) => (t.items ? t : build(t))); return { message: `有這些模板：\n${l.map((t) => `- ${t.title}：${d.sumOf(t)}`).join('\n')}`, data: l.map((t) => ({ id: t.id, 名字: t.title, 說明: t.desc, 空格: d.blanks(t.items).map((b) => b.name) })), open: '#/templates' }; } },
    { name: 'use_template', title: '用模板', icon: 'stamp', perm: 'create', keywords: '套用模板 照範本 再做一份', desc: '照一個模板做出新的筆記、專案、資料夾…。values 是要填進空格的字，date 是從哪天開始。先用 list_templates 看有哪些和空格的名字。', params: { type: 'object', required: ['template'], properties: { template: S('哪個模板', '名字或編號'), title: S('新的名字'), date: S('從哪天開始', 'YYYY-MM-DD'), values: { type: 'object', title: '填進空格的字', additionalProperties: { type: 'string' } } } }, brief: (a) => [a.template, a.title].filter(Boolean).join('・'),
      async match(t) { const m = /^(?:幫我)?(?:用|套用|照)「?(.+?)」?(?:的)?(?:模板|範本)(?:做|開|寫|建)?(?:一份|一個|一篇)?\s*[：:，,]?\s*(.*)$/.exec(t.trim()); if (!m) return null; const { list } = await all(), x = pick(list, m[1]); return x ? { args: { template: x.id, ...(m[2] && { title: m[2].replace(/[。.]$/, '') }) }, score: 0.95 } : null; },
      async run(a) { const { d, list, build } = await all(), x = pick(list, a.template); if (!x) throw new Error(`沒有「${a.template}」這個模板`); const t = x.items ? x : build(x); if (a.date && !/^\d{4}-\d{2}-\d{2}$/.test(a.date)) throw new Error('日期要寫成 2026-01-31 這樣'); const o = d.use(t, { title: a.title, date: a.date, values: a.values || {} }); return { message: `用「${t.title}」做好了：${d.sumOf(t)}`, ids: [o.id], open: routeOf(o) }; } },
    { name: 'save_template', title: '存成模板', icon: 'stamp', perm: 'create', keywords: '做成範本 存模板', desc: '把一個現有的筆記、專案、資料夾、習慣…存成模板，連裡面的東西。', params: { type: 'object', required: ['target'], properties: { target: S('哪一個', '名字或編號'), name: S('模板的名字') } }, brief: (a) => a.name || a.target,
      async match(t) { const m = /^(?:幫我)?把「?(.+?)」?(?:存成|做成|變成)(?:一個)?(?:模板|範本)[。.]?$/.exec(t.trim()); if (!m) return null; const { d } = await all(), o = thing(m[1], d.CAN); return o ? { args: { target: o.id }, score: 0.96 } : null; },
      async run(a) { const { d } = await all(), o = thing(a.target, d.CAN); if (!d.canMake(o)) throw new Error(`找不到可以存的「${a.target}」`); const t = d.saveAs(o, { title: a.name }); return { message: `存成模板「${t.title}」了：${d.sumOf(t)}`, ids: [t.id], open: '#/templates' }; } }
  ],
  commands: [{ id: 'templates.open', title: '用模板開始', icon: 'stamp', keywords: '範本 套用', run: () => go('#/templates') }]
});

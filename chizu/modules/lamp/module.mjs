// 閱讀燈：只亮著正在看的那一小塊。書、筆記、存下來的網頁、貼上的文字都能讀。
import { defineModule } from '../../core/registry.mjs';
export default defineModule({
  id: 'lamp', name: '閱讀燈', en: 'Lamp', icon: 'lamp', tint: 'cheese', group: 'small', order: 10, base: import.meta.url, desc: '只剩文字的閱讀畫面', keywords: '專注閱讀 夜讀 速讀 閱讀尺',
  commands: [{ id: 'lamp-paste', title: '用閱讀燈讀剪貼簿的文字', icon: 'lamp', keywords: '貼上 專心讀', run: () => import('./view.mjs').then((m) => m.pasteIn(true)) }],
  tools: [{ name: 'open_lamp', title: '用閱讀燈打開', icon: 'lamp', perm: 'read', keywords: '專心讀 夜讀', desc: '用閱讀燈打開一本書、一篇筆記或存下來的網頁：只亮正在讀的那一段。', params: { type: 'object', properties: { id: { type: 'string', description: '物件編號；不寫就接著讀上次那一本' }, mode: { type: 'string', enum: ['para', 'line', 'ruler', 'phrase'], description: '一段、一行、閱讀尺、詞組' } } }, match: (t) => (/^(?:打開|用|開)閱讀燈/.test(t.trim()) ? { args: {}, score: .9 } : null),
    run: async ({ id, mode }) => { const { store } = await import('../../core/store.mjs'), { settings } = await import('../../core/settings.mjs'), { titleOf } = await import('../../core/registry.mjs'), o = id ? store.peek(id) : store.all('book').filter((b) => b.readAt).sort((a, b) => (a.readAt < b.readAt ? 1 : -1))[0]; if (id && !o) throw new Error('找不到要讀的東西。'); if (mode) settings.set('lamp.mode', mode); return { message: o ? `用閱讀燈打開《${titleOf(o)}》` : '打開閱讀燈', ids: o ? [o.id] : [], open: o ? `#/lamp/read?id=${o.id}` : '#/lamp' }; } }]
});

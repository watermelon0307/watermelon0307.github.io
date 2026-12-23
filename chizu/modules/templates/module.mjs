import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';

const text = (o) => [o.title, o.desc, (o.tags || []).join(' ')].filter(Boolean).join('\n');
export default defineModule({
  id: 'templates', name: '模板工廠', en: 'Templates', icon: 'stamp', tint: 'cheese', group: 'system', order: 8, base: import.meta.url, desc: '把任何頁面存成模板，下次直接用', keywords: '模板 範本 樣板 套用 template 工坊',
  kinds: [{ kind: 'template', name: '模板', icon: 'stamp', color: 'cheese', route: (o) => '#/templates/' + o.id, text, sub: (o) => o.desc || '', linkable: false, recent: false, defaults: { desc: '', type: 'page', tags: [], vars: [], body: {}, files: {}, from: null } }],
  commands: [{ id: 'templates.find', title: '找模板', icon: 'stamp', keywords: '範本 樣板', run: () => go('#/templates') }, { id: 'templates.make', title: '做一份模板', icon: 'stamp', keywords: '存成模板 範本', run: () => go('#/templates/make') }],
  tools: () => import('./tools.mjs').then((m) => m.list),
  slots: { 'object.menu': { order: 60, item: (o) => { const type = { note: 'page', collection: 'database', persona: 'agent', journal: 'journal', form: 'form', app: 'app', space: 'space' }[o?.kind]; return type && !o.secret && !o.locked ? { label: '存成模板', icon: 'stamp', run: () => go(`#/templates/make?type=${type}&id=${o.id}`) } : null; } } },
  load: () => import('./view.mjs')
});

// 應用中心：所有功能的入口。排法在 tree.mjs，畫面在 view.mjs；這裡只有輕的部分（最近用過、精簡模式、工具）。
import { defineModule, modules, isOn, setOn, moduleList } from '../../core/registry.mjs';
import { effect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { route, go } from '../../core/router.mjs';

export const recents = () => settings.get('apps.recent', []).filter((id) => modules.has(id) && isOn(id) && id !== 'apps');
export const SIMPLE = ['today', 'inbox', 'tasks', 'calendar', 'notes', 'chat', 'apps', 'settings', 'themes', 'sync'];   // 精簡模式留下的
export const isSimple = () => moduleList().every((m) => m.required || SIMPLE.includes(m.id) === isOn(m.id));
export function simple(on) { if (on) { settings.set('modules.back', settings.peek('modules.off', [])); settings.set('modules.off', [...modules.values()].filter((m) => !m.required && !SIMPLE.includes(m.id)).map((m) => m.id)); } else { settings.set('modules.off', settings.peek('modules.back', [])); settings.set('modules.back', undefined); } }

defineModule({
  id: 'apps', name: '應用中心', short: '應用', en: 'Apps', icon: 'squares-four', group: 'system', order: 1, required: true, base: import.meta.url, desc: '所有功能的入口，用不到的可以收起來',
  commands: [
    { id: 'apps', title: '應用中心', icon: 'squares-four', keywords: '全部功能 模組 清單', run: () => go('#/apps') },
    { id: 'simple', title: '精簡模式：只留每天會用的', icon: 'minus-circle', keywords: '收起 關閉 模組 簡單', run: () => { simple(!isSimple()); go('#/apps'); } }
  ],
  tools: [
    { name: 'arrange_apps', title: '整理應用中心', icon: 'layout-grid', perm: 'update', desc: '改應用中心的排列方式（圖示、清單、卡片），或把幾個功能收進同一個資料夾。', keywords: '應用 排列 資料夾', params: { type: 'object', properties: { view: { type: 'string', enum: ['icon', 'list', 'card'] }, folder: { type: 'string', description: '資料夾名稱' }, apps: { type: 'array', items: { type: 'string' }, description: '要放進去的功能名稱或 id' } } },
      brief: (a) => (a.folder ? `把${(a.apps || []).join('、')}放進「${a.folder}」` : '更換應用中心的排列'), preview: (a) => (a.folder ? `應用中心會多一個「${a.folder}」資料夾：${(a.apps || []).join('、')}` : '更換應用中心的排列'),
      async run({ view, folder, apps = [] }) { const T = await import('./tree.mjs'), { entries } = await import('../../core/entries.mjs'), say = []; if (view) { T.setView(view); say.push(`排列改成${T.VIEWS.find((v) => v.v === view).label}`); } if (folder) { const l = entries(), ids = apps.map((n) => l.find((e) => e.id === n || e.name === n || e.short === n) || l.find((e) => e.name.includes(n))).filter(Boolean).map((e) => e.id); if (!ids.length) throw new Error('沒有找到這些功能'); T.newFolder(folder, ids); say.push(`${ids.length} 個功能放進「${folder}」`); } if (!say.length) throw new Error('要說排列方式，或資料夾名稱和功能'); return { message: say.join('，'), open: '#/apps' }; } },
    { name: 'list_features', title: '看有哪些功能', desc: '列出芝芝有哪些功能模組、目前開著還是收起來。使用者問「你能做什麼」「有沒有某功能」時用。', perm: 'read', quiet: true, params: { type: 'object', properties: { query: { type: 'string', description: '關鍵字，可省略' } } }, run: ({ query = '' }) => { const q = query.trim(), l = moduleList().filter((m) => !q || (m.name + m.desc + (m.keywords || '')).includes(q)); return { message: l.length ? `${l.length} 個功能` : `沒有找到「${q}」相關的功能`, data: l.map((m) => ({ id: m.id, name: m.name, desc: m.desc, on: isOn(m.id), open: '#/' + m.id })) }; } },
    { name: 'toggle_feature', title: '打開或收起功能', desc: '打開或收起一個功能模組。收起來只是不顯示，資料不會刪除。', perm: 'update', params: { type: 'object', required: ['id', 'on'], properties: { id: { type: 'string', description: 'list_features 給的 id' }, on: { type: 'boolean' } } }, brief: (a) => `${a.on ? '打開' : '收起'}「${modules.get(a.id)?.name || a.id}」`, preview: (a) => `${a.on ? '打開' : '收起'}「${modules.get(a.id)?.name || a.id}」。資料不受影響。`, run: ({ id, on }) => { const m = modules.get(id); if (!m) throw new Error('沒有這個功能'); if (m.required && !on) throw new Error(`「${m.name}」是芝芝運作需要的，不能收起來`); setOn(id, on); return { message: `已${on ? '打開' : '收起'}「${m.name}」` }; } }
  ],
  onBoot() { effect(() => { const id = route.value.id; if (id === 'apps' || !modules.has(id)) return; const l = settings.peek('apps.recent', []); if (l[0] !== id) settings.set('apps.recent', [id, ...l.filter((x) => x !== id)].slice(0, 8)); }); }
});

// 全部功能：所有模組的入口，也在這裡決定要留哪些、收起哪些。
import { defineModule, modules, isOn, moduleList } from '../../core/registry.mjs';
import { effect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { route, go } from '../../core/router.mjs';

export const recents = () => settings.get('apps.recent', []).filter((id) => modules.has(id) && isOn(id) && id !== 'apps');
export const SIMPLE = ['today', 'inbox', 'tasks', 'calendar', 'notes', 'chat', 'apps', 'settings', 'themes', 'sync'];   // 精簡模式留下的
export const isSimple = () => moduleList().every((m) => m.required || SIMPLE.includes(m.id) === isOn(m.id));
export function simple(on) { if (on) { settings.set('modules.back', settings.peek('modules.off', [])); settings.set('modules.off', [...modules.values()].filter((m) => !m.required && !SIMPLE.includes(m.id)).map((m) => m.id)); } else { settings.set('modules.off', settings.peek('modules.back', [])); settings.set('modules.back', undefined); } }

defineModule({
  id: 'apps', name: '全部功能', en: 'All apps', icon: 'squares-four', group: 'system', order: 1, required: true, noNav: true, base: import.meta.url, desc: '所有功能的入口，用不到的可以收起來',
  commands: [
    { id: 'apps', title: '全部功能', icon: 'squares-four', keywords: '應用中心 模組 清單', run: () => go('#/apps') },
    { id: 'simple', title: '精簡模式：只留每天會用的', icon: 'minus-circle', keywords: '收起 關閉 模組 簡單', run: () => { simple(!isSimple()); go('#/apps'); } }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  onBoot() { effect(() => { const id = route.value.id; if (id === 'apps' || !modules.has(id)) return; const l = settings.peek('apps.recent', []); if (l[0] !== id) settings.set('apps.recent', [id, ...l.filter((x) => x !== id)].slice(0, 8)); }); }
});

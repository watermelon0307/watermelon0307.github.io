import { defineModule } from '../../core/registry.mjs';
import { boot } from './boot.mjs';

const switcher = () => import('./switcher.mjs');
export default defineModule({
  id: 'spaces', name: '空間與情境', en: 'Spaces', icon: 'door-open', tint: 'taro', group: 'core', order: 11, base: import.meta.url, desc: '學習、創作、生活各有一間房，一鍵回到當時的樣子', keywords: '工作區 情境模式 上課 會議',
  tools: () => Promise.all([import('./late.mjs'), import('./panes.mjs')]).then(([m, p]) => [...m.tools, p.paneTool]),
  commands: () => import('./late.mjs').then((m) => m.commands),
  finders: [{ id: 'spaces', title: '空間與情境', order: 8, run: async (q) => { const t = q.trim(); if (!t) return []; const [{ spaces }, { contexts, start }, { has }] = await Promise.all([import('./space.mjs'), import('./context.mjs'), import('../../core/find.mjs')]), own = spaces().filter((s) => !s.first && has(s.title, t)).map((s) => ({ id: s.id, icon: s.icon, title: `去「${s.title}」空間`, run: () => switcher().then((m) => m.enter(s.id)) })); return [...own, ...contexts().filter((c) => c.custom && has(c.title, t)).map((c) => ({ id: c.id, icon: c.icon, title: `開始「${c.title}」情境`, run: () => start(c.id) }))].slice(0, 5); } }],
  slots: { nav: { load: switcher, order: 1 }, overlay: { load: () => import('./strip.mjs'), order: 4 }, status: { load: () => import('./strip.mjs').then((m) => ({ default: m.Status })), order: 6 }, pins: { load: () => import('./strip.mjs').then((m) => ({ default: m.Side })), order: 0.5 } },
  onBoot: boot
});

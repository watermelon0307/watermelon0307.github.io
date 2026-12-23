// 一打開就要在的：鎖著的先遮起來、在空間裡新增的東西記得放哪裡、情境的每分鐘檢查。
import { effect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { kindInfo } from '../../core/registry.mjs';
import { route } from '../../core/router.mjs';
import { spaceOf, seen, switchTo } from './space.mjs';
import { reveil, shutAll, isShut, lockAfter } from './guard.mjs';
import { tick, hasRules, now, strip } from './context.mjs';

const OUTSIDE = new Set(['sync', 'import', 'remote', 'flow', 'sample', 'restore', 'chizu']), NEVER = new Set(['space', 'calendar', 'session', 'chat', 'flow', 'run']);
/** 自己或芝芝在空間裡新增的，記上是哪個空間；有設定預設位置的順便放過去 */
function settle({ type, source, changes }) {
  if (type !== 'change') return void (store.all('space').some((s) => s.lock) && reveil());
  if (changes.some((c) => ['folder', 'project', 'space'].includes((c.after || c.before).kind)) && store.all('space').some((s) => s.lock)) reveil();
  const s = spaceOf(settings.peek('space', null)); if (!s || OUTSIDE.has(source)) return;
  for (const { before, after: o } of changes) {
    if (before || !o || o.spaceId || o.sample || o.deletedAt || NEVER.has(o.kind) || kindInfo(o.kind).linkable === false) continue; const p = { spaceId: s.id }, h = s.home || {};
    if (h.folderId && o.kind === 'note' && !o.folderId && live(h.folderId)) p.folderId = h.folderId; if (h.projectId && o.kind === 'task' && !o.projectId && !o.parentId && live(h.projectId)) p.projectId = h.projectId;
    store.update(o.id, p, { undo: false, keepTime: true, source: 'chizu' });
  }
}
const live = (id) => { const o = store.peek(id); return o && !o.deletedAt; };
/** 鎖上的時候人還在那一間：先回平常並說一聲，不然畫面是空的，新記的東西也會馬上看不到 */
async function stepOut() {
  const s = spaceOf(settings.peek('space', null)); if (!isShut(s)) return; await switchTo(null, { say: false });
  strip.value = { icon: 'lock-keyhole', title: `「${s.title}」鎖上了`, text: '先回到平常的樣子', action: { label: '打開', run: () => import('./switcher.mjs').then((m) => m.enter(s.id)) } };
}

export function boot() {
  const id = settings.peek('space', null); if (id && !spaceOf(id)) settings.set('space', null);
  if (store.all('space').some((s) => s.lock)) reveil();
  store.on(settle); effect(() => seen(route.value.hash)); const out = () => stepOut().catch((e) => console.warn('沒有回到平常', e)); out();
  let away = 0; document.addEventListener('visibilitychange', () => { if (document.hidden) { away = Date.now(); return; } const after = lockAfter(); if (after >= 0 && away && Date.now() - away >= after * 60000) { shutAll(); out(); } look(); });
  const look = () => { if (now() || hasRules()) tick().catch((e) => console.warn('情境檢查沒有完成', e)); }; setInterval(look, 30000); setTimeout(look, 1500);
}

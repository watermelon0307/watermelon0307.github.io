// 一面牆的畫面：整格都是牆。上面是牆的名字，下面那一條永遠是「現在能做的事」。
import { html, useRef, useState, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { Icon, Guard, menu, useDrop, useHotkey, cx, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane, useBare } from '../../core/router.mjs';
import { usePlace } from '../../ai/context.mjs';
import { WallSession } from './session.mjs';
import { notesOn } from './data.mjs';
import { TopBar, BottomBar } from './bars.mjs';
import { noteMenu, blankMenu } from './menus.mjs';
import { pageKeys } from '../../canvas/page.mjs';

/** 空的牆：一張還沒寫的紙，點下去就寫 */
function First({ s }) { s.rev.value; s.editing.value; const empty = !s.surface.getDoc().nodes.length; return empty && !s.editing.value ? html`<button type="button" class="sw-first cv-ui" onClick=${() => s.write(s.centre())}><${Icon} n="plus" size=${26} /><b>寫第一張</b><span>之後在牆上點兩下就能寫</span></button>` : null; }
export function Wall({ id, at, fresh }) {
  const pane = usePane(), small = pane.size === 'narrow', wall = store.get(id), host = useRef(), wrap = useRef(), [s, set] = useState(null);
  useLayoutEffect(() => {
    const now = new WallSession(id); now.lookNow = wall.look; now.insets = { top: 62, bottom: 92, left: 12, right: 12 };
    now.mount(host.current, { insets: now.insets, page: pageKeys(host.current), onContext: (e) => { if (now.trial.peek()) return; const at = { x: e.clientX, y: e.clientY }; menu(at, e.ids?.length || e.edges?.length ? noteMenu(now) : blankMenu(now, { x: e.x, y: e.y })); } }); set(now); window.__wall = now;     // 測試用
    return () => { set(null); now.destroy(); };
  }, [id]);
  useBare(small && pane.id === 'main'); usePlace({ title: titleOf(wall), ids: [id], text: () => notesOn(wall).slice(0, 80).map((o) => `- ${titleOf(o)}`).join('\n') });
  // 網址指到某一張：走過去。外面（日曆、搜尋、筆記）連進來都走這裡。at=all 是剛整理完，要看得到全部
  useEffect(() => { if (!s) return; if (at === 'all') s.surface.fit(undefined, { maxZoom: 1 }); else if (at && s.surface.node(at)) s.show(at); if (fresh) { s.write(); pane.go('#/sticky/' + id, { replace: true }); } }, [s, at, fresh]);
  useEffect(() => { if (!s || !settings.get('sticky.map', true) || pane.size !== 'wide') return undefined; const m = s.surface.minimap({ corner: 'bottom-right', width: 156, height: 104 }); return () => m.destroy(); }, [s, pane.size, settings.get('sticky.map', true)]);
  useDrop(wrap, { accept: (d) => !!s && d?.type === 'object' && !(d.ids || []).every((i) => store.peek(i)?.kind === 'wall'), onDrop: (d, p) => takeIn(s, d.ids || [], s.surface.clientToWorld(p.clientX, p.clientY)) });
  useHotkey('mod+f', (e) => { if (!s) return; e.preventDefault(); s.panel.value = 'search'; });
  return html`<div class=${cx('sw-wall', small && 'is-small', s?.night.value && 'is-night')} data-look=${wall.look || 'cream'} ref=${wrap}><div class="sw-back" aria-hidden="true" /><div class="sw-host" ref=${host} />${s && html`<${Guard}><${First} s=${s} /><${TopBar} s=${s} wall=${wall} pane=${pane} small=${small} /><${BottomBar} s=${s} small=${small} /></${Guard}>`}</div>`;
}
/** 從別的地方拖進來：便利貼就搬到這面牆；筆記、待辦貼成一張，留著關聯 */
function takeIn(s, ids, at) {
  const list = ids.map((i) => store.peek(i)).filter((o) => o && !o.deletedAt); if (!list.length) return;
  store.tx(`貼上 ${list.length} 張`, () => list.forEach((o, i) => { const p = { x: at.x + (i % 4) * 220, y: at.y + Math.floor(i / 4) * 220 }; if (o.kind === 'sticky') { store.update(o.id, { wallId: s.id, x: p.x - o.w / 2, y: p.y - o.h / 2, z: s.top() + 1, zoneId: null, groupId: null }); return; } const made = s.put({ content: titleOf(o), ...(o.kind === 'task' && { taskId: o.id, due: o.due || null, start: o.start || null }), ...(o.kind === 'event' && { eventId: o.id }) }, p); store.link(made, o.id, '相關'); if ((o.kind === 'task' || o.kind === 'event') && !o.source) store.update(o.id, { source: { kind: 'sticky', id: made } }); }));
  toast(list.length > 1 ? `貼上 ${list.length} 張` : `「${titleOf(list[0])}」貼到牆上了`, { undo: true, icon: 'sticker' });
}

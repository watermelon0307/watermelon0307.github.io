// 「更多」和右鍵：一張紙、一面牆、一塊區域各能做什麼。
import { toast, prompt, confirm, pickFiles, pickObject, copyText, download, isPhone } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { LOOKS, lookFor, lookOf, tiltFor, redress } from './look.mjs';
import { walls, removeWall, notesOn, toEvent, toTask, wallHash } from './data.mjs';
import { DAY_RULES } from './zone.mjs';
import { canFloat } from './float.mjs';

const live = (id) => { const o = id && store.peek(id); return o && !o.deletedAt ? o : null; };
export const togglePin = async (ids, on) => {
  store.updateMany(ids, { pinned: on }, { label: on ? '釘在今日頁' : '從今日頁拿下' }); if (!on) return void toast('從今日頁拿下了', { undo: true, icon: 'pin-off' });
  // 今日頁還沒有這個小工具就順便放一個，不然釘了也看不到
  const { currentLayout, saveLayout } = await import('../today/board.mjs'), l = currentLayout(); if (!l.items.some((i) => i.id === 'sticky.pinned')) saveLayout(l.id, (x) => ({ items: [...x.items, { id: 'sticky.pinned', size: 'm' }] })); toast('釘在今日頁了', { icon: 'pin', action: { label: '去看', run: () => go('#/today') } });
};
/** 選到便利貼（或區域、連線）時 */
export function noteMenu(s) {
  const f = s.surface, ids = s.picked(), notes = ids.map((id) => store.peek(id)).filter(Boolean), one = notes.length === 1 ? notes[0] : null, sel = s.sel.peek().ids, grouped = sel.some((id) => f.node(id)?.type === 'group'), all = (k) => notes.every((o) => o[k]), many = notes.length > 1; if (!notes.length) return [{ label: '改名字', icon: 'pencil', run: () => f.edit(sel[0]) }, { label: '拿掉', icon: 'trash', danger: true, run: () => s.removeSelected() }];
  const task = one && live(one.taskId), ev = one && live(one.eventId), others = walls().filter((w) => w.id !== s.id), rotate = (deg) => s.patch(ids, (o) => ({ r: deg === null ? tiltFor(o.id, lookFor(o, s.wall).id) : deg }), deg === 0 ? '擺正' : '斜一點');
  const look = (id) => { s.glide(); s.patch(ids, (o) => ({ look: id, ...redress(o, lookFor(o, s.wall).id, id || s.wall.look) }), '單張換風格'); };
  return [
    one && { label: '改字', icon: 'pencil', run: () => f.edit(one.id) },
    task ? { label: '打開待辦', icon: 'check-circle', run: () => go(routeOf(task)) } : { label: many ? `這 ${notes.length} 張變成待辦` : '變成待辦', icon: 'check-circle', run: async () => { for (const id of ids) await toTask(id); toast(many ? `${ids.length} 件待辦` : '也放進待辦了，之後會一起更新', { undo: true, icon: 'check-circle' }); } },
    one && (ev ? { label: '打開日程', icon: 'calendar-blank', run: () => go(routeOf(ev)) } : { label: '放進日曆', icon: 'calendar-blank', run: () => { const e = toEvent(one.id); toast(`放在 ${e.startAt.slice(5, 10).replace('-', '/')} 的日曆上了`, { undo: true, icon: 'calendar-check' }); } }), '-',
    { label: many ? '一起換風格' : '單張換風格', icon: 'swatch-book', sub: [{ label: '跟著牆', checked: notes.every((o) => !o.look), run: () => look(null) }, ...LOOKS.map((l) => ({ label: l.name, checked: notes.every((o) => o.look === l.id), run: () => look(l.id) }))] },
    { label: '擺放', icon: 'layers', sub: [{ label: '擺正', icon: 'square', run: () => rotate(0) }, { label: '隨手斜一點', icon: 'rotate-cw', run: () => rotate(null) }, '-', { label: '放到最上面', icon: 'bring-to-front', run: () => f.order('front') }, { label: '放到最下面', icon: 'send-to-back', run: () => f.order('back') }, many && '-', many && { label: '靠左對齊', icon: 'align-start-vertical', run: () => f.align('left') }, many && { label: '靠上對齊', icon: 'align-start-horizontal', run: () => f.align('top') }, notes.length > 2 && { label: '間距一樣寬', icon: 'align-horizontal-distribute-center', run: () => f.distribute('x') }, many && { label: '排成方陣', icon: 'layout-grid', run: () => { s.glide(); f.tidy('grid', { gap: lookOf(s.wall.look).air }); } }].filter(Boolean) },
    many && { label: grouped ? '解散群組' : '合成群組', icon: 'group', run: () => (grouped ? f.ungroup() : f.group()) }, { label: '複製一張', icon: 'copy', keys: 'mod+d', run: () => f.duplicate() }, { label: all('locked') ? '解開' : '釘牢不要動', icon: all('locked') ? 'lock-open' : 'lock', run: () => f.lock(!all('locked'), sel) },
    others.length > 0 && { label: '搬到別面牆', icon: 'move-right', sub: others.map((w) => ({ label: titleOf(w), run: () => { store.updateMany(ids, { wallId: w.id, zoneId: null, groupId: null }, { label: `搬到「${titleOf(w)}」` }); toast(`搬到「${titleOf(w)}」了`, { undo: true, action: { label: '過去看', run: () => go(wallHash(w, ids[0])) } }); } })) }, '-',
    { label: all('pinned') ? '從今日頁拿下' : '釘在今日頁', icon: all('pinned') ? 'pin-off' : 'pin', run: () => togglePin(ids, !all('pinned')) }, one && canFloat() && { label: '浮在桌面上', icon: 'picture-in-picture-2', run: () => import('./float.mjs').then((m) => m.floatNote(one.id)) },
    one && { label: one.audio ? '重錄一段' : '錄一段音', icon: 'mic', run: () => import('./voice.mjs').then((m) => m.record(one.id)) }, one?.audio && { label: '拿掉錄音', icon: 'mic-off', run: () => store.update(one.id, { audio: null }, { label: '拿掉錄音' }) }, one?.images?.length > 0 && { label: '拿掉圖片', icon: 'image-off', run: () => store.update(one.id, { images: [] }, { label: '拿掉圖片' }) }, notes.some((o) => o.ink?.length) && { label: '擦掉紙上的手寫', icon: 'eraser', run: () => s.patch(ids, { ink: [] }, '擦掉手寫') },
    { label: '複製文字', icon: 'clipboard', run: async () => { await copyText(notes.map((o) => [o.title, o.content].filter(Boolean).join('\n')).join('\n\n')); toast('複製好了', { icon: 'check' }); } }, isPhone.peek() && { label: '選更多張', icon: 'square-dashed-mouse-pointer', run: () => f.setTool('marquee') }
  ];
}
export const blankMenu = (s, at) => [{ label: '在這裡寫一張', icon: 'sticker', run: () => s.write(at) }, { label: '放圖片', icon: 'image', run: () => addPics(s, at) }, { label: '畫一塊區域', icon: 'square-dashed', run: () => drawZone(s) }, '-', { label: '全選', icon: 'square-check', keys: 'mod+a', run: () => s.surface.selectAll() }, { label: '看整面牆', icon: 'maximize', run: () => s.surface.fit(undefined, { maxZoom: 1 }) }];
const drawZone = (s) => s.surface.setTool('shape', { node: { type: 'zone', edit: true, data: { title: '' } } }), addPics = async (s, at) => { const l = await pickFiles({ accept: 'image/*', multiple: true }); if (l.length) s.addPictures(l, at); };
const setRule = (s, id, rule) => { const n = s.surface.node(id), r = { ...(n.data.rule || {}), ...rule }; for (const k of Object.keys(r)) if (r[k] === null) delete r[k]; s.surface.update([id], { 'data.rule': Object.keys(r).length ? r : null }, '區域的規則'); };
export function ruleMenu(s, id) {
  const n = s.surface.node(id), r = n.data.rule || {}, tag = r.tag || (n.data.title || '').replace(/\s+/g, '').slice(0, 12);
  return [{ label: '只是放在一起', checked: !n.data.rule, run: () => s.surface.update([id], { 'data.rule': null }, '區域的規則') }, '-', ...DAY_RULES.map(([k, label]) => ({ label: k ? '排到' + label : label, icon: 'calendar-blank', checked: r.due === k, run: () => setRule(s, id, { due: r.due === k ? null : k }) })), '-', tag && { label: `加上標籤 #${tag}`, icon: 'tag', checked: !!r.tag, run: () => setRule(s, id, { tag: r.tag ? null : tag }) }, { label: '標成做完', icon: 'check', checked: !!r.done, run: () => setRule(s, id, { done: r.done ? null : true }) }, n.data.tint && { label: '換成區域的顏色', icon: 'palette', checked: !!r.color, run: () => setRule(s, id, { color: r.color ? null : n.data.tint }) }];
}
/** 右上角「更多」：整面牆的事 */
export function wallMenu(s, pane) {
  const w = s.wall, f = s.surface, flip = (k) => { settings.set(k, !settings.peek(k, true)); if (k === 'sticky.snap') f.setOptions({ snap: settings.peek(k, true) ? { objects: true, gaps: true, grid: false } : false }); }, done = notesOn(w).filter((o) => o.done), hidden = store.all('sticky').filter((o) => o.wallId === s.id && o.archived);
  return [
    { label: '復原', icon: 'undo-2', keys: 'mod+z', disabled: !store.canUndo(), run: () => store.undo() }, { label: '重做', icon: 'redo-2', disabled: !store.canRedo(), run: () => store.redo() }, '-',
    { label: '放圖片', icon: 'image', run: () => addPics(s, null) }, { label: '錄一張', icon: 'mic', run: () => import('./voice.mjs').then((m) => m.record(null, s)) }, isPhone.peek() && { label: '畫一塊區域', icon: 'square-dashed', run: () => drawZone(s) }, isPhone.peek() && { label: '連線', icon: 'spline', run: () => f.setTool('connect') }, isPhone.peek() && { label: '圈選好幾張', icon: 'square-dashed-mouse-pointer', run: () => f.setTool('marquee') }, '-',
    { label: '看整面牆', icon: 'maximize', run: () => f.fit(undefined, { maxZoom: 1 }) }, { label: '自動對齊', icon: 'magnet', checked: settings.peek('sticky.snap', true), run: () => flip('sticky.snap') }, pane.size === 'wide' && { label: '小地圖', icon: 'map', checked: settings.peek('sticky.map', true), run: () => flip('sticky.map') },
    done.length > 0 && { label: `收掉做完的 ${done.length} 張`, icon: 'archive', run: () => { store.updateMany(done.map((o) => o.id), { archived: true }, { label: '收掉做完的' }); toast(`收掉 ${done.length} 張`, { undo: true, icon: 'archive' }); } }, hidden.length > 0 && { label: `拿回收掉的 ${hidden.length} 張`, icon: 'archive-restore', run: () => store.updateMany(hidden.map((o) => o.id), { archived: false }, { label: '拿回收掉的' }) }, '-',
    { label: '改牆的名字', icon: 'pencil', run: async () => { const t = await prompt({ title: '牆的名字', value: w.title }); if (t?.trim()) store.update(s.id, { title: t.trim() }, { label: '改牆的名字' }); } }, { label: w.projectId ? `屬於「${titleOf(live(w.projectId) || { title: '專案' })}」` : '放進專案', icon: 'folder', run: async () => { const id = await pickObject(document.querySelector('.sw-top'), { kinds: ['project'], title: '哪一個專案' }); if (id) store.update(s.id, { projectId: typeof id === 'string' ? id : id.id }, { label: '放進專案' }); } }, { label: '存成圖片', icon: 'download', disabled: !notesOn(w).length, run: () => saveImage(s) },
    { label: '刪除這面牆', icon: 'trash', danger: true, run: async () => { const n = notesOn(w).length; if (n && !(await confirm({ title: `刪除「${titleOf(w)}」？`, text: `上面的 ${n} 張便利貼會一起進垃圾桶，30 天內可以放回來。`, ok: '刪除', danger: true }))) return; removeWall(w); settings.set('sticky.last', null); toast('刪掉一面牆', { undo: true, icon: 'trash' }); go('#/sticky', { replace: true }); } }
  ];
}
const PAPER_BACK = { cream: '#fbf4e4', glass: '#eef0f4', swiss: '#f1f1ee', polaroid: '#eae6df', vintage: '#cfbb97', liquid: '#dfe3f3' }, NIGHT_BACK = { cream: '#26221b', glass: '#1c1d22', swiss: '#121213', polaroid: '#232120', vintage: '#352b1f', liquid: '#171c2e' };
export async function saveImage(s) {
  const t = toast('正在存成圖片…', { ms: 60000 }); try { const look = s.wall.look || 'cream', r = await s.surface.exportPNG({ scale: 2, background: (s.night.peek() ? NIGHT_BACK : PAPER_BACK)[look], padding: 48 }); download(r.blob, titleOf(s.wall) + '.png'); toast(r.warnings[0] || '存好了', { icon: 'download' }); } catch (e) { console.error(e); toast(e.message || '圖片存不出來，縮小範圍再試一次', { tone: 'bad' }); } finally { t?.close?.(); }
}

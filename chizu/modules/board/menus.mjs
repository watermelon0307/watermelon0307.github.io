// 參考板的選單：整塊板子、選到的圖、空白處、縮放、對齊。
import { toast, prompt, confirm, pickFiles } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { isOn, titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { BACKS } from './session.mjs';
import { plain } from './adjust.mjs';
import { GROUPS } from './data.mjs';
import { askFiles, askUrl, pasteNow, takeFiles } from './io.mjs';
import { canFloat, floatPictures } from './float.mjs';
import { savePNG, savePDF, saveProject, saveOriginal } from './out.mjs';

const openFile = async (s) => { await takeFiles(s, [...(await pickFiles({ accept: '.chizuref,.zip' }))]); };

/** 先把還沒存的改動存好，再整理成筆記 */
async function toNote(s, pane, ids = null) { try { s.flush(); const n = await (await import('./to-note.mjs')).noteFromBoard(s.obj.id, ids); toast('做成筆記了', { icon: 'check', undo: true }); if (pane) pane.go('#/notes/' + n.id); else go('#/notes/' + n.id); } catch (e) { toast(e.message, { tone: 'warn' }); } }
// ── 板子本身 ──
export async function renameBoard(o) {
  const title = await prompt({ title: '板子的名稱', value: titleOf(o), ok: '改名' });
  if (title?.trim()) store.update(o.id, { title: title.trim() }, { label: '改板子的名稱' });
}
export function groupMenu(o) {
  const own = [...new Set(store.all('board').map((b) => b.group).filter((g) => g && !GROUPS.includes(g)))];
  const put = (group) => store.update(o.id, { group }, { label: '換分組' });
  const make = async () => { const name = await prompt({ title: '新的分組', placeholder: '例如：第二章', ok: '好' }); if (name?.trim()) put(name.trim().slice(0, 20)); };
  return [...[...GROUPS, ...own].map((g) => ({ label: g, checked: o.group === g, run: () => put(o.group === g ? '' : g) })), '-', { label: '自己取名', icon: 'plus', run: make }];
}
export async function removeBoard(o) {
  const n = o.count || 0;
  if (n > 3 && !(await confirm({ title: `刪除「${titleOf(o)}」`, text: '30 天內可以從垃圾桶救回來。', ok: '刪除', danger: true }))) return false;
  store.remove(o.id, { label: '刪除參考板' });
  toast(`刪掉「${titleOf(o)}」了`, { undo: true });
  return true;
}
export function boardMenu(s, pane) {
  const o = s.obj, snap = settings.peek('board.snap', true), back = s.back;
  const setBack = (v) => { settings.set('board.back', v); if (o) store.update(o.id, { back: v }, { undo: false }); else s.surface.setOptions({ theme: { '--cv-paper': v } }); };
  const setSnap = () => { settings.set('board.snap', !snap); s.surface.setOptions({ snap: snap ? false : { objects: true, gaps: true, grid: false } }); };
  return [
    { label: '新的板子', icon: 'plus', run: () => pane.go('#/board/new') },
    { label: '所有板子', icon: 'layout-grid', run: () => pane.go('#/board/all') },
    o && { label: '改名', icon: 'pencil', run: () => renameBoard(o) },
    o && { label: '分組', icon: 'folder', sub: groupMenu(o) },
    o && { label: '排整理時間', icon: 'calendar-plus', run: () => import('./plan.mjs').then((m) => m.openPlan(o)) },
    o && isOn('notes') && s.count.peek() > 0 && { label: '做成筆記', icon: 'file-pen-line', run: () => toNote(s, pane) },
    '-',
    s.count.peek() > 0 && { label: '看全部', icon: 'maximize', keys: 'F', run: () => s.surface.fit(undefined, { maxZoom: 2 }) },
    s.count.peek() > 0 && { label: '量比例', icon: 'ruler', keys: 'R', run: () => { s.surface.clear(); s.panel.value = 'measure'; } },
    { label: '色票', icon: 'swatch-book', run: () => { s.surface.clear(); s.panel.value = 'colors'; } },
    canFloat() && s.pictures.length > 0 && { label: '浮在最上面的小窗', icon: 'picture-in-picture-2', run: () => floatPictures(s) },
    { label: '底色', icon: 'droplet', sub: BACKS.map((b) => ({ label: b.label, checked: back === b.v, run: () => setBack(b.v) })) },
    { label: '拖的時候自動對齊', icon: 'magnet', checked: snap, run: setSnap },
    '-',
    s.count.peek() > 0 && { label: '匯出', icon: 'download', sub: [{ label: 'PNG 圖片', icon: 'file-image', run: () => savePNG(s) }, { label: 'PDF', icon: 'file-text', run: () => savePDF(s) }, { label: '專案檔（含原圖）', icon: 'folder-archive', run: () => saveProject(s) }] },
    { label: '打開專案檔', icon: 'folder-open', run: () => openFile(s) },
    o && { label: '刪除板子', icon: 'trash-2', danger: true, run: async () => { if (await removeBoard(o)) pane.go('#/board', { replace: true }); } }
  ];
}

export const blankMenu = (s, at) => [
  { label: '加圖片到這裡', icon: 'image-plus', run: () => askFiles(s, at) },
  { label: '貼上', icon: 'clipboard-paste', run: () => pasteNow(s) },
  { label: '貼圖片網址', icon: 'link', run: () => askUrl(s) },
  { label: '在這裡寫字', icon: 'type', run: () => s.surface.add({ type: 'text', x: at.x, y: at.y, data: { text: '', autoW: true }, style: { fontSize: Math.round(18 / s.surface.view.zoom) } }, { edit: true }) },
  s.count.peek() > 0 && '-',
  s.count.peek() > 0 && { label: '整塊排緊', icon: 'layout-grid', keys: 'K', run: () => s.arrange() },
  s.count.peek() > 0 && { label: '看全部', icon: 'maximize', keys: 'F', run: () => s.surface.fit(undefined, { maxZoom: 2 }) },
  s.count.peek() > 0 && { label: '全選', icon: 'square-dashed-mouse-pointer', run: () => s.surface.selectAll() }
];

// ── 選到的圖 ──
async function copyPicture(n) {
  const blob = await blobs.blob(n.data.blobId);
  if (!blob) { toast('原檔不在這台裝置上', { tone: 'warn' }); return; }
  const png = async () => {
    if (blob.type === 'image/png') return blob;
    const bmp = await createImageBitmap(blob), c = Object.assign(document.createElement('canvas'), { width: bmp.width, height: bmp.height });
    c.getContext('2d').drawImage(bmp, 0, 0); bmp.close?.();
    return new Promise((ok) => c.toBlob(ok, 'image/png'));
  };
  try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': png() })]); toast('複製好了，可以貼到別的 App', { icon: 'check' }); } catch (e) { console.warn(e); toast('這個瀏覽器不讓網頁複製圖片，改用「存原圖」', { tone: 'warn' }); }
}
function resetPictures(s, ids) {
  const f = s.surface, patches = ids.map((id) => { const n = f.node(id), c = n.data.crop || { x: 0, y: 0, w: 1, h: 1 }, w = n.w / c.w, h = n.h / c.h; return { op: 'set', kind: 'node', id, value: { x: n.x + n.w / 2 - w / 2, y: n.y + n.h / 2 - h / 2, w, h, rot: 0, 'data.crop': null, 'data.flipX': null, 'data.flipY': null, 'data.gray': null, 'data.adj': null, 'data.grid': null, 'style.opacity': null } }; });
  f.commit(patches, '回到原圖');
}
const touched = (n) => !plain(n) || !!(n.data.crop || n.data.flipX || n.data.flipY || n.data.gray || n.data.grid || n.rot || n.style.opacity != null);

export function pictureMenu(s) {
  const f = s.surface, ids = s.picked(), sel = f.selection, one = ids.length === 1 ? f.node(ids[0]) : null, locked = sel.ids.some((id) => f.node(id)?.locked), grouped = sel.ids.some((id) => f.node(id)?.type === 'group');
  const picture = ids.length > 0 && [
    one && { label: '放大看這張', icon: 'maximize-2', keys: 'F', run: () => s.focus(one.id) },
    { label: '灰階', icon: 'contrast', checked: ids.every((id) => f.node(id).data.gray), run: () => s.grayPics() },
    { label: '上下翻轉', icon: 'flip-vertical-2', run: () => s.flip('y') },
    { label: '轉 90 度', icon: 'rotate-cw', run: () => f.rotate(90) },
    ids.some((id) => touched(f.node(id))) && { label: '回到原圖的樣子', icon: 'rotate-ccw', run: () => resetPictures(s, ids) },
    '-',
    one && { label: '名稱、來源與筆記', icon: 'info', run: () => { s.panel.value = 'info'; } },
    one?.data.from && { label: '打開來源網頁', icon: 'external-link', run: () => window.open(one.data.from, '_blank', 'noopener') },
    one && !one.data.media && { label: '複製圖片', icon: 'copy', run: () => copyPicture(one) },
    one && { label: one.data.media?.type === 'video' ? '存原影片' : '存原圖', icon: 'download', run: () => saveOriginal(one) },
    isOn('notes') && { label: ids.length > 1 ? '這幾張做成筆記' : '做成筆記', icon: 'file-pen-line', run: () => toNote(s, null, ids) },
    canFloat() && { label: ids.length > 1 ? '這幾張放進小窗' : '放進小窗', icon: 'picture-in-picture-2', run: () => floatPictures(s, ids) },
    '-'
  ];
  return [
    ...(picture || []),
    { label: '圖層', icon: 'layers', sub: [{ label: '移到最上面', icon: 'bring-to-front', run: () => f.order('front') }, { label: '移到最下面', icon: 'send-to-back', run: () => f.order('back') }] },
    { label: locked ? '解除鎖定' : '鎖住位置', icon: locked ? 'lock-open' : 'lock', run: () => f.lock(!locked) },
    grouped ? { label: '解散群組', icon: 'ungroup', run: () => f.ungroup() } : sel.ids.length > 1 && { label: '群組起來', icon: 'group', run: () => f.group() },
    { label: '再放一份', icon: 'copy-plus', keys: 'mod+d', run: () => f.duplicate() },
    { label: '刪除', icon: 'trash-2', danger: true, run: () => f.remove() }
  ].filter(Boolean);
}
export const alignMenu = (s) => {
  const f = s.surface, line = (how, label, icon) => ({ label, icon, run: () => f.align(how) });
  return [line('left', '靠左', 'align-start-vertical'), line('center', '左右置中', 'align-center-vertical'), line('right', '靠右', 'align-end-vertical'), '-', line('top', '靠上', 'align-start-horizontal'), line('middle', '上下置中', 'align-center-horizontal'), line('bottom', '靠下', 'align-end-horizontal'), '-', { label: '左右等距', icon: 'align-horizontal-space-around', run: () => f.distribute('x') }, { label: '上下等距', icon: 'align-vertical-space-around', run: () => f.distribute('y') }];
};

// ── 縮放 ──
/** 一個螢幕像素剛好對到原圖一個像素時的縮放 */
export const trueZoom = (n) => (n.data.nw * (n.data.crop?.w || 1)) / (n.w * (window.devicePixelRatio || 1));
export function zoomMenu(s) {
  const f = s.surface, ids = s.picked(), one = ids.length === 1 ? f.node(ids[0]) : null, to = (z) => () => f.zoomTo(z);
  const real = () => { const c = { x: one.x + one.w / 2, y: one.y + one.h / 2 }; f.setView({ ...c, zoom: trueZoom(one) }, 220); };
  return [
    { label: '看全部', icon: 'maximize', keys: 'F', run: () => f.fit(undefined, { maxZoom: 2 }) },
    ids.length > 0 && { label: '看選到的', icon: 'maximize-2', run: () => f.fit(ids, { maxZoom: 40 }) },
    one && { label: `這張的原圖大小（${Math.round(trueZoom(one) * 100)}%）`, icon: 'image', run: real },
    '-',
    ...[0.1, 0.5, 1, 2, 5].map((z) => ({ label: `${z * 100}%`, checked: Math.abs(f.view.zoom - z) < 0.005, run: to(z) }))
  ];
}

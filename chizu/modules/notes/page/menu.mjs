// 筆記頁右上角「更多」：常用的放外面，其他照「怎麼看、整理、打開在哪」收成三組。
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { openSplit, go } from '../../../core/router.mjs';
import { canShareWithAI, isOn } from '../../../core/registry.mjs';
import { toast, copyText, confirm, pickObject, isTouch } from '../../../core/ui.mjs';
import { isSealed, eachBlock } from '../data.mjs';
import * as ops from '../ops.mjs';
import { askMove, askTags, askColor, askMerge, askSplit, askExport, askLock, askDeep, askType, doArchive, doTrash } from '../acts.mjs';
import { ext } from '../ext.mjs';
import { canFloat, floatNote } from '../float.mjs';
import { pickCover, chooseIcon } from './head.mjs';
import { startReview } from './review.mjs';
import { readAloud } from './read.mjs';

const flip = (key) => () => settings.set(key, !settings.peek(key, false));
const has = (note, types) => { let hit = false; eachBlock(note.blocks, (b) => { hit ||= types.includes(b.type); }); return hit; };

/** 手寫與圖片裡的字：先在裝置上讀 */
async function inkToText(note, api) {
  const { readImages } = await import('./ink-text.mjs');
  await readImages(note, api);
}

const pdfIn = (note) => { let hit = false; eachBlock(note.blocks, (b) => { hit ||= isPdf(b); }); return hit; };
const isPdf = (b) => b.type === 'file' && b.blobId && (b.mime === 'application/pdf' || /\.pdf$/i.test(b.name || ''));
/** 附件裡的 PDF：把字放在它下面，檔案本身留著 */
async function pdfToText(note, api) {
  const list = []; eachBlock(note.blocks, (b) => { if (isPdf(b)) list.push(b); }); const [{ pdfBlocks }, { blobs }] = await Promise.all([import('../files.mjs'), import('../../../core/blobs.mjs')]); let n = 0; const said = [];
  for (const b of list) { const file = await blobs.blob(b.blobId); if (!file) { said.push(`「${b.name}」不在這台裝置上。`); continue; } const r = await pdfBlocks(file, b.name); if (r.hint) said.push(r.hint); if (r.blocks.length) { api.insert(r.blocks, b.id, { focus: false, label: '取出 PDF 的字' }); n++; } }
  toast(said[0] || (n ? '字放在附件下面了' : '沒有找到可以取出的字'), { tone: said.length ? 'warn' : undefined, undo: n > 0, ms: said.length ? 6000 : undefined });
}
export function pageMenu({ note, api, mode, setMode, pane, at, share, ai, types, openAside }) {
  const id = note.id, href = '#/notes/' + id, sealed = isSealed(note), save = (patch, label) => store.update(id, patch, { label, keepTime: true }), picked = api?.getSelection?.()?.ids || [];
  const leave = () => pane.go('#/notes', { replace: true });
  if (note.draft) return [
    { label: '全畫面寫作', icon: 'maximize', run: () => setMode('zen') }, { label: '打字機模式', icon: 'keyboard', checked: settings.peek('editor.typewriter', false), run: flip('editor.typewriter') }, { label: '用完整表單建立', icon: 'notebook-pen', run: () => pane.go('#/notes/new', { replace: true }) }
  ];
  const look = [
    ...(api?.viewItems?.() || []), '-',
    { label: 'Markdown 原始碼', icon: 'code-xml', checked: mode === 'source', run: () => setMode(mode === 'source' ? 'edit' : 'source') },
    { label: '內文放寬', icon: 'move-horizontal', checked: !!note.wide, run: () => save({ wide: !note.wide }, '內文寬度') },
    { label: '唸給我聽', icon: 'volume-2', run: () => readAloud(note) }
  ];
  const tidy = [
    { label: note.pinned ? '取消釘選' : '釘選', icon: 'pin', run: () => ops.pin(id, !note.pinned) },
    { label: '移到資料夾', icon: 'folder-input', run: () => askMove(at, [id]) },
    { label: '標籤', icon: 'tag', run: () => askTags(id) },
    { label: '筆記顏色', icon: 'palette', run: () => askColor(at, id) },
    { label: note.icon ? '換圖示' : '加圖示', icon: 'smile', run: () => chooseIcon(at, note, save) },
    { label: note.cover ? '換封面' : '加封面', icon: 'image', run: () => pickCover(save) }, '-',
    !sealed && { label: picked.length > 1 ? '把選到的拆成新的一則' : '拆成好幾則', icon: 'split', run: () => askSplit(id, picked.length > 1 ? picked : []) },
    !sealed && { label: '和別則合併', icon: 'git-merge', run: async () => { const o = await pickObject(at, { kinds: ['note'], not: [id], title: '和哪一則合併' }); if (o) askMerge([id, o.id]); } },
    types.convertNote && !sealed && { label: '換成別種筆記', icon: 'shapes', run: () => askType(at, id) },
    !sealed && { label: '存成模板', icon: 'stamp', run: () => ext.templates().then((m) => m.saveAsTemplate(id)).catch(() => toast('模板沒有載入成功，檢查一下網路再試一次。', { tone: 'warn' })) }
  ].filter(Boolean);
  const where = [
    { label: '在右邊並排打開', icon: 'columns-2', run: () => openSplit(href) },
    { label: '在新分頁打開', icon: 'app-window', run: () => go(href, { tab: true }) },
    canFloat() && { label: '浮在最上層', icon: 'picture-in-picture-2', run: () => floatNote(id) }
  ].filter(Boolean);
  // 寫好的內容拿去做別的東西。關掉的功能不出現
  const turn = sealed ? [] : [
    isOn('slides') && { label: '簡報', icon: 'presentation', run: () => pane.go('#/slides/new?note=' + id) },
    isOn('story') && { label: '分鏡', icon: 'clapperboard', run: () => import('../../story/note-in.mjs').then((m) => m.openFromNote(id, pane), () => toast('分鏡沒有載入成功，檢查一下網路再試一次。', { tone: 'warn' })) },
    isOn('genesis') && { label: '小應用', icon: 'app-window', hint: '測驗、清單、資料庫、計算', run: () => import('../../genesis/home/from-note.mjs').then((m) => m.fromNote(id), () => toast('造物沒有載入成功，檢查一下網路再試一次。', { tone: 'warn' })) },
    isOn('memories') && { label: '時光膠囊', icon: 'package', run: () => pane.go('#/memories/capsule/new?note=' + id) }
  ].filter(Boolean);
  const quick = !sealed && canShareWithAI(note) ? (ai.quick || []).slice(0, 4).map((q) => ({ label: q.label, icon: q.icon, run: () => q.run({ id, api }) })) : [];
  return [
    ...quick, quick.length && '-',
    { label: '閱讀模式', icon: 'book-open', keys: isTouch.peek() ? undefined : 'mod+shift+e', run: () => setMode('read') },
    { label: '全畫面寫作', icon: 'maximize', run: () => setMode('zen') },
    !sealed && { label: note.review ? '結束審閱' : '審閱模式', icon: 'message-square-diff', hint: note.review ? '' : '改動先當成建議，再決定要不要', run: () => (note.review ? openAside() : startReview(note)) },
    !sealed && has(note, ['ink', 'image']) && { label: '把手寫與圖片轉成文字', icon: 'scan-text', run: () => inkToText(note, api) },
    !sealed && api?.insert && pdfIn(note) && { label: '取出 PDF 裡的字', icon: 'file-text', run: () => pdfToText(note, api) },
    { label: '怎麼看', icon: 'eye', sub: look }, { label: '整理', icon: 'folder-cog', sub: tidy }, turn.length > 0 && { label: '拿去做成', icon: 'wand-sparkles', sub: turn }, { label: '打開在哪', icon: 'external-link', sub: where }, '-',
    share && { label: '分享', icon: 'share-2', run: () => share([id]) },
    !sealed && { label: '匯出', icon: 'download', run: () => askExport(at, [id]) },
    !sealed && { label: '複製成 Markdown', icon: 'copy', run: async () => { const { markdownOf } = await import('../files.mjs'); if (await copyText(await markdownOf(id))) toast('已複製'); } },
    !sealed && isOn('brain') && { label: '留一份快照', icon: 'camera', hint: '連同待辦、日程、附件', run: () => import('../../brain/pages.mjs').then((m) => m.keepPage(id), () => toast('快照沒有載入成功，檢查一下網路再試一次。', { tone: 'warn' })) },
    isOn('brain') && store.all('pagesnap').some((s) => s.noteId === id) && { label: '看之前的快照', icon: 'file-clock', run: () => pane.go('#/brain/pages?note=' + id) },
    !sealed && { label: '版本紀錄', icon: 'history', run: () => import('../../history/index.mjs').then((m) => m.openHistory(id), () => toast('版本紀錄沒有載入成功，檢查一下網路再試一次。', { tone: 'warn' })) }, '-',
    sealed ? { label: '拿掉鎖', icon: 'lock-open', run: async () => { if (await confirm({ title: '拿掉鎖？', text: '內容會變回一般的筆記，搜尋得到，也不用再輸入密碼。', ok: '拿掉鎖' })) { await (await import('../lock.mjs')).removeLock(id); toast('鎖拿掉了', { icon: 'lock-open' }); } } } : { label: '上鎖', icon: 'lock', run: () => askLock(id) },
    { label: note.archived ? '取消封存' : '封存', icon: 'archive', run: () => { doArchive(id); if (!note.archived) leave(); } },
    !sealed && { label: '深度封存', icon: 'package', run: async () => { leave(); await askDeep([id]); } },
    { label: '移到垃圾桶', icon: 'trash-2', danger: true, run: () => { leave(); doTrash(id); } }
  ].filter(Boolean);
}

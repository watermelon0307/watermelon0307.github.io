// 頁面快照：把一則筆記連同它連到的待辦、日程、附件、引用的筆記，照當下的樣子留成一份。
//   一份快照是一個物件（kind 'pagesnap'）：{ title, noteId, at, items:[{ id, kind, role, data, stills? }] }，第一個 item 是那一頁本身。
//   data 是凍結的副本；附件只記原本的編號，內容不另外複製（垃圾桶清附件前會看到快照也在用）。
//   鎖著的東西不放進來；留了以後才上鎖的，看的時候也一起藏起來（seen），上鎖的那則連副本都刪掉（stripSnaps）。
import { store } from '../../core/store.mjs';
import { snapshot, versionsOf, dropVersion } from '../../core/versions.mjs';
import { titleOf } from '../../core/registry.mjs';
import { nowISO } from '../../core/time.mjs';
import { eachBlock, blocksOf, isSealed, nameOf, plain } from '../notes/data.mjs';
import { linksIn, outlinksOf } from '../notes/links.mjs';
import { patchBack } from '../history/past.mjs';
import { compare, sayDiff } from '../history/words.mjs';
import { stillBlocks } from '../../editor/still.mjs';

export const SNAP = 'pagesnap', ROLES = [['task', '待辦', 'square-check'], ['event', '日程', 'calendar'], ['note', '引用的筆記', 'file-text'], ['file', '檔案', 'paperclip']];
const TAKE = new Set(ROLES.map(([k]) => k)), shut = (o) => !o || isSealed(o) || !!o.secret || store.veiled(o), fresh = (o) => structuredClone(o);
const filesOfBlocks = (blocks) => { const out = new Map(); eachBlock(blocks || [], (b) => { for (const f of [b, ...(b.items || [])]) if (f?.blobId && b.type !== 'ink') out.set(f.blobId, { blobId: f.blobId, name: f.name || f.title || f.caption || { image: '圖片', gallery: '圖片', audio: '錄音', video: '影片' }[b.type] || '檔案', size: f.size || 0, type: b.type }); }); return [...out.values()]; };

/** 這一頁現在連到的：內文裡的待辦與日程、[[連結]] 與引用的筆記、另外建立的關聯。照出現的先後 */
export function around(note) {
  const out = new Map(), add = (id) => { const o = id && id !== note.id && store.peek(id); if (o && !o.deletedAt && TAKE.has(o.kind) && !out.has(o.id)) out.set(o.id, o); };
  eachBlock(note.blocks || [], (b) => { add(b.taskId); add(b.eventId); if (b.type === 'ref' || b.type === 'synced') add(b.to); });
  for (const l of linksIn(note)) add(l.id); for (const l of outlinksOf(note.id)) add(l.note?.id); for (const l of store.linksOf(note.id)) add(l.id); return [...out.values()];
}
async function copyOf(o, role) {
  if (role !== 'page' && shut(o)) return { id: o.id, kind: o.kind, role, shut: true }; if (o.kind !== 'note') return { id: o.id, kind: o.kind, role, data: fresh(o) };
  const blocks = await blocksOf(o), data = fresh({ ...o, blocks, packed: undefined }), stills = role === 'page' ? await stillsOf(blocks) : null; return { id: o.id, kind: 'note', role, data, ...(stills && { stills }) };
}
// 會跟著別處變的區塊（試算表、小應用…）：另外記下當時的樣子，和它是從哪個東西來的
async function stillsOf(blocks) { const list = []; eachBlock(blocks, (b) => { if (b.to && !['ref', 'synced'].includes(b.type)) list.push(b); }); const out = {}; for (const b of list) { if (shut(store.peek(b.to))) continue; const now = await stillBlocks([b]); if (now[0] !== b) out[b.id] = { from: b.to, blocks: now }; } return Object.keys(out).length ? out : null; }

/** 留一份。label 沒給就用筆記的名字。parentId、folderId、spaceId：筆記所在的空間上鎖時，快照跟著藏起來 */
export async function takePage(id, label = '') {
  const note = store.peek(id); if (!note || note.kind !== 'note' || note.deletedAt || store.veiled(note)) throw new Error('找不到這則筆記'); if (isSealed(note)) throw new Error('上鎖的筆記不能留快照，先打開並拿掉鎖。');
  const items = [await copyOf(note, 'page')]; for (const o of around({ ...note, blocks: items[0].data.blocks })) items.push(await copyOf(o, o.kind));
  return store.create(SNAP, { title: String(label || '').trim() || nameOf(note), noteId: id, parentId: id, at: nowISO(), items, spaceId: note.spaceId || null, folderId: note.folderId || null, ...(note.secret && { secret: true }) }, { label: '留一份頁面快照' });
}
/** 留了什麼：「3 個待辦、1 個日程、2 個附件」。只有這一頁就回空字串 */
export function sumOf(snap) {
  const n = (role) => snap.items.filter((i) => i.role === role && !i.shut).length, page = pageOf(snap), files = n('file') + (page ? filesOfBlocks(page.blocks).length : 0);
  return [[n('task'), '個待辦'], [n('event'), '個日程'], [files, '個附件'], [n('note'), '則引用的筆記']].filter(([k]) => k).map(([k, w]) => `${k} ${w}`).join('、');
}
export const snapsOf = (noteId) => store.all(SNAP).filter((s) => !noteId || s.noteId === noteId).sort((a, b) => (a.at < b.at ? 1 : -1));
export const renameSnap = (id, title) => store.update(id, { title: String(title || '').trim() || '未命名的快照' }, { label: '快照改名', keepTime: true });

// ---------- 看 ----------
/** 這一樣現在能不能看。原本那個後來上了鎖、標成私人、放進上鎖的空間，快照裡的也不給看 */
export function seen(item) { if (!item || item.shut || !item.data) return null; const now = store.peek(item.id); return (now && (isSealed(now) || store.veiled(now) || (now.secret && !item.data.secret))) || store.veiled(item.data) ? null : item.data; }
export const pageOf = (snap) => seen(snap.items.find((i) => i.role === 'page'));
export const itemsOf = (snap, role) => snap.items.filter((i) => i.role === role).map((i) => ({ ...i, o: seen(i) }));
export const attachmentsOf = (snap) => { const page = pageOf(snap); return page ? filesOfBlocks(page.blocks) : []; };
const LIVE = '這裡的內容會跟著資料變，沒有留在快照裡。';
/** 拿來顯示與匯出的內容：不連著現在的待辦、筆記、資料，全部是當時的樣子 */
export function shownBlocks(snap) {
  const page = snap.items.find((i) => i.role === 'page'), data = seen(page); if (!data) return []; const parts = new Map(); for (const i of snap.items) { const o = i.kind === 'note' && seen(i); if (o) eachBlock(o.blocks || [], (b) => parts.set(b.id, b)); }
  const taskOf = (id) => { const i = snap.items.find((x) => x.id === id); return i && seen(i); }, words = (id) => { const b = parts.get(id); return b ? plain(b.content || '') : '（看不到的內容）'; }, say = (b, content, more) => ({ id: b.id, type: 'quote', indent: b.indent || 0, content, ...more });
  const one = (b) => {
    if (b.type === 'columns') return [{ ...b, cols: (b.cols || []).map((c) => ({ ...c, blocks: (c.blocks || []).flatMap(one) })) }];
    if (page.stills?.[b.id]) return shut(store.peek(page.stills[b.id].from)) && store.peek(page.stills[b.id].from) ? [say(b, '（看不到的內容）')] : page.stills[b.id].blocks.map((x, i) => ({ ...x, id: `${b.id}_${i}` }));
    if (b.type === 'ref') { const o = taskOf(b.to); return [say(b, o ? titleOf(o) : '（看不到的內容）')]; } if (b.type === 'synced') return [say(b, words(b.blockId))]; if (b.type === 'dataview' || (b.type === 'form' && b.formId)) return [say(b, LIVE)];
    const { taskId, eventId, ...rest } = b, task = taskId && taskOf(taskId); if (task) rest.checked = task.status === 'done'; if (typeof rest.content === 'string' && rest.content.includes('((b_')) rest.content = rest.content.replace(/\(\((b_[\w-]+)\)\)/g, (_, id) => `「${words(id)}」`); return [rest];
  };
  return (data.blocks || []).flatMap(one);
}

// ---------- 和現在比、放回去 ----------
/** 每一樣現在怎麼了：same 沒變、changed 改過、trash 在垃圾桶、gone 永久刪掉了、shut 看不到 */
export function diffOf(snap) {
  const list = snap.items.map((item) => {
    const was = seen(item), now = store.peek(item.id) || null; if (!was) return { item, state: 'shut' }; if (!now) return { item, was, state: 'gone', text: '已經永久刪除' }; if (now.deletedAt) return { item, was, now, state: 'trash', text: '在垃圾桶' };
    const d = compare(was, now); return d.same ? { item, was, now, state: 'same', text: '沒有變' } : { item, was, now, state: 'changed', text: sayDiff(d) };
  });
  const note = store.peek(snap.noteId), had = new Set(snap.items.map((i) => i.id)), later = note && !note.deletedAt && !shut(note) ? around(note).filter((o) => !had.has(o.id) && !shut(o)) : [];
  return { list, later };
}
/** 只把挑出來的幾樣換回當時的樣子。換之前每一樣先存一版；一次復原就能全部回來 */
export async function restoreItems(snap, ids) {
  const picked = snap.items.filter((i) => ids.includes(i.id) && seen(i)); if (!picked.length) throw new Error('沒有可以還原的東西');
  for (const i of picked) if (store.peek(i.id)) await snapshot(i.id, '還原快照前', { force: true });
  store.tx('從快照還原', () => { for (const i of picked) { const now = store.peek(i.id), data = fresh(i.data); if (now) store.update(i.id, { ...patchBack(now, data), deletedAt: null }); else store.create(i.kind, { ...data, deletedAt: null }); } }); return picked.length;
}

// ---------- 匯出與上鎖 ----------
/** 一個網頁檔：那一頁，後面接待辦、日程、引用的筆記。看不到的不會放進去 */
export async function snapHtml(snap) {
  const { htmlFile, fileName } = await import('../notes/share/pack.mjs'), { whenText } = await import('../../core/ui/object.mjs'), page = pageOf(snap), of = (role) => itemsOf(snap, role).filter((i) => i.o).map((i) => i.o), head = (level, content) => ({ id: `s_${level}_${content}`, type: 'heading', level, content, indent: 0 }), line = (o, type, more) => ({ id: 's_' + o.id, type, indent: 0, content: [titleOf(o), whenText(o)].filter(Boolean).join('　'), ...more });
  const tasks = of('task'), events = of('event'), notes = of('note'), files = of('file'); if (!page && !tasks.length && !events.length && !notes.length) throw new Error('這份快照裡的內容都上鎖了，沒有可以匯出的');
  const blocks = [...shownBlocks(snap), ...(tasks.length ? [head(2, '待辦'), ...tasks.map((o) => line(o, 'checkbox', { checked: o.status === 'done' }))] : []), ...(events.length ? [head(2, '日程'), ...events.map((o) => line(o, 'bullet'))] : []), ...(files.length ? [head(2, '檔案'), ...files.map((o) => ({ id: 's_' + o.id, type: 'file', indent: 0, blobId: o.blobId, name: titleOf(o), size: o.size || 0, mime: o.mime || '' }))] : []), ...(notes.length ? [head(2, '引用的筆記'), ...notes.flatMap((o) => [head(3, titleOf(o)), ...shownBlocks({ items: [{ id: o.id, kind: 'note', role: 'page', data: o }, ...snap.items.filter((i) => i.role !== 'page')] })])] : [])];
  return new File([await htmlFile({ ...(page || {}), title: page ? nameOf(page) : snap.title, blocks, day: null, daily: null, createdAt: snap.at })], `${fileName(snap.title)}.html`, { type: 'text/html' });
}
/** 一則筆記上了鎖：快照裡它的副本也是明文，一起刪掉。快照的主角就是它的，整份丟掉 */
export async function stripSnaps(noteId) {
  const all = [...store.everything(), ...store.everything({ trash: true })].filter((o) => o.kind === SNAP), whole = all.filter((s) => s.noteId === noteId).map((s) => s.id); if (whole.length) await store.destroy(whole);
  for (const s of all.filter((x) => x.noteId !== noteId && x.items.some((i) => i.id === noteId && i.data))) {
    store.update(s.id, { items: s.items.map((i) => (i.id === noteId ? { id: i.id, kind: i.kind, role: i.role, shut: true } : i)) }, { undo: false, keepTime: true });
    for (const v of await versionsOf(s.id)) await dropVersion(v.key);   // 快照本身的舊版本裡也有那一份明文
  }
}

// 對檔案、抽屜做的事：放進來、改名、搬、備註、星號、刪掉、發到聊天。每個畫面的按鈕都叫這裡。
import { h, icon, btn, row, list, area, time } from '../../social/kit.mjs';
import { pid, cache } from '../../social/net.mjs';
import { pick } from '../../social/media.mjs';
import { myMark } from '../store.mjs';
import { bin } from '../notes/bin.mjs';
import { cabinet, clean, split, holds, size, real, ROOM, DEEP } from './model.mjs';
import { Line } from './send.mjs';

const memo = new WeakMap();
/** 現在整個檔案庫的樣子（資料沒變就不重算） */
export function box(app) { let m = memo.get(app.store); if (!m) { memo.set(app.store, (m = { v: null })); app.store.on(() => { m.v = null; }); } return (m.v ||= cabinet(app.store)); }
export const starred = (f) => !!myMark(f.x, 'star');
export const who = (app, p) => (p === pid() ? '我' : app.room.nameOf(p));
export const mayDrop = (app, x) => x.author === pid() || app.lead;
/** 上次打開這個抽屜是什麼時候：之後別人放進來的，前面點一個小點 */
export const visits = (app) => { const c = cache('files.seen.' + app.room.id), at = (id) => (c.get() || {})[id || 'desk'] || 0; return { at, set(id) { const o = c.get() || {}; o[id || 'desk'] = Date.now(); c.set(o); }, first: () => !c.get(), isNew: (f, t = at(f.up?.id)) => t > 0 && f.who !== pid() && f.at > t }; };
/** 排法、清單或縮圖：每個抽屜各記各的，留在這台裝置 */
export const manner = (app, id) => { const c = cache('files.way.' + app.room.id), k = id || 'desk'; return { get: () => ({ sort: 'new', ...(c.get() || {})[k] }), set(o) { c.set({ ...(c.get() || {}), [k]: { ...(c.get() || {})[k], ...o } }); } }; };

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
/** 一個一個做，四個一起；伺服器說太快就等一下再繼續。回傳做成幾個，全部都沒成才丟錯 */
export async function each(items, fn) {
  let n = 0, bad = null; const left = [...items], lane = async () => { for (let x; (x = left.shift());) for (let i = 0; ; i++) { try { await fn(x); n++; break; } catch (e) { if (e.code === 'LINK_RATE' && i < 20) { await wait(4000); continue; } bad = e; break; } } };
  await Promise.all([lane(), lane(), lane(), lane()]); if (!n && bad) throw bad; return n;
}

// ---------- 放進來 ----------
export async function put(app, files, o = {}) {
  if (!files.length) return; const q = Line.of(app), no = await q.add(files, o), left = app.usage != null ? ROOM - app.usage - q.need : null;
  if (left != null && left < 0) app.toast('共享空間可能不夠：只剩 ' + size(real(Math.max(0, ROOM - app.usage))) + '。先清掉一些，或等一下看哪幾個放不進來。', { ms: 6000 });
  else if (no.length) app.toast(no.length === 1 ? '「' + no[0].name + '」' + no[0].why + '，沒有放。' : no.length + ' 個沒有放：' + no.slice(0, 2).map((x) => x.name + x.why).join('、') + (no.length > 2 ? '…' : ''), { ms: 6000 });
}
export async function choose(app, o = {}) { await put(app, await pick({ accept: '', multi: !o.to }), o); }
/** 電腦可以直接把檔案拖進來 */
export function catches(app, v, into) {
  let n = 0; const has = (e) => [...(e.dataTransfer?.types || [])].includes('Files'), on = (yes) => v.el.classList.toggle('files-over', yes);
  v.el.addEventListener('dragenter', (e) => { if (has(e)) { n++; on(true); } }); v.el.addEventListener('dragleave', (e) => { if (has(e) && --n <= 0) { n = 0; on(false); } }); v.el.addEventListener('dragover', (e) => { if (has(e)) e.preventDefault(); });
  v.el.addEventListener('drop', (e) => { if (!has(e)) return; e.preventDefault(); n = 0; on(false); put(app, [...e.dataTransfer.files], { into }).catch((x) => app.stage.fail(x)); });
}

// ---------- 抽屜 ----------
export async function newFolder(app, parent = null, name = null) {
  const up = parent && box(app).at(parent), t = name ?? await app.stage.ask({ title: up ? '在「' + up.name + '」裡分一格' : '新的抽屜', placeholder: '寫在標籤上的名字', max: 40, ok: '做好了', allowEmpty: false }); if (!t) return null;
  const b = box(app), sibs = up ? up.kids : b.roots; try { return await app.store.add('folder', { title: clean(t, 60), parent: parent || null, pos: app.store.after(sibs.map((n) => n.x)), data: { tone: sibs.length % 7 } }); } catch (e) { app.stage.fail(e); return null; }
}
/** 挑一個抽屜。回傳編號、null（桌上）；取消是 undefined */
export async function where(app, { title = '放到哪裡', now, node = null } = {}) {
  const b = box(app), rows = b.rows.filter((n) => (node ? holds(node, n) : true)), mark = (on) => (on ? icon('check', 'mark') : null);
  const l = app.stage.sheet({ title, full: rows.length > 7, body: list([row({ key: 'desk', icon: node ? 'archive' : 'inbox', title: node ? '最外層' : '桌上', sub: node ? '' : '不收進抽屜', chevron: false, end: mark(now === null), onclick: () => l.close(null) }), ...rows.map((n) => row({ key: n.id, icon: n.d ? 'folder' : 'archive', tone: toneOf(n), title: h('span.so-clip', { 'data-no-hans': '', style: { paddingLeft: n.d * 16 + 'px' } }, n.name), value: n.files.length ? String(n.files.length) : '', chevron: false, end: mark(now === n.id), onclick: () => l.close(n.id) })), row({ key: 'new', icon: 'plus', title: '新的抽屜', chevron: false, onclick: () => l.close('new') })]) });
  const r = await l.done; if (r !== 'new') return r; const x = await newFolder(app); return x ? x.id : undefined;
}
export const toneOf = (n) => { let r = n; while (r.up) r = r.up; return 't' + (Number.isInteger(n.x.data.tone) ? n.x.data.tone % 8 : 0); };
export function folderMenu(app, n, anchor, o = {}) {
  const s = app.store, sibs = n.up ? n.up.kids : box(app).roots, i = sibs.indexOf(n), swap = (k) => { const a = sibs[i + k], z = sibs[i + 2 * k]; s.save(n.id, { pos: k < 0 ? s.between(z?.x, a.x) : s.between(a.x, z?.x) }, { force: true }).catch((e) => app.stage.fail(e)); };
  app.stage.menu(anchor, [...(o.more || []),
    { icon: 'pencil', label: '改標籤', run: async () => { const t = await app.stage.ask({ title: '標籤上寫什麼', value: n.name, max: 40, allowEmpty: false }); if (t) s.save(n.id, { title: clean(t, 60) }).catch((e) => app.stage.fail(e)); } },
    { icon: 'palette', label: '標籤的顏色', run: () => paintIt(app, n.id) }, n.d < DEEP - 1 && { icon: 'folder-plus', label: '在裡面分一格', run: () => newFolder(app, n.id) },
    sibs[i - 1] && { icon: 'arrow-up', label: '往前一格', run: () => swap(-1) }, sibs[i + 1] && { icon: 'arrow-down', label: '往後一格', run: () => swap(1) },
    (n.up || box(app).roots.length > 1) && { icon: 'archive', label: '收進別的抽屜', run: async () => { const to = await where(app, { title: '收進哪裡', now: n.up?.id || null, node: n }); if (to !== undefined && to !== (n.up?.id || null)) s.save(n.id, { parent: to }, { force: true }).catch((e) => app.stage.fail(e)); } },
    mayDrop(app, n.x) && '-', mayDrop(app, n.x) && { icon: 'trash', label: n.d ? '拿掉這一格' : '拿掉這個抽屜', bad: true, run: () => dropFolder(app, n, o.leave) }]);
}
function paintIt(app, id) { const l = app.stage.sheet({ title: '標籤的顏色', body: () => { const n = box(app).at(id); return h('div.files-tones', { role: 'radiogroup', 'aria-label': '標籤的顏色' }, [...'01234567'].map((k) => h('button', { key: k, class: 't' + k, role: 'radio', 'aria-checked': toneOf(n) === 't' + k, 'aria-label': '顏色 ' + (+k + 1), onclick: () => app.store.save(id, { data: { tone: +k } }, { force: true }).then(() => l.redraw(), (e) => app.stage.fail(e)) }, icon('check', 16)))); } }); }
async function dropFolder(app, n, leave) {
  const s = app.store, all = []; const walk = (k) => { all.push(...k.files); k.kids.forEach(walk); }; walk(n); const mine = all.every((f) => mayDrop(app, f.x));
  let how = 'all'; if (all.length) how = await app.stage.choose({ title: '「' + n.name + '」裡還有 ' + all.length + ' 個檔案', items: [{ id: 'keep', icon: 'inbox', title: n.up ? '檔案留著，放回「' + n.up.name + '」' : '檔案留著，放回桌上' }, mine ? { id: 'all', icon: 'trash', title: '連檔案一起刪掉', bad: true } : { id: 'no', icon: 'trash', title: '連檔案一起刪掉', sub: '裡面有別人放的，要他自己或管理者才能刪', disabled: true }] });
  if (how !== 'keep' && how !== 'all') return; leave?.();
  try {
    if (how === 'keep') await each([...n.files, ...n.kids], (k) => s.save(k.id, { parent: n.up?.id || null }, { force: true }));
    await s.drop(n.id); s.sync().catch(() => {}); if (how === 'all' && all.length) remember(app, all, n); app.toast(all.length && how === 'all' ? '拿掉了抽屜和 ' + all.length + ' 個檔案' : '拿掉了', { action: { label: '復原', run: async () => { try { await s.restore(n.id); bin(app).forget(n.id); if (how === 'keep') await each([...n.files, ...n.kids], (k) => s.save(k.id, { parent: n.id }, { force: true })); } catch (e) { app.stage.fail(e); } } } });
  } catch (e) { app.stage.fail(e); }
}

// ---------- 檔案 ----------
const partsOf = (app, f) => f.vs.filter((v) => mayDrop(app, v)).flatMap((v) => [...(v.data.p || []), ...(v.data.t ? [v.data.t] : [])]);
const remember = (app, fs, folder) => bin(app).add(...(folder ? [{ i: folder.id, t: folder.name, n: fs.length, d: 1, s: fs.reduce((n, f) => n + f.all, 0), p: fs.flatMap((f) => partsOf(app, f)) }] : fs.map((f) => ({ i: f.id, t: f.name, n: 1, s: f.all, p: partsOf(app, f) }))));
export async function drop(app, fs) {
  const may = fs.filter((f) => mayDrop(app, f.x)), rest = fs.length - may.length, s = app.store; if (!may.length) { app.toast(fs.length > 1 ? '這些都是別人放的，只有放的人或管理者能刪。' : '這是' + who(app, fs[0].x.author) + '放的，只有放的人或管理者能刪。'); return false; }
  const done = []; try { await each(may, async (f) => { await s.drop(f.id); done.push(f); }); } catch (e) { app.stage.fail(e); return false; }
  remember(app, done); app.toast((done.length > 1 ? '刪掉了 ' + done.length + ' 個' : '刪掉了') + (rest ? '，另外 ' + rest + ' 個是別人放的，留著。' : ''), { action: { label: '復原', run: () => each(done, async (f) => { await s.restore(f.id); bin(app).forget(f.id); }).catch((e) => app.stage.fail(e)) } }); return true;
}
export async function move(app, fs, title) {
  const now = fs.length === 1 || fs.every((f) => f.up === fs[0].up) ? fs[0].up?.id || null : undefined, to = await where(app, { title: title || '搬到哪裡', now }); if (to === undefined || to === now) return false;
  const go = fs.filter((f) => (f.up?.id || null) !== to), s = app.store; try { await each(go, (f) => s.save(f.id, { parent: to }, { force: true })); } catch (e) { app.stage.fail(e); return false; }
  const n = to && box(app).at(to); app.toast('搬到' + (n ? '「' + n.name + '」' : '桌上') + '了', { action: { label: '復原', run: () => each(go, (f) => s.save(f.id, { parent: f.up?.id || null }, { force: true })).catch((e) => app.stage.fail(e)) } }); return true;
}
export async function rename(app, f) { const t = await app.stage.ask({ title: '改名字', value: f.base, hint: f.ext ? '後面的 .' + f.ext + ' 會留著。' : '', max: 90, allowEmpty: false, raw: true }); if (!t) return; const [base, ext] = split(clean(t, 110)); app.store.save(f.id, { title: ext && ext.toLowerCase() !== f.ext.toLowerCase() ? base + '.' + ext : base }).catch((e) => app.stage.fail(e)); }
export const star = (app, f, on = !starred(f)) => app.store.mark(f.id, 'star', on);
/** 備註：寫到一半別人也改了，兩段都放進來，看過再存 */
export function note(app, f) {
  let t = f.x.body, was = t; const l = app.stage.sheet({ title: '備註', focus: true, body: () => area({ id: 'files-note', value: t, max: 1000, placeholder: '這是什麼、從哪裡來的、要注意什麼', label: '備註', oninput: (x) => { t = x; } }), foot: [btn('存起來', app.run(async () => { const now = app.store.get(f.id); if (!now) throw new Error('這個檔案已經被刪掉了。'); if (now.body !== was && now.body !== t) { t = now.body + '\n' + t; was = now.body; l.redraw.now(); app.toast(who(app, now.editor) + '剛剛也寫了，兩段都放在一起，看過再存。'); return; } await app.store.save(f.id, { body: t.trim() }); l.close(); }), { kind: 'main' })] });
}
export async function share(app, f) { try { await app.share(f.x, [...f.name].length > 58 ? [...f.name].slice(0, 57).join('') + '…' : f.name); } catch (e) { app.stage.fail(e); } }
export const kindLine = (f) => { const d = f.v.data; return f.k.label + (f.k.view === 'pdf' && d.c ? '，' + d.c + ' 頁' : f.k.view === 'zip' && d.c ? '，裡面有 ' + d.c + ' 個檔案' : d.d ? '，' + time.track(d.d) : d.w && f.k.view === 'image' ? '，' + d.w + '×' + d.h : ''); };

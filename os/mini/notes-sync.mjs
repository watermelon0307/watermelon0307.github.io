// 匯出、匯入、和自己的 WebDAV 同步。檔案長什麼樣在 notes-files.mjs，連線在 notes-dav.mjs。
// 動手之前一定先列出會改什麼；兩邊都改過就留兩份；不會自動刪任何一頁。
import { h, icon, btn, row, list, section, empty, waiting, progress, name, time, field, input, segmented, copy } from '../social/kit.mjs';
import { pick, shrink, putBlob, blobURL, save } from '../social/media.mjs';
import { Book, typeOf } from './notes-kit.mjs';
import { locked, oops } from './parts.mjs';
import { toFiles, fromFile, plan, locate, putPics, compareDav, print, safeName, isPic, HOME } from './notes-files.mjs';
import { setting, davURL, Dav, isNote } from './notes-dav.mjs';

const script = (src) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL(src, import.meta.url).href; s.onload = ok; s.onerror = () => { s.remove(); no(new Error('讀檔案的工具還沒下載好，連上網路再試')); }; document.head.append(s); });
const zipper = async () => { if (!window.fflate) await script('../../vendor/fflate/fflate.umd.js'); return window.fflate; };
const picBlob = async (id) => (await fetch(await blobURL(id))).blob();
const flat = (s) => safeName(s, '').toLowerCase();
/** 沒標成 UTF-8 的壓縮檔（Mac 內建的那種），檔名會被當成別的文字：換回來 */
const real = (n) => { if (!/[\x80-\xff]/.test(n) || /[^\x00-\xff]/.test(n)) return n; try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(n, (c) => c.charCodeAt(0))); } catch { return n; } };

// ---------- 進度與預覽 ----------
/** 做久一點的事：蓋一張進度面板。job(say) → say('讀取', .3) */
async function busy(app, title, job) {
  let text = '', part = null, last = 0; const l = app.stage.sheet({ title, body: () => h('div.nt-busy', { role: 'status' }, h('p', text || '準備中'), progress(part || 0)) });
  try { return await job((t, p) => { text = t; part = p; if (Date.now() - last > 80 || p === 1) { last = Date.now(); l.redraw(); } }); } finally { l.close(); }
}
/** 列出會改什麼。groups：[{ title, note, icon, rows:[{ title, sub }] , ask }] → 按下去才做。回傳 true 或 null */
function review(app, { title, groups, go, extra }) {
  const live = groups.filter((g) => g.rows.length), open = new Set(live.length === 1 ? [0] : []);
  const l = app.stage.sheet({ title, body: () => [live.map((g, n) => { const some = open.has(n) ? g.rows.slice(0, 200) : g.rows.slice(0, 4); return section(g.title + ' ' + g.rows.length, { key: g.title, note: g.note }, g.ask?.(() => l.redraw()), list(some.map((x, i) => row({ key: g.title + i, icon: g.icon, tone: g.tone, title: name(x.title), sub: x.sub })), some.length < g.rows.length ? h('button.nt-rest', { key: 'more', onclick: () => { open.add(n); l.redraw(); } }, '看全部') : null)); }), extra?.()], foot: () => (go ? [btn('取消', () => l.close(null)), btn(go, () => l.close(true), { kind: 'main' })] : [btn('完成', () => l.close(null), { kind: 'main' })]) });
  return l.done;
}

// ---------- 寫進筆記 ----------
/** 檔案的內容 → 頁的欄位。原本的頁給了就只換檔案裡寫得出來的東西，圖示、釘選、影音留著 */
function patch(f, page, body, cover) {
  const title = page && flat(page.title) === flat(f.title) ? page.title : f.title;
  return { title, body, data: { tags: f.tags.length ? f.tags : null, cat: f.cat || null, facts: f.facts.length ? f.facts : null, cover: cover || (page && f.cover ? page.data.cover : null) || null } };
}
const clean = (p) => { const d = { ...p.data }; for (const k in d) if (d[k] == null) delete d[k]; return { ...p, data: d }; };
/** jobs：[{ f, page?, copy? }]；pics(ref, path) → 圖片編號 或 null。先放圖、再一次寫完 */
async function put(app, book, jobs, homes, pics, say) {
  const s = app.store, shelves = new Map(book.shelves.map((x) => [flat(x.title), x.id])), ops = [], ids = []; let pos = s.after(s.list('shelf'));
  const shelf = (dir) => { if (!dir) return null; const k = flat(dir); if (!shelves.has(k)) { const id = crypto.randomUUID(), hm = homes.find((x) => flat(x.dir) === k); ops.push({ kind: 'shelf', id, patch: { title: dir.slice(0, 80), body: '', pos: pos += 1024, data: hm?.type ? { type: hm.type } : {} } }); shelves.set(k, id); } return shelves.get(k); };
  const fill = async (f) => { const swap = new Map(); for (const r of [...f.pics, ...(f.cover ? [f.cover] : [])]) if (!swap.has(r)) { const id = await pics(r, f.path); if (id) swap.set(r, id); } return { body: putPics(f.body, swap), cover: swap.get(f.cover) }; };
  for (const [i, j] of jobs.entries()) {
    say('整理 ' + (i + 1) + '／' + jobs.length, i / jobs.length * .8); const { body, cover } = await fill(j.f), now = j.page && s.get(j.page.id);
    if (now && !j.copy && now.body === j.page.body && now.title === j.page.title) { ops.push({ id: now.id, patch: { ...patch(j.f, now, body, cover), ...(flat(j.f.dir) !== flat(book.shelves.find((x) => x.id === now.parent)?.title || '') ? { parent: shelf(j.f.dir) } : {}) } }); ids.push(now.id); }
    else { const id = crypto.randomUUID(), p = clean(patch(j.f, null, body, cover)); if (now || j.copy) p.title = (p.title + '（另一份）').slice(0, 80); ops.push({ kind: 'page', id, patch: { ...p, parent: shelf(j.f.dir) } }); ids.push(id); }
  }
  for (const f of homes) { const id = f.dir && shelf(f.dir), x = id && s.get(id), { body } = await fill(f); if (!id) continue; if (x) { if (x.body !== body) ops.push({ id, patch: { body } }); } else { const o = ops.find((z) => z.id === id); if (o) o.patch.body = body; } }
  // 新的一批寫完；改舊的要一個一個送（有版本記錄的內容，伺服器要逐頁比對版本）
  const fresh = ops.filter((o) => o.kind), old = ops.filter((o) => !o.kind); say('寫進筆記', .8); if (fresh.length) await s.many(fresh, (p) => say('寫進筆記', .8 + p * .05));
  for (const [i, o] of old.entries()) {
    say('寫進筆記 ' + (i + 1) + '／' + old.length, .85 + i / old.length * .15);
    try { await s.save(o.id, o.patch); } catch (e) { if (e.code !== 'CONFLICT' || s.get(o.id)?.kind !== 'page') throw e; const n = s.add('page', { ...clean(o.patch), title: (o.patch.title + '（另一份）').slice(0, 80), parent: o.patch.parent ?? s.get(o.id).parent }); await n; ids[ids.indexOf(o.id)] = n.id; }   // 就在這一刻有人改了同一頁：兩份都留
  }
  return ids;
}
const line = (dir) => dir || '不分類';

// ---------- 匯出 ----------
async function takeOut(app, book, shelf) {
  const all = { shelves: shelf ? book.shelves.filter((x) => x.id === shelf) : book.shelves, pages: shelf ? book.in(shelf) : book.pages }; if (!all.pages.length && !all.shelves.length) throw new Error('還沒有筆記可以匯出');
  const { files, pics } = toFiles(all), title = safeName(shelf ? all.shelves[0]?.title : app.room.title + '的筆記'); let lost = 0;
  const blob = await busy(app, '匯出', async (say) => {
    const F = await zipper(), enc = new TextEncoder(), tree = {}; for (const f of files) tree[f.path] = enc.encode(f.text);
    for (const [i, p] of pics.entries()) { say('圖片 ' + (i + 1) + '／' + pics.length, i / pics.length); try { tree[p.path] = [new Uint8Array(await (await picBlob(p.id)).arrayBuffer()), { level: 0 }]; } catch { lost++; } }
    say('打包', 1); return new Blob([F.zipSync(tree, { level: 6 })], { type: 'application/zip' });
  });
  if (await save(blob, title + '.zip', 'application/zip')) app.toast(lost ? '已匯出，' + lost + ' 張圖拿不到' : '已匯出 ' + all.pages.length + ' 頁');
}

// ---------- 匯入 ----------
async function bringIn(app, book) {
  const picked = await pick({ accept: '.zip,.md,.markdown,.txt,.png,.jpg,.jpeg,.webp,application/zip,text/markdown,text/plain,image/*', multi: true }); if (!picked.length) return;
  const { notes, pics } = await busy(app, '讀取檔案', async (say) => {
    const notes = [], pics = new Map(), text = (u) => new TextDecoder().decode(u);
    for (const [i, f] of picked.entries()) {
      say(f.name, i / picked.length); if (f.size > 150 * 1048576) throw new Error('「' + f.name + '」太大了，分成幾個再匯入');
      if (/\.zip$/i.test(f.name)) { if (!window.YWDocRead) await script('../doc-read.js'); const z = await window.YWDocRead.unzip(f, (n) => /\.(md|markdown|txt|png|jpe?g|webp|gif)$/i.test(n) && !/(^|\/)(\.|__MACOSX)/.test(n)); for (const [n, u] of Object.entries(z)) { const p = real(n).replace(/\\/g, '/'); if (isPic(p)) pics.set(p, new Blob([u])); else notes.push([p, text(u)]); } }
      else if (isPic(f.name)) pics.set(f.name, f); else notes.push([f.name, await f.text()]);
    }
    const tops = new Set(notes.map(([p]) => p.split('/')[0])); if (notes.length > 1 && tops.size === 1 && notes.every(([p]) => p.split('/').length > 2)) { const cut = [...tops][0].length + 1; for (const n of notes) n[0] = n[0].slice(cut); for (const [p, b] of [...pics]) if (p.startsWith([...tops][0] + '/')) { pics.delete(p); pics.set(p.slice(cut), b); } }   // 整包又包在一個資料夾裡
    return { notes, pics };
  });
  if (!notes.length) throw new Error('裡面沒有 .md 筆記'); if (notes.length > 1000) throw new Error('一次最多 1000 頁，分成幾個資料夾再匯入');
  const files = notes.map(([p, t]) => fromFile(p, t)), jobs = plan({ shelves: book.shelves, pages: book.pages }, files), of = (k) => jobs.filter((j) => j.how === k), homes = files.filter((f) => f.home); let twice = true;
  const cut = notes.filter(([, t]) => t.length > 60000).length, view = (j) => ({ title: j.in.title, sub: line(j.in.dir) }), work = of('new').length + of('edit').length;
  const ask = (redraw) => segmented([['two', '留兩份'], ['new', '換成新的']], twice ? 'two' : 'new', (t) => { twice = t === 'two'; redraw(); }, { name: 'nt-twice', key: 'twice' });
  const yes = await review(app, { title: work ? '會匯入這些' : '沒有新的內容', go: work ? '匯入' : null, groups: [{ title: '新增', icon: 'plus', tone: 't6', rows: of('new').map(view) }, { title: '和現在不一樣', icon: 'copy', tone: 't1', rows: of('edit').map(view), ask }, { title: '一樣，不用動', icon: 'check', rows: of('same').map(view) }], extra: () => (cut ? h('p.so-note', cut + ' 頁超過六萬字，後面的會放不進來。') : null) }); if (!yes) return;
  const done = new Map(); let lost = 0;
  const put1 = async (ref, from) => { const p = locate(ref, from, [...pics.keys()]); if (!p) { const old = /附件\/([0-9a-f]{8})\.jpg$/i.exec(ref)?.[1], id = old && known(book).find((x) => x.startsWith(old)); if (!id) lost++; return id || null; } if (!done.has(p)) done.set(p, await upload(app, pics.get(p), p).catch(() => { lost++; return null; })); return done.get(p); };
  const n = await busy(app, '匯入', (say) => put(app, book, [...of('new').map((j) => ({ f: j.in })), ...of('edit').map((j) => ({ f: j.in, page: j.page, copy: twice }))], homes, put1, say));
  app.toast('已匯入 ' + n.length + ' 頁' + (lost ? '，' + lost + ' 張圖找不到' : ''));
}
const known = (book) => [...new Set(book.pages.flatMap((p) => [p.data.cover, ...[...p.body.matchAll(/\(pic:([0-9a-f-]{36})\)/gi)].map((m) => m[1])]).filter(Boolean))];
const upload = async (app, blob, path) => { const x = await shrink(blob, { side: 1600, bytes: 900000 }); return putBlob(app.room.id, x.data, path.split('/').pop()); };

// ---------- WebDAV ----------
async function connect(app, old) {
  const f = { url: old?.url || '', user: old?.user || '', pass: old?.pass || '' };
  const l = app.stage.sheet({ title: 'WebDAV', body: () => [
    field('資料夾網址', input({ value: f.url, type: 'url', mode: 'url', placeholder: 'https://', oninput: (t) => { f.url = t; } }), { key: 'u' }),
    field('帳號', input({ value: f.user, placeholder: '輸入帳號', oninput: (t) => { f.user = t; } }), { key: 'n' }), field('密碼', input({ value: f.pass, type: 'password', placeholder: '輸入密碼', oninput: (t) => { f.pass = t; } }), { key: 'p' }),
    h('p.so-note', '帳號和密碼只存在這台裝置，由瀏覽器直接連到你的伺服器。')
  ], foot: () => [btn('連線', app.run(async () => {
    const url = davURL(f.url); if (!url) throw new Error('網址要是 https 開頭的完整網址。'); const c = { url, user: f.user.trim(), pass: f.pass }, d = new Dav(c);
    try { if (!(await d.tree())) await d.begin(); } catch (e) { if (e.code === 'DAV_CORS') return howto(app); throw e; }
    await setting.set(app.room.id, { ...(old?.url === url ? old : { was: {}, pics: {} }), ...c }); l.close(true);
  }), { kind: 'main' })] });
  return l.done;
}
const HEAD = () => ['Access-Control-Allow-Origin: ' + location.origin, 'Access-Control-Allow-Methods: GET, PUT, DELETE, PROPFIND, MKCOL, OPTIONS', 'Access-Control-Allow-Headers: Authorization, Content-Type, Depth'].join('\n');
function howto(app) {
  const l = app.stage.sheet({ title: '伺服器還沒允許連線', body: () => [h('p.nt-say', '先確認網址打得開。打得開的話，在伺服器加上這三行，再連一次：'), h('pre.nt-head', { 'data-no-hans': '', tabindex: 0 }, HEAD()), h('p.so-note', '用現成的雲端硬碟、改不了設定，就用匯出和匯入。')], foot: () => [btn('複製', async () => app.toast(await copy(HEAD()) ? '已複製' : '沒有複製成功')), btn('知道了', () => l.close(), { kind: 'main' })] });
  return l.done;
}
const localFiles = (book) => { const r = toFiles({ shelves: book.shelves, pages: book.pages }); return { ...r, files: r.files.map((f) => ({ ...f, page: f.page || f.shelf })) }; };
async function look(app, book, set, say) {
  const d = new Dav(set); say('看看伺服器', .05); let tree = await d.tree(); if (!tree) { await d.begin(); tree = new Map(); }
  const notes = new Map([...tree].filter(([p]) => isNote(p))); if (notes.size > 2000) throw new Error('這個資料夾超過 2000 頁，換一個小一點的資料夾');
  const mine = localFiles(book), r = compareDav(set.was || {}, mine.files, notes), text = new Map(), need = [...r.down.map((x) => x.path), ...r.both.map((x) => x.path)];
  for (const [i, p] of need.entries()) { say('讀取 ' + (i + 1) + '／' + need.length, .1 + i / need.length * .9); text.set(p, await (await d.read(p)).text()); }
  const by = new Map(mine.files.map((f) => [f.page, f])), calm = [], base = (t) => t.replace(/\r\n?/g, '\n').trimEnd();
  r.both = r.both.filter((x) => { if (base(text.get(x.path)) !== base(x.file.text)) return true; calm.push(x); return false; });   // 第一次連上、內容本來就一樣
  for (const x of r.down) { const f = x.file = fromFile(x.path, text.get(x.path)); if (!x.page && f.id) { const gone = r.left.find((z) => z.side === 'here' && z.page === f.id); if (gone) { x.page = f.id; r.left.splice(r.left.indexOf(gone), 1); if (print(by.get(f.id).text) !== set.was[f.id].print) { x.twice = true; } } else if (r.left.some((z) => z.side === 'there' && set.was[f.id]?.path === z.path)) f.id = null; } }
  for (const x of r.both) x.theirs = fromFile(x.path, text.get(x.path));
  return { d, tree, mine, ...r, calm, key: JSON.stringify([r.up.map((x) => x.path + print(x.text)), r.down.map((x) => x.path + notes.get(x.path)), r.both.map((x) => x.path + notes.get(x.path) + print(x.file.text)), r.left]) };
}
async function sync(app, book, set, redraw) {
  const p = await busy(app, '同步', (say) => look(app, book, set, say)), at = (path) => { const seg = path.replace(/\.(md|markdown)$/i, '').split('/'); const n = seg.pop(); return { title: n === HOME ? '首頁' : n, sub: line(seg.join('／')) }; }, any = p.up.length + p.down.length + p.both.length;
  const yes = await review(app, { title: any ? '會同步這些' : '兩邊都一樣', go: any ? '同步' : null, groups: [{ title: '傳到伺服器', icon: 'upload', tone: 't6', rows: p.up.map((x) => (x.from ? { ...at(x.path), sub: '從「' + at(x.from).title + '」改名或搬過來' } : at(x.path))) }, { title: '拿到這裡', icon: 'download', tone: 't1', rows: p.down.map((x) => at(x.path)) }, { title: '兩邊都改過', icon: 'copy', tone: 't4', note: '兩份都會留著，伺服器那份另外存成一頁。', rows: p.both.map((x) => at(x.path)) }, { title: '只剩一邊，不會動', icon: 'circle-alert', rows: p.left.map((x) => ({ title: at(x.path).title, sub: x.side === 'here' ? '伺服器上已經刪掉' : '這裡已經刪掉' })) }] });
  if (!yes) { if (!any && p.calm.length) await record(app, book, set, p.calm.map((x) => [x.file.page, x.path]), p.tree); else if (!any) { await setting.set(app.room.id, { ...set, at: Date.now() }); } redraw(); return; }
  let lost = 0;
  const done = await busy(app, '同步', async (say) => {
    const now = await look(app, book, set, say); if (now.key !== p.key) throw Object.assign(new Error('剛剛又有人改了，再看一次會同步什麼'), { code: 'AGAIN' }); const { d, tree } = now, pics = { ...(set.pics || {}) }, ours = new Map(now.mine.pics.map((x) => [x.path, x.id]));
    const get = async (ref, from) => { const path = locate(ref, from, [...tree.keys()]); if (!path) { lost++; return null; } if (ours.has(path)) return ours.get(path); const tag = path + '|' + tree.get(path); if (!pics[tag]) { try { pics[tag] = await upload(app, await (await d.read(path)).blob(), path); } catch { lost++; return null; } } return pics[tag]; };
    const jobs = [], homes = [], twin = []; for (const x of now.down) { if (x.file.home) homes.push(x.file); else jobs.push({ x, f: x.file, page: x.page && app.store.get(x.page), copy: !!x.twice }); } for (const x of now.both) { if (x.theirs.home) { twin.push(x); jobs.push({ f: { ...x.theirs, title: x.theirs.dir + ' 首頁' }, copy: true }); } else { twin.push(x); jobs.push({ f: x.theirs, copy: true }); } }
    const ids = jobs.length || homes.length ? await put(app, book, jobs, homes, get, (t, n) => say(t, n * .4)) : [];
    const pairs = now.calm.map((x) => [x.file.page, x.path]); jobs.forEach((j, i) => { if (j.x) pairs.push([ids[i], j.x.path]); }); for (const f of homes) { const s = book.shelves.find((z) => flat(z.title) === flat(f.dir)); if (s) pairs.push([s.id, f.path]); }
    const fresh = localFiles(book), known = new Set(pairs.map((x) => x[0])), up = [...now.up.map((x) => ({ ...x })), ...now.both.map((x) => x.file), ...fresh.files.filter((f) => ids.includes(f.page) && !known.has(f.page))];
    const want = new Set(up.flatMap((f) => [...f.text.matchAll(/附件\/[0-9a-f]{8}\.jpg/g)].map((m) => m[0]))), send = fresh.pics.filter((x) => want.has(x.path) && !tree.has(x.path)); let n = 0; const all = send.length + up.length || 1, tick = () => say('上傳 ' + n + '／' + all, .4 + n++ / all * .5);
    for (const x of send) { tick(); let b; try { b = await picBlob(x.id); } catch { lost++; continue; } await d.write(x.path, b, b.type || 'image/jpeg'); }
    const wrote = [];
    try { for (const f of up) { tick(); await d.write(f.path, f.text, 'text/markdown; charset=utf-8'); if (f.from) await d.drop(f.from); pairs.push([f.page, f.path]); wrote.push(f); } }
    finally { say('記下這次的結果', .95); await record(app, book, { ...set, pics }, pairs, await d.tree(), new Map(wrote.map((f) => [f.page, f.text]))); }
    return any;
  });
  redraw(); app.toast('已同步 ' + done + ' 頁' + (lost ? '，' + lost + ' 張圖拿不到' : ''));
}
/** 記下兩邊現在的樣子。sent：真的傳過去的字（傳的時候又有人改，下次才看得出來） */
async function record(app, book, set, pairs, tree, sent = new Map()) {
  const now = new Map(localFiles(book).files.map((f) => [f.page, f])), was = { ...(set.was || {}) };
  for (const [id, path] of pairs) { const f = now.get(id), tag = tree?.get(path); if (f && tag != null) was[id] = { path, made: f.path, etag: tag, print: print(sent.get(id) ?? f.text) }; }
  const v = { ...set, was, at: Date.now() }; await setting.set(app.room.id, v); return v;
}

// ---------- 畫面 ----------
export function openSync(app, book, shelfId) {
  let set, ready = false;
  app.page((v) => {
    const load = async () => { set = await setting.get(app.room.id); ready = true; v.redraw(); }, fail = oops(app, () => v.redraw()), run = (fn) => app.run(async () => { try { await fn(); } catch (e) { if (e.code === 'DAV_CORS') await howto(app); else throw e; } });
    v.title(locked(app) ? '匯出' : '匯入與同步', { sub: app.room.title });
    const go = run(() => sync(app, book, set, load)), forget = async () => { if (await app.stage.confirm({ title: '移除這個伺服器？', text: '這台裝置會忘記網址、帳號和密碼。兩邊的筆記都不會刪掉。', ok: '移除', danger: true })) { await setting.del(app.room.id); load(); } };
    const more = async () => { const c = await app.stage.choose({ title: 'WebDAV', items: [{ id: 'edit', title: '修改連線', icon: 'server' }, { id: 'drop', title: '移除伺服器', icon: 'trash' }] }); if (c === 'edit') { if (await connect(app, set)) load(); } else if (c === 'drop') forget(); };
    v.draw(() => {
      const ro = locked(app), shelf = shelfId && app.store.get(shelfId), n = book.pages.length;
      return [section('匯出', { note: 'zip 解開就是 Obsidian 的資料夾，連結與圖片都在。' }, list(
        shelf ? row({ key: 'one', icon: typeOf(shelf).icon, tone: 't1', title: name(shelf.title), value: book.in(shelf.id).length + ' 頁', onclick: app.run(() => takeOut(app, book, shelf.id)) }) : null,
        row({ key: 'all', icon: 'file-archive', tone: 't6', title: '全部筆記', value: n + ' 頁', disabled: !n, onclick: app.run(() => takeOut(app, book)) }),
        !shelf && book.shelves.length ? row({ key: 'pick', icon: 'folder', tone: 't3', title: '選一個書架', onclick: app.run(async () => { const id = await app.stage.choose({ title: '匯出哪一個', items: book.shelves.map((x) => ({ id: x.id, title: name(x.title), icon: typeOf(x).icon })) }); if (id) await takeOut(app, book, id); }) }) : null)),
      ro ? null : section('匯入', list(row({ key: 'in', icon: 'upload', tone: 't4', title: '選擇檔案', value: 'zip・md', onclick: app.run(() => bringIn(app, book)) }))),
      ro || !ready ? null : section('WebDAV', list(set?.url ? [row({ key: 'at', icon: 'server', tone: 't2', title: name(new URL(set.url).host), value: set.at ? time.ago(set.at) : '還沒同步', onclick: more }), h('div.nt-go', { key: 'go' }, btn('開始同步', go, { kind: 'main', block: true }))] : row({ key: 'set', icon: 'server', tone: 't2', title: '連到我的伺服器', value: '未設定', onclick: app.run(async () => { if (await connect(app)) { await load(); } }) })))];
    });
    load().catch(fail);
  });
}

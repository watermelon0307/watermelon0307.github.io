// 檔案庫：資料夾、檔案、版本、預覽、下載。檔案本體在 files-store.mjs。
//   folder：資料夾（可以一層一層放）
//   file  ：title 檔名、body 說明、parent 資料夾；data：{ f:檔案編號, size, mime, thumb?:縮圖（putBlob）, w?, h? }
//   ver   ：同一個檔案的新版本，parent 是那個 file；title 檔名、body 這一版改了什麼、data 同上。最新的那個就是現在的版本
import { h, icon, btn, iconBtn, section, list, row, empty, finder, chips, avatar, name, time, css, field, area, input, progress, waiting, broken } from '../social/kit.mjs';
import { pick, shrink, putBlob, blobURL, save } from '../social/media.mjs';
import { md, mdReady } from '../social/markdown.mjs';
import { marks, myMark } from './store.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { sendFile, fileBlob, fileURL, dropFiles, space, sort, ext, LOOK, bytes, ONE } from './files-store.mjs';

await Promise.all([css(import.meta.url, './files.css'), mdReady]);
const KINDS = [[null, '全部'], ['image', '圖片'], ['video', '影片'], ['audio', '聲音'], ['doc', '文件'], ['zip', '壓縮檔'], ['other', '其他']];
const who = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
const versions = (app, x) => [x, ...app.store.list('ver', { parent: x.id })].sort((a, b) => b.made - a.made);
const nowOf = (app, x) => versions(app, x)[0];
const kindOf = (x) => sort(x.title, x.data.mime);
const face = (x, k = kindOf(x)) => (x.data.thumb ? h('span.fl-face.pic', { key: x.data.thumb, keep: true }, h('img', { alt: '', ref: (el) => blobURL(x.data.thumb).then((u) => { el.src = u; }, () => {}) }), k === 'video' && icon('play', 'fill')) : h('span.so-tile.fl-face', { class: LOOK[k][1] }, icon(LOOK[k][0])));

/** 照片、影片先做一張小縮圖，清單就不用下載整個檔案 */
async function poster(app, file, k) {
  try {
    if (k === 'image') { const s = await shrink(file, { side: 360, bytes: 60000 }), im = await createImageBitmap(file).catch(() => null), o = { thumb: await putBlob(app.room.id, s.data, 'thumb'), w: im?.width || s.w, h: im?.height || s.h }; im?.close?.(); return o; }
    if (k !== 'video') return {};
    const url = URL.createObjectURL(file), v = h('video', { muted: true, playsinline: '', preload: 'auto' });
    try {
      v.src = url; await new Promise((ok, no) => { v.onloadeddata = ok; v.onerror = no; setTimeout(no, 6000); }); v.currentTime = Math.min(1, (v.duration || 2) / 3); await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 2500); });
      const c = document.createElement('canvas'), z = Math.min(1, 480 / Math.max(v.videoWidth, v.videoHeight)); c.width = Math.round(v.videoWidth * z); c.height = Math.round(v.videoHeight * z); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
      return { thumb: await putBlob(app.room.id, c.toDataURL('image/jpeg', .72), 'thumb'), w: v.videoWidth, h: v.videoHeight, secs: Math.round(v.duration) || undefined };
    } finally { URL.revokeObjectURL(url); }
  } catch { return {}; }   // 縮圖做不出來不影響檔案
}

function folderPage(app, up, at) {
  const s = app.store; let q = '', kind = null, by = 'new', used = null, most = 60;
  app.page((v) => {
    const here = () => (at ? s.get(at) : null);
    const choose = async () => { const fs = await pick({ accept: '*/*', multi: true }); if (fs.length) up.add(fs, at); };
    const newFolder = async () => { const t = await app.stage.ask({ title: '新增資料夾', placeholder: '輸入名稱', max: 40, allowEmpty: false, ok: '新增' }); if (t) await s.add('folder', { title: t, parent: at, pos: s.after(s.list('folder', { parent: at })) }).catch(oops(app)); };
    const drop = async () => {
      const x = here(), inside = (id) => [...s.list('file', { parent: id }), ...s.list('folder', { parent: id }).flatMap((f) => inside(f.id))], all = inside(at);
      if (!await app.stage.confirm({ title: '刪除「' + x.title + '」？', text: all.length ? '裡面的 ' + all.length + ' 個檔案會一起永久刪除，無法復原。' : '這個資料夾是空的。', ok: '刪除', danger: true })) return;
      try { const ids = all.flatMap((f) => versions(app, f).map((y) => y.data.f)); const kids = (id) => s.list('folder', { parent: id }).flatMap((f) => [...kids(f.id), f.id]); for (const f of all) await s.drop(f.id); for (const id of [...kids(at), at]) await s.drop(id); await dropFiles(ids).catch(() => {}); app.toast('已刪除'); v.close(); } catch (e) { app.stage.fail(e); }
    };
    const menu = () => [!locked(app) && { icon: 'folder-plus', label: '新增資料夾', run: newFolder }, { icon: 'sort', label: '排序', sub: { new: '最近放的', name: '檔名', big: '大小' }[by], run: async () => { const r = await app.stage.choose({ title: '排序', value: by, items: [{ id: 'new', title: '最近放的' }, { id: 'name', title: '檔名' }, { id: 'big', title: '大小' }] }); if (r) { by = r; v.redraw(); } } },
      at && !locked(app) && { icon: 'pencil', label: '資料夾名稱', run: async () => { const t = await app.stage.ask({ title: '資料夾名稱', value: here().title, max: 40, allowEmpty: false }); if (t) s.save(at, { title: t }).catch(oops(app)); } }, at && !locked(app) && { icon: 'trash', label: '刪除資料夾', bad: true, run: drop }];
    v.right(app.more(menu, at ? { share: () => here() } : {}));
    v.on(up.on(() => v.redraw())); const measure = () => space(app.room.id).then((r) => { used = r; if (v.alive) v.redraw(); }, () => {}); if (!at) { measure(); v.on(up.on((what) => what === 'done' && measure())); v.onShow(measure); }
    v.draw(() => {
      const x = here(); if (at && !x) { v.foot(); return empty({ icon: 'folder', title: '這個資料夾不在了' }); }
      v.title(at ? name(x.title) : '檔案庫', { sub: at ? '' : app.room.title });
      const ro = locked(app), dirs = s.list('folder', { parent: at }), every = s.list('file'), k = q.trim().toLowerCase(), wide = k || kind;   // 搜尋、篩選時看這一層底下的全部
      const under = (id) => { for (let n = 0; id && n < 40; n++) { if (id === at) return true; id = s.get(id)?.parent; } return !at; };
      const files = every.filter((f) => (wide ? under(f.parent) : (f.parent || null) === at)).map((f) => ({ f, n: nowOf(app, f) })).filter(({ f, n }) => (!kind || kindOf(n) === kind) && (!k || (f.title + ' ' + n.title + ' ' + f.body).toLowerCase().includes(k)))
        .sort((a, b) => (by === 'name' ? a.f.title.localeCompare(b.f.title, 'zh-Hant', { numeric: true }) : by === 'big' ? b.n.data.size - a.n.data.size : b.n.made - a.n.made));
      const going = up.list.filter((u) => u.at === at), kinds = new Set(every.filter((f) => under(f.parent)).map((f) => kindOf(nowOf(app, f)))), bare = !dirs.length && !files.length && !going.length && !wide;
      if (ro || bare) v.foot(); else v.foot(btn('放檔案', choose, { kind: 'main', icon: 'upload' }));
      if (bare) return [lockBar(app), empty({ icon: 'folder-open', title: at ? '這個資料夾是空的' : '大家的檔案放這裡', text: '每個檔案最大 20 MB', action: ro ? null : { label: '放檔案', icon: 'upload', onclick: choose } }), !at && !ro ? h('div.fl-next', btn('新增資料夾', newFolder, { small: true })) : null];
      return [lockBar(app), every.length > 5 || wide ? finder({ value: q, placeholder: '搜尋檔案', oninput: (t) => { q = t; v.redraw(); } }) : null,
        kinds.size > 1 || kind ? h('div.fl-pad', { key: 'kinds' }, chips(KINDS.filter(([c]) => !c || kinds.has(c) || c === kind), kind, (c) => { kind = c; v.redraw(); }, { line: true, label: '種類' })) : null,
        !wide && dirs.length ? h('div.fl-dirs', { key: 'dirs' }, dirs.map((d) => { const n = s.list('file', { parent: d.id }).length + s.list('folder', { parent: d.id }).length; return h('button', { key: d.id, onclick: () => folderPage(app, up, d.id) }, icon('folder', 24), h('span', name(d.title, { class: 'so-clip' }), h('small', n ? n + ' 項' : '空的'))); })) : null,
        going.length ? section('上傳中', { key: 'up' }, h('div.so-list', going.map((u) => h('div.fl-up', { key: u.id }, h('span.so-tile', { class: LOOK[u.kind][1] }, icon(u.error ? 'circle-alert' : LOOK[u.kind][0])), h('span.x', h('b.so-clip', name(u.name)), u.error ? h('small.bad', u.error) : progress(u.part, 1, { label: u.name + ' 上傳進度' })), u.error ? iconBtn('refresh', '再試一次', () => u.retry()) : null, iconBtn('x', u.error ? '收起來' : '取消', () => u.stop()))))) : null,
        files.length ? h('div.so-list.fl-list', { key: 'files' }, files.slice(0, most).map(({ f, n }) => h('button.fl-item', { key: f.id, onclick: () => filePage(app, up, f.id) }, face(n), h('span.x', name(f.title, { class: 'so-clip' }), h('small.so-clip', bytes(n.data.size), '・', who(app, n.author), '・', time.ago(n.made)))))) : wide ? empty({ small: true, title: '沒有符合的檔案' }) : null,
        files.length > most ? h('div.fl-next', btn('更多', () => { most += 60; v.redraw(); }, { small: true })) : null,
        !at && !wide && used ? h('div.fl-space', { key: 'space' }, progress(used.used, used.most, { label: '已用空間' }), h('small', '已用 ' + bytes(used.used) + '，共 ' + bytes(used.most))) : null];
    });
  });
}

function filePage(app, up, id) {
  const s = app.store;
  app.page((v) => {
    const get = () => s.get(id); let shown = '', view = null, step = 0;
    const fail = oops(app, () => v.redraw());
    const mine = (x) => x.author === app.me || app.lead;
    const menu = () => { const x = get(); if (!x) return []; const ro = locked(app); return [!ro && { icon: 'upload', label: '放新版本', run: async () => { const [f] = await pick({ accept: '*/*' }); if (f) newVersion(x, f); } }, !ro && mine(x) && { icon: 'pencil', label: '名稱與說明', run: () => edit(x) }, !ro && mine(x) && { icon: 'folder', label: '移動', run: () => move(x) }, !ro && mine(x) && { icon: 'trash', label: '刪除', bad: true, run: () => drop(x) }]; };
    v.right(app.more(menu, { share: () => get() }));
    const newVersion = async (x, f) => { const t = await app.stage.ask({ title: '放新版本', label: f.name + '・' + bytes(f.size), placeholder: '改了什麼', max: 200, ok: '放上去' }); if (t != null) up.add([f], x.id, { ver: x.id, note: t }); };
    const edit = (x) => { const f = { title: x.title, body: x.body }; const l = app.stage.sheet({ title: '名稱與說明', body: () => [field('檔名', input({ value: f.title, max: 120, raw: true, oninput: (t) => { f.title = t; } })), field('說明', area({ value: f.body, max: 1000, placeholder: '輸入說明', oninput: (t) => { f.body = t; } }))], foot: [btn('儲存', app.run(async () => { const t = f.title.replace(/\s+/g, ' ').trim(); if (!t) throw new Error('檔名不能是空的。'); await s.save(id, { title: t, body: f.body.trim() }); l.close(); }), { kind: 'main' })] }); };
    const move = async (x) => { const path = (d) => (d.parent && s.get(d.parent) ? path(s.get(d.parent)) + ' / ' : '') + d.title, to = await app.stage.choose({ title: '移到', value: x.parent || '', items: [{ id: '', title: '檔案庫', icon: 'house' }, ...s.list('folder').map((d) => ({ id: d.id, title: name(path(d)), icon: 'folder' }))] }); if (to != null) s.save(id, { parent: to || null }).then(() => app.toast('移好了'), fail); };
    const drop = async (x) => {
      const all = versions(app, x); if (!await app.stage.confirm({ title: '永久刪除？', text: '「' + x.title + '」' + (all.length > 1 ? '和 ' + (all.length - 1) + ' 個其他版本' : '') + '會從檔案庫刪掉，無法復原。', ok: '刪除', danger: true })) return;
      try { const ids = all.map((y) => y.data.f); await s.drop(id); await dropFiles(ids).catch(() => {}); app.toast('已刪除'); v.close(); } catch (e) { fail(e); }
    };
    const download = (y) => app.run(async () => { await save(await fileBlob(y.data.f, (p) => { step = p; }), y.title || get().title, y.data.mime); });
    v.on(up.on(() => v.redraw()));
    v.draw(() => {
      const x = get(); if (!x) { v.foot(); return empty({ icon: 'file', title: '這個檔案不在了', action: { label: '回檔案庫', kind: 'ghost', onclick: () => v.stage.back() } }); }
      const all = versions(app, x), n = all[0], k = kindOf(n), likes = marks(x, 'like'), my = !!myMark(x, 'like'), going = up.list.filter((u) => u.ver === id);
      if (shown !== n.data.f) { shown = n.data.f; view = preview(app, v, n, k); }
      v.title(name(x.title), { sub: LOOK[k][2] + '・' + bytes(n.data.size) }); v.foot(h('button.fl-like', { class: 'fit', 'aria-pressed': my, 'aria-label': '喜歡', disabled: locked(app), onclick: () => s.mark(id, 'like', !my).catch(fail) }, icon('heart', my ? 'fill' : undefined), likes.length ? h('span', String(likes.length)) : null), btn('下載', download(n), { kind: 'main', icon: 'download' }));
      return [lockBar(app), h('div.fl-view', { key: 'view' + shown, class: 'is-' + k }, view), x.body ? h('p.fl-note', { key: 'note' }, x.body) : null,
        going.map((u) => h('div.fl-pad', { key: u.id }, u.error ? h('p.so-note', u.error) : progress(u.part, 1, { label: '新版本上傳進度' }))),
        h('section.so-sec', { key: 'vers' }, h('header.so-h', h('h2', all.length > 1 ? all.length + ' 個版本' : '來源')), h('div.so-list', all.map((y, i) => h('div.fl-ver', { key: y.id }, avatar(app.room.person(y.author), 36), h('span.x', h('b', who(app, y.author), i === 0 && all.length > 1 ? h('span.so-tag', '最新') : null), h('small', time.at(y.made) + '・' + bytes(y.data.size)), y !== x && y.body ? h('p', y.body) : null), all.length > 1 ? iconBtn('download', '下載這一版', download(y)) : null, y !== x && (y.author === app.me || app.lead) && !locked(app) ? iconBtn('trash', '刪除這一版', async () => { if (!await app.stage.confirm({ title: '刪除這一版？', text: '這一版會永久刪除，其他版本不受影響。', ok: '刪除', danger: true })) return; try { await s.drop(y.id); await dropFiles([y.data.f]).catch(() => {}); } catch (e) { fail(e); } }) : null))))];
    });
  });
}

// ---------- 預覽 ----------
function preview(app, v, x, k) {
  const box = h('div.fl-in'), put = (...n) => { if (v.alive) box.replaceChildren(...n.flat().filter(Boolean)); };
  const name1 = ext(x.title), text = /^text\//.test(x.data.mime) || /^(md|markdown|txt|csv|json|srt|vtt|log|js|css|py|xml|yml|yaml)$/.test(name1), office = /^(docx|xlsx)$/.test(name1), pdf = name1 === 'pdf' || x.data.mime === 'application/pdf';
  const none = (t) => put(h('div.fl-none', icon(LOOK[k][0], 34), h('p', t || (name1 ? '.' + name1 + ' 要下載後打開' : '要下載後打開'))));
  const load = async () => {
    const bar = progress(0, 1, { label: '下載進度' }), tick = (p) => { bar.firstChild.style.width = p * 100 + '%'; }; put(h('div.fl-none', bar));
    try {
      if (k === 'image') { const u = await fileURL(x.data.f, tick), im = h('img', { alt: x.title, src: u }); im.onerror = () => none('這種圖片要下載後打開'); put(h('button', { 'aria-label': '看大圖', onclick: () => app.stage.viewer([{ src: u, text: x.body }]) }, im)); return; }
      if (k === 'video' || k === 'audio') { const u = await fileURL(x.data.f, tick), m = h(k, { controls: true, playsinline: '', preload: 'metadata', src: u }); m.onerror = () => none('這個格式要下載後播放'); put(m); return; }
      const b = await fileBlob(x.data.f, tick);
      if (pdf) return put(await pages(b, v, app));
      const doc = await reader(), r = await doc.text(new File([b], x.title, { type: x.data.mime })), t = r.text.slice(0, 200000);
      put(name1 === 'md' || name1 === 'markdown' ? h('div.md', md(t, {})) : name1 === 'csv' || name1 === 'xlsx' ? sheet(t) : h('pre', { class: office && 'soft', 'data-no-hans': '' }, t), r.text.length > t.length && h('p.so-note', '只顯示前 20 萬字，完整內容請下載。'));
    } catch (e) { if (v.alive) put(e.code === 'NET' ? broken(e, load) : [none(/[\u4e00-\u9fff]/.test(e.message) ? e.message.replace(/^LINK_\w+:\s*/, '') : '')]); }
  };
  if (!(k === 'image' || k === 'video' || k === 'audio' || ((text || office || pdf)))) none(); else if (x.data.size > 6 * 1048576 && k !== 'image') put(h('button.fl-tap', { onclick: load }, x.data.thumb ? h('img', { alt: '', ref: (el) => blobURL(x.data.thumb).then((u) => { el.src = u; }, () => {}) }) : icon(LOOK[k][0], 34), h('span', icon(k === 'doc' ? 'eye' : 'play', 18), '打開，' + bytes(x.data.size)))); else load();
  return box;
}
let reading = null;
const reader = () => (window.YWDocRead ? Promise.resolve(window.YWDocRead) : (reading ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../doc-read.js', import.meta.url).href; s.onload = () => ok(window.YWDocRead); s.onerror = () => { reading = null; no(new Error('預覽沒有載入，再試一次')); }; document.head.append(s); })));
/** 表格：每列用 Tab（xlsx）或逗號（csv）分開 */
function sheet(t) {
  const L = t.split('\n').filter((x) => x.trim()).slice(0, 300), tab = L.some((x) => x.includes('\t')), cut = (s) => { if (tab) return s.split('\t'); const out = []; let c = '', on = false; for (const ch of s) { if (ch === '"') on = !on; else if (ch === ',' && !on) { out.push(c); c = ''; } else c += ch; } return [...out, c]; };
  return h('div.fl-sheet', h('table', h('tbody', L.map((r, i) => h('tr', cut(r).slice(0, 40).map((c) => h(i ? 'td' : 'th', c)))))));
}
/** PDF：看得到的頁才畫 */
async function pages(blob, v, app) {
  const at = (p) => new URL('../../vendor/pdfjs/' + p, import.meta.url).href, m = await import(at('pdf.min.mjs')); m.GlobalWorkerOptions.workerSrc = at('pdf.worker.min.mjs');
  const doc = await m.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), cMapUrl: at('cmaps/'), cMapPacked: true, isEvalSupported: false }).promise; v.on(() => (doc.loadingTask || doc).destroy?.());
  const first = (await doc.getPage(1)).getViewport({ scale: 1 }), draw = async (el, n) => { const p = await doc.getPage(n), w = el.clientWidth || 350, vp = p.getViewport({ scale: (w / p.getViewport({ scale: 1 }).width) * Math.min(2.5, devicePixelRatio || 1) }), c = h('canvas', { role: 'img', 'aria-label': '第 ' + n + ' 頁' }); c.width = vp.width; c.height = vp.height; await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; el.style.aspectRatio = vp.width + '/' + vp.height; el.replaceChildren(c); };
  const io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); draw(e.target, +e.target.dataset.n).catch(() => {}); } }, { rootMargin: '600px' }); v.on(() => io.disconnect());
  const els = Array.from({ length: Math.min(doc.numPages, 200) }, (_, i) => h('div.fl-page', { data: { n: i + 1 }, style: { aspectRatio: first.width + '/' + first.height } })); els.forEach((e) => io.observe(e));
  return [h('small.fl-count', doc.numPages + ' 頁'), ...els];
}

// ---------- 上傳：一次一個，離開這一頁也繼續 ----------
class Uploads {
  constructor(app) { this.app = app; this.list = []; this.subs = new Set(); this.line = Promise.resolve(); app.on(() => { for (const u of this.list) u.job?.stop(); }); }
  on(f) { this.subs.add(f); return () => this.subs.delete(f); }
  tell(what) { for (const f of [...this.subs]) f(what); }
  /** at：放在哪個資料夾；o.ver：是哪個檔案的新版本 */
  add(files, at, o = {}) { for (const f of files.slice(0, 30)) this.one(f, at, o); }
  one(file, at, o) {
    const u = { id: Math.random().toString(36).slice(2), name: file.name, kind: sort(file.name, file.type), part: 0, at: o.ver ? undefined : at, ver: o.ver, error: file.size > ONE ? '超過 20 MB，放不進來' : '' };
    const go = async () => {
      if (u.off) return; u.error = ''; this.tell(); const s = this.app.store;
      try {
        u.job = sendFile(this.app.room.id, file, (p) => { u.part = p * .96; this.tell(); }); const r = await u.job.done, more = await poster(this.app, file, u.kind);
        const data = { f: r.id, size: r.size, mime: r.mime, ...more }; await (o.ver ? s.add('ver', { title: file.name, body: o.note || '', parent: o.ver, data }) : s.add('file', { title: file.name, parent: at, data }));
        this.list.splice(this.list.indexOf(u), 1); this.tell('done');
      } catch (e) { if (e.code === 'CANCEL' || u.off) return; u.error = String(e.code === 'NET' ? '網路斷了' : e.code === 'MISSING' ? '伺服器還在更新，晚一點再試' : e.message || '').replace(/^LINK_\w+:\s*/, '') || '沒有放上去'; this.tell(); if (e.code === 'LINK_NOT_FRIEND') oops(this.app)(e); }
    };
    u.stop = () => { u.off = true; u.job?.stop(); const i = this.list.indexOf(u); if (i >= 0) this.list.splice(i, 1); this.tell(); };
    u.retry = () => { if (file.size <= ONE) this.line = this.line.then(go); };
    this.list.push(u); this.tell(); if (!u.error) this.line = this.line.then(go);
  }
}

export default {
  open(app, item) {
    const up = new Uploads(app), x = item && app.store.get(item); folderPage(app, up, null);
    if (x) queueMicrotask(() => { if (x.kind === 'folder') folderPage(app, up, x.id); else filePage(app, up, x.kind === 'ver' ? x.parent : x.id); }); else if (item) app.toast('這個檔案已經不在了');
  },
  brief(app) { const x = app.store.list('file').sort((a, b) => b.made - a.made)[0]; return x ? '最近：' + x.title : ''; }
};

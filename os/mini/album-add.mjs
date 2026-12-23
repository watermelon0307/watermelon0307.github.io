// 相冊的面板：放照片、新相冊、搬到別本、存到手機、刪除、最近刪除、跳到月份。
import { h, css, icon, btn, chips, field, input, area, progress, empty, waiting, broken, time } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { blobURL, pick, save } from '../social/media.mjs';
import { see, uploads, whenOf } from './album-photos.mjs';

/** 挑照片 → 看一眼、選放哪一本 → 放進去。files 有給就不用再挑（從聊天存過來）。回傳有沒有放 */
export async function addPhotos(app, { album = null, files, text = '', from } = {}) {
  await css(import.meta.url, './album.css');
  const got = files || (await pick({ multi: true })); if (!got.length) return false;
  const s = app.store, q = uploads(app.room.id), old = new Set(s.list('photo').map((x) => x.data.f).filter(Boolean)); let jobs = q.add(got.slice(0, 200)), to = album, say = text, sent = false;
  const twice = (j) => j.key && old.has(j.key); let skip = jobs.filter(twice); jobs = jobs.filter((j) => !twice(j));
  if (got.length > 200) app.toast('一次最多 200 張，先放前 200 張');
  const l = app.stage.sheet({ title: '', onClose: () => { if (!sent) q.drop([...jobs, ...skip]); off(); }, body: () => {
    const books = s.list('album'), bad = jobs.filter((j) => j.state === 'fail');
    return [
      jobs.length ? h('div.al-strip', { class: jobs.length === 1 && 'one' }, jobs.slice(0, 60).map((j) => h('span', { key: j.id, class: [j.state === 'fail' && 'bad'], style: { aspectRatio: String(j.w ? Math.max(.6, Math.min(1.8, j.w / j.h)) : .8) } }, j.thumb ? h('img', { src: j.thumb }) : j.state === 'fail' ? icon('circle-alert', 20) : null, jobs.length > 1 && h('button', { 'aria-label': '移除這張', onclick: () => { q.drop(j); jobs = jobs.filter((x) => x !== j); show(); } }, icon('x', 13))))) : null,
      bad.length ? h('p.al-tip.bad', { key: 'bad' }, bad.length + ' 張無法讀取，將略過') : null,
      skip.length ? h('p.al-tip', { key: 'skip' }, h('span', skip.length + ' 張已上傳過'), h('button', { onclick: () => { jobs = [...jobs, ...skip]; skip = []; show(); } }, '仍要上傳')) : null,
      jobs.length === 1 ? field('說明', input({ value: say, max: 200, placeholder: '寫一句', oninput: (x) => { say = x; } })) : null,
      h('div.so-fld', { key: 'where' }, h('div.lb', '相冊'), chips([[null, '未分類'], ...books.map((b) => [b.id, b.title])], to, (id) => { to = id; l.redraw(); }, { label: '相冊', tail: h('button.so-chip', { onclick: async () => { const id = await editBook(app); if (id) { to = id; l.redraw(); } } }, icon('plus'), '新相冊') }))
    ];
  } });
  const show = () => { l.title(jobs.length ? '新增 ' + jobs.length + ' 張照片' : '都上傳過了'); l.foot(btn('上傳', () => { const ok = jobs.filter((j) => j.state !== 'fail'); q.drop(jobs.filter((j) => j.state === 'fail')); if (!ok.length) { l.close(); return; } sent = true; q.drop(skip); q.send(ok, (j) => ({ parent: to, body: ok.length === 1 ? say.trim() : '', data: { w: j.w, h: j.h, at: from || j.at, shot: j.shot || null, f: j.key || null } })); l.close(true); }, { kind: 'main', block: true, disabled: !jobs.length })); l.redraw(); };
  const off = q.on(() => { if (l.open) l.redraw(); }); show();
  return (await l.done) === true;
}

/** 新的一本，或改名字與說明。回傳編號 */
export async function editBook(app, b) {
  let name = b?.title || '', about = b?.body || '', err = '';
  const l = app.stage.sheet({ title: b ? '編輯相冊' : '新相冊', focus: true, body: () => [field('名稱', input({ value: name, max: 30, placeholder: '十二月的海', oninput: (x) => { name = x; if (err) { err = ''; l.redraw(); } }, onenter: () => ok() }), { error: err }), b && field('說明', area({ value: about, max: 1000, rows: 3, oninput: (x) => { about = x; } }))], foot: [btn(b ? '儲存' : '建立', app.run(() => ok()), { kind: 'main', block: true })] });
  const ok = async () => { const t = name.replace(/\s+/g, ' ').trim(); if (!t) { err = '輸入名稱'; l.redraw(); return; } if (b) { await app.store.save(b.id, { title: t, body: about.trim() }); l.close(b.id); } else { const p = app.store.add('album', { title: t, pos: app.store.after(app.store.list('album')) }); await p; l.close(p.id); } };
  const r = await l.done; return typeof r === 'string' ? r : null;
}
/** 拿掉一本：照片預設留著 */
export async function removeBook(app, b) {
  const n = app.store.list('photo', { parent: b.id }).length;
  const how = n ? await app.stage.choose({ title: '刪除相冊', text: b.title, items: [{ id: 'keep', icon: 'images', title: '僅刪除相冊', sub: '保留 ' + n + ' 張照片' }, { id: 'all', icon: 'trash', title: '連同照片刪除', sub: '30 天內可復原', bad: true }] }) : (await app.stage.confirm({ title: '刪除相冊？', text: '「' + b.title + '」裡沒有照片。', ok: '刪除', danger: true })) ? 'keep' : null;
  if (!how) return false;
  try { await rpc('album_close', { p_id: b.id, p_all: how === 'all' }); await app.store.sync(); app.toast('已刪除相冊'); return true; } catch (e) { app.stage.fail(e); return false; }
}

export async function askMove(app, ids) {
  const s = app.store, at = ids.length === 1 ? s.get(ids[0])?.parent || 'none' : undefined;
  let to = await app.stage.choose({ title: ids.length > 1 ? '移動 ' + ids.length + ' 張' : '移動照片', value: at, items: [...s.list('album').map((b) => ({ id: b.id, icon: 'folder', title: b.title, sub: s.list('photo', { parent: b.id }).length + ' 張' })), { id: 'none', icon: 'images', title: '未分類' }, { id: 'new', icon: 'folder-plus', title: '新相冊' }] });
  if (!to || to === at) return false; if (to === 'new') { to = await editBook(app); if (!to) return false; }
  const goal = to === 'none' ? null : to; let n = 0; for (let i = 0; i < ids.length; i += 300) n += (await rpc('album_move', { p_ids: ids.slice(i, i + 300), p_album: goal })).n;
  await s.sync(); app.toast(n < ids.length && !app.lead ? '已移動 ' + n + ' 張，其餘非你上傳' : '已移到「' + (goal ? s.get(goal)?.title : '未分類') + '」'); return true;
}
/** 刪除：30 天內找得回來，所以只給復原，不再多問；很多張才問一次 */
export async function dropPhotos(app, ids) {
  if (ids.length > 9 && !await app.stage.confirm({ title: '刪除 ' + ids.length + ' 張照片？', text: '30 天內可在「最近刪除」復原。', ok: '刪除', danger: true })) return false;
  let n = 0; for (let i = 0; i < ids.length; i += 300) n += (await rpc('album_drop', { p_ids: ids.slice(i, i + 300) })).n;
  await app.store.sync(); if (!n) { app.toast('僅能刪除自己上傳的照片'); return false; }
  app.toast(n < ids.length ? '已刪除 ' + n + ' 張，其餘非你上傳' : '已刪除', { action: { label: '復原', run: async () => { try { for (let i = 0; i < ids.length; i += 300) await rpc('album_drop', { p_ids: ids.slice(i, i + 300), p_back: true }); await app.store.sync(); } catch (e) { app.stage.fail(e); } } } });
  return true;
}

// ---------- 存到手機 ----------
const file = async (x) => { const b = await fetch(await blobURL(x.data.blob)).then((r) => r.blob()); return new File([b], time.dayKey(whenOf(x)) + '-' + x.id.slice(0, 4) + (b.type === 'image/png' ? '.png' : b.type === 'image/gif' ? '.gif' : b.type === 'image/webp' ? '.webp' : '.jpg'), { type: b.type }); };
/** 一張：分享面板或下載；很多張：手機交給分享面板，電腦存成一個 zip */
export async function savePhotos(app, ids) {
  const xs = ids.map((id) => app.store.get(id)).filter(Boolean), out = []; if (!xs.length) return;
  if (xs.length > 60) { app.toast('一次最多儲存 60 張'); return; }
  for (const x of xs) out.push(await file(x));
  if (out.length === 1) { await save(out[0], out[0].name, out[0].type); return; }
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare?.({ files: out })) { try { await navigator.share({ files: out }); return; } catch (e) { if (e?.name === 'AbortError') return; } }
  await save(await zip(out), '共同相冊-' + time.dayKey() + '.zip', 'application/zip');
}
/** 只打包、不壓縮的 zip（照片本來就壓過了） */
async function zip(files) {
  const table = zip.t ||= Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; }), enc = new TextEncoder(), parts = [], dir = []; let at = 0; const used = new Set();
  for (const f of files) {
    const u = new Uint8Array(await f.arrayBuffer()); let c = -1; for (let i = 0; i < u.length; i++) c = table[(c ^ u[i]) & 255] ^ (c >>> 8); c = (c ^ -1) >>> 0;
    let nm = f.name; for (let k = 2; used.has(nm); k++) nm = f.name.replace(/(\.\w+)?$/, '-' + k + '$1'); used.add(nm); const name = enc.encode(nm), d = new Date(), stamp = [(d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()];
    const head = (sig, central) => { const b = new DataView(new ArrayBuffer(central ? 46 : 30)); let p = 0; const w = (v, n) => { if (n === 2) b.setUint16(p, v, true); else b.setUint32(p, v, true); p += n; }; w(sig, 4); if (central) w(20, 2); w(20, 2); w(0x0800, 2); w(0, 2); w(stamp[0], 2); w(stamp[1], 2); w(c, 4); w(u.length, 4); w(u.length, 4); w(name.length, 2); w(0, 2); if (central) { w(0, 2); w(0, 2); w(0, 2); w(0, 4); w(at, 4); } return b.buffer; };
    dir.push(head(0x02014b50, true), name); parts.push(head(0x04034b50, false), name, u); at += 30 + name.length + u.length;
  }
  const size = dir.reduce((n, x) => n + x.byteLength, 0), end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
  return new Blob([...parts, ...dir, end.buffer], { type: 'application/zip' });
}

// ---------- 最近刪除 ----------
const mb = (n) => (n < 104857.6 ? '0.1' : (n / 1048576).toFixed(n < 10485760 ? 1 : 0)) + ' MB';
export function bin(app) {
  let data = null, error = null; const on = new Set();
  app.stage.push((v) => {
    const eye = see(v.body); v.on(eye.stop); v.title('最近刪除');
    const load = async () => { try { data = await rpc('album_bin', { p_room: app.room.id }); error = null; } catch (e) { error = e; } if (v.alive) { feet(); v.redraw(); } };
    const all = () => data.items.map((x) => x.id), pickd = () => (on.size ? [...on] : all());
    const act = async (back) => {
      const ids = pickd(); if (!back && !await app.stage.confirm({ title: '永久刪除 ' + ids.length + ' 張？', text: '刪除後無法復原。', ok: '永久刪除', danger: true })) return;
      for (let i = 0; i < ids.length; i += 300) await rpc(back ? 'album_drop' : 'album_purge', back ? { p_ids: ids.slice(i, i + 300), p_back: true } : { p_ids: ids.slice(i, i + 300) });
      on.clear(); app.toast(back ? '已復原 ' + ids.length + ' 張' : '已永久刪除'); await Promise.all([load(), app.store.sync().catch(() => {})]);
    };
    const feet = () => v.foot(data?.items.length ? [btn(on.size ? '永久刪除' : '全部刪除', app.run(() => act(false)), { kind: 'bad' }), btn(on.size ? '復原 ' + on.size + ' 張' : '全部復原', app.run(() => act(true)), { kind: 'main' })] : null);
    v.draw(() => {
      if (!data) return error ? broken(error, load) : waiting();
      const now = Date.parse(data.now);
      return [h('div.al-room', { key: 'room' }, h('p', h('span', '共享空間'), h('b.so-num', mb(data.bytes) + '／' + mb(data.most))), progress(data.bytes, data.most, { label: '共享空間' })),
        data.items.length ? h('div.al-grid.wide', { key: 'grid', style: { '--n': 4 } }, data.items.map((x) => { const img = h('img'); eye.put(img, x.data.blob); return h('button.al-c', { key: x.id, keep: true, class: [on.has(x.id) && 'on'], 'aria-pressed': on.has(x.id), 'aria-label': (x.body || '照片') + '，還有 ' + left(x, now) + ' 天', data: { left: left(x, now) + ' 天' }, onclick: () => { if (on.has(x.id)) on.delete(x.id); else on.add(x.id); feet(); v.redraw(); } }, img, h('span.so-check', icon('check'))); })) : empty({ key: 'none', title: '沒有刪除的照片', small: true })];
    });
    load();
  });
}
const left = (x, now) => Math.max(1, 30 - Math.floor((now - Date.parse(x.changed)) / 864e5));

/** 跳到某個月：回傳 { to, label }，選「最新」回 null，取消回 undefined */
export async function months(app, photos) {
  const map = new Map(); for (const x of photos) { const d = new Date(whenOf(x)), k = d.getFullYear(); if (!map.has(k)) map.set(k, Array(12).fill(0)); map.get(k)[d.getMonth()]++; }
  const l = app.stage.sheet({ title: '選擇月份', body: [...map].sort((a, b) => b[0] - a[0]).map(([y, m]) => h('section.al-cal', h('h3', y + ' 年'), h('div', m.map((n, i) => h('button', { disabled: !n, onclick: () => l.close({ to: new Date(y, i + 1, 1).getTime(), label: (y === new Date().getFullYear() ? '' : y + ' 年 ') + (i + 1) + ' 月' }) }, h('b', i + 1 + ' 月'), h('small', n ? String(n) : '')))))), foot: [btn('回到最新', () => l.close('new'))] });
  const r = await l.done; return r === 'new' ? null : r && r.to ? r : undefined;
}

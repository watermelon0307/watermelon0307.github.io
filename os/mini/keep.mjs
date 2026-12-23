// 聊天裡的一則訊息「存到…」：這個聊天室的共享筆記、收藏夾或檔案庫。
//   can(C, m) 這一則能不能存 · keep(X, C, m)
import { MiniStore } from './store.mjs';
import { putBlob, shrink } from '../social/media.mjs';
import { isRich, plain } from '../social/markdown.mjs';
import { host, guess } from './clips.mjs';
import { sendFile } from './files-store.mjs';

const isPic = (m) => m.kind === 'image' || m.kind === 'asset' && /^image\//.test(m.meta?.mime || '');
export async function bytesOf(X, m) {
  if (m.kind === 'asset') { const a = await X.L.rpc('asset', { p_id: m.id }); return fetch('data:' + a.mime + ';base64,' + a.data).then((r) => r.blob()); }
  const u = new URL(m.meta?.img || '', location.href); if (!m.meta?.img || !/^(data|blob):$/.test(u.protocol) && u.origin !== location.origin) throw new Error('這張圖片讀不出來'); return (await fetch(u.href)).blob();
}
export async function keep(X, C, m) {
  const stage = X.sheets(), pic = isPic(m), file = m.kind === 'asset', text = pic || file ? '' : String(m.body || '').trim(), g = guess(text), name = m.meta?.name || (pic ? '圖片.jpg' : '檔案');
  const where = await stage.choose({ title: '存到', items: [!file || pic ? { id: 'clips', title: '共享收藏夾', icon: 'bookmark', tone: 't7' } : null, text ? { id: 'notes', title: '共享筆記', icon: 'notebook', tone: 't1' } : null, pic || file ? { id: 'files', title: '檔案庫', icon: 'folder', tone: 't7' } : null].filter(Boolean) }); if (!where) return;
  const s = new MiniStore(C.id, where);
  try {
    await s.open(); let q;
    if (where === 'notes') { const first = plain(text.split('\n')[0], 30).replace(/^#+\s*/, ''), rich = isRich(text), head = /^#\s+(.+)\n?/.exec(text); q = s.add('page', { title: (head ? head[1] : first).slice(0, 80), body: (head ? text.slice(head[0].length) : rich ? text : text.replace(/\n(?!\n)/g, '  \n')).trim(), parent: null, pos: s.after(s.list('page')), data: {} }); }
    else if (where === 'files') { const b = await bytesOf(X, m), r = await sendFile(C.id, new File([b], name, { type: b.type }), null).done; let thumb = null; if (pic) try { const t = await shrink(b, { side: 320, bytes: 90000 }); thumb = await putBlob(C.id, t.data, name); } catch { /* 沒有縮圖也可以 */ } q = s.add('file', { title: name.slice(0, 160), parent: null, data: { f: r.id, size: r.size, mime: r.mime, ...(thumb && { thumb }) } }); }
    else if (pic) { const p = await shrink(await bytesOf(X, m), { side: 1600, bytes: 900000 }); q = s.add('clip', { state: 'pic', title: '', data: { pics: [await putBlob(C.id, p.data, name)], ratio: +(p.w / p.h).toFixed(3) } }); }
    else { const old = g.state === 'link' && s.list('clip').find((c) => c.data.url === g.url); if (old) { stage.toast('已經收藏過', { action: { label: '查看', run: () => X.mini(where, old.id) } }); return; } q = s.add('clip', g.state === 'link' ? { state: 'link', title: g.title || host(g.url), data: { url: g.url } } : { state: 'text', body: text.slice(0, 2000), data: {} }); }
    await q; stage.toast('已存好', { action: { label: '查看', run: () => X.mini(where, q.id) } });
  } finally { s.close(); }
}

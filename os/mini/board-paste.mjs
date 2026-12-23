// 聊天裡的一則訊息「貼到便利貼」：放進這個聊天室最近用的那面便利貼，沒有就開一面。
//   can(m)  這一則能不能貼 · paste(X, C, m)
import { MiniStore } from './store.mjs';
import { putBlob, shrink } from '../social/media.mjs';
import { url } from './board-pins.mjs';
import * as M from './board-model.mjs';

const say = (stage, id, X) => stage.toast('已貼到便利貼', { action: { label: '看看', run: () => X.mini('board', id) } });
async function picture(X, m) {
  let src = m.kind === 'asset' ? await X.L.rpc('asset', { p_id: m.id }).then((a) => 'data:' + a.mime + ';base64,' + a.data) : m.meta.img; if (!src) throw new Error('這張圖片讀不出來。');
  if (!/^data:/.test(src)) { const u = new URL(src, location.href); if (u.origin !== location.origin) throw new Error('這張圖片不能貼。'); src = u.href; } return shrink(src, { alpha: m.kind === 'sticker' });
}
export async function paste(X, C, m) {
  const stage = X.sheets(), s = new MiniStore(C.id, 'board');
  try {
    stage.toast('正在貼…', { ms: 20000 }); await s.open(); const pic = m.kind === 'image' || m.kind === 'sticker' && m.meta?.img || m.kind === 'asset', g = pic && await picture(X, m), t = pic ? '' : String(m.body || '').trim().slice(0, 4000), u = !pic && /^https:\/\/\S+$/i.test(t) && url(t);
    const all = s.list('board', { where: (b) => b.data.look === 'notes' }), used = (b) => s.list('pin', { parent: b.id }).reduce((n, p) => Math.max(n, p.made), b.made); let to = all.sort((a, b) => used(b) - used(a))[0]?.id;
    if (!to) { const q = s.add('board', { title: '便利貼', pos: s.after(s.list('board')), data: { look: 'notes' } }); await q; to = q.id; }
    const pins = s.list('pin', { parent: to }), data = pic ? { t: 'pic', b: await putBlob(C.id, g.data, m.meta?.name || ''), r: +(g.w / g.h).toFixed(3), w: 200 } : u ? { t: 'link', u, w: 220 } : { t: 'note', c: 't1', w: 180 };
    const b = M.bounds(pins.filter((p) => p.data.t !== 'arrow').map((p) => M.rect(p))), [w, h] = M.sizeOf({ id: '', body: t, title: '', data }), at = M.spot(pins.filter((p) => p.data.t !== 'arrow').map((p) => M.rect(p)), w, h, b ? { x: b.x + b.w / 2, y: b.y + b.h / 2 } : { x: 0, y: 0 });
    const q = s.add('pin', { parent: to, body: pic || u ? '' : t, pos: s.after(pins), data: { ...data, x: at.x, y: at.y } }); await q; say(stage, q.id, X); C.watcher?.now();
  } finally { s.close(); }
}

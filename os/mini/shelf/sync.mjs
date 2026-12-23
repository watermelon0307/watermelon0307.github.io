// 「我的坑單」和這個聊天室的共同坑單對進度。要自己打開才會做，一個聊天室一個開關，只在開著共同坑單的時候對。
// 每一部記得上次對完的樣子：哪一邊改了就照哪一邊；兩邊都改了，看誰比較新。
// 標成「只有自己看得到」的作品，永遠不會從我的坑單送到聊天室。
import { cache, prefs } from '../../social/net.mjs';
import { mediaURL, putBlob, shrink } from '../../social/media.mjs';
import { time } from '../../social/kit.mjs';
import { pickWorks } from '../../den/lib/works.mjs';
import { add as addMine, all as mine, boot, change, find, on as onMine } from '../../den/lib/store.mjs';
import { addOnce, writeLog } from './base.mjs';
import { rec, twin, workId } from './work.mjs';

const key = (room) => 'shelf.sync.' + room, wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const syncing = (room) => !!prefs.peek(key(room));
export const setSync = (room, on) => prefs.set(key(room), on ? { on: 1 } : null, 0);
const shot = (o) => ({ s: o.s || '', p: +o.p || 0, r: +o.r || 0 }), same = (a, b) => a.s === b.s && a.p === b.p && a.r === b.r;
const ofRoom = (r) => shot(r), ofMine = (w) => shot({ s: w.state, p: w.progress, r: w.rating });

/** 開始對進度；回傳停下來的函式 */
export function keepSync(app, fail) {
  const s = app.store, room = app.room.id, mem = cache('shelf.sync.' + room), base = mem.get() || {}; let off = null, dead = false, busy = false, again = false, timer = 0;
  const pair = (x) => { const l = find({ title: x.title, alt: x.data.alt }).filter((w) => w.kind === (x.data.kind || 'other')); return l.find((w) => !w.private) || l[0] || null; };
  const run = async () => {
    if (dead || busy) { again = busy; return; } busy = true;
    try {
      for (const x of s.list('work')) {
        if (dead || !syncing(room)) break; if (x.busy) continue;
        const r = rec(x, app.me), w = pair(x), a = ofRoom(r); if (!w && !r.s) continue;
        if (!w) { if (r.at || r.want) { const n = addMine({ title: x.title, alt: x.data.alt, kind: x.data.kind || 'other', year: +x.data.y || undefined, creator: x.data.by, total: +x.data.total || undefined, unit: x.data.unit, unit_name: x.data.uname, link: x.data.link, state: a.s || 'want', progress: a.p || undefined, rating: a.r || undefined }); base[x.id] = ofMine(n); } continue; }
        const b = ofMine(w); if (same(a, b)) { base[x.id] = a; continue; }
        const o = base[x.id], toRoom = o ? same(a, o) : !r.s || Date.parse(w.moved) > r.at;
        if (toRoom && w.private) continue;
        if (toRoom) { base[x.id] = b; if (b.s === 'want') { if (r.at) await s.mark(x.id, 'mine', null); if (!r.want) await s.mark(x.id, 'want'); } else await s.mark(x.id, 'mine', { s: b.s, ...(b.p ? { p: b.p } : {}), ...(b.r ? { r: b.r } : {}), ...(b.s === 'done' ? { d: (w.finished || '').length === 10 ? w.finished : time.dayKey(Date.parse(w.moved)) } : {}), ...(b.p ? { h: writeLog(r.h, time.dayKey(Math.min(Date.now(), Date.parse(w.moved) || Date.now())), b.p) } : {}) }); await wait(280); }
        else { base[x.id] = a; const p = {}; if (a.s && a.s !== b.s) p.state = a.s; if (a.p !== b.p) p.progress = a.p; if (a.r !== b.r) p.rating = a.r || null; if (Object.keys(p).length) await change(w.id, p, 60); }
      }
      mem.set(base);
    } catch (e) { if (!dead) fail?.(e); } finally { busy = false; if (again && !dead) { again = false; soon(); } }
  };
  const soon = () => { clearTimeout(timer); timer = setTimeout(run, 500); };
  boot().then(() => { if (dead) return; off = onMine(soon); soon(); }, () => {});   // 連不上我的坑單就先不對，共同坑單照常用
  const stop = s.on(soon); return () => { dead = true; clearTimeout(timer); off?.(); stop(); };
}

/** 從我的坑單帶進來。私密的不會出現在清單裡；已經有的就只補上我的進度。回傳 { n, first } 或 null */
export async function bringIn(app, o = {}) {
  const got = await pickWorks(app.stage, { max: o.one ? 1 : 60, one: o.one, title: o.title || '從我的坑單挑', ok: '帶進來', only: (w) => !w.private && (!o.only || o.only(w)) }); if (!got?.length) return null;
  const s = app.store, list = []; let n = 0;
  for (const w of got) {
    if (got.length > 4) app.toast('帶進來 ' + ++n + '／' + got.length, { ms: 4000 });
    let x = twin(s, w); if (!x) x = await addOnce(s, 'work', { title: w.title, data: await fromMine(app, w) }, workId(app.room.id, w.title, w.kind)); list.push(x);
    const r = rec(x, app.me); if (!r.s && w.state) { if (w.state === 'want') await s.mark(x.id, 'want'); else { const day = (w.finished || '').length === 10 ? w.finished : time.dayKey(Date.parse(w.moved)); await s.mark(x.id, 'mine', { s: w.state, ...(w.progress ? { p: w.progress, h: writeLog('', day, w.progress) } : {}), ...(w.rating ? { r: w.rating } : {}), ...(w.state === 'done' ? { d: day } : {}) }); } }
    if (got.length > 20) await wait(520);   // 一分鐘最多兩百多次寫入，留一點給別人
  }
  return { n: got.length, list };
}
async function fromMine(app, w) {
  const d = { kind: w.kind, y: w.year ? String(w.year) : undefined, by: w.creator, alt: w.alt, total: w.total, unit: w.unit, uname: w.unit_name, art: w.art, link: w.link };
  if (w.cover) try { const u = await mediaURL(w.cover); if (u) d.cover = await putBlob(app.room.id, await shrink(await (await fetch(u)).blob(), { side: 640, bytes: 160000 }), ''); } catch { /* 照片帶不過來就用排字封面 */ }
  return d;
}
export { mine };

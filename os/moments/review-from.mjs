// 年度回顧的候選：這個人自己在這一年留下的東西。只列出來給他勾，沒有勾的不會放進去、也不會存。
//   gather(year, onpart) → { list, lost }；每一種來源好了就 onpart(目前全部的候選)
// 一則：{ id, k 種類, at 毫秒, d 'YYYY-MM-DD', t 標題或第一句, s 內容, clock 有真正的時間, pic: { id } | { src() }, own 只有自己看得到的 }
// 上鎖、私密、刪除的筆記與照片不列。別人寫的字不列（足跡只列自己記的，或系統記下的共同事件的標題）。
import { rpc, uid } from '../social/net.mjs';
import * as D from './data.mjs';
import { gist } from './body.mjs';

export const FROM = { moment: ['動態', 'image'], diary: ['日記', 'book-open'], photo: ['相冊', 'images'], step: ['足跡', 'footprints'], work: ['坑單', 'library'], todo: ['待辦', 'list-checks'] };
const two = (n) => String(n).padStart(2, '0'), dayOf = (t) => { const d = new Date(t); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); };
const cut = (s, n) => { const a = [...String(s || '').replace(/[ \t]+/g, ' ').trim()]; return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); };
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const plain = (md) => String(md || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^[#>\-*\s]+/gm, '').replace(/[*_`~]/g, '').trim();

const SRC = {
  /** 發給好友的（伺服器）＋發給 AI 角色的（這台裝置） */
  async moment(year, from, to) {
    const out = [], have = new Set(), me = D.meId(); let next = null, n = 0;
    if (me) do { const r = await D.of(me, next); for (const m of r.list) { const at = Date.parse(m.at); if (at < from || at >= to || m.held) continue; const mine = m.type === 'joint' ? m.data.parts?.find((p) => p.by === me) : null, f = (mine ? mine.media : m.media)?.find((x) => !x.gone && String(x.mime || 'image/').startsWith('image/')), words = m.type === 'article' ? plain(m.data.lead) : mine ? mine.text || (m.by === me ? m.text : '') : m.text;
      const g = gist(m, 60), t = ['image', 'video', 'text', 'joint'].includes(m.type) ? '' : g; have.add(m.id); out.push({ id: 'm' + m.id, k: 'moment', at, clock: true, t: t && t !== words ? t : '', s: cut(words, 240), pic: f ? { id: f.id, w: f.w, h: f.h } : null, own: m.see === 'private' }); } next = r.list.length && Date.parse(r.list.at(-1).at) >= from ? r.next : null; } while (next && ++n < 60);
    for (const p of read('warmth.moments')?.posts || []) if (p.by === 'me' && !(p.fid && have.has(p.fid)) && p.at >= from && p.at < to && (p.text || p.imgs?.length)) { const im = (p.imgs || []).find((x) => /^data:image\//.test(x?.d || x?.url || '')); out.push({ id: 'l' + p.id, k: 'moment', at: p.at, clock: true, t: '', s: cut(p.text, 240), pic: im ? { src: () => im.d || im.url } : null }); }
    return out.filter((x) => x.t || x.s || x.pic);
  },
  /** 備忘錄裡的生活日記、日誌（後端有連上時） */
  async diary(year, from, to) {
    const N = read('warmth.notes'), out = [];
    if (N?.v === 2) for (const n of N.notes || []) { if (!n?.id || n.del || n.lock || n.private || n.hidden || n.sample || n.smart !== 'diary') continue; const at = +n.made || +n.at || 0; if (at < from || at >= to) continue; const s = (n.blocks || []).filter((b) => b && !['table', 'img', 'link', 'mus', 'div', 'file', 'voice', 'video', 'todo'].includes(b.t) && typeof b.v === 'string').map((b) => b.v.replace(/<[^>]+>/g, '').trim()).filter(Boolean).join('\n'); if (n.title || s) out.push({ id: 'n' + n.id, k: 'diary', at, clock: true, t: cut(n.title, 40), s: cut(s, 400), own: true }); }
    const W = [window, window.parent].map((w) => { try { return w.WOS; } catch { return null; } }).find((w) => w?.live && w.api);
    if (W) { const last = to > Date.now() ? new Date().getMonth() : 11, r = await Promise.all(Array.from({ length: last + 1 }, (_, i) => W.api('/api/life/journal?month=' + year + '-' + two(i + 1)).catch(() => null))); for (const x of r) for (const d of x?.days || []) if (typeof d.note === 'string' && d.note.trim()) out.push({ id: 'j' + d.date, k: 'diary', at: Date.parse(d.date + 'T12:00:00'), t: '', s: cut(d.note, 400), own: true }); }
    return out;
  },
  /** 相冊（這台裝置）。私密、刪除、AI 生成的不列 */
  async photo(year, from, to) {
    if (!window.WarmthAlbum) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../album-store.js', import.meta.url).href; s.onload = ok; s.onerror = no; document.head.append(s); });
    const A = window.WarmthAlbum; return (await A.all()).filter((p) => !p.del && !p.priv && !p.ai && !p.video && p.at >= from && p.at < to).sort((a, b) => b.fav - a.fav || b.at - a.at).slice(0, 600).map((p) => ({ id: 'a' + p.id, k: 'photo', at: p.at, clock: true, t: '', s: cut(p.note, 120), pic: { src: () => A.url(p.id, 't'), big: () => A.url(p.id, 'o'), w: p.w, h: p.h }, own: true }));
  },
  /** 坑單裡看完、玩完的 */
  async work(year, from, to) {
    const { den } = await import('../den/store.mjs'); await den.ready();
    return den.items(null, { state: 'done' }).map((i) => { const at = i.last ? Date.parse(i.last + 'T12:00:00') : i.at; return { id: 'w' + i.id, k: 'work', at, t: i.title, s: cut(i.note, 160), pic: i.cover ? { id: i.cover } : null }; }).filter((x) => x.at >= from && x.at < to);
  },
  /** 聊天室的共同足跡、我完成的待辦。最近的十二個聊天室 */
  async room(year, from, to) {
    if (!uid()) return []; const me = D.meId(), rooms = (await rpc('rooms')).rooms.filter((r) => !r.parent).slice(0, 12), out = [], left = [...rooms];
    const one = async () => { for (let r; (r = left.shift());) {
      let before = null, n = 0; do { const x = await rpc('mini_trail', { p_room: r.id, p_before: before, p_type: null, p_month: null, p_tz: Intl.DateTimeFormat().resolvedOptions().timeZone, p_limit: 100 }).catch(() => null); if (!x) break; for (const i of x.items) { const at = Date.parse(i.day + 'T12:00:00'); if (at < from || at >= to || i.author && i.author !== me && ['trail', 'memory', 'capsule'].includes(i.app)) continue; out.push({ id: 's' + i.id, k: 'step', at, t: cut(i.title, 60), s: i.author === me ? cut(i.note, 160) : '', pic: i.author === me && i.pics?.[0] ? { id: i.pics[0], room: true } : null }); } before = x.next; } while (before && Date.parse(before) > from && ++n < 6);
      const t = await rpc('mini', { p_room: r.id, p_app: 'todo', p_since: 0 }).catch(() => null); for (const i of t?.items || []) if (i.kind === 'task' && !i.gone && i.state === 'done' && (i.data?.duty === me || !i.data?.duty && i.author === me)) { const at = Date.parse(i.changed || i.made); if (at >= from && at < to) out.push({ id: 't' + i.id, k: 'todo', at, t: cut(i.title, 60), s: '' }); }
    } }; await Promise.all([one(), one(), one()]); return out;
  }
};
/** 一種來源讀不到就算了，其他的照樣列；回傳讀不到的有哪幾種 */
export async function gather(year, onpart) {
  const from = new Date(year, 0, 1).getTime(), to = new Date(year + 1, 0, 1).getTime(), all = new Map(), lost = [];
  await Promise.all(Object.entries(SRC).map(async ([k, fn]) => { try { for (const x of await fn(year, from, to)) all.set(x.id, { ...x, n: [...String(x.s || '').replace(/\s/g, '')].length, d: dayOf(x.at) }); } catch (e) { console.warn('[review]', k, e); lost.push(k); } onpart?.([...all.values()].sort((a, b) => a.at - b.at)); }));
  return { list: [...all.values()].sort((a, b) => a.at - b.at), lost };
}

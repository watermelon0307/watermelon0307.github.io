// 日記本裡有什麼、現在輪到誰。
//   book  title 書名 · state ''｜'full' 寫完了
//         data.mode 'turn' 輪流寫｜'swap' 同一天各寫、都寫好才打開（開本子時定下來，不能改）· data.order 一起寫的人，輪流寫就照這個順序 · data.cover · data.paper · data.nudge
//   entry parent＝book · body 內容 · slot 輪流寫是頁碼、同一天各寫是日期 '2026-12-23'
//         data.day 寫的是哪一天（輪流寫）· data.sky 天氣 · data.face 字 · data.photos [{ id, w, h, t 歪幾度 }] · data.stick [{ k, x, y, r, p }]（p＝貼在照片上，y 從照片那一塊算起） · data.skip 這次跳過 · data.edited 別人看過之後又改
//         data.notes（同一天各寫）[{ id, to 哪一頁, at 第幾段, text }]：批註跟著自己那一頁一起封著
//   note  parent＝entry · body · data.at 第幾段（輪流寫）
//   標記 seen＝看完蓋的章（值是哪一種章）· like
// 伺服器規則見 supabase/migrations/20270335：順序、頁碼、誰能寫都是它說了算，這裡只是先算給畫面看。
import { time } from '../../social/kit.mjs';
import { cache, uuid } from '../../social/net.mjs';
import { marks } from '../store.mjs';
import { frozen } from '../keep.mjs';

export const LATE = 3 * 864e5;   // 擱了三天，其他人可以先寫
export const dayOf = (x) => (/^\d{4}-\d{2}-\d{2}$/.test(x.slot) ? x.slot : x.data.day || time.dayKey(x.made));
export const swap = (b) => b.data.mode === 'swap';
export const paras = (t) => String(t || '').replace(/\r/g, '').split('\n');

export class Diary {
  constructor(app) { this.app = app; this.s = app.store; }
  books() { return this.s.list('book').sort((a, b) => (a.state === 'full') - (b.state === 'full') || this.last(b) - this.last(a)); }
  entries(b) { return this.s.list('entry', { parent: b.id }); }
  last(b) { return Math.max(b.made, ...this.entries(b).map((x) => x.made)); }
  /** 一起寫的人（還在聊天室裡的） */
  crew(b) { const here = new Set(this.app.room.people.map((p) => p.id)), o = (Array.isArray(b.data.order) ? b.data.order : []).filter((id) => here.has(id)); return o.length ? o : [...here]; }
  mine(b) { return this.crew(b).includes(this.app.me) && !frozen(this.app); }
  /** 照順序：輪流寫看頁碼，同一天各寫看日期、再看名單的先後 */
  sorted(b) { const o = b.data.order || [], xs = this.entries(b); return swap(b) ? xs.sort((x, y) => (x.slot < y.slot ? -1 : x.slot > y.slot ? 1 : o.indexOf(x.author) - o.indexOf(y.author))) : xs.sort((x, y) => (x.fresh ? 1 : 0) - (y.fresh ? 1 : 0) || x.pos - y.pos); }
  /** 輪流寫：本子在誰手上、從什麼時候開始 */
  turn(b) {
    const xs = this.sorted(b), l = xs.at(-1), all = b.data.order || [], here = new Set(this.crew(b)), at = l ? all.indexOf(l.author) : -1; let who = b.author;
    for (let i = 1; i <= all.length; i++) { const id = all[(at + i) % all.length]; if (here.has(id)) { who = id; break; } }
    const since = l ? l.made : b.made; return { who, since, from: l?.author || null, skipped: !!l?.data.skip, late: this.s.now() - since > LATE };
  }
  today() { return time.dayKey(this.s.now()); }
  /** 同一天各寫：這一天誰寫了 */
  onDay(b, day) { return this.entries(b).filter((x) => x.slot === day); }
  wrote(b, day, who = this.app.me) { return this.onDay(b, day).some((x) => x.author === who); }
  /** 一頁一頁：title 扉頁 · entry · seal 還封著的那一天 · now 最後面那張空白頁 */
  pages(b) {
    const out = [{ t: 'title', key: 'title' }], xs = this.sorted(b);
    if (!swap(b)) for (const x of xs) { if (!x.data.skip) out.push({ t: 'entry', key: x.id, x, day: dayOf(x) }); }
    else for (let i = 0; i < xs.length;) { const day = xs[i].slot, those = []; while (i < xs.length && xs[i].slot === day) those.push(xs[i++]); const shut = those.filter((x) => x.sealed); if (shut.length) out.push({ t: 'seal', key: 'seal' + day, xs: shut, day }); for (const x of those) if (!x.sealed) out.push({ t: 'entry', key: x.id, x, day }); }
    if (b.state !== 'full' && !(swap(b) && this.onDay(b, this.today()).length)) out.push({ t: 'now', key: 'now', day: this.today() });
    return out;
  }
  /** 平板攤開看：扉頁自己在右邊，之後兩頁一組。同一天各寫的，同一天的放在同一個跨頁 */
  spreads(b, ps) {
    const out = [[ps[0]]], rest = ps.slice(1); if (!swap(b)) { for (let i = 0; i < rest.length; i += 2) out.push(rest.slice(i, i + 2)); return out; }
    for (const p of rest) { const l = out.at(-1); if (l.length < 2 && l[0].day && l[0].day === p.day) l.push(p); else out.push([p]); } return out;
  }
  notes(b, x) {
    if (!swap(b)) return this.s.list('note', { parent: x.id }).map((n) => ({ id: n.id, by: n.author, at: +n.data.at || 0, text: n.body, made: n.made }));
    return this.onDay(b, x.slot).filter((q) => !q.sealed).flatMap((q) => (Array.isArray(q.data.notes) ? q.data.notes : []).filter((n) => n?.to === x.id).map((n) => ({ id: n.id, by: q.author, at: +n.at || 0, text: String(n.text || ''), in: q.id })));
  }
  /** 在別人的頁上寫一句。同一天各寫的，存在我那一天的那一頁裡 */
  addNote(b, x, at, text) {
    if (!swap(b)) return this.s.add('note', { parent: x.id, body: text, data: { at } });
    const q = this.onDay(b, x.slot).find((y) => y.author === this.app.me); if (!q) throw new Error('先寫好你的這一天，才能寫在旁邊。');
    return this.s.save(q.id, { data: { notes: [...(q.data.notes || []), { id: uuid().slice(0, 8), to: x.id, at, text }].slice(-40) } });
  }
  setNote(b, n, text) {
    if (!n.in) return text ? this.s.save(n.id, { body: text }) : this.s.drop(n.id);
    const q = this.s.get(n.in), list = (q.data.notes || []).filter((y) => text || y.id !== n.id).map((y) => (y.id === n.id ? { ...y, text } : y)); return this.s.save(q.id, { data: { notes: list.length ? list : null } });
  }
  // 讀到哪裡：只記在這台裝置
  #mem(b) { return cache('diary.' + b.id); }
  readTo(b, x) { const m = this.#mem(b), old = m.get()?.at || 0; if (x.made > old) m.set({ at: x.made }); }
  unread(b) { const at = this.#mem(b).get()?.at || 0; return this.sorted(b).filter((x) => x.author !== this.app.me && !x.sealed && !x.data.skip && x.made > at && !marks(x, 'seen').some((m) => m.p === this.app.me)); }
  /** 這一本現在要我做什麼：write 輪到我／今天還沒寫 · read 有新的 · wait 等別人 · full */
  status(b) {
    if (b.state === 'full') return { t: 'full' }; const today = this.today(), mine = this.mine(b);
    if (!swap(b)) { const t = this.turn(b); return { t: this.unread(b).length ? 'read' : t.who === this.app.me && mine ? 'write' : 'wait', turn: t, my: t.who === this.app.me && mine }; }
    const shut = this.entries(b).filter((x) => x.sealed), did = this.wrote(b, today); return { t: this.unread(b).length ? 'read' : !did && mine ? 'write' : 'wait', did, shut, left: this.crew(b).filter((id) => !this.wrote(b, today, id)) };
  }
}

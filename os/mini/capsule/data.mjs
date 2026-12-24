// 時間膠囊裡有什麼、誰能看。
//   capsule  title 信封上的字（聊天室裡的人都看得到）· body 信 · opens 打開的時間
//            data.to 沒有＝給大家、'me' 給以後的自己、或一個人的編號 · data.wax { p 信封紙, c 蠟色, s 圖案 }
//            data.photos [{ id, w, h }] · data.voice { id, secs, wave }
//   標記 seen 打開過 · like 夾了哪一片葉子 · say 回的一句話
// 到日子之前，伺服器連寫的人都不給內容。只給一個人的信，到日子之後也不放在共用的資料裡，要用 warmth_link_capsule 拿。
import { time } from '../../social/kit.mjs';
import { rpc, cache } from '../../social/net.mjs';
import { marks } from '../store.mjs';
import { called, say } from '../keep.mjs';

const ms = (t) => (typeof t === 'number' ? t : Date.parse(t));
export class Ground {
  constructor(app) { this.app = app; this.s = app.store; this.got = new Map(); this.tried = new Set(); this.mem = cache('capsule.' + app.room.id); }
  get(id) { return this.s.get(id); }
  all() { return this.s.list('capsule'); }
  private(x) { return !!x.data.to; }
  mine(x) { const me = this.app.me; return !x.data.to || x.author === me || x.data.to === me; }
  ripe(x) { return !x.sealed && x.opens <= this.s.now(); }
  buried() { return this.all().filter((x) => !this.ripe(x)).sort((a, b) => a.opens - b.opens); }
  /** 我能看的、已經到日子的，最近打開的在前面 */
  opened() { return this.all().filter((x) => this.ripe(x) && this.mine(x)).sort((a, b) => b.opens - a.opens); }
  marks(x, k) { return this.private(x) ? (this.got.get(x.id)?.marks || []).filter((m) => m.k === k) : marks(x, k); }
  known(id) { return (this.mem.get()?.seen || []).includes(id); }
  /** 我拆過了沒 */
  seen(x) { return this.known(x.id) || this.marks(x, 'seen').some((m) => m.p === this.app.me); }
  /** 到日子了、我還沒拆的，早到的在前面 */
  fresh() { return this.opened().filter((x) => !this.seen(x) && (!this.private(x) || this.got.has(x.id))).reverse(); }
  saw(id) { const l = (this.mem.get()?.seen || []).filter((x) => x !== id); this.mem.set({ seen: [id, ...l].slice(0, 300) }); }
  /** 給一個人的信，拆過沒有只有伺服器知道：打開小程式的時候先問一次 */
  async peek() {
    const l = this.opened().filter((x) => this.private(x) && !this.got.has(x.id) && !this.known(x.id) && !this.tried.has(x.id)).slice(0, 20); if (!l.length) return false;
    l.forEach((x) => this.tried.add(x.id)); await Promise.all(l.map((x) => this.read(x).catch(() => {}))); return true;
  }
  /** 給一個人的信要另外拿內容；act＝同時記下 { seen, like, say } */
  async read(x, act = null) {
    if (!this.private(x)) return this.get(x.id);
    const { item } = await rpc('capsule', { p_id: x.id, p_act: act }), c = { ...x, rev: item.rev, body: item.body || '', data: { ...x.data, ...(item.data || {}) }, marks: (item.marks || []).map((m) => ({ ...m, at: ms(m.at) })) }; this.got.set(x.id, c); return c;
  }
  /** 夾葉子、回一句話 */
  async act(x, kind, value) { if (this.private(x)) await this.read(x, { [kind]: value }); else await this.s.mark(x.id, kind, value); }
  content(x) { return this.private(x) ? this.got.get(x.id) || null : x; }
  /** 給誰：「大家」「以後的自己」「小藍」 */
  whom(x) { const t = x.data.to; return !t ? (this.app.room.direct ? '我們兩個' : '大家') : t === 'me' ? (x.author === this.app.me ? '以後的自己' : '自己') : called(this.app, t); }
  line(x) { return say`${called(this.app, x.author)}寫給${this.whom(x)}`; }
  title(x) { return x.title || say`給${this.whom(x)}`; }
  /** 還有幾天。當天就是 0 */
  days(x) { return Math.max(0, time.dayGap(x.opens, this.s.now())); }
  /** 在土裡放了幾天（到了日子就停）、離封起來到今天幾天 */
  kept(x) { return Math.max(0, time.dayGap(this.ripe(x) ? x.opens : this.s.now(), x.made)); }
  ago(x) { return Math.max(0, time.dayGap(this.s.now(), x.made)); }
}
/** 倒數：[數字, 單位]。當天就寫幾點 */
export const count = (days, opens) => (days > 0 ? [String(days), '天'] : [time.clock(opens), '打開']);

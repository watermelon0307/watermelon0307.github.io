// 一份榜單現在的樣子：獎項、提名、我投了什麼、誰投過、揭曉了沒。
// 票裡寫了誰只有伺服器知道（放在別人拿不到的地方），自己投的和結果都跟 ranking 這支函式拿。
import { rpc } from '../../social/net.mjs';

const ms = (t) => (t ? Date.parse(t) : null);
export class Poll {
  constructor(app) { this.app = app; this.got = new Map(); this.subs = new Set(); this.busy = new Map(); this.rest = new Map(); this.voting = 0; this.fail = null; }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  tell() { for (const f of [...this.subs]) f(); }
  get s() { return this.app.store; }
  awards(y) { return this.s.list('award', { parent: y.id }); }
  nominees(aw) { return this.s.list('nominee', { parent: aw.id }); }
  /** 投過這一項的人 */
  voters(y, aw) { return this.s.list('ballot', { parent: y.id, where: (b) => !aw || b.slot === aw.id }).map((b) => b.author).filter((x, i, l) => l.indexOf(x) === i); }
  until(y) { return ms(y.data.until); }
  closed(y) { const u = this.until(y); return y.state === 'done' || (!!u && u <= this.s.now()); }
  /** 時間到了，但是一張票都沒有：伺服器不會開票，要改截止日 */
  idle(y) { return y.state !== 'done' && this.closed(y) && !this.voters(y).length; }
  /** 伺服器給的那一份；沒有就去拿 */
  of(y) { const x = this.got.get(y.id); if (!this.voting && (!x || (this.closed(y) && !x.done && !this.idle(y)) || x.rev !== this.mark(y)) && Date.now() >= (this.rest.get(y.id) || 0)) this.pull(y); return x || null; }
  // 沒拿到（離線），或這支手機的時鐘快了一點、伺服器還沒開票：過一下再問，不要一直問
  later(id, ms) { this.rest.set(id, Date.now() + ms); clearTimeout(this.t); this.t = setTimeout(() => this.tell(), ms + 100); }
  // 我自己的票有沒有變、開票了沒：變了才需要重拿
  mark(y) { return (this.closed(y) ? 'z' : '') + y.state + this.s.list('ballot', { parent: y.id, where: (b) => b.author === this.app.me && !b.busy }).map((b) => b.id + b.ver).join(); }
  pull(y) {
    const id = y.id; if (this.busy.has(id)) return this.busy.get(id); const rev = this.mark(y);
    const p = (async () => {
      await null;
      try { const r = await rpc('ranking', { p_id: id }); this.got.set(id, { ...r, rev }); this.fail = null; if (r.done && y.state !== 'done') this.s.sync().catch(() => {}); if (!r.done && rev[0] === 'z' && !this.idle(y)) this.later(id, 1500); }
      catch (e) { this.fail = e; if (e.code === 'NET') this.later(id, 5000); else this.got.set(id, { mine: {}, tally: null, ballots: null, done: true, rev }); }
      finally { this.busy.delete(id); this.tell(); }
    })();
    this.busy.set(id, p); return p;
  }
  mine(y, aw) { const top = this.of(y)?.mine?.[aw.id]; return Array.isArray(top) ? top.filter((id) => this.s.get(id)) : []; }
  /** 投一項；top 是排好的提名編號。空的就是收回來 */
  async vote(y, aw, top) {
    const old = this.s.list('ballot', { parent: y.id, where: (b) => b.author === this.app.me && b.slot === aw.id })[0], put = (v) => { const x = this.got.get(y.id); if (x) x.mine = { ...x.mine, [aw.id]: v }; return x; }, was = this.got.get(y.id)?.mine?.[aw.id] || []; this.voting++; put(top); this.tell();
    try { if (!top.length) { if (old) await this.s.drop(old.id); } else if (old) await this.s.save(old.id, { data: { top } }, { force: true }); else await this.s.add('ballot', { parent: y.id, slot: aw.id, data: { top } }); const x = put(top); if (x && this.voting === 1) x.rev = this.mark(y); }
    catch (e) { put(was); throw e; } finally { this.voting--; this.tell(); }
  }
  /** 揭曉之後：每一項 { aw, n 幾張票, list:[{ id, t, p, f, c, r }] }，沒有人投的 list 是空的 */
  results(y) { const t = this.of(y)?.tally || y.vault?.tally; return t ? this.awards(y).map((aw) => ({ aw, n: t[aw.id]?.n || 0, list: t[aw.id]?.list || [] })) : null; }
  stop() { clearTimeout(this.t); clearTimeout(this.due); }
  /** 截止時間到了自己去拿結果 */
  watch() {
    const arm = () => { clearTimeout(this.due); const now = this.s.now(); let next = Infinity; for (const y of this.s.list('year')) { const u = this.until(y); if (y.state !== 'done' && u && u > now) next = Math.min(next, u); } if (next - now < 864e5) this.due = setTimeout(() => { this.tell(); arm(); }, next - now + 1200); };
    this.app.on(this.s.on(arm)); arm();
  }
}

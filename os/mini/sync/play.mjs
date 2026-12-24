// 一個要大家同步的東西（音樂台、一場放映）：誰在場、現在第幾秒、按了什麼。
// 伺服器只存「第 pos 秒在 at 這個時刻」，每支手機自己算現在該在哪裡（warmth_link_play，20270336）。
import { rpc, pid, hidden } from '../../social/net.mjs';
import { now, sample, stamp, ping, forget } from './clock.mjs';

const ms = (t) => (t == null ? null : typeof t === 'number' ? t : Date.parse(t));
const tidy = (x) => ({ ...x, title: x.title || '', body: x.body || '', state: x.state || '', data: x.data || {}, due: ms(x.due), made: ms(x.made), changed: ms(x.changed), marks: (x.marks || []).map((m) => ({ ...m, at: ms(m.at) })) });
const BEAT = 25000, STAY = 70000, LOST = ['LINK_FORBIDDEN', 'LINK_NOT_FRIEND', 'LINK_GONE', 'LINK_NOT_FOUND', 'AUTH', 'LINK_AUTH'];

/** 不能再改東西了：不是好友、被移出聊天室。回傳要說的那一句，沒事就是空字串 */
export const frozen = (app) => (['LINK_FORBIDDEN', 'LINK_GONE'].includes(app.store.error?.code) ? '你已經不在這個聊天室，這裡不會再更新。' : app.room.direct && app.room.info?.peer?.friend === false ? '你們現在不是好友，只能看以前的。' : '');

export class Play {
  /** room：MiniRoom（只拿來看誰還在、誰被封鎖）；store：MiniStore；id：音樂台或放映的編號 */
  constructor(store, room, id) { Object.assign(this, { store, room, id, last: null, joined: false, status: {}, subs: new Set(), timer: 0 }); this.off = store.on(() => this.tell()); }
  /** 換一個 MiniStore（小程式關掉之後，背景繼續放的時候自己開一個） */
  attach(store) { this.off?.(); this.store = store; this.off = store.on(() => this.tell()); this.tell(); }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  tell() { if (this.joined && LOST.includes(this.store.error?.code)) { this.#lose(this.store.error); return; } for (const f of [...this.subs]) { try { f(); } catch (e) { console.error('[sync]', e); } } }
  /** 最新的那一份：自己剛按的結果常常比同步早到 */
  get item() { const a = this.store.get(this.id), b = this.last; return !a ? b : !b ? a : b.ver > a.ver || (b.ver === a.ver && b.rev > a.rev) ? b : a; }
  get data() { return this.item?.data || {}; }
  /** 時間軸上現在第幾秒；還沒開始（倒數中）就是開始的那一秒 */
  pos(t = now()) { const d = this.data, p = +d.pos || 0, len = d.len ? d.len / 1000 : Infinity; return Math.max(0, Math.min(len, d.playing ? p + Math.max(0, t - (+d.at || t)) / 1000 : p)); }
  /** 還要多久才開始（倒數），已經開始就是 0 */
  get wait() { const d = this.data; return d.playing ? Math.max(0, (+d.at || 0) - now()) : 0; }
  /** 現在在場的人：[{ p, s, o }]，自己加入了就一定在裡面 */
  here() {
    const t = now(), ok = new Set(this.room.people.map((m) => m.id)), list = (this.item?.marks || []).filter((m) => m.k === 'here' && ok.has(m.p) && (m.p === pid() ? this.joined : t - m.at < STAY)).map((m) => ({ p: m.p, ...m.v }));
    if (this.joined && !list.some((x) => x.p === pid())) list.unshift({ p: pid(), ...this.status });
    return list;
  }
  /** 上一次有人在場是什麼時候：用來接著上次停的地方 */
  seen() { return Math.max(0, ...(this.item?.marks || []).filter((m) => m.k === 'here').map((m) => m.at)); }
  /** 我能不能按播放、暫停、換歌 */
  can(lead) { return lead || this.data.who !== 'lead'; }

  async act(name, data = {}) {
    const t0 = stamp(), r = await rpc('play', { p_id: this.id, p_act: name, p_data: data }); sample(t0, r.now, stamp());
    const x = tidy(r.item); if (!this.last || x.rev >= this.last.rev) this.last = x;
    this.tell(); this.store.sync().catch(() => {}); return r;
  }
  async join(status = {}) {
    this.status = status; const p = ping(3); await this.act('here', status); this.joined = true; await p; this.#beat(); this.tell();
    if (!this.wake) { this.wake = () => { if (!document.hidden && this.joined) { forget(); ping(2).then(() => { this.tell(); this.beat(); }); } }; document.addEventListener('visibilitychange', this.wake); window.addEventListener('online', this.wake); }
  }
  /** 狀態變了（載入好了、放不出來、檔案差幾秒）就說一聲，沒變就等下一次回報 */
  say(status) { if (JSON.stringify(status) === JSON.stringify(this.status)) return; this.status = status; if (this.joined) this.beat(); }
  #beat() { clearTimeout(this.timer); if (this.joined) this.timer = setTimeout(() => this.beat(), BEAT); }
  async beat() {
    clearTimeout(this.timer); if (!this.joined) return;
    try { await this.act('here', this.status); } catch (e) { if (LOST.includes(e?.code)) { this.#lose(e); return; } }
    this.#beat();
  }
  /** 被移出聊天室、不是好友了、登出了：馬上停，不等下一次回報 */
  #lose(e) { if (!this.joined) return; this.joined = false; clearTimeout(this.timer); this.lost?.(e); this.tell(); this.store.sync().catch(() => {}); }   // 再問一次，畫面才知道自己已經不在了
  async leave(quiet = false) { const was = this.joined; this.joined = false; clearTimeout(this.timer); this.tell(); if (was) await this.act('here', { on: false }).catch((e) => { if (!quiet) throw e; }); }
  close() { clearTimeout(this.timer); this.off?.(); this.subs.clear(); if (this.wake) { document.removeEventListener('visibilitychange', this.wake); window.removeEventListener('online', this.wake); this.wake = null; } }
}
export { now, hidden };

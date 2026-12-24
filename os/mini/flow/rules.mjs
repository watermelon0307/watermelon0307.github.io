// 規則從哪裡來、怎麼存。一張清單有兩個來源：
//   這裡的規則（store 的 rule，伺服器每分鐘看一次）和群組機器人的自動回覆、定時公告（群組管理那邊已經有的，不另外做一份）。
// 群組裡「有人說到…就說…」一律交給機器人；兩個人的聊天沒有機器人，全部在這裡做。
import { rpc, uuid, watch } from '../../social/net.mjs';
import { line } from './words.mjs';
import { nexts, zone } from './when.mjs';
import { same as alike } from '../merge.mjs';

export const MAX = 30, DAY = 864e5;
const hm = (n) => String(n / 60 | 0).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0'), mins = (t) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
const plain = (t) => !/\{(?!名字\})[^{}]*\}/.test(t || '');   // 機器人只會換 {名字}
const fromBot = (b) => ({
  id: b.id, src: 'bot', live: b.live, why: '', next: b.live && b.next ? Date.parse(b.next) : null, last: b.last ? Date.parse(b.last) : null,
  on: b.kind === 'reply' ? { t: 'word', words: b.words, tz: b.tz } : { t: 'time', every: b.days.length ? 'week' : 'day', days: b.days, at: hm(b.mins), tz: b.tz }, do: { t: 'say', text: b.say, ...(b.channel && { at: b.channel }) }
});

export class Rules {
  constructor(app) {
    this.app = app; this.s = app.store; this.bots = null; this.rooms = []; this.lists = {}; this.subs = new Set();
    if (!app.room.direct) app.on((() => { const w = watch('group', () => this.group(), { first: true }); return () => w.stop(); })());
  }
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  tell() { for (const f of [...this.subs]) f(); }
  /** 群組的頻道和機器人。沒有權限就當作沒有，規則照樣能寫 */
  async group() {
    const id = this.app.room.id, [c, b] = await Promise.allSettled([rpc('channels', { p_room: id }), this.app.lead ? rpc('bots', { p_room: id }) : null]);
    if (c.status === 'fulfilled') this.rooms = (c.value.channels || []).filter((x) => x.kind !== 'news'); this.bots = b.status === 'fulfilled' && b.value ? b.value.rules : null; this.tell();
  }
  /** 別的小程式的東西（日程、筆記）：要用到才拿 */
  async need(app, again) {
    if (this.lists[app] && !again) return this.lists[app];
    const r = await rpc('mini', { p_room: this.app.room.id, p_app: app, p_since: 0 }); this.lists[app] = r.items.filter((x) => !x.gone); this.tell(); return this.lists[app];
  }
  /** 新開一頁筆記，給「寫進筆記」用 */
  async page(title) { const r = await rpc('mini_put', { p_room: this.app.room.id, p_app: 'notes', p_kind: 'page', p_id: uuid(), p_item: { title }, p_ver: null }); this.lists.notes = [r.item, ...(this.lists.notes || [])]; this.tell(); return r.item.id; }
  item(id) { for (const l of Object.values(this.lists)) { const x = l.find((y) => y.id === id); if (x) return x; } return null; }
  /** 念句子要的東西。real：寫進標題用，大家都看得到，所以用本人的名字，不用我給的備註 */
  words(real) { const a = this.app; return { group: !a.room.direct, channels: this.rooms.length > 0, name: (p) => { if (!real) return p === a.me ? '我' : a.room.nameOf(p); const m = a.room.person(p); return m.nick || m.nickname; }, item: (id) => (id ? this.item(id)?.title || '' : ''), channel: (id) => (id ? this.rooms.find((c) => c.id === id)?.name || '' : '') }; }

  all() {
    return [...this.s.list('rule', { sort: (a, b) => a.made - b.made || (a.id < b.id ? -1 : 1) }).map((x) => {
      const on = x.data.on || {}, live = x.state === '';
      return { id: x.id, src: 'flow', on, do: x.data.do || {}, live, why: x.data.why || '', next: live && (on.t === 'time' || on.t === 'date') ? x.due : null, over: live && !x.due && (on.t === 'time' || on.t === 'date'), by: x.editor || x.author, item: x };
    }), ...(this.bots || []).map(fromBot)];
  }
  get(id) { return this.all().find((r) => r.id === id) || null; }
  runs(rule) { return this.s.list('run', { ...(rule && { parent: rule }), sort: (a, b) => b.made - a.made }); }
  /** 這條規則在一段時間裡的每一次（畫紙帶、列接下來） */
  times(r, from, until, n = 60) { if (!r.live || (r.on.t !== 'time' && r.on.t !== 'date')) return []; if (r.on.item) return r.next && r.next > from && r.next <= until ? [r.next] : []; return nexts(r.on, from, { n, until }); }

  #bot(r, old) { return !!this.bots && r.do.t === 'say' && !r.do.ring && plain(r.do.text) && ((r.on.t === 'word' && !r.do.at) || (old?.src === 'bot' && r.on.t === 'time' && r.on.every !== 'month')); }
  async #put(id, data) { const r = await rpc('bot_save', { p_room: this.app.room.id, p_id: id, p_data: data }); this.bots = r.rules; this.tell(); }
  /** 存。換了來源（例如關鍵字改成別的動作）就先寫新的再收舊的。base＝打開來改的時候的樣子：只送改過的那一半，兩個人一個改「當」一個改「就」都留得住 */
  async save(r, old, base) {
    const bot = this.#bot(r, old), same = old && (old.src === 'bot') === bot && (!bot || (old.on.t === r.on.t)), id = same ? old.id : uuid();
    if (bot) await this.#put(id, r.on.t === 'word' ? { kind: 'reply', say: r.do.text, words: r.on.words, ...(!same && { live: true, gap: 60 }) } : { kind: 'timer', say: r.do.text, days: r.on.every === 'week' ? r.on.days : [], mins: mins(r.on.at), tz: r.on.tz || zone, channel: r.do.at || null });
    else if (!same) await this.s.add('rule', { title: line(r, this.words(true)), data: { on: r.on, do: r.do } }, id);
    else {
      const eq = (k) => base && alike(base[k], r[k]); await this.s.save(id, { data: { ...(!eq('on') && { on: r.on }), ...(!eq('do') && { do: r.do }) }, ...((old.why || old.over) && { state: '' }) });
      const x = this.s.get(id), title = x && line({ on: x.data.on, do: x.data.do }, this.words(true)); if (x && title !== x.title) await this.s.save(id, { title }, { force: true });
    }
    if (old && !same) await this.drop(old);
    return id;
  }
  async pause(r, off) { if (r.src === 'bot') await this.#put(r.id, { live: !off }); else await this.s.save(r.id, { state: off ? 'off' : '' }); }
  /** 刪掉，回傳救回來的函式 */
  async drop(r) {
    if (r.src !== 'bot') { await this.s.drop(r.id); return () => this.s.restore(r.id); }
    const b = this.bots.find((x) => x.id === r.id), res = await rpc('bot_drop', { p_id: r.id }); this.bots = res.rules; this.tell();
    return () => this.#put(b.id, { kind: b.kind, live: b.live, say: b.say, words: b.words, exact: b.exact, gap: b.gap, days: b.days, mins: b.mins, tz: b.tz, channel: b.channel });
  }
  /** 試試看：go 為 false 只算給我看，true 真的做一次 */
  attempt(r, id, go) { return rpc('flow_try', { p_room: this.app.room.id, p_rule: { on: r.on, do: r.do }, p_id: id && this.s.get(id) ? id : null, p_go: !!go }); }
}

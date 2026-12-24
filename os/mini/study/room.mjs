// 自習室的桌子：一個聊天室共用一個鐘。開始、坐下、暫停、記分鐘數都在這裡，畫面只管畫。
// 鐘怎麼算在 clock.mjs；資料：room（一列，誰都能改）、標記 here（我的座位）、log（我這個月讀了多少）。
import { uuid, prefs } from '../../social/net.mjs';
import { dayKey } from '../../social/time.mjs';
import { marks, myMark } from '../store.mjs';
import * as clock from './clock.mjs';
import { same } from '../merge.mjs';

/** 照內容算出來的編號：兩台裝置同時新增同一樣東西，只會有一筆 */
function idOf(seed) { const o = []; for (let k = 0; k < 4; k++) { let n = 0x811c9dc5 ^ Math.imul(k + 1, 0x9e3779b1); for (const c of seed) n = Math.imul(n ^ c.charCodeAt(0), 0x01000193); o.push(((n ^ (n >>> 15)) >>> 0).toString(16).padStart(8, '0')); } const s = o.join(''); return s.slice(0, 8) + '-' + s.slice(8, 12) + '-4' + s.slice(13, 16) + '-a' + s.slice(17, 20) + '-' + s.slice(20, 32); }
const clean = (t, n = 40) => [...String(t || '').replace(/\s+/g, ' ').trim()].slice(0, n).join('');
const GOALS = 6;   // 一天最多記幾件做完的事

export class Desk {
  constructor(app) { this.app = app; this.s = app.store; }
  get item() { let first = null; for (const x of this.s.list('room')) if (!first || x.made < first.made) first = x; return first; }
  get d() { return this.item?.data || {}; }
  now() { return this.s.now(); }
  read() { return clock.read(this.d, this.now()); }
  /** 這一場坐著的人：[{ p, g 要做什麼, ok 做完了, q 不響鈴 }]，先坐下的在前面 */
  seats() { const s = this.d.s, x = this.item; return x ? marks(x, 'here').filter((m) => m.v?.s === s && this.app.room.people.some((p) => p.id === m.p)).map((m) => ({ ...m.v, p: m.p, at: m.at })).sort((a, b) => a.o - b.o || a.at - b.at) : []; }
  /** 我的座位；上一場的不算 */
  mine() { const v = myMark(this.item, 'here'); return v && v.s === this.d.s ? v : null; }

  // ---------- 開始、坐下、離開 ----------
  async start({ f, r, l, n }, goal) {
    await this.settle(true);
    const s = uuid(), now = this.now(), data = { s, t0: new Date(now).toISOString(), f, r, l, n, by: this.app.me, p: null, e: null }, had = this.item;
    // 剛好有人先按了：不要蓋掉他的，坐過去就好
    if (had) { try { await this.s.save(had.id, { data: { ...data, ...(clock.okay(had.data) && { old: clock.shelve(had.data, now) }) } }); } catch (e) { if (e.code !== 'CONFLICT') throw e; } }
    else {
      const set = { data: Object.fromEntries(Object.entries(data).filter(([, v]) => v != null)) };
      try { await this.s.add('room', set, idOf('study:' + (this.s.base || this.app.room.id))); } catch (e) { if (!/FORBIDDEN|GONE/.test(e.code || '')) throw e; await this.s.sync(); if (!this.item) await this.s.add('room', set); }   // 桌子被管理者刪過：換一張新的
    }
    await this.sit(goal); return this.d.s === s;
  }
  async sit(goal) {
    const x = this.item; if (!x || !this.read()) return;
    const g = clean(goal); await this.s.mark(x.id, 'here', { s: x.data.s, o: Math.max(0, Math.round(clock.gone(x.data, this.now()))), ...(g && { g }), ...(prefs.peek('study.quiet') && { q: 1 }) });
    if (g) remember(g);
  }
  #seat(patch) { const v = this.mine(); if (!v) return null; const next = { ...v, ...patch }; for (const k in next) if (next[k] == null || next[k] === '') delete next[k]; return this.s.mark(this.item.id, 'here', next); }
  async goal(text) { const g = clean(text); await this.#seat({ g: g || null, ok: null }); if (g) remember(g); }
  async bell(on) { prefs.set('study.quiet', on ? null : 1); await this.#seat({ q: on ? null : 1 }); }
  /** 這件事做完了：順便記進今天的紀錄 */
  async finish(on) {
    const v = this.mine(); if (!v?.g) return; await this.#seat({ ok: on ? 1 : null });
    const day = dayKey(this.now()), f = 'g' + day.slice(8), g = clean(v.g, 24);
    await this.#write(clock.slotOf(day), (data) => { const rest = (data[f] || []).filter((t) => t !== g), next = on ? [...rest, g].slice(-GOALS) : rest; return { [f]: next.length ? next : null }; });
  }
  async rise() {
    await this.settle(true); const x = this.item; if (!x) return;
    const last = !this.seats().some((m) => m.p !== this.app.me); if (myMark(x, 'here')) await this.s.mark(x.id, 'here', null);
    if (last && this.read()) await this.s.save(x.id, { data: { e: new Date(this.now()).toISOString() } }, { force: true });   // 桌邊沒有人了：鐘不用再走
  }
  async pause() { if (this.read() && !this.d.p) await this.s.save(this.item.id, { data: { p: new Date(this.now()).toISOString() } }); }
  async resume() { if (this.d.p) await this.s.save(this.item.id, { data: clock.resume(this.d, this.now()) }); }
  async skip() { const next = clock.skip(this.d, this.now()); if (next) await this.s.save(this.item.id, { data: next }); }
  async end() { if (this.read()) await this.s.save(this.item.id, { data: { e: new Date(this.now()).toISOString() } }, { force: true }); await this.settle(true); }

  // ---------- 記下讀了多久 ----------
  /** 每讀完一輪、每次打開、要離開的時候都叫一次：算出我這個座位賺到的，併進這個月那一列。重複叫也不會多算。回傳多了幾分鐘 */
  settle(leave = false) { const go = () => this.#settle(leave); return (this.busy = (this.busy || Promise.resolve()).then(go, go)); }
  async #settle(leave) {
    const x = this.item, seat = myMark(x, 'here'); if (!seat) return 0;
    const now = this.now(), d = clock.session(x.data, seat.s), over = !d || d !== x.data || !clock.read(x.data, now), by = new Map(); let got = 0;
    for (const e of clock.earned(d, seat, now, leave || over)) { const k = clock.slotOf(e.day); if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
    for (const [slot, list] of by) await this.#write(slot, (data) => {
      const patch = {}; got = 0;
      for (const e of list) { const f = clock.fieldOf(e.day), had = patch[f] || data[f] || [], next = clock.merge(had, [[e.at, e.len]]); if (next) { got += clock.sum(next) - clock.sum(had); patch[f] = next; } }
      return patch;
    });
    if (over && !leave) await this.s.mark(x.id, 'here', null);   // 我不在的時候這一場結束了：分鐘數記好了，把座位收掉
    return got;
  }
  log(slot, who = this.app.me) { return this.s.list('log', { where: (x) => x.slot === slot && x.author === who })[0] || null; }
  /** 改我那個月的那一列。兩台裝置同時記的時候，重新讀一次再併 */
  async #write(slot, make) {
    for (let i = 0; i < 4; i++) {
      const row = this.log(slot), patch = make(row?.data || {}); if (!Object.keys(patch).length) return;
      const data = clock.fit(row?.data || {}, patch);
      try {
        if (row) { await this.s.save(row.id, { data }); return; }
        const put = Object.fromEntries(Object.entries(data).filter(([, v]) => v != null)), got = await this.s.add('log', { slot, data: put }, idOf('log:' + this.app.me + ':' + (this.s.base || this.app.room.id) + ':' + slot));
        if (Object.keys(put).every((k) => same(got.data[k], put[k]))) return;   // 另一台裝置先新增了：拿到的是它那一份，再併一次
      } catch (e) { if (e.code !== 'CONFLICT') throw e; await this.s.sync(); }
    }
  }
  /** 自己改某一天的分鐘數 */
  async amend(day, mins) { const f = clock.fieldOf(day); await this.#write(clock.slotOf(day), (data) => ({ [f]: clock.amend(data[f], mins) })); }
}

// ---------- 最近寫過的目標 ----------
export const goals = () => prefs.peek('study.goals', []);
function remember(g) { prefs.set('study.goals', [g, ...goals().filter((x) => x !== g)].slice(0, 6)); }

// 農場和伺服器之間：讀、寫，還有兩個人同時動同一格的時候怎麼收場。
//   一座農場（farm）· 每格田一筆（plot，第一次種才有）· 每人每天一筆日誌（log），每道菜一筆（log，data.a = 'dish'）
import { DO, look, openPlots, store, compost, given, canCook, age, dayOf, seasonOf, idOf, weather, HOUR, DAY } from './sim.mjs';
import { DISHES, COMING } from './crops.mjs';
import { hashOf } from './px.mjs';
import { readLook, packLook, LOOK } from './folk.mjs';
import { marks } from '../store.mjs';

/** 鍵的順序不算數的比較（資料庫會重排） */
const sorted = (o) => JSON.stringify(o, (k, v) => (v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

export class Field {
  constructor(app) { this.app = app; this.s = app.store; this.todo = {}; app.on(() => this.flush()); }
  get now() { return this.s.now(); }
  get room() { return this.s.base || this.app.room.id; }
  /** 這個聊天室的農場；還沒有就是 null */
  get farm() { return this.s.list('farm', { sort: (a, b) => a.made - b.made })[0] || null; }
  /** 天氣和土只要這兩個值：還沒開墾的時候先用聊天室的編號算，開了之後看到的是同一塊地 */
  get base() { const f = this.farm; return f ? f.data : { tz: -new Date().getTimezoneOffset(), seed: hashOf('field:' + this.room) }; }
  get days() { return this.farm ? age(this.farm, this.now) : 0; }
  get today() { return dayOf(this.now, this.base.tz); }
  get season() { return seasonOf(this.today); }
  get open() { return this.farm ? openPlots(this.days) : []; }
  plotId(i) { return idOf(this.farm.id + ':' + i); }
  plot(i) { return this.farm ? this.s.get(this.plotId(i)) : null; }
  get plots() { return this.s.list('plot'); }
  /** 每一格現在的樣子：編號 → { crop, stage, ripe, wet … } */
  looks() { const m = new Map(), f = this.base, t = this.now; for (const i of this.open) m.set(i, look(f, this.plot(i)?.data, t)); return m; }
  get stock() { return this.farm ? store(this.farm, this.plots) : {}; }
  get feed() { return this.farm ? compost(this.farm, this.plots) : 0; }
  /** 雞蛋、羊奶、蜂蜜：放著還沒拿的。最多幫忙留六份，久沒來也不會堆成山 */
  get waiting() { const f = this.farm, out = {}; if (!f) return out; for (const [k, n] of Object.entries(given(f, this.now))) { const left = n - (f.data.took?.[k] || 0); if (left > 0) out[k] = Math.min(6, left); } return out; }

  async start() {
    const id = idOf('farm:' + this.room), { tz, seed } = this.base;
    const x = await this.s.add('farm', { title: '', data: { tz, seed } }, id); this.note('start'); return x;
  }
  rename(title) { return this.s.save(this.farm.id, { title }); }

  /** 對一格田做一件事。做不了回傳 { no, by }：no 是原因，by 是剛剛先動了那格的人 */
  async act(i, kind, arg = {}) {
    const id = this.plotId(i), me = this.app.me; let seen = this.s.get(id);
    for (let n = 0; ; n++) {
      const r = DO[kind](this.base, seen?.data || {}, this.now, { ...arg, me, id }); if (r.no) return { no: r.no, by: seen?.editor && seen.editor !== me ? seen.editor : null, item: seen };
      const { got, ...data } = r;
      try {
        if (this.s.get(id)) await this.s.save(id, { data });
        else { const x = await this.s.add('plot', { parent: this.farm.id, pos: i, data }, id); if (x.data.b !== data.b || x.data.p !== data.p) { seen = x; if (n > 3) return { no: 'busy' }; continue; } }   // 兩個人同時種同一格：伺服器回的是先到的那一個
        this.note(kind, got ? { crop: got[0], n: got[1] } : arg); return { ok: true, got };
      } catch (e) { if (e.code !== 'CONFLICT' || n > 3) throw e; seen = e.item || this.s.get(id); }
    }
  }
  /** 好幾格一起做：一次送三格，回傳每一格的結果 */
  async all(list, kind, arg) {
    const out = [], line = [...list], one = async () => { while (line.length) { const i = line.shift(); out.push({ i, ...await this.act(i, kind, arg) }); } };
    const r = await Promise.allSettled([one(), one(), one()]), bad = r.find((x) => x.status === 'rejected'); if (bad) throw Object.assign(bad.reason, { done: out }); return out;
  }
  /** 只改農場上的一格資料，別人同時改了就用新的再算一次 */
  async #edit(make) { for (let n = 0; ; n++) { const data = make(this.farm.data); if (!data) return null; try { return await this.s.save(this.farm.id, { data }); } catch (e) { if (e.code !== 'CONFLICT' || n > 4) throw e; } } }
  async collect() { let got = null; await this.#edit((d) => { got = this.waiting; if (!Object.keys(got).length) return null; const all = given(this.farm, this.now), took = { ...d.took }; for (const k in got) took[k] = all[k]; return { took }; }); if (got) for (const [k, n] of Object.entries(got)) this.note('take', { crop: k, n }); return got; }
  /** 做一道菜：先扣材料，再把菜端出來；端不出來就把材料放回去 */
  async cook(dish) {
    const spend = (sign) => (d) => { if (sign > 0 && !canCook(dish, this.stock)) return null; const used = { ...d.used }, made = { ...d.made }; for (const [k, n] of Object.entries(DISHES[dish].need)) used[k] = (used[k] || 0) + n * sign; made[dish] = Math.max(0, (made[dish] || 0) + sign); return { used, made }; };
    if (!await this.#edit(spend(1))) return null;
    try { const x = await this.s.add('log', { parent: this.farm.id, title: DISHES[dish].name, data: { a: 'dish', dish } }); this.note('cook', { crop: dish }); return x; } catch (e) { await this.#edit(spend(-1)).catch(() => {}); throw e; }
  }
  /** 做好的菜，新的在前面 */
  get dishes() { return this.s.list('log', { where: (x) => x.data.a === 'dish', sort: (a, b) => b.made - a.made }); }
  /** 還在桌上的：三天內、而且還有人沒吃到 */
  get table() { const n = this.app.room.people.length; return this.dishes.filter((x) => this.now - x.made < 3 * DAY && marks(x, 'ate').length < n); }

  // ---------- 日誌 ----------
  /** 今天做了什麼，先記在手上，一下子之後一起寫：連續澆十格水只寫一次 */
  note(kind, arg = {}) {
    const t = this.todo, add = (k, id, n = 1) => { (t[k] ||= {})[id] = (t[k][id] || 0) + n; };
    if (kind === 'water') t.w = (t.w || 0) + 1; else if (kind === 'feed') t.f = (t.f || 0) + 1; else if (kind === 'clear') t.x = (t.x || 0) + 1; else if (kind === 'start') t.s = 1; else if (kind === 'plant') add('p', arg.crop); else if (kind === 'harvest') add('h', arg.crop, arg.n); else if (kind === 'take') add('g', arg.crop, arg.n); else if (kind === 'cook') add('c', arg.crop);
    clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), 1600);
  }
  async flush() {
    clearTimeout(this.timer); const t = this.todo; if (!Object.keys(t).length || !this.farm) return; this.todo = {}; const d = this.today, id = idOf(this.farm.id + ':log:' + this.app.me + ':' + d);
    const sum = (old) => { const o = { d }; for (const k in t) { if (typeof t[k] === 'number') o[k] = k === 's' ? 1 : (old[k] || 0) + t[k]; else { o[k] = { ...old[k] }; for (const c in t[k]) o[k][c] = (o[k][c] || 0) + t[k][c]; } } return o; };
    try {
      for (let n = 0; n < 4; n++) try {
        const old = this.s.get(id); if (old) { await this.s.save(id, { data: sum(old.data) }); break; }
        const mine = sum({}), x = await this.s.add('log', { parent: this.farm.id, data: mine }, id); if (sorted(x.data) === sorted(mine)) break;   // 不一樣＝我的另一台裝置先開了今天這一頁：下一圈改成加上去
      } catch (e) { if (e.code !== 'CONFLICT') throw e; }
      this.#tidy();
    } catch { /* 日誌寫不進去不影響田裡的事 */ }
  }
  /** 群組人多，日誌會一直長：快滿的時候收掉自己很舊的 */
  #tidy() { const all = this.s.list('log'); if (all.length < 3200) return; all.filter((x) => x.author === this.app.me && x.made < this.now - 45 * DAY).slice(0, 20).forEach((x) => this.s.drop(x.id).catch(() => {})); }
  /** 一天一天的日誌：[{ day, sky, who: [{ pid, data }], dishes }]，新的在前面 */
  diary() {
    const m = new Map(), f = this.base, at = (d) => { if (!m.has(d)) m.set(d, { day: d, sky: weather(f.seed, d).sky, who: [], dishes: [] }); return m.get(d); };
    for (const x of this.s.list('log')) if (x.data.a === 'dish') at(dayOf(x.made, f.tz)).dishes.push(x); else if (x.data.d) at(x.data.d).who.push({ pid: x.author, data: x.data, at: x.changed });
    for (const c of COMING) if (c.day > 1 && c.day <= this.days) at(this.today - this.days + c.day);   // 田變大、來了新動物的日子也要有一頁
    return [...m.values()].sort((a, b) => b.day - a.day);
  }
  /** 誰收過這個（最近十天） */
  picker(crop) { for (const d of this.diary()) { if (d.day < this.today - 10) break; for (const w of d.who) if (w.data.h?.[crop] || w.data.g?.[crop]) return w.pid; } return null; }

  // ---------- 人 ----------
  lookOf(pid) { return this.wears().get(pid) || readLook('', pid); }
  /** 每個人的樣子。還沒自己選過的人，上衣顏色跟別人錯開（照編號排，每支手機算出來都一樣） */
  wears() {
    const set = this.farm ? marks(this.farm, 'look') : [], m = new Map(), used = new Set(), ids = this.app.room.people.map((p) => p.id).sort();
    for (const id of ids) { const v = set.find((x) => x.p === id)?.v; if (v?.c) { const l = readLook(v.c, id); m.set(id, l); used.add(l.top); } }
    for (const id of ids) if (!m.has(id)) { const l = readLook('', id); for (let n = 0; n < LOOK.top && used.has(l.top); n++) l.top = (l.top + 1) % LOOK.top; used.add(l.top); m.set(id, l); }
    return m;
  }
  saveLook(l) { return this.s.mark(this.farm.id, 'look', { c: packLook(l) }); }
  /** 這個人最近一次在田裡是什麼時候 */
  seen(pid) { let t = 0; for (const p of this.plots) if (p.editor === pid && p.changed > t) t = p.changed; return t; }
}
/** 兩次之間這格田發生了什麼事：給別人的小人演一遍 */
export function change(a, b) {
  const sum = (d) => Object.values(d?.y || {}).reduce((x, n) => x + n, 0), n = sum(b) - sum(a);
  if (n > 0) return { kind: 'harvest', crop: a?.c || b?.c, n }; if ((a?.c || '') !== (b?.c || '') || (a?.p || 0) !== (b?.p || 0)) return b?.c ? { kind: 'plant', crop: b.c } : { kind: 'clear' };
  if (b?.f && !a?.f) return { kind: 'feed' }; if ((b?.w || 0) !== (a?.w || 0)) return { kind: 'water' }; return null;
}
/** 大約什麼時候：明天下午、星期六晚上。不寫幾小時幾分，也不倒數 */
export function when(t, now) {
  if (t - now < HOUR) return '再一下子'; const d = new Date(t), n = new Date(now), gap = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - new Date(n.getFullYear(), n.getMonth(), n.getDate())) / DAY), h = d.getHours();
  const part = h < 5 ? '半夜' : h < 9 ? '早上' : h < 12 ? '上午' : h < 14 ? '中午' : h < 18 ? '下午' : h < 23 ? '晚上' : '半夜';
  return (gap <= 0 ? '今天' : gap === 1 ? '明天' : gap === 2 ? '後天' : gap < 7 ? '星期' + '日一二三四五六'[d.getDay()] : `${d.getMonth() + 1} 月 ${d.getDate()} 日`) + part;
}
const N = ['零', '一', '兩', '三', '四', '五', '六', '七', '八', '九', '十'];
/** 種子袋上的時間：兩小時、一天半、七天 */
export const lasts = (hours) => { if (hours < 22) return N[Math.round(hours)] ? N[Math.round(hours)] + '小時' : Math.round(hours) + ' 小時'; const d = Math.round(hours / 12) / 2; return N[Math.floor(d)] + '天' + (d % 1 ? '半' : ''); };

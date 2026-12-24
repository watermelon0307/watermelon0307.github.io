// 一個專案：欄、卡片、標籤、里程碑、誰擋住誰、做了多少。只算，不碰畫面。
//   project.data：c:<編號> 欄 { n 名字, k 'todo'|'doing'|'wait'|'done', o 順序 }　l:<編號> 標籤 { n, t 顏色 0–7, o }　m:<編號> 里程碑 { n, at 'YYYY-MM-DD', ok }
//                 p:<人> 負責什麼　n:<筆記頁> 頁名　start、end 'YYYY-MM-DD'　ring 期限要不要放進共同日程　state 'shut' 結案
//   card：parent 專案、state 在哪一欄、duty 誰做、due 期限（那天中午，只看日期）、pos 欄裡的順序
//         data：start 哪天開始　est 估幾個小時　fin 做完的時間　l:<標籤>　k:<步驟> { t, d, o }　f:<附件> { b, n, m, w, h }　b:<卡片> 被它擋住　ev 日程裡有沒有
//   log：parent 是卡片＝留言；parent 是專案＝每週進度
import { time } from '../../social/kit.mjs';
import { uuid } from '../../social/net.mjs';

export const KINDS = [['todo', '還沒做'], ['doing', '正在做'], ['wait', '等別人'], ['done', '做完了']];
export const COLS = [['a', '待辦', 'todo'], ['b', '進行中', 'doing'], ['c', '等別人', 'wait'], ['d', '完成', 'done']];
export const EST = [[0, '不估'], [1, '1 小時'], [2, '2 小時'], [4, '半天'], [8, '1 天'], [16, '2 天'], [24, '3 天'], [40, '1 週'], [80, '2 週']];
export const short = () => uuid().slice(0, 8);
export const bag = (d, k) => Object.entries(d || {}).filter(([n, v]) => n.startsWith(k) && v).map(([n, v]) => ({ id: n.slice(k.length), ...(typeof v === 'object' ? v : { v }) })).sort((a, b) => (a.o || 0) - (b.o || 0));
const DAY = 864e5, noon = (key) => { const t = time.fromKey(key); return Number.isNaN(t) ? null : t + 12 * 36e5; };
export { noon };
/** 幾小時 → 「半天」「2 天半」「3 小時」。一天算 8 小時、一週算 5 天 */
export const hours = (n) => { if (!n) return '0'; if (n < 4) return (Math.round(n * 10) / 10) + ' 小時'; const d = Math.round(n / 4) / 2; if (d < 1) return '半天'; return Math.floor(d) + ' 天' + (d % 1 ? '半' : ''); };
/** 數字前面空一格，中文前面不用 */
export const sp = (t) => (/^[\dA-Za-z]/.test(t) ? ' ' : '') + t;
/** 2027-03-08 → 3/8 */
export const md = (key) => (key ? +key.slice(5, 7) + '/' + +key.slice(8) : '');
export const plus = (key, n) => { const [y, m, d] = key.split('-').map(Number), t = new Date(y, m - 1, d + n, 12); return time.dayKey(t); };
export const gap = (a, b) => Math.round((Date.UTC(+b.slice(0, 4), b.slice(5, 7) - 1, +b.slice(8)) - Date.UTC(+a.slice(0, 4), a.slice(5, 7) - 1, +a.slice(8))) / DAY);

export class Plan {
  constructor(app, id) { this.app = app; this.s = app.store; this.id = id; }
  get p() { return this.s.get(this.id); }
  get today() { return time.dayKey(this.s.now()); }
  /** 欄和標籤每張卡片都會問，專案沒變就不重算 */
  #kept = { p: null };
  #keep(k, f) { const p = this.p; if (this.#kept.p !== p) this.#kept = { p }; return (this.#kept[k] ||= f(p?.data)); }
  get cols() { return this.#keep('cols', (d) => { const l = bag(d, 'c:'); return l.length ? l : COLS.map(([id, n, k], o) => ({ id, n, k, o })); }); }
  get labels() { return this.#keep('labels', (d) => bag(d, 'l:')); }
  get goals() { return bag(this.p?.data, 'm:').sort((a, b) => (a.at || '9') < (b.at || '9') ? -1 : 1); }
  get pages() { return bag(this.p?.data, 'n:'); }
  get cards() { return this.s.list('card', { parent: this.id }); }
  col(id) { const l = this.cols; return l.find((c) => c.id === id) || l[0]; }
  /** 這一欄的卡片。做完的那欄：最近做完的在上面 */
  in(col) { const first = this.cols[0].id, known = new Set(this.cols.map((c) => c.id)), l = this.cards.filter((x) => (known.has(x.state) ? x.state : first) === col.id); return col.k === 'done' ? l.sort((a, b) => (b.data.fin || b.changed) - (a.data.fin || a.changed)) : l; }
  done(x) { return this.col(x.state).k === 'done'; }
  end(x) { return x.due ? time.dayKey(x.due) : null; }
  late(x) { const d = this.end(x); return !!d && !this.done(x) && d < this.today; }
  /** 還擋著它的（沒做完的） */
  blocks(x) { return bag(x.data, 'b:').map((b) => this.s.get(b.id)).filter((y) => y && y.id !== x.id && !this.done(y)); }
  /** 它擋住了誰 */
  holds(x) { return this.cards.filter((y) => y.data['b:' + x.id]); }
  /** 加上「a 被 b 擋住」會不會繞一圈 */
  loops(a, b) { const seen = new Set(), go = (id) => { if (id === a) return true; if (seen.has(id)) return false; seen.add(id); return bag(this.s.get(id)?.data, 'b:').some((y) => go(y.id)); }; return go(b); }
  steps(x) { const l = bag(x.data, 'k:'); return { all: l.length, done: l.filter((k) => k.d).length }; }
  tags(x) { return this.labels.filter((l) => x.data['l:' + l.id]); }
  talk(x) { return this.s.list('log', { parent: x.id, sort: (a, b) => a.made - b.made }); }
  get sum() { const l = this.cards, d = l.filter((x) => this.done(x)), h = (q) => q.reduce((n, x) => n + (+x.data.est || 0), 0); return { all: l.length, done: d.length, left: l.length - d.length, late: l.filter((x) => this.late(x)).length, hAll: h(l), hDone: h(d) }; }

  // ---------- 改 ----------
  /** 換到哪一欄、放在 next 的前面（沒有就是最後）。回傳要存的內容 */
  moved(x, col, next) {
    const list = this.in(col).filter((y) => y.id !== x.id), i = next ? list.findIndex((y) => y.id === next) : -1, pos = i < 0 ? this.s.after(list) : i === 0 ? this.s.before(list) : (list[i - 1].pos + list[i].pos) / 2, was = this.done(x), now = col.k === 'done';
    return { state: col.id, ...(now ? {} : { pos }), ...(was !== now && { data: { fin: now ? this.s.now() : null } }) };
  }

  // ---------- 進度 ----------
  /** 每天：總共有多少、做完多少。by：'n' 張數、'h' 小時 */
  burn(by = 'n') {
    const l = this.cards; if (!l.length) return null; const v = (x) => (by === 'h' ? +x.data.est || 0 : 1), day = (t) => time.dayKey(t), born = l.map((x) => [day(x.made), v(x)]), fin = l.filter((x) => this.done(x)).map((x) => [day(x.data.fin || x.changed), v(x)]);
    let a = born.reduce((m, [d]) => (d < m ? d : m), this.today); const from = this.p.data.start && this.p.data.start < this.today && this.p.data.start > plus(a, -400) ? (this.p.data.start < a ? this.p.data.start : a) : a, n = Math.max(1, gap(from, this.today)), pts = [];
    const add = new Map(), out = new Map(); for (const [d, k] of born) add.set(d, (add.get(d) || 0) + k); for (const [d, k] of fin) out.set(d, (out.get(d) || 0) + k); let all = 0, done = 0;
    for (const [d, k] of add) if (d < from) all += k; for (const [d, k] of out) if (d < from) done += k;
    for (let i = 0; i <= n; i++) { const d = plus(from, i); all += add.get(d) || 0; done += out.get(d) || 0; pts.push({ d, all, done }); }
    // 照最近兩週的速度，哪天會做完；資料太少就不猜
    const back = Math.min(14, n), rate = (pts.at(-1).done - pts[pts.length - 1 - back].done) / back, left = all - done, need = rate > 0 && fin.length >= 3 && n >= 3 && left > 0 ? Math.ceil(left / rate) : null;
    return { pts, all, done, left, rate, by, from, to: this.today, eta: need != null && need < 400 ? plus(this.today, need) : null, end: this.p.data.end || null };
  }
  /** 一週一週：做完幾張 */
  weeks(b) { const out = [], p = b.pts; for (let i = p.length - 1; i >= 0; i -= 7) { const a = p[Math.max(0, i - 7)], z = p[i]; out.push({ from: i - 6 > 0 ? p[i - 6].d : p[0].d, to: z.d, n: z.done - (i - 7 >= 0 ? a.done : 0), all: z.all, done: z.done }); } return out; }

  // ---------- 這週的進度，寫成一段話 ----------
  week() {
    const t = this.today, a = plus(t, -6), n = (id) => (id ? this.app.room.nameOf(id) : null), T = (x) => x.title + (x.duty ? '（' + n(x.duty) + '）' : ''), l = this.cards, some = (title, q, f = T) => (q.length ? '\n' + title + '\n' + q.slice(0, 6).map((x) => '　' + f(x)).join('\n') + (q.length > 6 ? '\n　還有 ' + (q.length - 6) + ' 張' : '') : null);
    const fin = l.filter((x) => this.done(x) && time.dayKey(x.data.fin || x.changed) >= a), open = l.filter((x) => !this.done(x)), late = open.filter((x) => this.late(x)), doing = open.filter((x) => this.col(x.state).k === 'doing' && !this.blocks(x).length && !this.late(x)), stuck = open.filter((x) => !this.late(x) && (this.blocks(x).length || this.col(x.state).k === 'wait')), told = new Set([...late, ...doing, ...stuck]), next = open.filter((x) => { const d = this.end(x); return !told.has(x) && d && d >= t && d <= plus(t, 7); }).sort((x, y) => x.due - y.due), goal = this.goals.find((m) => !m.ok && m.at && m.at >= t), s = this.sum;
    return ['「' + this.p.title + '」' + md(a) + ' 到 ' + md(t), fin.length ? some('做完 ' + fin.length + ' 張', fin) : '\n這週還沒有做完的。', some('過期了', late, (x) => md(this.end(x)) + ' ' + T(x)), some('正在做', doing), some('卡住', stuck, (x) => { const b = this.blocks(x)[0]; return x.title + (b ? '，等「' + b.title + '」' : '，等別人'); }), some('接下來七天', next, (x) => md(this.end(x)) + ' ' + T(x)), '\n全部 ' + s.all + ' 張，做完 ' + s.done + ' 張。' + (goal ? '離「' + goal.n + '」還有 ' + gap(t, goal.at) + ' 天。' : '')].filter(Boolean).join('\n');
  }
}

/** 開頭可以拿來用的幾種。每張：[標題, 第幾欄, 說明, 小時, 第幾天到期, 標籤] */
export const PLANS = [
  { k: 'move', name: '搬家', body: '把東西搬過去，舊家點交乾淨，押金拿得回來。', tags: ['舊家', '新家', '要花錢'], goals: [['簽約', 7], ['搬家日', 28], ['舊家點交', 35]], cards: [['量新家的尺寸', 0, '門寬、電梯、放冰箱的地方', 2, 5, 1], ['找搬家公司估價', 0, '至少問三家，問清楚樓層費', 2, 10, 2], ['開始丟東西', 0, '一週清一個櫃子', 8, 21, 0], ['水電瓦斯網路改地址', 0, '', 2, 24, 1], ['打包廚房', 0, '前一天還要煮飯的留到最後', 4, 26, 0], ['舊家打掃、拍照存證', 0, '', 8, 34, 0], ['戶籍、銀行、保險改地址', 0, '', 2, 42, 1]] },
  { k: 'party', name: '辦一場聚會', body: '人到齊、吃得飽、散場的時候大家都有幫忙收。', tags: ['場地', '吃的', '現場'], goals: [['日期說定', 3], ['當天', 21]], cards: [['問大家哪天有空', 0, '', 1, 2, null], ['訂場地', 0, '確認可以待到幾點、能不能帶外食', 2, 6, 0], ['統計誰不吃什麼', 0, '', 1, 10, 1], ['訂餐或分配誰帶什麼', 0, '', 2, 14, 1], ['音樂和小遊戲', 0, '', 2, 18, 2], ['當天採買冰塊飲料', 0, '', 2, 21, 2], ['結帳、把照片放進相簿', 0, '', 1, 23, null]] },
  { k: 'make', name: '做一個作品', body: '小書、影片、展覽都行。先做出一個完整的小版本，再決定要不要變大。', tags: ['內容', '設計', '印製'], goals: [['初稿', 14], ['定稿', 28], ['做好', 42]], cards: [['說好要做給誰看', 0, '一句話講得完', 1, 3, 0], ['收集參考', 0, '貼到參考板', 4, 7, 1], ['寫第一版內容', 0, '', 16, 14, 0], ['試做一頁', 0, '看看樣子對不對', 8, 16, 1], ['找人看過、改', 0, '', 8, 24, 0], ['估價、選紙', 0, '', 2, 28, 2], ['送印', 0, '', 2, 34, 2]] }
];

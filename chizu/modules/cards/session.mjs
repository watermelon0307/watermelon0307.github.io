// 一輪複習的流程：下一張是誰、答完排去哪、退一張。不碰畫面。
// 沒有另外存「進行到哪」：今天看過幾張從卡片的紀錄就算得出來，所以中途離開、換一台裝置都能接著看。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, dateOf, addDays, nowISO } from '../../core/time.mjs';
import { go, link } from '../../core/router.mjs';
import { todayQueue, gradeCard, snapshot, putBack, base, ahead } from './data.mjs';
import { stateOf } from './plan.mjs';

const alive = (id) => { const c = store.peek(id); return c && !c.deletedAt && stateOf(c) !== 'suspended' ? c : null; };
const seenToday = (c) => !!c.srs?.lastReview && dateOf(c.srs.lastReview) === today();

// opt：{ deckId, ahead 提早看幾天內的, more 多學幾張新的, ids 只看這幾張 }
export class Session {
  constructor(opt = {}) {
    this.opt = opt; this.past = []; this.sum = { n: 0, kept: 0, forgot: 0, ms: 0 }; this.leech = null; this.step = 0;
    if (opt.ids) { this.list = opt.ids.filter(alive); this.wait = []; this.before = 0; this.rest = { old: 0, fresh: 0 }; }
    else { const q = todayQueue({ deckId: opt.deckId || null, ahead: opt.ahead || 0, more: opt.more || 0 }); this.list = q.list.map((c) => c.id); this.wait = q.waiting.map((c) => c.id); this.rest = q.rest; this.before = opt.ahead || opt.more ? 0 : q.done - [...q.list, ...q.waiting].filter(seenToday).length; }
    this.total = this.before + this.list.length + this.wait.length; this.id = null; this.next();
  }
  get left() { return this.list.length + this.wait.length + (this.id ? 1 : 0); }
  get done() { return this.total - this.left; }
  // 到時間的先看；都還沒到就看下一張；最後剩幾張在等，就提早拿出來，不讓人乾等
  next() {
    this.list = this.list.filter(alive); this.wait = this.wait.filter(alive).sort((a, b) => (store.peek(a).due < store.peek(b).due ? -1 : 1)); this.step++; const now = Date.now(), ready = this.wait.find((id) => Date.parse(store.peek(id).due) <= now);
    if (ready) { this.wait = this.wait.filter((x) => x !== ready); this.id = ready; } else this.id = this.list.shift() || this.wait.shift() || null;
    this.total = Math.max(this.total, this.left); return this.id;
  }
  // → 這一張答完之後的狀態
  grade(g, ms = 0) {
    const c = store.peek(this.id); if (!c) return this.next(); this.past.push({ id: c.id, before: snapshot(c), list: this.list.slice(), wait: this.wait.slice(), sum: { ...this.sum }, leech: this.leech });
    if (this.past.length > 100) this.past.shift(); const p = gradeCard(c, g, ms); this.sum.n++; this.sum.ms += Math.min(ms, 60000); if (g === 1) this.sum.forgot++; else this.sum.kept++;
    const at = base().leech, n = p.srs.lapses; this.leech = g === 1 && n >= at && n > (c.srs?.lapses || 0) && (n - at) % 3 === 0 ? c.id : null;
    if (p.srs.state !== 'review' && dateOf(p.due) === today()) this.wait.push(c.id); return this.next();
  }
  undo() { const p = this.past.pop(); if (!p) return false; putBack(p.id, p.before); this.list = p.list; this.wait = p.wait; this.sum = p.sum; this.leech = p.leech; this.id = p.id; this.step++; return true; }
  // 今天先跳過、暫停、刪掉之後：這張不算看過
  skip() { this.total = Math.max(0, this.total - 1); this.id = null; this.next(); }
  tomorrow() { const d = ahead({ deckId: this.opt.deckId || null, days: 2 })[1]; return d.due + d.fresh; }
}

// 從別的地方開始複習。給 ids 就只看那幾張（重新整理之後會變回今天的牌）
export const picked = signal(null);
export function openReview({ deckId, ahead: days, more, ids, pane } = {}) { picked.value = ids ? { ids } : null; (pane?.go || go)(link('cards', 'review', { deck: deckId, ahead: days, more, pick: ids ? 1 : null })); }
export const optOf = (query = {}) => (query.pick && picked.peek() ? { ids: picked.peek().ids } : { deckId: query.deck || null, ahead: +query.ahead || 0, more: +query.more || 0 });
export { nowISO, addDays };

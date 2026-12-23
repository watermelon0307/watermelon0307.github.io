// 今天看哪幾張、下次什麼時候、記不記得住。排程的公式在 text/srs.mjs（FSRS），這裡是「人的規矩」：
// 每天幾張、巢狀牌組、同一份內容不要同一天出現、考試前排完、統計。全部是純函式，現在幾點從 now 進來。
//
// 卡片上和複習有關的欄位：
//   due 下次什麼時候　srs FSRS 的狀態（srs.suspended＝暫停）　bury 這天以前先不要出現（YYYY-MM-DD，含當天）
//   log [[秒, 評分 1–4, 排了幾天, 之前的狀態 0 新 1 學習中 2 複習 3 重學, 花了幾毫秒], …]，由舊到新
import { review, preview, retention, newCard } from '../../text/srs.mjs';
import { localDate, addDays, daysBetween, epoch } from '../../text/when.mjs';

export const CODE = { new: 0, learning: 1, review: 2, relearning: 3 };
export const BASE = { perDay: 20, perDayReview: 200, retention: 0.9, leech: 6 };
const SOON = 20 * 60000;                                                             // 今天要再看一次、但還沒到時間的，剩它們的時候提早拿出來，不讓人乾等

// ---------- 一張卡片 ----------
export const srsOf = (c, now) => ({ ...newCard(now), ...c.srs, due: c.due || c.srs?.due || now, id: c.id });
export const stateOf = (c) => (c.srs?.suspended ? 'suspended' : c.srs?.state && c.srs.state !== 'new' && c.srs.stability > 0 ? c.srs.state : 'new');
export const isLeech = (c, at = BASE.leech) => (c.srs?.lapses || 0) >= at;
const offset = (now) => { const m = /([+-])(\d{2}):?(\d{2})$/.exec(String(now).slice(10)); return m ? (m[1] === '-' ? -1 : 1) * (+m[2] * 60 + +m[3]) : 0; };
const dayNo = (sec, off) => Math.floor((sec + off * 60) / 86400);
const dateNo = (date) => Math.round(Date.parse(date) / 86400000);
const noDate = (n) => new Date(n * 86400000).toISOString().slice(0, 10);
// 今天看過的紀錄（紀錄是由舊到新，從後面往回找就好）
function todays(c, now) { const off = offset(now), t = dateNo(localDate(now)), out = [], log = c.log || []; for (let i = log.length - 1; i >= 0 && dayNo(log[i][0], off) >= t; i--) out.push(log[i]); return out; }

// 答完一張：回傳要寫回卡片的欄位
export function answer(card, grade, now, opts, ms = 0) {
  const before = srsOf(card, now), { due, id, ...srs } = review(before, grade, now, opts);
  return { srs, due, bury: null, log: [...(card.log || []), [Math.round(epoch(now) / 1000), grade, srs.scheduledDays, CODE[before.state] ?? 0, Math.min(Math.round(ms), 120000)]] };
}
export const choices = (card, now, opts) => preview(srsOf(card, now), now, opts);
export const recallNow = (card, now) => retention(srsOf(card, now), now);

// ---------- 牌組 ----------
// 牌組的欄位：parentId order perDay perDayReview retention exam（考試那天）paused color icon desc
export function deckTree(decks) {
  const map = new Map(decks.map((d) => [d.id, d])), kids = new Map(), sort = (a, b) => (a.order ?? 0) - (b.order ?? 0) || String(a.title).localeCompare(String(b.title), 'zh-Hant', { numeric: true });
  const parent = (d) => { let p = map.get(d.parentId), n = 0; const first = p; while (p && n++ < 50) { if (p.id === d.id) return null; p = map.get(p.parentId); } return first ? first.id : null; };   // 上一層不見了、或繞成一圈，就當最外層
  for (const d of decks) { const p = parent(d); (kids.get(p) || kids.set(p, []).get(p)).push(d); }
  kids.forEach((l) => l.sort(sort));
  const under = (id) => [id, ...(kids.get(id) || []).flatMap((d) => under(d.id))], up = (id) => { const out = []; let d = map.get(id); while (d && out.length < 50) { out.unshift(d); const p = parent(d); d = p ? map.get(p) : null; } return out; };
  return { map, kids: (id = null) => kids.get(id) || [], under, up, path: (id) => up(id).map((d) => d.title || '未命名').join(' › ') };
}
// 這一副實際照什麼規矩：考試日期和暫停會從上一層傳下來
export function rulesFor(tree, id, base = {}) {
  const line = tree.up(id), d = tree.map.get(id) || {}, b = { ...BASE, ...base };
  return { perDay: d.perDay ?? b.perDay, perDayReview: d.perDayReview ?? b.perDayReview, retention: d.retention ?? b.retention, exam: [...line].reverse().find((x) => x.exam)?.exam || null, paused: line.some((x) => x.paused || x.archived) };
}
export const srsOpts = (rules, now) => { const left = rules.exam ? daysBetween(localDate(now), rules.exam) : 0; return { retention: rules.retention, fuzz: true, maxDays: left >= 1 ? Math.max(1, left - 1) : 36500 }; };

// ---------- 考試日期 ----------
// 最後幾天只複習，新卡片在那之前學完；每張考前一週內都會再看一次。考完自動回到平常
export function examPlan(exam, today, fresh, introduced = 0) {
  if (!exam) return null; const left = daysBetween(today, exam); if (left < 1) return null;
  const rest = Math.min(7, Math.max(1, Math.round(left * 0.25))), learn = Math.max(1, left - rest);
  return { left, rest, learn, perDay: Math.ceil((fresh + introduced) / learn) };
}
const spread = (id) => { let h = 2166136261; for (const c of String(id)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
// 排到考試之後的卡片，拉回考前那幾天各看一次（分散在不同天，不會擠在同一天）
export function dueOn(card, rules, now) {
  const today = localDate(now), due = card.due ? localDate(card.due, now) : today; if (!rules.exam) return due;
  const left = daysBetween(today, rules.exam); if (left < 1 || due < rules.exam) return due;
  const look = Math.min(7, Math.max(1, left)), from = addDays(rules.exam, -7), last = card.srs?.lastReview ? localDate(card.srs.lastReview, now) : '';
  if (last >= from) return due;                                                      // 這一週已經看過了
  const day = addDays(rules.exam, -1 - (spread(card.id) % look)); return day < today ? today : day;
}

// ---------- 今天的牌 ----------
// { cards, decks, now, deckId 只看這一副（含裡面的）, base 預設規矩, ahead 提早看幾天內的, more 今天多學幾張新的 }
// → { list 要看的卡片（照順序）, waiting 等一下要再看的, counts:{ steps, old, fresh }, rest:{ old, fresh } 超過今天上限的, done 今天已經看過幾張 }
export function queueOf({ cards, decks, now, deckId = null, base = {}, ahead = 0, more = 0 }) {
  const tree = deckTree(decks), today = localDate(now), t = epoch(now), by = new Map(), shown = new Set(); let done = 0;
  for (const c of cards) { if (c.deletedAt || c.archived) continue; const k = tree.map.has(c.deckId) ? c.deckId : null; (by.get(k) || by.set(k, []).get(k)).push(c); }
  const out = { steps: [], waiting: [], old: [], must: [], fresh: [], restOld: 0, restFresh: 0 };
  const own = (id) => {
    const rules = id ? rulesFor(tree, id, base) : { ...BASE, ...base }, r = { steps: [], waiting: [], old: [], fresh: [], must: [], used: 0, seen: 0, restOld: 0, restFresh: 0 }; if (rules.paused) return r; let total = 0;
    for (const c of by.get(id) || []) {
      const mine = todays(c, now); if (mine.length) { done++; if (c.group) shown.add(c.group); if (mine.some((e) => e[3] === 0)) r.used++; if (mine.some((e) => e[3] === 2)) r.seen++; }
      const st = stateOf(c); if (st === 'suspended' || (c.bury && c.bury >= today)) continue;
      if (st === 'new') { total++; r.fresh.push(c); } else if (st === 'review') { if (dueOn(c, rules, now) <= addDays(today, ahead)) r.old.push(c); } else (epoch(c.due) <= t ? r.steps : r.waiting).push(c);
    }
    const exam = examPlan(rules.exam, today, total, r.used), byOrder = (a, b) => (a.order ?? 0) - (b.order ?? 0) || (a.createdAt < b.createdAt ? -1 : 1);
    r.fresh.sort(byOrder); const chance = new Map(r.old.map((c) => [c, recallNow(c, now)])); r.old.sort((a, b) => chance.get(a) - chance.get(b));
    r.cap = { fresh: exam ? Infinity : Math.max(0, rules.perDay - r.used), old: Math.max(0, rules.perDayReview - r.seen) }; r.exam = !!exam; r.rules = rules; if (exam) r.quota = Math.max(0, exam.perDay - r.used);
    return r;
  };
  // 同一份內容拆出來的幾張，一天只看一張，不然前一張會把後一張的答案說出來；快考試就不管這個
  const one = (list, on) => (on ? list.filter((c) => { if (!c.group) return true; if (shown.has(c.group)) return false; shown.add(c.group); return true; }) : list);
  const cut = (r, key, n, rest) => { if (r[key].length > n) { r[rest] += r[key].length - n; r[key] = r[key].slice(0, n); } };
  const gather = (id, top) => {
    const r = own(id); if (r.rules) { r.old = one(r.old, !r.exam && !ahead); r.fresh = one(r.fresh, !r.exam); if (r.exam) { r.must = r.fresh; r.fresh = []; cut(r, 'must', r.quota + (top ? more : 0), 'restFresh'); } }
    if (id) for (const k of tree.kids(id)) { const s = gather(k.id, false); for (const f of ['steps', 'waiting', 'old', 'fresh', 'must']) r[f] = [...r[f], ...s[f]]; for (const f of ['used', 'seen', 'restOld', 'restFresh']) r[f] += s[f]; }
    if (r.rules) { const f = r.exam ? Infinity : Math.max(0, r.rules.perDay - r.used), o = Math.max(0, r.rules.perDayReview - r.seen); cut(r, 'fresh', f + (top ? more : 0), 'restFresh'); if (!ahead) cut(r, 'old', o, 'restOld'); }
    return r;
  };
  for (const id of deckId ? [deckId] : [null, ...tree.kids(null).map((d) => d.id)]) { const r = gather(id, true); for (const f of ['steps', 'waiting', 'old', 'fresh', 'must']) out[f].push(...r[f]); out.restOld += r.restOld; out.restFresh += r.restFresh; }
  out.steps.sort((a, b) => epoch(a.due) - epoch(b.due)); out.waiting = out.waiting.filter((c) => localDate(c.due, now) === today || epoch(c.due) - t < SOON).sort((a, b) => epoch(a.due) - epoch(b.due));
  const fresh = [...out.must, ...out.fresh];
  return { list: [...out.steps, ...weave(out.old, fresh)], waiting: out.waiting, counts: { steps: out.steps.length + out.waiting.length, old: out.old.length, fresh: fresh.length }, rest: { old: out.restOld, fresh: out.restFresh }, done };
}
// 新卡片平均穿插在舊的中間，不會一開始或最後全是新的
export function weave(old, fresh) { if (!old.length || !fresh.length) return [...old, ...fresh]; const out = [], step = old.length / fresh.length; let k = 0; old.forEach((c, i) => { out.push(c); while (k < fresh.length && (k + 1) * step <= i + 1 + 1e-9) out.push(fresh[k++]); }); return [...out, ...fresh.slice(k)]; }
export const countOf = (q) => q.list.length + q.waiting.length;

// ---------- 接下來每天幾張 ----------
// → [{ date, due 要複習的, fresh 新學的 }]；第一天就是今天還剩的。只算已經排好的，新學的那些之後還會再出現
export function outlook({ cards, decks, now, deckId = null, base = {}, days = 7 }) {
  const q = queueOf({ cards, decks, now, deckId, base }), tree = deckTree(decks), today = localDate(now), scope = deckId ? new Set(tree.under(deckId)) : null, out = Array.from({ length: days }, (_, i) => ({ date: addDays(today, i), due: 0, fresh: 0 })), stock = new Map();
  out[0].due = q.counts.steps + q.counts.old; out[0].fresh = q.counts.fresh; const taken = new Set(q.list.map((c) => c.id));
  for (const c of cards) {
    if (c.deletedAt || c.archived || (scope && !scope.has(c.deckId))) continue; const rules = tree.map.has(c.deckId) ? rulesFor(tree, c.deckId, base) : { ...BASE, ...base }; if (rules.paused) continue; const st = stateOf(c); if (st === 'suspended') continue;
    const box = stock.get(c.deckId) || stock.set(c.deckId, { left: 0, today: 0, rules }).get(c.deckId); if (st !== 'new' && todays(c, now).some((e) => e[3] === 0)) box.today++;   // 今天已經學的也算進考前的進度，之後每天的量才不會越算越少
    if (st === 'new') { if (taken.has(c.id)) box.today++; else box.left++; continue; }
    const at = daysBetween(today, dueOn(c, rules, now)); if (at > 0 && at < days) out[at].due++;
  }
  for (const { left: n, today: t, rules } of stock.values()) { let left = n; const plan = examPlan(rules.exam, today, n, t), per = plan ? plan.perDay : rules.perDay; for (let i = 1; i < days && left > 0; i++) { const k = Math.min(per, left); out[i].fresh += k; left -= k; } }
  return out;
}

// ---------- 記得住嗎 ----------
// 只看「隔了至少一天、到期才看」的那幾次：那才是記不記得住，當天反覆練的不算
export function reviewDays(cards, now) {
  const off = offset(now), out = new Map();
  for (const c of cards) for (const [sec, grade, , was, ms] of c.log || []) { const k = noDate(dayNo(sec, off)); let d = out.get(k); if (!d) out.set(k, d = { date: k, n: 0, asked: 0, kept: 0, fresh: 0, ms: 0 }); d.n++; d.ms += ms || 0; if (was === 0) d.fresh++; if (was === 2) { d.asked++; if (grade > 1) d.kept++; } }
  return out;
}
export function keepRate(days, from, to) { let asked = 0, kept = 0, n = 0, ms = 0; for (const d of days.values()) if (d.date >= from && d.date <= to) { asked += d.asked; kept += d.kept; n += d.n; ms += d.ms; } return { asked, kept, n, ms, rate: asked ? kept / asked : null }; }
// 一週一個點；沒有複習過舊卡的那一週是 null（線會斷開，不假裝有數字）
export function keepWeeks(days, now, weeks = 12) { const today = localDate(now); return Array.from({ length: weeks }, (_, i) => { const to = addDays(today, -7 * (weeks - 1 - i)), r = keepRate(days, addDays(to, -6), to); return { date: to, value: r.asked >= 3 ? r.rate : null, asked: r.asked }; }); }
// 平均一張花多久（秒），拿來估「大約幾分鐘」。紀錄太少就用 8 秒
export function secondsPer(days) { let n = 0, ms = 0; for (const d of [...days.values()].slice(-30)) { n += d.n; ms += d.ms; } return n >= 20 && ms ? Math.min(60, Math.max(3, ms / n / 1000)) : 8; }

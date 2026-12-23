// 誰要先做完誰才能開始：相依、關鍵路徑、前面延後時後面要讓多少。純函式。
import { addDays, diffDays } from '../core/time.mjs';

/** 哪一欄記「要先等誰」 */
export function waitField(source, view) {
  const own = (f) => f.type === 'relation' && f.relation?.many !== false && (f.relation?.collectionId ? f.relation.collectionId === source.id : f.relation?.kind === source.kind);
  const chosen = view?.opts?.wait && source.field(view.opts.wait); if (chosen && own(chosen)) return chosen;
  return source.fields.find((f) => own(f) && (f.id === 'blockedBy' || /要先等|先做|前置|相依|依賴|等待|blocked|depend/i.test(f.name))) || null;
}
/** [{ from, to }]：from 做完，to 才能開始。兩邊都要在清單裡 */
export function waitLinks(source, items, field) {
  if (!field) return []; const here = new Set(items.map((o) => o.id));
  return items.flatMap((o) => [].concat(source.get(o, field.id) || []).filter((id) => here.has(id) && id !== o.id).map((from) => ({ from, to: o.id })));
}
/** 加上這條之後會不會互相等 */
export function wouldLoop(links, from, to) {
  if (from === to) return true; const seen = new Set(), todo = [to];
  while (todo.length) { const id = todo.pop(); if (id === from) return true; if (seen.has(id)) continue; seen.add(id); for (const l of links) if (l.from === id) todo.push(l.to); }
  return false;
}

/**
 * 關鍵路徑：晚一天，整個就會晚一天的那幾件。spans：Map(id → { start, end })。
 * 從最後往前推每一件還能晚幾天，0 天的就是。沒有任何相依時回空的，因為每一件都各做各的。
 */
export function criticalPath(spans, links) {
  const good = links.filter((l) => spans.has(l.from) && spans.has(l.to)), ids = new Set(), lines = new Set(); if (!good.length) return { ids, lines };
  const next = new Map(); for (const l of good) (next.get(l.from) || next.set(l.from, []).get(l.from)).push(l.to);
  let last = ''; for (const id of new Set(good.flatMap((l) => [l.from, l.to]))) if (spans.get(id).end > last) last = spans.get(id).end;
  const slack = new Map(), gap = (a, b) => Math.max(0, diffDays(spans.get(a).end, spans.get(b).start) - 1);
  const slackOf = (id, trail = new Set()) => {
    if (slack.has(id)) return slack.get(id); if (trail.has(id)) return Infinity; trail.add(id);
    const after = next.get(id) || [], v = after.length ? Math.min(...after.map((t) => gap(id, t) + slackOf(t, trail))) : diffDays(spans.get(id).end, last);
    trail.delete(id); slack.set(id, v); return v;
  };
  for (const l of good) for (const id of [l.from, l.to]) if (slackOf(id) <= 0) ids.add(id);
  for (const l of good) if (ids.has(l.from) && ids.has(l.to) && gap(l.from, l.to) + slackOf(l.to) <= 0) lines.add(l.from + '>' + l.to);
  return { ids, lines };
}

/** 動了 startId 之後，後面撞到的各要往後幾天：Map(id → 天數)。一個推一個，直到不撞為止 */
export function pushAfter(spans, links, startId) {
  const now = new Map(spans), out = new Map(), todo = [startId]; let guard = 0;
  while (todo.length && guard++ < 5000) {
    const from = todo.shift(), a = now.get(from); if (!a) continue;
    for (const l of links) {
      const b = l.from === from && l.to !== startId && now.get(l.to); if (!b || b.start > a.end) continue;
      const days = diffDays(b.start, addDays(a.end, 1)); now.set(l.to, { start: addDays(b.start, days), end: addDays(b.end, days) }); out.set(l.to, (out.get(l.to) || 0) + days); todo.push(l.to);
    }
  }
  return out;
}

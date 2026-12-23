// 先後關係：哪件事要等哪件事做完。自動安排、重新安排、連動調整看的是同一份，才不會各說各話。
import { asList } from './day.mjs';

const BEFORE = new Set(['前置', '前置事件', '前置作業', '依賴', '等待', 'dependsOn', 'depends-on', 'blocked-by']), AFTER = new Set(['後續', '後續事件', '接著', 'blocks', 'next']);

/** 往 Map 裡的清單加一筆。 */
export const push = (map, key, value) => { const list = map.get(key); if (list) list.push(value); else map.set(key, [value]); };

/**
 * 每件事要等誰：Map(id → [{ id, lag }])，lag 是做完後還要隔幾分鐘。
 * 看 dependsOn:['event_a'] 或 [{ id, lagMinutes }]、待辦的 blockedBy、links 裡的「前置」，以及別人用「後續」連過來的。
 */
export function prerequisites(items) {
  const map = new Map(), add = (id, pre, lag = 0) => { if (id && pre && id !== pre) push(map, id, { id: pre, lag }); };
  for (const [id, item] of new Map(items.map((e) => [e.id, e]))) {
    for (const d of [].concat(item.dependsOn ?? [], item.blockedBy ?? [])) add(id, d?.id ?? d, +d?.lagMinutes || 0);
    for (const l of asList(item.links)) if (BEFORE.has(l.rel)) add(id, l.to); else if (AFTER.has(l.rel)) add(l.to, id);
  }
  return map;
}

/** 照原本的順序排，但要等別人的一定在它等的那幾件後面。繞成一圈的沒有先後可言，維持原樣。waitsFor(x) → 它在等的那幾件。 */
export function inOrder(list, waitsFor) {
  const left = [...list], out = [];
  while (left.length) {
    const ready = left.findIndex((x) => !waitsFor(x).some((y) => left.includes(y)));
    out.push(...left.splice(Math.max(0, ready), 1));
  }
  return out;
}

// Resolve concurrent profile edits only after a version conflict. The returned
// proposal stays in memory for review. The caller never retries a write for the
// user. Never opt a tag, profile or invitation back in during reconciliation.
import { titleOf, maxInterests, tagKey } from './catalog.mjs';

const fields = {
  alias: '星友暱稱',
  intro: '簽名',
  symbol: '頭像',
  cover: '主題色與小屋',
  goal: '交流目的',
  method: '聊天方式',
  style: '互動風格',
  lang: '語言',
  mbti: 'MBTI',
  discoverable: '星友卡展示',
  requests: '交流邀請',
};
const sameTag = (a, b) =>
  a === b ||
  (!!a &&
    !!b &&
    !!a.friends === !!b.friends &&
    ['id', 'level', 'phase', 'match', 'show'].every((k) => a[k] === b[k]));
const lookup = (tags) => new Map(tags.map((t) => [t.id, t]));

export function reconcile(base, draft, latest) {
  const result = structuredClone(latest),
    kept = [],
    review = [];
  const nowPublic = latest.discoverable && !base.discoverable;
  for (const [key, label] of Object.entries(fields)) {
    if (draft[key] === base[key] || draft[key] === latest[key]) continue;
    const permission = key === 'discoverable' || key === 'requests';
    if (latest[key] !== base[key] || (permission ? draft[key] : nowPublic)) {
      review.push(label);
    } else {
      result[key] = draft[key];
      kept.push(label);
    }
  }
  const before = lookup(base.tags),
    edited = lookup(draft.tags),
    current = lookup(result.tags);
  for (const [id, previous] of before) {
    const local = edited.get(id),
      cloud = current.get(id);
    if (sameTag(local, previous) || sameTag(local, cloud)) continue;
    if (!sameTag(previous, cloud)) {
      review.push(titleOf(id));
      continue;
    }
    if (!local) {
      current.delete(id);
      kept.push(titleOf(id));
      continue;
    }
    const candidate = {
      ...local,
      show: !!(local.show && cloud.show && !nowPublic),
      match: !!(local.match && cloud.match && local.phase !== 2),
    };
    if (!cloud.friends || nowPublic) delete candidate.friends;
    if (!sameTag(candidate, local)) review.push(titleOf(id));
    if (!sameTag(candidate, cloud)) {
      current.set(id, candidate);
      kept.push(titleOf(id));
    }
  }
  for (const [id, local] of edited) {
    if (before.has(id) || sameTag(local, current.get(id))) continue;
    if (
      current.has(id) ||
      current.size >= maxInterests ||
      [...current.keys()].some((k) => tagKey(titleOf(k)) === tagKey(titleOf(id)))
    ) {
      review.push(titleOf(id));
      continue;
    }
    const privateItem = { ...local, show: false, match: false };
    delete privateItem.friends;
    current.set(id, privateItem);
    kept.push(titleOf(id));
    if (local.show || local.friends || local.match) review.push(titleOf(id));
  }
  // Only reconcile ordering when a second device did not reorder the same items.
  const shared = (t) => before.has(t.id) && current.has(t.id) && edited.has(t.id);
  const order = (list) => JSON.stringify(list.filter(shared).map((t) => t.id));
  const prior = order(base.tags),
    localOrder = order(draft.tags),
    server = order(latest.tags);
  result.tags = [...current.values()];
  if (prior !== localOrder && server !== localOrder) {
    if (server === prior) {
      const queue = draft.tags.filter(shared).map((t) => current.get(t.id));
      result.tags = result.tags.map((t) => (shared(t) ? queue.shift() : t));
      kept.push('興趣排序');
    } else review.push('興趣排序');
  }
  return { result, kept, review };
}

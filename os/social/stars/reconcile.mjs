// Resolve concurrent profile edits only after a version conflict. The returned
// proposal stays in memory for review. The caller never retries a write for the
// user. Never opt a tag, profile or invitation back in during reconciliation.
import { titleOf } from './catalog.mjs';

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
  a === b || (!!a && !!b && ['id', 'level', 'phase', 'match', 'show'].every((k) => a[k] === b[k]));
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
    if (!sameTag(candidate, local)) review.push(titleOf(id));
    if (!sameTag(candidate, cloud)) {
      current.set(id, candidate);
      kept.push(titleOf(id));
    }
  }
  for (const [id, local] of edited) {
    if (before.has(id) || sameTag(local, current.get(id))) continue;
    if (current.has(id) || current.size >= 30) {
      review.push(titleOf(id));
      continue;
    }
    current.set(id, { ...local, show: false, match: false });
    kept.push(titleOf(id));
    if (local.show || local.match) review.push(titleOf(id));
  }
  result.tags = [...current.values()];
  return { result, kept, review };
}

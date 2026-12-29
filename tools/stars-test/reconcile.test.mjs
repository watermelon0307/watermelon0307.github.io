import assert from 'node:assert/strict';
import { reconcile } from '../../os/social/stars/reconcile.mjs';
import { emptyProfile, selection, presetTags } from '../../os/social/stars/catalog.mjs';
const original = { ...emptyProfile(), alias: '小島', tags: [selection(presetTags[0])] };
const unchanged = structuredClone(original);
const modify = (p, obj) => ({ ...structuredClone(p), ...obj });
const oldTag = original.tags[0];
const extended = modify(original, {
  intro: '只想自己看到',
  requests: true,
  tags: [
    { ...oldTag, phase: 1, match: true, show: true },
    { ...selection(presetTags[1]), match: true, show: true },
  ],
});
const live = modify(original, { version: 3, discoverable: true, alias: '雨滴' });
const { result, review } = reconcile(original, extended, live);
assert.equal(result.version, 3);
assert(!result.requests);
assert.equal(result.intro, '');
assert.equal(result.tags.length, 2);
assert(result.tags.every((t) => !t.match && !t.show));
assert(review.includes('簽名') && review.includes('交流邀請'));
assert.equal(result.alias, '雨滴');
assert.deepEqual(original, unchanged);
assert.equal(live.tags.length, 1);
const removed = modify(original, { tags: [] });
assert.equal(reconcile(original, extended, removed).result.tags.length, 1);
assert.deepEqual(reconcile(original, removed, live).result.tags, []);
const full = modify(live, { tags: Array.from({ length: 30 }, (_, k) => selection('custom/題材' + k)) });
assert.deepEqual(reconcile(original, extended, full).result.tags, full.tags);
const optIn = modify(original, {
  tags: [{ ...oldTag, match: true, show: true }],
  discoverable: true,
  requests: true,
});
const latest = modify(optIn, { version: 6, cover: 4 });
const disabled = modify(optIn, {
  tags: [{ ...optIn.tags[0], phase: 2 }],
  requests: false,
  discoverable: false,
});
const proposal = reconcile(optIn, disabled, latest).result;
assert(!proposal.tags[0].match && !proposal.requests && !proposal.discoverable);
assert.equal(proposal.cover, 4);
assert.equal(proposal.version, 6);
console.log(
  'PASS three-way profile reconciliation · respects changed audience, hidden and deleted tags, 30 limit, immutable snapshots, opt-outs',
);

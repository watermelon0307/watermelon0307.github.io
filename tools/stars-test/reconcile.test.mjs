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
const full = modify(live, { tags: Array.from({ length: 50 }, (_, k) => selection('custom/題材' + k)) });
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
const set = ['music/J-POP', 'acg/動漫', 'gaming/遊戲'].map(selection);
const arranged = modify(original, { tags: set }),
  moved = modify(arranged, { tags: [set[1], set[2], set[0]] });
assert.deepEqual(reconcile(arranged, moved, arranged).result.tags, moved.tags);
const other = modify(arranged, { tags: [set[0], set[2], set[1]] });
assert.deepEqual(reconcile(arranged, moved, other).result.tags, other.tags);
assert(reconcile(arranged, moved, other).review.includes('興趣排序'));
const friends = modify(original, { tags: [{ ...oldTag, show: false, friends: true, match: false }] });
assert(!reconcile(original, friends, latest).result.tags[0]?.friends);
console.log(
  'PASS three-way profile reconciliation · respects changed audience, hidden and deleted tags, 50 limit, immutable snapshots, opt-outs',
);

// Visual edits made while a card was private need explicit re-selection if
// another device has since changed the audience or the same appearance field.
const customized = modify(original, { cover: 1541, symbol: 28811 });
const changedAudience = reconcile(original, customized, live);
assert.equal(changedAudience.result.cover, live.cover);
assert.equal(changedAudience.result.symbol, live.symbol);
assert.deepEqual(changedAudience.review, ['頭像', '主題色與小屋']);
const changedRoom = reconcile(original, customized, modify(original, { cover: 933, version: 1 }));
assert.equal(changedRoom.result.cover, 933);
assert.equal(changedRoom.result.symbol, 28811);
assert.deepEqual(changedRoom.review, ['主題色與小屋']);
assert.deepEqual(changedRoom.kept, ['頭像']);
console.log(
  'PASS avatar and room drafts do not silently follow expanded profile visibility or replace another room',
);

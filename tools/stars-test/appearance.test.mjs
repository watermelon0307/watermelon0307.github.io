import { starsFixture } from './fixture.mjs';
import assert from 'node:assert/strict';
import { newSeat } from '../../os/social/echo-keys.mjs';
import { emptyProfile } from '../../os/social/stars/catalog.mjs';
import { faces, rooms, recolor, tint } from '../../os/social/stars/outfit.mjs';

for (const [codec, first, count] of [
  [faces, 12, 28800],
  [rooms, 6, 1536],
]) {
  assert.equal(codec.size, count);
  for (let id = first; id < first + count; id++) {
    const parts = codec.read(id);
    assert.equal(codec.write(parts), id);
    assert(!codec.describe(parts).includes('undefined'));
    if (codec === rooms) {
      const next = tint(id) === 3 ? 2 : 3;
      assert.deepEqual(rooms.read(recolor(id, next)), [next, ...parts.slice(1)]);
    }
  }
  for (const id of [
    first - 1,
    first + count,
    -1,
    0,
    0.1,
    first + '.0',
    null,
    undefined,
    NaN,
    Infinity,
    {},
    '<svg/>',
  ]) {
    assert.equal(codec.read(id), null);
  }
  for (const parts of [
    null,
    [],
    [-1, ...codec.read(first).slice(1)],
    [...codec.read(first).slice(0, -1), 99],
  ]) {
    assert.throws(() => codec.write(parts), /造型/);
  }
}
for (let i = 0; i < 6; i++) assert.equal(recolor(0, i), i);
console.log(
  'PASS all 28,800 face and 1,536 room combinations, legacy themes, palette changes and invalid values',
);
const { a, b, c, enroll, stars, planet, match, drop } = starsFixture();
const save = (p) => stars(a, 'save', { p_data: p }).profile;
try {
  const old = save({ ...emptyProfile(), symbol: 11, cover: 5, alias: '薄霧小屋' });
  assert.equal(old.symbol, 11);
  assert.equal(old.cover, 5);
  const me = save({ ...old, symbol: 28811, cover: 1541 });
  assert.equal(me.symbol, 28811);
  assert.equal(me.cover, 1541);
  for (const invalid of [{ symbol: 28812 }, { symbol: -1 }, { cover: 1542 }, { cover: -1 }]) {
    assert.throws(() => save({ ...me, ...invalid }), /check constraint|LINK_BAD/);
    assert.deepEqual(stars(a, 'home').profile, me);
  }
  enroll(a);
  enroll(b);
  assert.deepEqual(stars(b, 'people'), []);
  const visible = save({ ...me, discoverable: true });
  const peer = stars(b, 'people')[0];
  assert.equal(peer.symbol, 28811);
  assert.equal(peer.cover, 1541);
  assert.equal(stars(b, 'card', { p_ref: peer.id }).cover, 1541);
  assert.throws(() => stars(c, 'card', { p_ref: peer.id }), /LINK_(FORBIDDEN|GONE)/);
  assert.throws(() => save({ ...me, cover: 0 }), /LINK_STALE/);
  for (const u of [a, b]) stars(u, 'join', { p_planet: 'music' });
  const anon = planet(a, 'post', {
    p_planet: 'music',
    p_data: { kind: 'post', anonymous: true, text: '希望今晚做個好夢。' },
  });
  const post = planet(b, 'view', { p_ref: anon.id });
  assert.equal(post.alias, '匿名旅人');
  const [x, y] = await Promise.all([newSeat(), newSeat()]);
  const join = (u, s) => match(u, 'join', { p_topic: 'art', p_ticket: s.ticket, p_pub: s.pub });
  assert.equal(join(a, x).state, 'waiting');
  const session = join(b, y);
  assert.equal(session.state, 'paired');
  assert.equal(session.card, null);
  for (const payload of [post, session]) {
    const body = JSON.stringify(payload);
    assert.doesNotMatch(body, /"(symbol|cover)"\s*:/);
    for (const sensitive of [me.alias, peer.id, a.uid, a.id, a.code]) assert(!body.includes(sensitive));
  }
  match(b, 'leave', { p_room: session.room, p_ticket: y.ticket });
  const reset = save({ ...visible, discoverable: false, symbol: 0, cover: 0 });
  assert.equal(reset.cover, 0);
  assert.equal(reset.symbol, 0);
  assert.throws(() => stars(b, 'card', { p_ref: peer.id }), /LINK_GONE/);
  console.log(
    'PASS PostgreSQL bounds, old values, scoped opt-in, stale saves, anonymous post and pair isolation, withdrawal',
  );
} finally {
  drop();
}

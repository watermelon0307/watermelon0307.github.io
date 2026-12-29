import { starsFixture } from './fixture.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { newSeat } from '../../os/social/echo-keys.mjs';
import { emptyProfile, selection } from '../../os/social/stars/catalog.mjs';
const { a, b, c, stars, stage, planet, enroll, run, drop } = starsFixture({ references: true });
const music = 'music/Q11604296/米津玄師',
  pop = 'music/J-POP',
  privateTopic = 'custom/小花';
const call = (u, op, data = {}) => stars(u, op, { p_data: data });
const cards = (u, tag) => call(u, 'people', { tag });
const posts = (u, tag, filter = 'all') => planet(u, 'list', { p_data: { tag, filter } });
const publish = (tag, extra = {}) =>
  planet(a, 'post', {
    p_planet: 'music',
    p_data: { tag, text: '一起交流最近的喜好。', kind: 'post', ...extra },
  });
const save = (u, p) => call(u, 'save', p).profile;
const profile = (alias, show = true) => ({
  ...emptyProfile(),
  alias,
  discoverable: true,
  tags: [
    { ...selection(music), show, match: true },
    { ...selection(pop), show: true },
    { ...selection(privateTopic), show: false },
  ],
});
try {
  enroll(a);
  enroll(b);
  enroll(c, randomUUID());
  const first = save(a, profile('夏天', false));
  save(b, profile('冬天'));
  save(c, profile('秋天'));
  assert.equal(cards(a, music).length, 1);
  for (const k of [music, pop, privateTopic]) assert.equal(cards(b, k).length, 0);
  save(a, { ...first, tags: profile('夏天').tags });
  const [user] = cards(b, music);
  assert.equal(user.alias, '夏天');
  assert(!user.tags.includes(privateTopic));
  assert.deepEqual(user.common, [music]);
  console.log(
    'PASS exact topic finds only same-cohort opt-in cards, excluding hidden tags and display-only interests',
  );
  stars(a, 'join', { p_planet: 'music' });
  for (const t of [privateTopic, 'music/Q11604296/改名', 'art/插畫', 'calm/心情明信片'])
    assert.throws(() => publish(t), /LINK_BAD/);
  for (const kind of ['letter', 'chat', 'question']) assert.throws(() => publish(pop, { kind }), /LINK_BAD/);
  const post = publish(music, { kind: 'mood', anonymous: false });
  assert.equal(post.anonymous, true);
  assert.equal(post.tag, music);
  const event = publish(music, { kind: 'event', starts: new Date(Date.now() + 7200000).toISOString() });
  publish(pop);
  publish(undefined);
  assert.deepEqual(
    posts(b, music).map((p) => p.id),
    [event.id, post.id],
  );
  assert.deepEqual(
    posts(b, music, 'events').map((p) => p.id),
    [event.id],
  );
  assert.deepEqual(
    posts(b, undefined, 'recommend').map((v) => v.cursor.r),
    [2, 2, 1, 1],
  );
  assert.equal(posts(c, music).length, 0);
  assert.equal(posts(b, privateTopic).length, 0);
  console.log(
    'PASS topic validation, visible opt-in posts and events, enforced anonymous moods and exact-match ranking',
  );
  const seat = await newSeat();
  const room = { world: 'music', size: 6, title: '一起聊音樂', kind: 'blind', tag: music };
  const act = (u, op, p_data, key = seat) => stage(u, op, { p_data, p_ticket: key.ticket, p_pub: key.pub });
  assert.throws(() => act(a, 'create', { ...room, tag: 'art/插畫' }), /LINK_BAD/);
  const s = act(a, 'create', room);
  assert.equal(s.tag, music);
  assert.equal(act(b, 'list', { tag: music })[0].id, s.id);
  assert.deepEqual(act(b, 'list', { tag: pop }), []);
  assert.deepEqual(act(c, 'list', { tag: music }), []);
  const guest = await newSeat();
  assert(act(b, 'random', { tag: pop }, guest).error);
  assert.equal(act(b, 'random', { tag: music }, guest).id, s.id);
  run(
    "update warmth_stars.audience set window_count=22,window_start=clock_timestamp() where person='" +
      a.id +
      "'",
  );
  assert.throws(() => act(a, 'poll', {}), /LINK_RATE/);
  assert.equal(act(a, 'leave', {}).state, 'closed');
  assert.equal(act(b, 'poll', {}, guest).state, 'closed');
  console.log(
    'PASS scoped voice discovery, random blind group by topic, and unconditional exit at poll limit',
  );
} finally {
  drop();
}

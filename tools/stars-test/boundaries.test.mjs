import assert from 'node:assert/strict';
import { starsFixture } from './fixture.mjs';
import { emptyProfile, selection } from '../../os/social/stars/catalog.mjs';
const { a, b, c, drop, enroll, stars, run, planet } = starsFixture();
const music = 'music';
try {
  for (const user of [a, b, c]) enroll(user);
  const card = stars(a, 'save', {
    p_data: { ...emptyProfile(), alias: '橘色星光', requests: true, discoverable: true },
  }).profile;
  const [recipient] = stars(b, 'people');
  const toA = () => planet(b, 'invite', { p_ref: recipient.id, p_data: { source: 'card' } });
  const [invite] = toA();
  assert(!invite.accepted);
  const updated = stars(a, 'save', { p_data: { ...card, requests: false } }).profile;
  assert.deepEqual(planet(a, 'meetings'), []);
  assert.throws(() => toA(), /LINK_GONE/);
  assert.throws(() => planet(a, 'accept', { p_ref: invite.id }), /LINK_GONE/);
  stars(a, 'save', { p_data: { ...updated, requests: true } });
  assert.deepEqual(planet(a, 'meetings'), []);
  const [inv2] = toA();
  planet(a, 'accept', { p_ref: inv2.id });
  assert(planet(b, 'meetings')[0].accepted);
  const v = stars(a, 'home').profile;
  stars(a, 'save', { p_data: { ...v, discoverable: false } });
  assert.deepEqual(planet(b, 'meetings'), []);
  console.log(
    'PASS profile invitation revocation before and after acceptance, disabling then re-enabling does not restore contact',
  );
  for (const user of [a, b]) stars(user, 'join', { p_planet: music });
  const post = planet(a, 'post', { p_planet: music, p_data: { kind: 'chat', text: '喜歡鋼琴或吉他？' } });
  const chat = (u) => planet(u, 'list', { p_planet: music, p_data: { filter: 'chat' } });
  assert.equal(chat(b).length, 1);
  assert.deepEqual(chat(c), []);
  assert.throws(() => planet(c, 'view', { p_ref: post.id }), /LINK_GONE/);
  stars(b, 'leave', { p_planet: music });
  assert.deepEqual(chat(b), []);
  assert.throws(() => planet(b, 'view', { p_ref: post.id }), /LINK_GONE/);
  console.log('PASS permission required for viewing chat, including by old message ID after leaving');
  stars(b, 'save', { p_data: { ...emptyProfile(), tags: [{ ...selection('music/鋼琴'), match: true }] } });
  run(
    "insert into warmth_stars.posts(author,proof,planet,cohort,band,kind,body,opens) select m.person,m.proof,case when v<=23 then 'music' else 'tech' end,m.cohort,m.band,'post','動態 '||v,now()-case when v<=23 then interval '1 day' else interval '1 minute' end from warmth_echo.members m, generate_series(1,46) v where m.person='" +
      a.id +
      "';",
  );
  const all = [];
  let prev;
  for (const size of [20, 20, 6, 0]) {
    const page = planet(b, 'list', {
      p_before: prev?.opens || null,
      p_data: { filter: 'recommend', cursor: prev?.cursor },
    });
    assert.equal(page.length, size);
    all.push(...page);
    prev = page.at(-1);
  }
  assert.equal(new Set(all.map((x) => x.id)).size, 46);
  assert(
    all.slice(0, 23).every((p) => p.planet === 'music') && all.slice(23).every((p) => p.planet === 'tech'),
  );
  console.log(
    'PASS deterministic pagination across 46 identical-time posts in two recommendation tiers, no omission or duplication',
  );
} finally {
  drop();
}

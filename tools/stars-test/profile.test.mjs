import { starsFixture } from './fixture.mjs';
import { strict as assert } from 'node:assert';
import { randomUUID } from 'node:crypto';
import {
  emptyProfile,
  selection,
  searchTags,
  preferred,
  tags,
  planets,
} from '../../os/social/stars/catalog.mjs';
const { a, b, c, drop, run, stars, cohort, enroll } = starsFixture();
const save = (u, p) => stars(u, 'save', { p_data: p }).profile;
const tag = (id, level = 3, phase = 0) => ({ ...selection(id), level, phase, show: true, match: true });
const profile = {
  ...emptyProfile(),
  alias: '失眠的月亮',
  style: 1,
  goal: 2,
  method: 1,
  intro: '喜歡音樂、動畫和有趣的故事。',
  mbti: 'INFP',
  tags: [
    tag('music/J-POP'),
    tag('gaming/音遊'),
    tag('acg/動漫'),
    tag('custom/貓咪手冊'),
    tag('calm/心情明信片'),
    tag('food/甜點', 1, 2),
  ],
};
const rank = () => Number(run("select warmth_stars.rank_pair('" + a.id + "','" + b.id + "')"));
try {
  assert.equal(stars(a, 'home').eligible, false);
  assert.equal(Number(run('select count(*) from warmth_stars.catalog')), tags.size);
  assert.equal(Number(run('select count(*) from warmth_stars.planets')), planets.length);
  assert.equal(Number(run('select count(distinct(planet,section)) from warmth_stars.catalog')), 250);
  for (const key of [
    '原神',
    'Phigros',
    '日語',
    'J-POP',
    'JPOP',
    '音游',
    'UI設計',
    '動漫',
    'cat',
    '作曲',
    '星鐵',
  ])
    assert(searchTags(key).length, key);
  for (const role of ['anon', 'authenticated', 'service_role'])
    assert.throws(() => run('set role ' + role + ';select * from warmth_stars.picks'), /permission denied/);
  assert.throws(() => run('set role anon;select public.warmth_link_stars()'), /permission denied/);
  let s = save(a, profile);
  assert.equal(s.version, 1);
  assert.deepEqual(
    s.tags.map((t) => t.match),
    [true, true, true, false, false, false],
  );
  assert.deepEqual(preferred(s), ['music', 'gaming', 'acg']);
  assert.equal(stars(b, 'home').profile, null);
  assert.throws(() => save(a, profile), /LINK_STALE/);
  assert.throws(() => save(a, { ...s, discoverable: true }), /LINK_FORBIDDEN/);
  assert.deepEqual(stars(a, 'join', { p_planet: 'daily' }).joined, ['daily']);
  assert.deepEqual(stars(a, 'leave', { p_planet: 'daily' }).joined, []);
  assert.throws(() => save(a, { ...s, tags: [tag('custom/加 LINE 12345678')] }), /LINK_SAFETY/);
  assert.throws(() => save(a, { ...s, alias: 'https://example.org' }), /LINK_SAFETY/);
  assert.throws(() => save(a, { ...s, tags: [tag('unknown/X')] }), /LINK_BAD/);
  assert.throws(() => save(a, { ...s, tags: [tag('music/J-POP'), tag('music/J-POP')] }), /LINK_BAD/);
  assert.throws(() => save(a, { ...s, tags: [tag('music/J-POP', 6)] }), /LINK_BAD/);
  const picks = Array.from(tags.keys()).slice(0, 31).map(selection);
  assert.throws(() => save(a, { ...s, tags: picks }), /LINK_BAD/);
  const cap = save(c, { ...emptyProfile(), tags: picks.slice(0, 30) });
  assert.equal(cap.tags.length, 30);
  console.log(
    'PASS 20 categories, 250 secondary topics, 2202 classified labels, search, private settings, custom, levels, validation, 30-item cap and concurrent edit guard',
  );
  enroll(a);
  enroll(b);
  enroll(c, randomUUID());
  s = save(a, { ...s, discoverable: true, requests: true });
  const t = save(b, { ...profile, discoverable: true, requests: true, alias: '流星' });
  assert.equal(rank(), 100);
  const t2 = save(b, { ...t, mbti: 'ESTJ', tags: t.tags.map((v) => ({ ...v, show: false })) });
  assert.equal(rank(), 100);
  const cards = stars(a, 'people');
  assert.equal(cards.length, 1);
  assert.deepEqual(cards[0].common, []);
  assert.deepEqual(cards[0].tags, []);
  assert(!JSON.stringify(cards).includes(b.id));
  assert.deepEqual(stars(c, 'people'), []);
  assert.throws(() => stars(c, 'follow', { p_ref: cards[0].id }), /LINK_GONE/);
  assert.equal(stars(a, 'follow', { p_ref: cards[0].id }).following, true);
  assert.equal(stars(b, 'followers').length, 1);
  assert.equal(stars(b, 'following').length, 0);
  assert.equal(stars(a, 'following').length, 1);
  const t3 = save(b, { ...t2, tags: [tag('music/J-POP', 0)] });
  assert.deepEqual(stars(a, 'people')[0].common, ['music/J-POP']);
  assert(Math.abs(rank() - (35 / 3 + 20 / 3 + 15 * 0.4 + 15 + 10 + 5)) < 1e-6);
  save(b, { ...t3, discoverable: false });
  assert.equal(stars(a, 'people').length, 0);
  assert.equal(stars(a, 'following').length, 0);
  assert.throws(() => stars(a, 'card', { p_ref: cards[0].id }), /LINK_GONE/);
  assert.deepEqual(stars(a, 'home').profile.tags, s.tags);
  console.log(
    'PASS opt-in profile, scoped handles, follow, withdrawal and weighted private overlap, independent of MBTI or well-being tags',
  );
  const club = stars(a, 'request', {
    p_planet: 'music',
    p_data: { name: '星光鋼琴社', about: '分享鋼琴練習', rule: '尊重彼此的演奏' },
  }).clubs[0];
  assert.equal(club.approved, false);
  assert.equal(stars(b, 'home').clubs.length, 0);
  assert.throws(() => stars(b, 'join', { p_planet: club.id }), /LINK_GONE/);
  run("update warmth_stars.planets set approved=true where id='" + club.id + "'");
  assert.equal(stars(b, 'join', { p_planet: club.id }).joined.length, 1);
  assert.equal(stars(c, 'home').clubs.length, 0);
  assert.throws(
    () => stars(b, 'settings', { p_planet: club.id, p_data: { notice: 'test' } }),
    /LINK_FORBIDDEN/,
  );
  enroll(a, cohort);
  assert.equal(stars(a, 'home').profile.discoverable, false);
  console.log(
    'PASS custom planet review, clubs scoped to verified cohort, owner-only settings and permit-bound visibility',
  );
} finally {
  drop();
}

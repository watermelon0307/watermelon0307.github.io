import { strict as assert } from 'node:assert';
import { starsFixture } from './fixture.mjs';
import { newSeat } from '../../os/social/echo-keys.mjs';
import { emptyProfile, selection, preferred } from '../../os/social/stars/catalog.mjs';
import { shelves } from '../../os/social/stars/directory.mjs';
const start = performance.now();
const { run, as, enroll, stars, match, a, b, drop } = starsFixture({ references: true });
const ww = 'music/Q11604296/米津玄師';
try {
  const sql =
    "select count(*)||'|'||count(distinct qid)||'|'||count(distinct label)||'|'||pg_size_pretty(pg_total_relation_size('warmth_stars.works')) from warmth_stars.works";
  const [total, unique, names, size] = run(sql).split('|');
  assert.deepEqual([total, unique], ['71000', '71000']);
  for (const [key, [, n]] of shelves)
    assert.equal(+run("select count(*) from warmth_stars.works where planet='" + key + "'"), n);
  assert.throws(() => as(a.uid, 'select * from warmth_stars.works'), /permission denied/);
  assert.equal(
    run('select count(*) from warmth_stars.works w join warmth_stars.catalog k using(planet,label)'),
    '0',
  );
  console.log(
    'PASS twice-applied reference migration · ' +
      total +
      ' entities · ' +
      names +
      ' labels · local relation ' +
      size +
      ' · setup ' +
      Math.ceil(performance.now() - start) +
      ' ms',
  );
  const profile = { ...emptyProfile(), tags: [{ ...selection(ww), show: true, match: true }] };
  assert.throws(
    () => stars(a, 'save', { p_data: { ...profile, tags: [selection('music/Q11604296/unknown')] } }),
    /LINK_BAD/,
  );
  for (const u of [a, b]) {
    enroll(u);
    stars(u, 'save', { p_data: profile });
    const saved = stars(u, 'home').profile;
    assert.deepEqual(saved.tags, profile.tags);
    assert.deepEqual(preferred(saved), ['music']);
  }
  const register = async (u) => {
    const k = await newSeat();
    return match(u, 'join', { p_topic: 'same', p_ticket: k.ticket, p_pub: k.pub });
  };
  assert.equal((await register(a)).state, 'waiting');
  const paired = await register(b);
  assert.equal(paired.state, 'paired');
  assert.deepEqual(paired.common, [ww]);
  console.log(
    'PASS authoritative ID / title validation, private view default, preference sync and exact named-entity match',
  );
} finally {
  drop();
}

// Local-only scaling check. Synthetic opt-in profiles, topic posts and
// subscribers are created in a disposable database. No network target.
import assert from 'node:assert/strict';
import { starsFixture } from './fixture.mjs';
import { selection, emptyProfile } from '../../os/social/stars/catalog.mjs';
assert.ok(process.env.PGHOST?.startsWith('/'), 'Use a local PostgreSQL socket');
const { a, b, stars, enroll, cohort, as, run, drop } = starsFixture();
try {
  enroll(a);
  enroll(b);
  stars(a, 'save', {
    p_data: { ...emptyProfile(), tags: [{ ...selection('music/J-POP'), match: true, show: true }] },
  });
  run(`
 create temp table seed as select gen_random_uuid() as id,gen_random_uuid() as uid,i from generate_series(1,1024) i;
 insert into auth.users(id) select uid from seed;
 insert into public.warmth_link_profiles(id,user_id,code,nickname)
  select id,uid,public.warmth_link__code(),'本機測試' from seed;
 insert into warmth_echo.members(person,cohort,band,voice,expires)
  select id,'${cohort}','18+',false,now()+interval '2 hours' from seed;
 insert into warmth_stars.profiles(person,alias,disclosure)
  select person,'星友',proof from warmth_echo.members where person in(select id from seed);
 insert into warmth_stars.picks(person,pos,tag,planet,level,phase,shown,matching)
  select id,i,tag,split_part(tag,'/',1),3,0,true,true from (select id from seed) s,
    unnest(array['music/J-POP','acg/動漫','gaming/音遊','music/鋼琴','nature/貓咪','art/插畫'] ||
      array(select id from warmth_stars.catalog where planet='food' order by id limit 44)) with ordinality topics(tag,i);
 insert into warmth_stars.posts(author,planet,proof,cohort,band,kind,body,topic_tag)
  select m.person,case when k=1 then 'daily' else 'music' end,m.proof,m.cohort,m.band,'post','本機測試',
    case when k=2 then 'music/J-POP' end from warmth_echo.members m, generate_series(1,4) k
    where person in(select id from seed);
 analyze warmth_stars.picks;analyze warmth_stars.posts;analyze warmth_stars.profiles;
 analyze warmth_echo.members;analyze public.warmth_link_profiles;
 `);
  console.log(
    'Local isolated fixture · 1024 cards · 51200 topic choices at the 50-tag limit · 4096 posts · end-to-end PostgreSQL client times',
  );
  for (const [name, query, n] of [
    ['cards', "stars('people')", 32],
    ['topic cards', `stars('people','{"tag":"music/J-POP"}')`, 32],
    ['latest', "planet('list')", 20],
    ['recommended', `planet('list',p_data=>'{"filter":"recommend"}')`, 20],
    ['exact topic', `planet('list',p_data=>'{"tag":"music/J-POP"}')`, 20],
  ]) {
    const samples = [];
    for (let j = 0; j < 3; j++) {
      const start = performance.now();
      const count = as(
        a.uid,
        "set statement_timeout='15s';select jsonb_array_length(public.warmth_link_" + query + ');',
      );
      samples.push(performance.now() - start);
      assert.equal(+count, n);
    }
    samples.sort((u, v) => u - v);
    console.log(
      'PASS ' +
        name +
        ' · ' +
        n +
        ' items · median ' +
        samples[1].toFixed(1) +
        ' ms · max ' +
        samples[2].toFixed(1) +
        ' ms',
    );
  }
} finally {
  drop();
}

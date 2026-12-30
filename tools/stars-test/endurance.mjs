// Local-only workload called from tools/echo-test/http-race.test.mjs --stars.
// No configurable target, production credentials, live accounts or microphone.
// One disposable database, one loopback PostgREST (pool size 5), 32 synthetic
// users and a fixed one-minute burst of concurrent client requests.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { newSeat, openSession } from '../../os/social/echo-keys.mjs';
import { emptyProfile, presetTags, selection, tags, maxInterests } from '../../os/social/stars/catalog.mjs';

export async function exerciseStars(run, rpc) {
  assert.ok(process.env.PGHOST?.startsWith('/'));
  assert.match(run('select current_database()'), /^social_test_[a-f0-9]{32}$/);
  const group = randomUUID(),
    n = 16;
  const people = Array.from({ length: n * 2 }, (_, i) => ({
    uid: randomUUID(),
    id: randomUUID(),
    i,
    pair: Math.floor(i / 2),
    cursor: 0,
  }));
  const sources = people.filter((u) => u.pair >= 8 && !(u.i % 2));
  const sinks = people.filter((u) => u.pair >= 8 && u.i % 2);
  const mate = (u) => people[u.i ^ 1];
  const timings = new Map();
  const all = async (arr, fn) => {
    const settled = await Promise.allSettled(arr.map(fn));
    const bad = settled.find((x) => x.status === 'rejected');
    if (bad) throw bad.reason;
    return settled.map((x) => x.value);
  };
  const call = async (u, action, params = {}, method = 'echo') => {
    const t = performance.now();
    const data = await rpc(u, action, method === 'echo' ? u.seat : null, params, method);
    const name = method + '.' + action;
    if (!timings.has(name)) timings.set(name, []);
    timings.get(name).push(performance.now() - t);
    return data;
  };
  const planet = (u, action, params) => call(u, action, params, 'planet');
  // These UUIDs belong exclusively to the disposable database created by the caller.
  run(
    'insert into auth.users(id) values ' +
      people.map((u) => "('" + u.uid + "')").join(',') +
      ';' +
      'insert into public.warmth_link_profiles(id,user_id,code,nickname) values ' +
      people.map((u) => "('" + u.id + "','" + u.uid + "',public.warmth_link__code(),'本機旅人')").join(',') +
      ';' +
      'insert into warmth_echo.members(person,cohort,band,expires) values ' +
      people.map((u) => "('" + u.id + "','" + group + "','18+',now()+interval '1 hour')").join(',') +
      ';',
  );
  // All clients carry a full list. Only their shared first tag may affect a match.
  const extras = Array.from(tags.values())
    .filter((t) => t.group === 'travel')
    .slice(0, maxInterests - 1)
    .map((t) => selection(t.id));
  assert.equal(extras.length, 49);
  await all(people, async (u) => {
    u.seat = await newSeat();
    const tag = presetTags[u.pair % 8];
    const profile = { ...emptyProfile(), tags: [{ ...selection(tag), match: true, show: true }, ...extras] };
    const saved = await call(u, 'save', { p_data: profile }, 'stars');
    assert.deepEqual(saved.profile.tags, profile.tags);
  });
  await all(sources, async (u) => {
    await call(u, 'join', { p_planet: 'music' }, 'stars');
    const letter = await planet(u, 'post', {
      p_planet: 'music',
      p_data: { kind: 'letter', text: '今天聽了什麼音樂？', subject: '音樂信', receive: true },
    });
    const [invite] = await planet(mate(u), 'invite', { p_ref: letter.id });
    assert(!invite.waiting && !invite.accepted);
    u.meet = mate(u).meet = invite.id;
    const [contact] = await planet(u, 'accept', { p_ref: u.meet });
    assert(contact.accepted && !contact.waiting);
  });
  const join = async (u) =>
    call(u, 'join', {
      p_pub: u.seat.pub,
      ...(u.meet ? { p_topic: 'meet', p_friend: u.meet } : { p_topic: 'same' }),
    });
  await all(sources, async (u) => assert.equal((await join(u)).state, 'waiting'));
  await all(sinks, async (u) => assert.equal((await planet(u, 'meetings'))[0].waiting, true));
  await all(
    people.filter((u) => !sources.includes(u)),
    join,
  );
  await all(people, async (u) => {
    const p = await call(u, 'poll');
    assert.equal(p.state, 'paired');
    assert.equal(p.key, mate(u).seat.pub);
    assert.equal(p.card, null);
    u.room = p.room;
    u.keys = await openSession(u.seat, p);
  });
  assert.equal(new Set(people.map((u) => u.room)).size, n);
  assert(people.every((u) => mate(u).room === u.room && mate(u).keys.code === u.keys.code));
  console.log(
    'PASS isolated local PostgREST · 32 synthetic identities, 8 same-interest pairs and 8 mutually accepted meetings, no crossed participants',
  );
  const start = performance.now();
  const rounds = 31,
    interval = 2000;
  let received = 0;
  for (let i = 0; i < rounds; i++) {
    const boundary = start + interval * i;
    if (boundary > performance.now()) await delay(boundary - performance.now());
    await all(people, async (u) => {
      u.sample = randomUUID();
      const packet = await u.keys.write(u.sample);
      const params = { p_room: u.room, p_tag: packet.tag, p_box: packet.box, p_after: u.cursor };
      const data = await call(u, 'send', params);
      assert.equal(data.state, 'paired');
      if (i % 10 === 0) await call(u, 'send', params); // idempotence under retry
    });
    await all(people, async (u) => {
      const data = await call(u, 'poll', { p_room: u.room, p_after: u.cursor });
      assert.equal(data.state, 'paired');
      assert.equal(data.messages.length, 1);
      const [m] = data.messages;
      assert(m.seq > u.cursor);
      assert.equal(await u.keys.read(m), mate(u).sample);
      u.cursor = m.seq;
      received++;
    });
    if (i % 5 === 0)
      await all(sinks, async (u) => assert.equal((await planet(u, 'meetings'))[0].waiting, false));
  }
  const duration = (performance.now() - start) / 1000;
  assert.equal(received, rounds * people.length);
  assert.equal(+run('select count(*) from warmth_echo.packets'), received);
  await all(people, (u) => call(u, 'leave'));
  await all(sinks, (u) => planet(u, 'decline', { p_ref: u.meet }));
  for (const table of [
    'warmth_echo.rooms',
    'warmth_echo.seats',
    'warmth_echo.packets',
    'warmth_stars.meetings',
  ]) {
    assert.equal(run('select count(*) from ' + table), '0');
  }
  const stats = (rows) => {
    const ordered = rows.toSorted((a, b) => a - b);
    const get = (q) => ordered[Math.ceil(q * ordered.length) - 1].toFixed(1);
    return (
      rows.length +
      ' HTTP · p50 ' +
      get(0.5) +
      ' ms · p95 ' +
      get(0.95) +
      ' ms · p99 ' +
      get(0.99) +
      ' ms · max ' +
      get(1) +
      ' ms'
    );
  };
  for (const [key, values] of timings) console.log('PASS ' + key + ' · ' + stats(values));
  console.log('PASS total · ' + stats([...timings.values()].flat()));
  console.log(
    'PASS ' +
      duration.toFixed(1) +
      ' s active exchange · ' +
      received +
      ' unique encrypted messages · 128 duplicate retries deduplicated · zero residual seats, room packets, rooms or meetings',
  );
}

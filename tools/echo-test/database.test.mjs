import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { fixture } from '../social-test/database.mjs';
import { newSeat, openSession } from '../../os/social/echo-keys.mjs';
const { a, b, c, as, run, drop, rpc } = fixture();
const group = randomUUID();
const call = (u, act, seat, other = {}) =>
  rpc(u.uid, 'echo', { p_action: act, p_ticket: seat?.ticket, ...other });
const join = (u, k, t = 'daily', peer = null) =>
  call(u, 'join', k, { p_topic: t, p_pub: k.pub, p_friend: peer?.id });
const poll = (u, k) => call(u, 'poll', k);
const leave = (u, k) => call(u, 'leave', k);
const enroll = (u, cluster = group, band = '18+', voice = true) =>
  run(
    "insert into warmth_echo.members(person,cohort,band,voice,expires) values('" +
      u.id +
      "','" +
      cluster +
      "','" +
      band +
      "'," +
      voice +
      ",now()+interval '1 hour') " +
      'on conflict(person) do update set cohort=excluded.cohort,band=excluded.band,voice=excluded.voice,expires=excluded.expires',
  );
const paired = async (one, two, topic = 'daily') => {
  const x = await newSeat(),
    y = await newSeat();
  assert.equal(join(one, x, topic).state, 'waiting');
  const bState = join(two, y, topic);
  assert.equal(bState.state, 'paired');
  const aState = poll(one, x);
  assert.equal(aState.room, bState.room);
  return { x, y, aState, bState, p_room: bState.room };
};
try {
  for (const role of ['anon', 'authenticated', 'service_role'])
    assert.throws(() => run('set role ' + role + ';select * from warmth_echo.seats;'), /permission denied/);
  assert.throws(() => run('set role anon;select public.warmth_link_echo();'), /permission denied/);
  assert.throws(() => run('set role authenticated;select public.warmth_link_echo();'), /LINK_AUTH/);
  assert.throws(() => as(a.uid, 'update warmth_echo.members set voice=true'), /permission denied/);
  assert.equal(call(a, 'status').eligible, false);
  const first = await newSeat(),
    second = await newSeat(),
    third = await newSeat();
  assert.equal(call(a, 'apply').pending, true);
  assert.equal(call(a, 'status').eligible, false);
  assert.equal(call(b, 'status').pending, false);
  assert.equal(call(a, 'withdraw').pending, false);
  assert.equal(call(a, 'apply').pending, true);
  assert.throws(() => join(a, first), /LINK_FORBIDDEN/);
  assert.throws(() => join(a, first, 'friend', b), /LINK_FORBIDDEN/);
  enroll(a);
  enroll(b);
  enroll(c, randomUUID());
  assert.equal(call(a, 'status').eligible, true);
  assert.equal(call(a, 'status').pending, false);
  assert.equal(run('select count(*) from warmth_echo.requests'), '0');
  console.log(
    'PASS minimal verification request, withdrawal, no automatic approval, trusted review clears queue',
  );
  assert.equal(join(a, first).state, 'waiting');
  assert.equal(join(a, first).state, 'waiting');
  assert.throws(() => join(a, second), /LINK_BUSY/);
  assert.equal(join(c, third).state, 'waiting');
  assert.equal(join(b, second, 'art').state, 'waiting');
  assert.equal(poll(a, first).state, 'waiting');
  assert.equal(poll(b, first).state, 'closed');
  assert.equal(leave(b, second).state, 'closed');
  const bKey = await newSeat();
  assert.equal(join(b, bKey).state, 'paired');
  const A = poll(a, first),
    B = poll(b, bKey),
    p_room = A.room;
  assert.equal(A.key, bKey.pub);
  assert.equal(B.key, first.pub);
  assert.notEqual(A.first, B.first);
  for (const u of [a, b, c])
    for (const data of [A, B])
      for (const value of [u.id, u.uid, u.nickname, u.code, group, first.ticket, bKey.ticket])
        assert(!JSON.stringify(data).includes(value));
  assert.equal(call(c, 'poll', first, { p_room }).state, 'closed');
  assert.equal(call(c, 'poll', third).state, 'waiting');
  assert.equal(call(c, 'leave', first, { p_room }).state, 'closed');
  assert.equal(call(a, 'poll', first, { p_room: randomUUID() }).state, 'closed');
  assert.equal(poll(a, first).state, 'paired');
  leave(c, third);
  console.log(
    'PASS access control, approval required, topic + cohort filtering, private tickets and anonymous payloads',
  );
  const alice = await openSession(first, A),
    bob = await openSession(bKey, B);
  assert.equal(alice.code, bob.code);
  const text = '這是一條雙方可見的加密訊息。';
  const message = await alice.write(text);
  const packet = { p_room, p_tag: message.tag, p_box: message.box };
  assert.throws(() => call(a, 'send', first, { ...packet, p_box: text }), /LINK_BAD/);
  call(a, 'send', first, packet);
  call(a, 'send', first, packet);
  assert.equal(run('select count(*) from warmth_echo.packets'), '1');
  assert(!run('select row_to_json(x)::text from warmth_echo.packets x').includes(text));
  assert.deepEqual(poll(a, first).messages, []);
  const messages = poll(b, bKey).messages;
  assert.equal(messages.length, 1);
  assert.equal(await bob.read(messages[0]), text);
  assert.deepEqual(call(b, 'poll', bKey, { p_after: messages[0].seq }).messages, []);
  assert.equal(run('select count(*) from warmth_link_messages'), '0');
  console.log(
    'PASS encrypted transport, sender binding, no plaintext or ordinary chat records, cursor and idempotent retry',
  );
  const ringing = call(a, 'offer', first, { p_room });
  assert.equal(ringing.call, 'outgoing');
  assert.equal(poll(b, bKey).call, 'incoming');
  const grant = { p_room, p_call: ringing.nonce };
  assert.throws(() => call(a, 'answer', first, grant), /LINK_GONE/);
  assert.throws(() => call(b, 'answer', bKey, { p_room, p_call: randomUUID() }), /LINK_GONE/);
  assert.equal(call(b, 'hangup', bKey, grant).call, 'idle');
  assert.throws(() => call(b, 'answer', bKey, grant), /LINK_GONE/);
  const accepted = call(b, 'offer', bKey, { p_room });
  assert.notEqual(accepted.nonce, grant.p_call);
  assert.equal(call(a, 'answer', first, { p_room, p_call: accepted.nonce }).call, 'live');
  assert.equal(call(b, 'hangup', bKey, grant).call, 'live');
  assert.equal(call(a, 'hangup', first, { p_room, p_call: accepted.nonce }).call, 'idle');
  const timeout = call(a, 'offer', first, { p_room });
  run("update warmth_echo.rooms set deadline=now()-interval '1 second'");
  assert.equal(poll(b, bKey).call, 'idle');
  assert.throws(() => call(b, 'answer', bKey, { p_room, p_call: timeout.nonce }), /LINK_GONE/);
  console.log('PASS two distinct consents, refusal, stale call ID, hangup and expiration');
  leave(b, bKey);
  assert.equal(poll(a, first).state, 'closed');
  assert.equal(run('select count(*) from warmth_echo.packets'), '0');
  assert.equal(run('select count(*) from warmth_echo.seats'), '0');
  assert.throws(() => call(c, 'report', first, { p_reason: 'harassment' }), /LINK_GONE/);
  assert.throws(() => call(a, 'report', first, { p_reason: 'anything' }), /LINK_BAD/);
  assert.equal(call(a, 'report', first, { p_reason: 'harassment' }).reported, true);
  assert.equal(call(a, 'report', first, { p_reason: 'harassment' }).reported, true);
  assert.equal(run('select count(*) from warmth_friend_reports'), '1');
  assert.equal(
    run(
      "select reason from warmth_friend_reports where reporter='" +
        a.id +
        "' and target='" +
        b.id +
        "' and evidence is null",
    ),
    'echo/harassment',
  );
  assert.equal(run('select count(*) from warmth_link_blocks'), '0');
  assert.equal(join(a, await newSeat()).state, 'waiting');
  assert.equal(join(b, await newSeat()).state, 'waiting');
  assert.equal(run('select count(*) from warmth_echo.rooms'), '0');
  run("update warmth_echo.seats set seen=now()-interval '1 minute';select warmth_echo.prune();");
  const cancelled = await newSeat();
  leave(b, cancelled);
  assert.equal(join(b, cancelled).state, 'closed');
  console.log(
    'PASS report after disconnect, no duplicate, anonymous block, room purge and cancellation before join',
  );
  enroll(c);
  const x1 = await paired(a, c);
  run("update warmth_echo.seats set seen=now()-interval '21 seconds' where person='" + c.id + "'");
  assert.equal(poll(a, x1.x).state, 'closed');
  const x2 = await paired(a, c);
  run("delete from warmth_echo.members where person='" + c.id + "'");
  assert.equal(poll(a, x2.x).state, 'closed');
  assert.equal(poll(c, x2.y).state, 'closed');
  enroll(c, group, '18+', false);
  const x3 = await paired(a, c);
  assert.equal(x3.aState.voice, false);
  assert.throws(() => call(a, 'offer', x3.x, { p_room: x3.p_room }), /LINK_PROTECTED/);
  run(
    "update warmth_echo.members set checked_at=now()-interval '2 hours',expires=now()-interval '1 hour' where person='" +
      c.id +
      "'",
  );
  assert.equal(call(c, 'status').eligible, false);
  assert.equal(poll(a, x3.x).state, 'closed');
  console.log('PASS heartbeat expiry, administrative revocation, per-member voice denial and permit expiry');
  run('create table public.warmth_caps(user_id uuid primary key,caps jsonb);');
  run("insert into warmth_caps values ('" + c.uid + "','{\"minor\":true}')");
  enroll(c, group, '16-17', false);
  assert.equal(call(c, 'status').protected, true);
  const minor1 = await newSeat(),
    main1 = await newSeat();
  assert.equal(join(c, minor1).state, 'waiting');
  assert.equal(join(a, main1).state, 'waiting');
  leave(a, main1);
  leave(c, minor1);
  run("insert into warmth_caps values ('" + a.uid + "','{\"minor\":true}')");
  assert.equal(call(a, 'status').eligible, false);
  enroll(a, group, '16-17', false);
  const left = await newSeat(),
    right = await newSeat();
  assert.equal(join(c, right).state, 'waiting');
  assert.equal(join(a, left).state, 'waiting');
  leave(a, left);
  leave(c, right);
  rpc(a.uid, 'request', { p_code: c.code });
  rpc(c.uid, 'request', { p_code: a.code });
  const youth = await paired(a, c);
  assert.equal(youth.aState.voice, false);
  assert.throws(() => call(a, 'offer', youth.x, { p_room: youth.p_room }), /LINK_PROTECTED/);
  rpc(a.uid, 'preferences', { p_friend: c.id, p_options: { messages: false } });
  assert.equal(run('select count(*) from warmth_echo.rooms'), '0');
  assert.equal(poll(c, youth.y).state, 'closed');
  const disallowed = await newSeat();
  assert.throws(() => join(c, disallowed, 'friend', a), /LINK_FORBIDDEN/);
  rpc(a.uid, 'preferences', { p_friend: c.id, p_options: { messages: true } });
  run('delete from warmth_caps;delete from warmth_echo.members;delete from warmth_link_rate;');
  assert.equal(call(c, 'status').eligible, false);
  const direct1 = await newSeat(),
    direct2 = await newSeat();
  assert.equal(join(a, direct1, 'friend', c).state, 'waiting');
  assert.deepEqual(call(c, 'status').invites, [a.id]);
  assert.deepEqual(call(b, 'status').invites, []);
  call(c, 'pass', null, { p_friend: a.id });
  assert.equal(poll(a, direct1).state, 'closed');
  const direct3 = await newSeat();
  join(c, direct2, 'friend', a);
  const directState = join(a, direct3, 'friend', c);
  assert.equal(directState.state, 'paired');
  assert.equal(directState.voice, false);
  assert.throws(() => call(a, 'offer', direct3, { p_room: directState.room }), /LINK_PROTECTED/);
  rpc(c.uid, 'block', { p_user: a.id });
  assert.equal(poll(a, direct3).state, 'closed');
  console.log(
    'PASS separate age bands, protected profiles restricted to approved mutual contacts, named invites, refusal and existing Link block',
  );
} finally {
  drop();
}

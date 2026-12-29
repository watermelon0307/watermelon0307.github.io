import assert from 'node:assert/strict';
import { starsFixture } from './fixture.mjs';
import { emptyProfile, selection } from '../../os/social/stars/catalog.mjs';
import { newSeat, openSession } from '../../os/social/echo-keys.mjs';
const { a, b, c, enroll, stars, planet, match, rpc, run, drop } = starsFixture();
const join = (u, s, t, extra = {}) =>
  match(u, 'join', { p_topic: t, p_ticket: s.ticket, p_pub: s.pub, ...extra });
const call = (u, s, p_action, room) => match(u, p_action, { p_room: room, p_ticket: s.ticket });
const poll = (u, s) => call(u, s, 'poll');
const opts = (id) => ({ ...selection(id), match: true, show: true });
const name1 = 'music/鋼琴',
  name2 = 'music/J-POP';
try {
  for (const p of [a, b, c]) {
    enroll(p);
    stars(p, 'join', { p_planet: 'music' });
  }
  const [x, y, z] = await Promise.all([newSeat(), newSeat(), newSeat()]);
  assert.throws(() => join(a, x, 'soul'), /LINK_FORBIDDEN/);
  for (const [u, items] of [
    [a, [name1]],
    [b, [name2]],
    [c, [name1, name2]],
  ])
    stars(u, 'save', {
      p_data: {
        ...emptyProfile(),
        tags: items.map(opts),
        goal: u === a ? 3 : 1,
        method: u === a ? 1 : 0,
        style: u === a ? 2 : 1,
      },
    });
  assert.equal(join(a, x, 'same').state, 'waiting');
  assert.equal(join(b, y, 'same').state, 'waiting');
  const r = join(c, z, 'same');
  assert.equal(r.state, 'paired');
  assert.equal(r.key, y.pub);
  assert.equal(poll(a, x).state, 'waiting');
  assert.deepEqual(r.common, [name2]);
  const right = await openSession(z, r),
    left = await openSession(y, poll(b, y));
  assert.equal(left.code, right.code);
  const offer = call(b, y, 'share_card', r.room);
  assert.equal(offer.card, null);
  assert.equal(poll(c, z).proposed, true);
  assert(!JSON.stringify(offer).includes(c.code));
  assert.equal(call(c, z, 'share_card', r.room).card.nickname, b.nickname);
  assert.equal(poll(b, y).card.code, c.code);
  rpc(c.uid, 'privacy', { p_options: { requests: false } });
  assert.equal(poll(b, y).card, null);
  rpc(c.uid, 'privacy', { p_options: { requests: true } });
  assert.equal(poll(b, y).card, null);
  call(b, y, 'leave');
  call(a, x, 'leave');
  console.log(
    'PASS hard same-tag filter, non-FIFO weighted match, shared label and separate two-party identity consent with privacy revocation',
  );
  const [q, w] = await Promise.all([newSeat(), newSeat()]);
  assert.throws(() => join(a, q, 'planet', { p_reason: 'acg' }), /LINK_FORBIDDEN/);
  join(a, q, 'planet', { p_reason: 'music' });
  const rr = join(c, w, 'planet', { p_reason: 'music' });
  assert.equal(rr.state, 'paired');
  stars(c, 'leave', { p_planet: 'music' });
  assert.equal(poll(a, q).state, 'closed');
  stars(c, 'join', { p_planet: 'music' });
  const mail = planet(a, 'post', {
    p_planet: 'music',
    p_data: { kind: 'letter', text: '今天的心情很溫暖。', subject: '心情信', receive: true },
  });
  const signal = (u) =>
    run("select topic||':'||rev from public.warmth_friend_pulse where pid='" + u.id + "'");
  const otherSignal = signal(b);
  const invite = planet(c, 'invite', { p_ref: mail.id })[0];
  const notices = (u) => planet(u, 'meetings');
  assert.match(signal(a), /^star-meet:/);
  assert.equal(invite.waiting, false);
  const [v, h] = await Promise.all([newSeat(), newSeat()]);
  assert.throws(() => join(c, v, 'meet', { p_friend: invite.id }), /LINK_FORBIDDEN/);
  planet(a, 'accept', { p_ref: invite.id });
  assert.match(signal(c), /^star-meet:/);
  const priorSignal = signal(a);
  assert.equal(notices(a)[0].waiting, false);
  assert.throws(() => join(b, y, 'meet', { p_friend: invite.id }), /LINK_FORBIDDEN/);
  assert.equal(join(c, v, 'meet', { p_friend: invite.id }).state, 'waiting');
  assert.match(signal(a), /^star-meet:/);
  assert.notEqual(signal(a), priorSignal);
  assert.equal(signal(b), otherSignal);
  const alert = notices(a)[0];
  assert.equal(alert.waiting, true);
  assert.deepEqual(Object.keys(alert).sort(), [
    'accepted',
    'created',
    'expires',
    'id',
    'incoming',
    'label',
    'waiting',
  ]);
  assert(![c.uid, c.id, c.code, c.nickname, v.pub, v.ticket].some((s) => JSON.stringify(alert).includes(s)));
  assert.equal(notices(c)[0].waiting, false);
  assert.deepEqual(notices(b), []);
  run("update warmth_echo.seats set seen=now()-interval '22 seconds' where person='" + c.id + "'");
  assert.equal(notices(a)[0].waiting, false);
  run(
    "update warmth_echo.seats set seen=now(),started=now()-interval '92 seconds' where person='" + c.id + "'",
  );
  assert.equal(notices(a)[0].waiting, false);
  run("update warmth_echo.seats set seen=now(),started=now() where person='" + c.id + "'");
  const pair = join(a, h, 'meet', { p_friend: invite.id });
  assert.equal(notices(a)[0].waiting, false);
  assert.equal(notices(c)[0].waiting, false);
  console.log(
    'PASS private wake hints, only an accepted partner sees waiting, expiry and heartbeat, no account, seat, key or presence data',
  );
  assert.equal(pair.key, v.pub);
  assert(!JSON.stringify(pair).includes(c.id));
  planet(c, 'decline', { p_ref: invite.id });
  assert.equal(poll(a, h).state, 'closed');
  assert.equal(poll(c, v).state, 'closed');
  console.log(
    'PASS planet membership removal, invitation scope, bilateral accept before registration, third-party isolation, immediate disconnect on withdrawal',
  );
  enroll(c, undefined, false);
  assert.throws(() => join(c, v, 'voice'), /LINK_PROTECTED/);
} finally {
  drop();
}

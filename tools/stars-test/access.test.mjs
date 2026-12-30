// Disposable profiles, real database permissions and Web Crypto. No manual
// enrollment. Nothing here contacts a verification provider or a live account.
import assert from 'node:assert/strict';
import { starsFixture } from './fixture.mjs';
import { newSeat, openSession } from '../../os/social/echo-keys.mjs';
import { emptyProfile, selection } from '../../os/social/stars/catalog.mjs';
const { a, b, c, as, run, drop, stars, stage, planet, match, rpc } = starsFixture();
const status = (user) => match(user, 'status');
const echo = (u, action, seat, data = {}) => match(u, action, { p_ticket: seat.ticket, ...data });
const join = (u, s, topic = 'daily') => echo(u, 'join', s, { p_topic: topic, p_pub: s.pub });
const pair = async (u, v) => {
  const x = await newSeat(),
    y = await newSeat();
  assert.equal(join(u, x).state, 'waiting');
  const right = join(v, y),
    left = echo(u, 'poll', x);
  assert.equal(right.state, 'paired');
  assert.equal(left.room, right.room);
  return { x, y, left, right, p_room: left.room };
};
const connect = (u, v) => {
  rpc(u.uid, 'request', { p_code: v.code });
  rpc(v.uid, 'request', { p_code: u.code });
};
const save = (user, alias) =>
  stars(user, 'save', {
    p_data: {
      ...emptyProfile(),
      alias,
      discoverable: true,
      requests: true,
      tags: [{ ...selection('music/J-POP'), match: true, show: true }],
      // Browser values are never the source of age, audience, or voice grants.
      scope: 'age',
      band: '18+',
      protected: false,
      voice: true,
    },
  }).profile;
const music = { p_planet: 'music' };
const list = (u, filter = 'all') => planet(u, 'list', { ...music, p_data: { filter } });
const resultSQL = (u, rev, band, voice = false, until = "now()+interval '1 hour'") =>
  "select public.warmth_social_identity_result('" +
  u.uid +
  "'," +
  rev +
  ",'" +
  band +
  "'," +
  until +
  ',' +
  voice +
  ')';
const result = (...args) => JSON.parse(run('set role service_role;' + resultSQL(...args)));
try {
  for (const role of ['anon', 'authenticated', 'service_role']) {
    assert.throws(
      () => run('set role ' + role + ';select * from warmth_echo.identity_revisions'),
      /permission denied/,
    );
    assert.throws(
      () => run('set role ' + role + ";select warmth_echo.access_for('" + a.id + "')"),
      /permission denied/,
    );
  }
  assert.throws(() => run('set role anon;' + resultSQL(a, 1, '18+', true)), /permission denied/);
  assert.throws(() => as(a.uid, resultSQL(a, 1, '18+', true)), /permission denied/);
  assert.throws(() => result(a, 1, '16-17', true), /LINK_BAD/);
  assert.throws(() => result(a, 1, '18+', true, "now()+interval '91 days'"), /LINK_BAD/);
  assert.throws(() => result(a, 1, '18+', true, 'now()'), /LINK_BAD/);
  assert.throws(() => result(a, 0, '18+'), /LINK_BAD/);
  assert.throws(() => result(a, 1, 'unknown'), /LINK_BAD/);
  assert.equal(run('select count(*) from warmth_echo.members'), '0');
  // Starts with three different entry points. No previous status RPC required.
  assert.deepEqual(list(a), []);
  const oldCard = save(b, '星花');
  const first = status(c);
  assert.deepEqual(first, {
    eligible: true,
    voice: false,
    scope: 'friends',
    invites: [],
    hasPeers: false,
    protected: false,
  });
  assert.equal(run("select count(*) from warmth_echo.members where band='contacts' and not voice"), '3');
  assert.equal(run('select count(*) from warmth_echo.requests'), '0');
  assert.throws(() => match(a, 'apply'), /LINK_BAD/);
  const bad = await newSeat();
  assert.throws(() => join(a, bad, 'voice'), /LINK_PROTECTED/);
  assert.throws(() => stage(b, 'create', { p_ticket: bad.ticket, p_pub: bad.pub }), /LINK_PROTECTED/);
  assert.throws(() => join(a, bad), /LINK_FORBIDDEN/);
  assert.deepEqual(stars(a, 'people'), []);
  save(a, '水色');
  for (const u of [a, b, c]) stars(u, 'join', music);
  const post = planet(b, 'post', { ...music, p_data: { kind: 'post', text: '落日練習曲' } });
  planet(b, 'post', { ...music, p_data: { kind: 'letter', subject: '心情信', text: '遠方的晚霞' } });
  assert.deepEqual(list(a), []);
  assert.deepEqual(list(c), []);
  assert.throws(() => planet(c, 'view', { p_ref: post.id }), /LINK_GONE/);
  assert.deepEqual(list(c, 'mail'), []);
  assert.equal(list(b).length, 1);
  console.log(
    'PASS signed-in access on first use, no pending grants, no client age or voice assertions, stranger isolation',
  );
  connect(a, b);
  assert(status(a).hasPeers && status(b).hasPeers && !status(c).hasPeers);
  assert.equal(list(a)[0].id, post.id);
  assert.equal(list(a, 'mail').length, 1);
  const cards = stars(a, 'people');
  assert.equal(cards.length, 1);
  assert.equal(cards[0].alias, '星花');
  const members = (user, id) => stars(user, 'members', { ...music, p_ref: id });
  assert.deepEqual(members(a), []);
  assert.throws(() => stars(b, 'listing', { ...music, p_data: { listed: true } }), /LINK_STALE/);
  const show = (listed) => stars(b, 'listing', { ...music, p_data: { listed, version: oldCard.version } });
  assert.deepEqual(show(true).listed, ['music']);
  assert.deepEqual(members(a), cards);
  assert.deepEqual(members(a, cards[0].id), []);
  assert.deepEqual(members(c), []);
  assert.deepEqual(show(false).listed, []);
  assert.deepEqual(members(a), []);
  show(true);
  stars(b, 'leave', music);
  assert.deepEqual(members(a), []);
  assert.throws(() => show(true), /LINK_GONE/);
  stars(b, 'join', music);
  assert.deepEqual(members(a), []);
  show(true);
  console.log(
    'PASS private joins, explicit member card, view scope, pagination, hide and no implicit relisting',
  );
  stars(a, 'follow', { p_ref: cards[0].id });
  assert.equal(stars(a, 'following').length, 1);
  assert.throws(() => stars(c, 'card', { p_ref: cards[0].id }), /LINK_GONE/);
  const chat = await pair(a, b);
  assert(!chat.left.voice && !chat.left.exchange);
  assert.throws(() => echo(a, 'offer', chat.x, { p_room: chat.p_room }), /LINK_PROTECTED/);
  assert.throws(() => echo(b, 'share_card', chat.y, { p_room: chat.p_room }), /LINK_PROTECTED/);
  const alice = await openSession(chat.x, chat.left),
    bob = await openSession(chat.y, chat.right);
  const text = '想一起分享手帳嗎？',
    message = await alice.write(text);
  echo(a, 'send', chat.x, { p_room: chat.p_room, p_box: message.box, p_tag: message.tag });
  assert.equal(await bob.read(echo(b, 'poll', chat.y).messages[0]), text);
  assert(!run('select box from warmth_echo.packets').includes(text));
  rpc(a.uid, 'preferences', { p_friend: b.id, p_options: { invites: false } });
  assert.equal(echo(b, 'poll', chat.y).state, 'closed');
  assert.deepEqual(list(a), []);
  assert.deepEqual(stars(a, 'people'), []);
  assert(!status(a).hasPeers);
  rpc(a.uid, 'preferences', { p_friend: b.id, p_options: { invites: true } });
  console.log(
    'PASS mutually permitted text, profiles, posts, mail, follows and E2EE only; revoking either side ends interaction',
  );
  const active = await pair(a, b);
  assert.deepEqual(result(b, 11, '18+', true), { applied: true, scope: 'age' });
  assert.equal(echo(a, 'poll', active.x).state, 'closed');
  assert.equal(status(b).voice, true);
  assert.equal(stars(b, 'home').profile.discoverable, false);
  assert.equal(stars(b, 'home').profile.requests, false);
  assert.throws(() => stars(b, 'save', { p_data: oldCard }), /LINK_STALE/);
  assert(!status(a).hasPeers);
  assert.deepEqual(list(a), []);
  assert.deepEqual(stars(a, 'following'), []);
  assert.equal(run('select count(*) from warmth_stars.follows'), '0');
  assert.deepEqual(result(b, 11, 'restricted'), { applied: false });
  assert.deepEqual(result(b, 10, 'restricted'), { applied: false });
  assert.equal(status(b).scope, 'age');
  result(c, 1, '18+', true);
  assert.deepEqual(list(c), []);
  assert.deepEqual(stars(c, 'people'), []);
  const adults = await pair(b, c);
  assert(adults.left.voice && adults.left.exchange);
  assert.deepEqual(result(b, 12, 'restricted'), { applied: true, scope: 'closed' });
  assert.deepEqual(result(b, 11, '18+', true), { applied: false });
  assert.equal(status(b).eligible, false);
  assert.equal(status(b).voice, false);
  assert.equal(echo(c, 'poll', adults.y).state, 'closed');
  assert.throws(() => join(b, bad), /LINK_FORBIDDEN/);
  assert.throws(() => list(b), /LINK_FORBIDDEN/);
  assert.throws(
    () => echo(b, 'join', bad, { p_topic: 'friend', p_friend: a.id, p_pub: bad.pub }),
    /LINK_FORBIDDEN/,
  );
  console.log(
    'PASS service-only result, stale retry ignored, old disclosure withdrawn, prior audience isolated, active sessions revoked',
  );
  run(
    'create table public.warmth_caps(user_id uuid primary key,caps jsonb);' +
      [a, b]
        .map(
          (u) => "insert into public.warmth_caps values('" + u.uid + "',jsonb_build_object('minor',true));",
        )
        .join(''),
  );
  assert.equal(status(a).protected, true);
  assert.equal(status(a).scope, 'friends');
  assert.equal(stars(a, 'home').profile.discoverable, false);
  assert.deepEqual(result(b, 13, '18+', true), { applied: true, scope: 'closed' });
  assert(!status(b).eligible && !status(b).voice);
  assert.equal(result(b, 14, '13-15').scope, 'friends');
  assert.equal(result(a, 1, '16-17').scope, 'friends');
  assert(!status(a).hasPeers && !status(b).hasPeers);
  assert.equal(result(a, 2, '13-15').scope, 'friends');
  const youth = await pair(a, b);
  assert(!youth.left.exchange && !youth.left.voice);
  echo(a, 'block', youth.x);
  assert.equal(echo(b, 'poll', youth.y).state, 'closed');
  assert(!status(a).hasPeers && !status(b).hasPeers);
  assert.deepEqual(stars(b, 'people'), []);
  assert.equal(run('select count(*) from warmth_echo.blocks'), '1');
  assert.equal(run('select count(*) from warmth_echo.rooms'), '0');
  console.log(
    'PASS protection changes, contradictory age flag fails closed, same band and bilateral friends only, no voice or card, block',
  );
} finally {
  drop();
}

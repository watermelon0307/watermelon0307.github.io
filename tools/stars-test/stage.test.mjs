import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { starsFixture } from './fixture.mjs';
import { newSeat, openSession } from '../../os/social/echo-keys.mjs';

const { a, b, c, rpc, stage, drop, run, as, enroll } = starsFixture();
const prepare = async (u) => {
  const key = await newSeat();
  const step = (op = 'poll', data = {}, peer = null) =>
    stage(u, op, { p_ticket: key.ticket, p_pub: key.pub, p_data: data, p_peer: peer });
  step.key = key;
  return step;
};
const open = { title: '月球背面的電台', kind: 'radio', world: 'daily', size: 6 };
const me = (s) => s.members.find((m) => m.id === s.self);
const hidden = (s, ...peers) => {
  const text = JSON.stringify(s);
  for (const u of [a, b, c]) for (const v of [u.uid, u.id, u.code, u.nickname]) assert(!text.includes(v));
  for (const p of peers) assert(!text.includes(p.key.ticket));
  assert(!text.includes('passhash') && !text.includes('暗號蝴蝶和星星'));
};
try {
  assert.throws(() => stage(b, 'list'), /LINK_PROTECTED/);
  assert.throws(() => as(b.uid, 'select * from warmth_stars.stages'), /permission denied/);
  assert.equal(
    run(
      "select has_function_privilege('anon','public.warmth_link_stage(text,uuid,text,jsonb,uuid)','EXECUTE')",
    ),
    'f',
  );
  const A = await prepare(a),
    B = await prepare(b),
    C = await prepare(c);
  enroll(a);
  enroll(b);
  enroll(c, randomUUID());
  assert.throws(() => A('create', { ...open, title: '加 Line 1234567' }), /LINK_SAFETY/);
  assert.throws(() => A('create', { ...open, size: 18 }), /LINK_BAD/);
  assert.throws(() => A('create', { ...open, password: '123' }), /LINK_BAD/);
  const password = '暗號蝴蝶和星星';
  const lobby = A('create', { ...open, password });
  hidden(lobby, A);
  assert.equal(lobby.size, 6);
  assert.equal(lobby.locked, true);
  const id = lobby.id,
    host = lobby.self;
  assert.deepEqual(C('list'), []);
  assert(C('join', { id, password }).error);
  const [rec] = B('list');
  hidden(rec, A, B);
  assert.equal(rec.locked, true);
  assert(!rec.channel && !rec.self);
  assert(B('join', { id, password: '猜錯密碼' }).error);
  assert.equal(
    run("select count(*) from warmth_link_rate where user_id='" + b.id + "' and what='stage_join'"),
    '1',
  );
  const guest = B('join', { id, password });
  hidden(guest, A, B);
  assert.equal(guest.channel, lobby.channel);
  assert.equal(me(guest).seat, null);
  assert.equal(stage(b, 'poll', { p_ticket: A.key.ticket }).state, 'closed');
  assert((await prepare(b))('join', { id, password }).error);
  assert.equal(A('create', open).id, id);
  assert.equal(me(A()).mic, false);
  console.log(
    'PASS stage grants, independent cohort, no identity/credential disclosure, private entry and duplicate devices',
  );
  const alice = guest.self;
  assert.throws(() => B('approve', {}, host), /LINK_FORBIDDEN/);
  assert(B('mic', { enabled: true }).error);
  assert(A('approve', {}, alice).error);
  B('request');
  A('reject', {}, alice);
  assert(!me(B()).requested);
  B('request');
  B('cancel');
  assert(A('approve', {}, alice).error);
  B('request');
  A('approve', {}, alice);
  assert.equal(me(B()).seat, 2);
  assert(!me(B()).mic);
  assert(me(B('mic', { enabled: true })).mic);
  A('mute', {}, alice);
  assert(!me(B()).mic);
  assert(B('mic', { enabled: true }).error);
  A('unlock', {}, alice);
  assert(!me(B()).mic);
  assert(!me(B('mic', { enabled: 'true' })).mic);
  B('mic', { enabled: true });
  A('remove', {}, alice);
  assert.equal(me(B()).seat, null);
  assert.throws(() => A('chat', { text: '加 LINE 123456789' }), /LINK_SAFETY/);
  assert.equal(B('chat', { text: '今天一起聊動畫吧！' }).chat.length, 1);
  assert.equal(A().chat[0].actor, alice);
  const pipe = (k, self, peer) =>
    openSession(k.key, { topic: 'party', room: id, key: peer.key, first: self < peer.id }).then((key) =>
      key.audio(id),
    );
  const left = await pipe(A, host, me(guest)),
    right = await pipe(B, alice, me(lobby));
  const frame = new Uint8Array(961);
  frame[0] = 2;
  frame[15] = 28;
  const packet = await right.seal(frame);
  assert.deepEqual(await left.open(packet), frame);
  A('kick', {}, alice);
  assert.equal(B().state, 'closed');
  assert((await prepare(b))('join', { id, password }).error);
  A('leave');
  assert.equal(A().state, 'closed');
  assert.equal(run('select count(*) from warmth_stars.stage_chat'), '0');
  console.log(
    'PASS host controls never grant microphone capture, queue, dismissal, moderated chat, pairwise audio interoperability and teardown',
  );
  const D = await prepare(a),
    E = await prepare(b);
  const d = D('create', { ...open, kind: 'blind', size: 12 });
  assert.equal(E('random').id, d.id);
  enroll(b, undefined, false);
  assert.equal(E().state, 'closed');
  assert.equal(D().members.length, 1);
  enroll(a, undefined, false);
  assert.equal(D().state, 'closed');
  assert.throws(() => D('create', open), /LINK_PROTECTED/);
  enroll(a);
  enroll(b);
  enroll(c);
  const F = await prepare(a),
    G = await prepare(b),
    H = await prepare(c);
  const f = F('create', { ...open, kind: 'study', friends: true, size: 8 });
  assert(!G('list').length);
  assert(G('join', { id: f.id }).error);
  rpc(a.uid, 'request', { p_code: b.code });
  rpc(b.uid, 'request', { p_code: a.code });
  assert.equal(G('join', { id: f.id }).state, 'active');
  assert.throws(() => G('study', { enabled: true }), /LINK_FORBIDDEN/);
  F('study', { enabled: true });
  assert(Date.parse(G().focusUntil) > Date.now());
  F('study', { enabled: false });
  assert.equal(G().focusUntil, null);
  rpc(a.uid, 'preferences', { p_friend: b.id, p_options: { messages: false } });
  rpc(a.uid, 'preferences', { p_friend: b.id, p_options: { messages: true } });
  assert.equal(G().state, 'closed');
  run("update warmth_stars.audience set seen=now()-interval '17 seconds' where person='" + a.id + "'");
  assert.equal(F().state, 'closed');
  const J = await prepare(a);
  const j = J('create', { ...open, kind: 'debate' });
  H('join', { id: j.id });
  J('vote', { choice: 2 });
  assert.deepEqual(H('vote', { choice: 1 }).tally, [1, 1]);
  assert.deepEqual(H('vote', { choice: 2 }).tally, [0, 2]);
  assert.throws(() => G('report', { reason: 'minor' }, j.self), /LINK_GONE/);
  H('leave');
  J('leave');
  assert(B('report', { reason: 'harassment' }, host).reported);
  assert.equal(run("select count(*) from warmth_friend_reports where reason='stars/stage/harassment'"), '1');
  const N = await prepare(a),
    M = await prepare(b);
  const f2 = N('create', { ...open, kind: 'trpg' });
  assert(M('join', { id: f2.id }).error);
  assert(Number(N('roll').chat[0].text) >= 1);
  N('leave');
  const O = await prepare(c);
  O('leave');
  assert.equal(O('create', open).state, 'closed');
  assert.equal(run('select count(*) from warmth_stars.audience'), '0');
  console.log(
    'PASS randomized rooms, stale host removal, revoked voice, friends-only, study timer, voting, after-exit reports scoped by shared attendance, blocks and cancel races',
  );
} finally {
  drop();
}

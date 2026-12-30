// Optional local HTTP integration. Only a new disposable PostgreSQL database,
// loopback PostgREST process, randomly generated local signer and test identities.
import assert from 'node:assert/strict';
import { randomBytes, randomUUID, createHmac } from 'node:crypto';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fixture } from '../social-test/database.mjs';
import { newSeat, openSession } from '../../os/social/echo-keys.mjs';
const { PGHOST, PGPORT, POSTGREST_BIN } = process.env;
if (!POSTGREST_BIN) {
  console.log('SKIP local HTTP check (set POSTGREST_BIN)');
  process.exit(0);
}
assert.ok(PGHOST?.startsWith('/') && /^\d+$/.test(PGPORT), 'local PostgreSQL socket only');
const temp = createServer().listen(0, '127.0.0.1');
await once(temp, 'listening');
const port = temp.address().port;
await new Promise((resolve) => temp.close(resolve));
const role = 'social_login_' + randomBytes(8).toString('hex');
const secret = randomBytes(32).toString('hex');
const encode = (data) => Buffer.from(JSON.stringify(data)).toString('base64url');
function token(user) {
  const header = encode({ alg: 'HS256', typ: 'JWT' });
  const payload = encode({ sub: user.uid, role: 'authenticated', exp: Math.floor(Date.now() / 1000) + 120 });
  const msg = header + '.' + payload;
  return msg + '.' + createHmac('sha256', secret).update(msg).digest('base64url');
}
const uri = 'http://127.0.0.1:' + port + '/rpc/warmth_link_';
async function rpc(user, action, seat, extra = {}, method = 'echo') {
  assert(['echo', 'planet', 'stars'].includes(method));
  const res = await fetch(uri + method, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(6500),
    headers: {
      'Content-Type': 'application/json',
      ...(user ? { Authorization: 'Bearer ' + token(user) } : {}),
    },
    body: JSON.stringify({ p_action: action, p_ticket: seat?.ticket, ...extra }),
  });
  const data = await res.json();
  if (!user) {
    assert.equal(res.status, 401);
    assert.equal(data.code, '42501');
    return;
  }
  assert.equal(res.status, 200, 'Unexpected PostgREST status ' + res.status + ' ' + data?.code);
  return data;
}
let rest,
  created = false;
const { a, b, run, drop } = fixture();
try {
  const db = run('select current_database()');
  assert.match(db, /^social_test_[a-f0-9]{32}$/);
  run(
    "create or replace function auth.uid() returns uuid language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid $$; create role " +
      role +
      ' login noinherit; grant anon,authenticated to ' +
      role +
      ';',
  );
  created = true;
  rest = spawn(POSTGREST_BIN, [], {
    env: {
      PATH: process.env.PATH,
      LANG: 'C.UTF-8',
      PGRST_DB_URI:
        'postgresql://' + role + '@/' + db + '?host=' + encodeURIComponent(PGHOST) + '&port=' + PGPORT,
      PGRST_DB_ANON_ROLE: 'anon',
      PGRST_DB_SCHEMAS: 'public',
      PGRST_JWT_SECRET: secret,
      PGRST_SERVER_PORT: String(port),
      PGRST_SERVER_HOST: '127.0.0.1',
      PGRST_LOG_LEVEL: 'info',
      PGRST_DB_POOL: '5',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  await new Promise((resolve, reject) => {
    let data = '';
    const timer = setTimeout(() => reject(new Error('Schema load timed out')), 8000);
    rest.stderr.on('data', (chunk) => {
      data = (data + chunk).slice(-900);
      if (/schema cache loaded/i.test(data)) {
        clearTimeout(timer);
        resolve();
      }
    });
    rest.once('error', () => {
      clearTimeout(timer);
      reject(new Error('Missing local PostgREST'));
    });
    rest.once('exit', () => {
      clearTimeout(timer);
      reject(new Error('Local PostgREST stopped'));
    });
  });
  await rpc(null, 'status');
  const access = await Promise.all(Array.from({ length: 5 }, () => rpc(a, 'status')));
  assert(access.every((v) => v.eligible && v.scope === 'friends' && !v.voice && !v.hasPeers));
  assert.equal(run("select count(*) from warmth_echo.members where band='contacts'"), '1');
  const cohort = randomUUID();
  run(
    'insert into warmth_echo.members(person,cohort,band,expires) values ' +
      [a, b].map((p) => "('" + p.id + "','" + cohort + "','18+',now()+interval '1 hour')").join(',') +
      ' on conflict(person) do update set band=excluded.band,cohort=excluded.cohort,expires=excluded.expires',
  );
  for (let round = 0; round < 8; round++) {
    const users = round % 2 ? [a, b] : [b, a];
    const seats = await Promise.all(users.map(() => newSeat()));
    const both = (fn) => Promise.all(users.map((user, i) => fn(user, seats[i], i)));
    const states = await both((user, seat) => rpc(user, 'join', seat, { p_pub: seat.pub, p_topic: 'art' }));
    assert.deepEqual(states.map((s) => s.state).sort(), ['paired', 'waiting']);
    const paired = await both((user, seat) => rpc(user, 'poll', seat));
    const room = paired[0].room;
    assert.equal(paired[0].state, 'paired');
    assert.equal(paired[1].room, room);
    assert.notEqual(paired[0].first, paired[1].first);
    assert.equal(run('select count(*) from warmth_echo.rooms'), '1');
    const sessions = await both((user, seat, i) => openSession(seat, paired[i]));
    const values = users.map(() => randomUUID());
    const packets = await both((user, seat, i) => sessions[i].write(values[i]));
    await both((user, seat, i) =>
      rpc(user, 'send', seat, { p_room: room, p_tag: packets[i].tag, p_box: packets[i].box }),
    );
    await both(async (user, seat, i) => {
      const state = await rpc(user, 'poll', seat, { p_room: room });
      assert.equal(state.messages.length, 1);
      assert.equal(await sessions[i].read(state.messages[0]), values[1 - i]);
    });
    await both((user, seat) => rpc(user, 'leave', seat));
    assert.equal(run('select count(*) from warmth_echo.rooms'), '0');
    assert.equal(run('select count(*) from warmth_echo.packets'), '0');
    assert.equal(run('select count(*) from warmth_echo.seats'), '0');
  }
  console.log(
    'PASS local PostgREST · signed-out denied · 8 rounds of two concurrent joins, exactly one room each, 16 cross-delivered encrypted texts, concurrent leaves and cleanup',
  );
  if (process.argv[2] === '--stars') {
    const { exerciseStars } = await import('../stars-test/endurance.mjs');
    await exerciseStars(run, rpc);
  }
} finally {
  if (rest?.pid && rest.exitCode === null && rest.signalCode === null) {
    const exit = once(rest, 'exit');
    rest.kill('SIGTERM');
    await exit;
  }
  drop();
  if (created) run('drop role ' + role, 'postgres');
}

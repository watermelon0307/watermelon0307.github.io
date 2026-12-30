// Bounded release acceptance. Defaults to a disposable *local* PostgreSQL DB.
// The hosted mode has one fixed project and no endpoint/query/input parameters.
// Test IDs are generated here. There is no password or usable session for them.
// Every connection stays in one transaction, always rolled back.
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { randomUUID } from 'node:crypto';
import { setTimeout as pace } from 'node:timers/promises';
import { newSeat, openSession } from '../../os/social/echo-keys.mjs';
import { tags as catalog } from '../../os/social/stars/catalog.mjs';
const env = process.env;
const hosted = env.ECHO_CHECK_SITE === 'production';
const angel = process.argv[2] === '--stars';
const ref = 'lsgxrixqabdtlabjqyuz';
const requireThat = (ok, detail) => {
  if (!ok) throw new Error(detail);
};
const sqlString = (x) => "'" + String(x).replaceAll("'", "''") + "'";
const report = (s) => console.log(s);
const quantile = (nums, q) => nums.slice().sort((a, b) => a - b)[Math.ceil(nums.length * q) - 1];
const fixed = (n) => n.toFixed(1);
let settings,
  local,
  abort = false,
  operations = 0;
async function target() {
  if (!hosted) {
    requireThat(env.PGHOST?.startsWith('/') && /^[0-9]+$/.test(env.PGPORT), 'requires a local test socket');
    const { fixture } = await import('../social-test/database.mjs');
    local = fixture({ references: angel });
    const name = local.run('select current_database()');
    requireThat(/^social_test_[a-f0-9]{32}$/.test(name), 'invalid local fixture');
    return { PGHOST: env.PGHOST, PGPORT: env.PGPORT, PGDATABASE: name };
  }
  requireThat(
    env.GITHUB_ACTIONS === 'true' &&
      env.GITHUB_EVENT_NAME === 'workflow_dispatch' &&
      env.GITHUB_REF === 'refs/heads/main' &&
      env.GITHUB_REPOSITORY === 'watermelon0307/watermelon0307.github.io' &&
      env.SUPABASE_ACCESS_TOKEN &&
      env.SUPABASE_DB_PASSWORD,
    'manual production job only',
  );
  const meta = await fetch('https://api.supabase.com/v1/projects/' + ref + '/config/database/pooler', {
    headers: { Authorization: 'Bearer ' + env.SUPABASE_ACCESS_TOKEN },
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  requireThat(meta.ok, 'pooler unavailable');
  const result = await meta.json();
  const rows = (Array.isArray(result) ? result : [result]).filter((row) => row?.db_host);
  const cfg = rows.find((r) => r.pool_mode === 'session') || rows[0];
  requireThat(
    cfg && /^[a-z0-9.-]+\.pooler\.supabase\.com$/.test(cfg.db_host) && cfg.db_user === 'postgres.' + ref,
    'unexpected project',
  );
  return {
    PGHOST: cfg.db_host,
    PGPORT: '5432',
    PGUSER: cfg.db_user,
    PGDATABASE: 'postgres',
    PGSSLMODE: 'require',
    PGPASSWORD: env.SUPABASE_DB_PASSWORD,
  };
}
function connection() {
  const p = spawn('psql', ['-X', '-qAt', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=sqlstate'], {
    env: {
      ...settings,
      PATH: env.PATH,
      LANG: 'C.UTF-8',
      PGAPPNAME: 'warmth-echo-acceptance',
      PGCONNECT_TIMEOUT: '6',
    },
    stdio: 'pipe',
  });
  let pending,
    state = '',
    broken = false;
  const complete = () => {
    broken = true;
    pending?.fail(new Error('SQL failed ' + state));
  };
  p.stdin.on('error', complete);
  p.on('error', complete);
  p.on('exit', complete);
  p.stderr.on('data', (chunk) => {
    const match = /\b(?:ERROR|FATAL):\s+([A-Z0-9]{5})\b/.exec(chunk);
    if (match) state = match[1];
  });
  const exit = new Promise((res) => p.once('close', res));
  const output = createInterface({ input: p.stdout, terminal: false });
  output.on('line', (line) => {
    if (!pending) return;
    if (line === 'READY') {
      pending.done(pending.lines);
      return;
    }
    if (line) pending.lines.push(line);
  });
  const query = async (sql, limit = 4000) => {
    requireThat(!pending && !broken, 'connection unavailable');
    let watch;
    try {
      return await new Promise((done, fail) => {
        pending = { lines: [], done, fail };
        watch = setTimeout(() => {
          p.kill('SIGTERM');
          fail(new Error('hard timeout'));
        }, limit);
        p.stdin.write(sql + ';\n\\echo READY\n');
      });
    } finally {
      pending = null;
      clearTimeout(watch);
    }
  };
  const close = async () => {
    try {
      if (!broken) await query('rollback', 2200);
    } finally {
      p.stdin.end();
      const timer = setTimeout(() => p.kill('SIGTERM'), 2000);
      await exit;
      clearTimeout(timer);
      output.close();
    }
  };
  return { query, close };
}
async function work(width) {
  const { query, close } = connection();
  const users = [randomUUID(), randomUUID()],
    profiles = [randomUUID(), randomUUID()],
    cohort = randomUUID();
  const [a, b] = await Promise.all([newSeat(), newSeat()]);
  const samples = [];
  const tag = 'music/Q11604296/米津玄師';
  const topic = angel ? 'same' : 'art';
  async function call(i, action, extra = {}, endpoint = 'echo') {
    requireThat(!abort && ++operations <= 175, 'fixed request budget reached');
    if (hosted) await pace(150);
    requireThat(['echo', 'planet', 'stars', 'stage'].includes(endpoint), 'service not supported');
    const args = {
      p_action: action,
      ...(endpoint === 'echo' ? { p_ticket: i ? b.ticket : a.ticket } : {}),
      ...extra,
    };
    const params = Object.entries(args)
      .map(([key, val]) => key + '=>' + sqlString(val))
      .join(',');
    const claims = JSON.stringify({ sub: users[i], role: 'authenticated' });
    const start = performance.now();
    const result = await query(
      'set local "request.jwt.claim.sub"=' +
        sqlString(users[i]) +
        ';set local "request.jwt.claims"=' +
        sqlString(claims) +
        ';select public.warmth_link_' +
        endpoint +
        '(' +
        params +
        ')::text',
    );
    const took = performance.now() - start;
    samples.push(took);
    requireThat(took < 2000 && result.length === 1, 'latency or result guard');
    return JSON.parse(result[0]);
  }
  try {
    const ok = await query(
      "begin;set local statement_timeout='1800ms';set local lock_timeout='350ms';set local idle_in_transaction_session_timeout='10s';" +
        "select case when current_setting('max_connections')::int-(select count(*) from pg_stat_activity)>=" +
        (8 + width) +
        " and not exists(select from pg_trigger where tgrelid='auth.users'::regclass and not tgisinternal and tgenabled<>'D')" +
        " and not has_table_privilege('authenticated','warmth_echo.seats','select') then 'ready' else 'stop' end",
      10500,
    );
    requireThat(ok[0] === 'ready', 'preflight stopped: capacity, privileges or user hooks');
    if (angel) {
      const health = await query(
        "select (not has_table_privilege('authenticated','warmth_stars.picks','select') and not has_table_privilege('anon','warmth_stars.posts','select') and not has_table_privilege('authenticated','warmth_stars.audience','select') and (select count(*) from warmth_stars.catalog)>=5168 and (select count(*) from warmth_stars.works)>=95400)",
      );
      requireThat(health[0] === 't', 'scope or catalog preflight failed');
    }
    // Neither the synthetic users nor any profile or pulse is ever visible
    // to another transaction. No email, phone, Auth API, push or chat delivery.
    const comma = (fn) => users.map((id, i) => fn(sqlString(id), sqlString(profiles[i]))).join(',');
    await query(
      'insert into auth.users(id) values ' +
        comma((u) => '(' + u + ')') +
        ';insert into public.warmth_link_profiles(id,user_id,code,nickname) values ' +
        comma((u, f) => '(' + f + ',' + u + ",public.warmth_link__code(),'Echo test')") +
        ';insert into warmth_echo.members(person,cohort,band,voice,expires) values ' +
        comma((u, f) => '(' + f + ',' + sqlString(cohort) + ",'18+',true,now()+interval '5 minutes')") +
        ';set local role authenticated',
    );
    requireThat((await call(0, 'status')).eligible, 'unapproved fixture');
    if (angel) {
      // Use the same fixed request count. Keep 49 additional interests
      // private and verify the returned order at the selection limit.
      const picks = [{ id: tag, show: true, match: true }];
      const seen = new Set();
      for (const t of catalog.values()) {
        const key = t.label.normalize('NFKC').trim().toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        picks.push({ id: t.id, show: false, match: false });
        if (picks.length === 50) break;
      }
      requireThat(picks.length === 50, 'selection cap changed');
      for (const i of [0, 1]) {
        // The two isolated peers cover the legacy and illustrated upper bounds.
        const look = i ? { symbol: 28811, cover: 1541 } : { symbol: 11, cover: 5 };
        const profile = await call(
          i,
          'save',
          { p_data: JSON.stringify({ version: 0, ...look, tags: picks }) },
          'stars',
        );
        requireThat(
          profile.profile?.tags.length === picks.length &&
            profile.profile.tags.every(
              (t, index) =>
                t.id === picks[index].id && t.match === picks[index].match && t.show === picks[index].show,
            ) &&
            !profile.profile.discoverable &&
            profile.profile.symbol === look.symbol &&
            profile.profile.cover === look.cover,
          'interests failed',
        );
      }
    }
    requireThat(
      (await call(0, 'join', { p_topic: topic, p_pub: a.pub })).state === 'waiting',
      'unexpected initial state',
    );
    const second = await call(1, 'join', { p_topic: topic, p_pub: b.pub });
    const first = await call(0, 'poll');
    requireThat(
      first.state === 'paired' && first.room === second.room && first.key === b.pub && second.key === a.pub,
      'pair isolation failed',
    );
    const [one, two] = await Promise.all([openSession(a, first), openSession(b, second)]);
    const room = { p_room: first.room };
    if (angel) {
      requireThat(first.common?.[0] === tag && second.common?.[0] === tag, 'interest overlap failed');
      requireThat(
        [first, second].every((s) => !s.card && !('symbol' in s) && !('cover' in s)),
        'private appearance unexpectedly shared',
      );
      const optIn = await call(0, 'share_card', room);
      requireThat(optIn.shared && !optIn.card, 'premature disclosure');
      const mutual = await call(1, 'share_card', room);
      requireThat(
        mutual.card?.nickname === 'Echo test' && mutual.card?.code && !mutual.card.id,
        'mutual consent failed',
      );
    }
    const invite = await call(0, 'offer', room);
    requireThat(invite.call === 'outgoing', 'invalid offer');
    const voice = { ...room, p_call: invite.nonce };
    requireThat((await call(1, 'answer', voice)).call === 'live', 'consent missing');
    let cursor = [0, 0];
    for (let j = 0; j < (angel ? 1 : 3); j++)
      for (const i of [0, 1]) {
        const content = 'QA · ' + randomUUID();
        const packet = await (i ? two : one).write(content);
        await call(i, 'send', { ...room, p_tag: packet.tag, p_box: packet.box, p_after: cursor[i] });
        const { messages } = await call(1 - i, 'poll', { ...room, p_after: cursor[1 - i] });
        requireThat(
          messages.length === 1 && (await (i ? one : two).read(messages[0])) === content,
          'message not confirmed',
        );
        cursor[1 - i] = messages[0].seq;
      }
    requireThat((await call(1, 'hangup', voice)).call === 'idle', 'hangup failed');
    requireThat((await call(1, 'leave')).state === 'closed', 'leave failed');
    requireThat((await call(0, 'poll')).state === 'closed', 'session not closed');
    if (angel) {
      await call(0, 'join', { p_planet: 'music' }, 'stars');
      const post = await call(
        0,
        'post',
        {
          p_planet: 'music',
          p_data: JSON.stringify({ kind: 'post', text: '音樂交流', tag, anonymous: true }),
        },
        'planet',
      );
      const feed = await call(
        1,
        'list',
        { p_planet: 'music', p_data: JSON.stringify({ filter: 'recommend', tag }) },
        'planet',
      );
      requireThat(
        feed.length === 1 &&
          feed[0].id === post.id &&
          feed[0].anonymous &&
          !feed[0].card &&
          feed[0].tag === tag,
        'content not isolated',
      );
      const tickets = await Promise.all([newSeat(), newSeat()]);
      const stage = (i, action, data = {}, peer) =>
        call(
          i,
          action,
          {
            p_ticket: tickets[i].ticket,
            p_pub: tickets[i].pub,
            p_data: JSON.stringify(data),
            ...(peer ? { p_peer: peer } : {}),
          },
          'stage',
        );
      const show = await stage(0, 'create', {
        title: '音樂交流',
        kind: 'talk',
        world: 'music',
        size: 6,
        tag,
      });
      const guest = await stage(1, 'join', { id: show.id });
      requireThat(
        show.tag === tag && guest.id === show.id && guest.members.length === 2,
        'stage admission failed',
      );
      const ask = await stage(1, 'request');
      requireThat(
        ask.members.some((p) => p.id === guest.self && p.requested && !p.mic),
        'queue failed',
      );
      const approved = await stage(0, 'approve', {}, guest.self);
      requireThat(
        approved.members.some((p) => p.id === guest.self && p.seat === 2 && !p.mic),
        'premature activation',
      );
      requireThat((await stage(0, 'leave')).state === 'closed', 'stage closure failed');
    }
    await query('reset role;rollback');
    const ids = profiles.map(sqlString).join(',');
    const roomID = sqlString(first.room);
    const extraChecks = angel
      ? [
          ['profiles', 'person'],
          ['picks', 'person'],
          ['subscriptions', 'person'],
          ['posts', 'author'],
          ['stages', 'host'],
          ['audience', 'person'],
          ['stage_receipts', 'person'],
        ]
          .map(
            ([name, col]) =>
              '(select count(*) from warmth_stars.' + name + ' where ' + col + ' in (' + ids + '))+',
          )
          .join('')
      : '';
    const check = await query(
      'begin read only;set local statement_timeout=1800;select ' +
        extraChecks +
        '(select count(*) from auth.users where id in (' +
        users.map(sqlString).join(',') +
        '))+' +
        '(select count(*) from public.warmth_link_profiles where id in (' +
        ids +
        '))+' +
        '(select count(*) from warmth_echo.members where person in (' +
        ids +
        '))+' +
        '(select count(*) from warmth_echo.seats where person in (' +
        ids +
        '))+' +
        '(select count(*) from warmth_echo.rooms where id=' +
        roomID +
        ')+' +
        '(select count(*) from warmth_echo.packets where room=' +
        roomID +
        ')+' +
        '(select count(*) from warmth_echo.receipts where person in (' +
        ids +
        '))+' +
        '(select count(*) from warmth_echo.cancelled where person in (' +
        ids +
        '));rollback',
    );
    requireThat(check[0] === '0', 'rollback check failed');
    return samples;
  } catch (e) {
    abort = true;
    throw e;
  } finally {
    await close();
  }
}
try {
  settings = await target();
  report(
    (angel ? 'ANGEL.NET + ECHO ' : 'ECHO ') +
      (hosted ? 'hosted' : 'local') +
      ' transactional check · SQL client times including round trip',
  );
  for (const width of [1, 2, 4]) {
    const t = performance.now();
    const workers = await Promise.allSettled(Array.from({ length: width }, () => work(width)));
    const failure = workers.find((x) => x.status !== 'fulfilled');
    if (failure) throw failure.reason;
    const samples = workers.flatMap((x) => x.value);
    const duration = (performance.now() - t) / 1000;
    report(
      'PASS ' +
        width +
        ' concurrent pairs · ' +
        samples.length +
        ' RPC · p50 ' +
        fixed(quantile(samples, 0.5)) +
        ' ms · p95 ' +
        fixed(quantile(samples, 0.95)) +
        ' ms · max ' +
        fixed(Math.max(...samples)) +
        ' ms · ' +
        fixed(duration) +
        ' s · all rolled back',
    );
    requireThat(quantile(samples, 0.95) < 1200, 'slow stage, no further load');
  }
  report(
    'PASS ' +
      operations +
      ' RPCs · 7 isolated pairs · ' +
      (angel
        ? '14 encrypted messages · 50 ordered interests per profile, private appearance, opt-in match and cards, topic posts, seven stages'
        : '42 encrypted messages') +
      ' · no persistent test users or room data',
  );
} catch (e) {
  // Filter arbitrary service/connection error messages out of hosted logs.
  console.error(
    'Stopped: ' + (/^[a-zA-Z ,:]+(?: [A-Z0-9]{5})?$/.test(e.message) ? e.message : 'service check failed'),
  );
  process.exitCode = 1;
} finally {
  local?.drop();
}

import assert from 'node:assert/strict';
import { fixture } from './database.mjs';
const { a, b, c, run, as, rpc, drop } = fixture();
const space = (me, peer, action = 'view', version = null, extra = {}) =>
  rpc(me.uid, 'social_space', { p_friend: peer.id, p_version: version, p_action: action, ...extra });
const pair = () => {
  rpc(a.uid, 'request', { p_code: b.code });
  rpc(b.uid, 'request', { p_code: a.code });
};
try {
  assert.throws(() => space(a, b), /LINK_FORBIDDEN/);
  assert.throws(() => as(a.uid, 'select * from warmth_social_items'), /permission denied/);
  assert.throws(
    () => run("set role anon; select warmth_link_social_space('" + a.id + "');"),
    /permission denied/,
  );
  pair();
  const upload = {
    p_action: 'save',
    p_groups: [
      { name: '同學', ids: [b.id] },
      { name: '空分組', ids: [] },
      { name: '畫畫', ids: [b.id] },
    ],
    p_stars: [b.id],
  };
  const snapshot = rpc(a.uid, 'social_directory', upload);
  assert.deepEqual(snapshot.groups, upload.p_groups);
  assert.deepEqual(snapshot.stars, upload.p_stars);
  assert.deepEqual(rpc(b.uid, 'social_directory').groups, []);
  assert.throws(() => rpc(a.uid, 'social_directory', upload), /LINK_GONE/);
  assert.throws(
    () => rpc(a.uid, 'social_directory', { ...upload, p_version: snapshot.version, p_stars: [c.id] }),
    /LINK_BAD/,
  );
  assert.deepEqual(rpc(a.uid, 'social_directory'), snapshot);
  assert.throws(
    () =>
      rpc(a.uid, 'social_directory', {
        ...upload,
        p_version: snapshot.version,
        p_groups: [...upload.p_groups, upload.p_groups[0]],
      }),
    /LINK_BAD/,
  );
  const share = { p_action: 'set', p_label: '學習中', p_minutes: 30, p_viewers: [b.id] };
  assert.throws(() => rpc(a.uid, 'social_roster', share), /LINK_FORBIDDEN/);
  rpc(a.uid, 'privacy', { p_options: { presence: 'online' } });
  rpc(a.uid, 'status');
  assert.throws(() => rpc(a.uid, 'social_roster', { ...share, p_viewers: [c.id] }), /LINK_BAD/);
  assert.throws(() => rpc(a.uid, 'social_roster', { ...share, p_label: '傳驗證碼給我' }), /LINK_SAFETY/);
  assert.equal(rpc(a.uid, 'social_roster', share).mine.label, '學習中');
  assert.equal(rpc(b.uid, 'social_roster').statuses[a.id], '學習中');
  assert.deepEqual(rpc(c.uid, 'social_roster').statuses, {});
  rpc(b.uid, 'preferences', { p_friend: a.id, p_options: { messages: false } });
  assert.deepEqual(rpc(b.uid, 'social_roster').statuses, {});
  assert.throws(() => rpc(a.uid, 'social_roster', share), /LINK_BAD/);
  rpc(b.uid, 'preferences', { p_friend: a.id, p_options: { messages: true } });
  run("update warmth_social_status set expires_at=now()-interval '1 hour'");
  assert.equal(rpc(b.uid, 'social_roster').statuses[a.id], '在線');
  rpc(a.uid, 'social_roster', share);
  rpc(a.uid, 'privacy', { p_options: { presence: 'hidden' } });
  assert.deepEqual(rpc(b.uid, 'social_roster').statuses, {});
  assert.equal(run('select count(*) from warmth_social_status'), '0');
  const invite = space(a, b, 'join');
  assert.deepEqual(rpc(b.uid, 'social_roster').pending, [a.id]);
  assert.deepEqual(rpc(a.uid, 'social_roster').pending, []);
  assert.ok(invite.mine && !invite.theirs);
  assert.throws(
    () => space(a, b, 'add', invite.version, { p_kind: 'diary', p_body: '等待同意' }),
    /LINK_FORBIDDEN/,
  );
  const consent = space(b, a, 'join', invite.version);
  assert.ok(consent.mine && consent.theirs);
  assert.throws(
    () => space(b, a, 'add', consent.version, { p_kind: 'event', p_body: '沒有日期' }),
    /LINK_BAD/,
  );
  assert.throws(
    () => space(a, b, 'add', consent.version, { p_kind: 'note', p_body: '傳驗證碼給我' }),
    /LINK_SAFETY/,
  );
  assert.deepEqual(space(a, b, 'view', consent.version), { unchanged: true });
  const saved = space(a, b, 'add', consent.version, { p_kind: 'todo', p_body: '一起畫圖' });
  assert.equal(saved.items[0].text, '一起畫圖');
  assert.throws(() => space(c, a), /LINK_FORBIDDEN/);
  assert.throws(() => space(a, b, 'add', consent.version, { p_kind: 'note', p_body: '過期' }), /LINK_GONE/);
  const id = saved.items[0].id;
  assert.throws(() => space(b, a, 'remove', saved.version, { p_item: id }), /LINK_FORBIDDEN/);
  const done = space(b, a, 'toggle', saved.version, { p_item: id });
  assert.ok(done.items[0].done && !done.items[0].mine);
  const cal = space(a, b, 'add', done.version, { p_kind: 'event', p_body: '自習', p_day: '2027-01-02' });
  assert.equal(cal.items[0].date, '2027-01-02');
  rpc(a.uid, 'preferences', { p_friend: b.id, p_options: { messages: false } });
  assert.equal(space(b, a).restricted, true);
  assert.equal(space(a, b).items, undefined);
  assert.throws(() => space(b, a, 'toggle', cal.version, { p_item: id }), /LINK_FORBIDDEN/);
  assert.equal(space(b, a, 'leave', cal.version).closed, true);
  assert.equal(run('select count(*) from warmth_social_items'), '0');
  rpc(a.uid, 'preferences', { p_friend: b.id, p_options: { messages: true } });
  run(
    "create table warmth_caps(user_id uuid, caps jsonb); insert into warmth_caps values ('" +
      a.uid +
      "','{\"minor\":true}');",
  );
  assert.throws(() => space(a, b, 'join'), /LINK_FORBIDDEN/);
  run('delete from warmth_caps');
  for (const action of ['unfriend', 'block']) {
    const i = space(a, b, 'join');
    const s = space(b, a, 'join', i.version);
    space(a, b, 'add', s.version, { p_kind: 'diary', p_body: '今天' });
    rpc(a.uid, action, action === 'block' ? { p_user: b.id } : { p_friend: b.id });
    assert.equal(run('select count(*) from warmth_social_spaces'), '0');
    assert.equal(run('select count(*) from warmth_social_items'), '0');
    assert.throws(() => space(b, a), /LINK_FORBIDDEN/);
    if (action === 'unfriend') {
      pair();
      assert.equal(space(a, b).version, null);
      const cleaned = rpc(a.uid, 'social_directory');
      assert.deepEqual(cleaned.stars, []);
      assert.ok(cleaned.groups.every((g) => !g.ids.length));
      rpc(a.uid, 'social_directory', { p_action: 'clear', p_version: cleaned.version });
      assert.equal(rpc(a.uid, 'social_directory').version, null);
    }
  }
  console.log(
    'PASS PostgreSQL: bilateral consent, isolation, stale versions, private authorship, safety, withdrawal, unfriend & block',
  );
} finally {
  drop();
}

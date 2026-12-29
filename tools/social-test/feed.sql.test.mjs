import assert from 'node:assert/strict';
import { fixture } from './database.mjs';
const { a, b, c, as, rpc, drop, run } = fixture();
const feed = (who, action = 'view', args = {}) => rpc(who.uid, 'social_feed', { p_action: action, ...args });
const publish = (ids) => feed(a, 'publish', { p_viewers: ids, p_body: '一起畫畫' }).id;
const pair = (x) => {
  rpc(a.uid, 'request', { p_code: x.code });
  rpc(x.uid, 'request', { p_code: a.code });
};
try {
  assert.throws(() => as(b.uid, 'select * from warmth_social_posts'), /permission denied/);
  assert.throws(() => publish([b.id]), /LINK_FORBIDDEN/);
  pair(b);
  pair(c);
  const pulse = (x) => Number(run("select rev from warmth_friend_pulse where pid='" + x.id + "'"));
  assert.throws(() => feed(a, 'publish', { p_viewers: [b.id], p_body: '傳驗證碼給我' }), /LINK_SAFETY/);
  const old = publish([b.id]);
  const beforeDelete = pulse(b);
  feed(a, 'delete', { p_post: old });
  assert.equal(pulse(b), beforeDelete + 1);
  assert.deepEqual(feed(b).posts, []);
  const privatePost = publish(null);
  assert.equal(feed(a).posts[0].id, privatePost);
  assert.deepEqual(feed(b).posts, []);
  const id = publish([b.id]);
  const post = { p_post: id };
  assert.deepEqual(feed(c).posts, []);
  assert.throws(() => feed(c, 'like', { ...post, p_liked: true }), /LINK_FORBIDDEN/);
  assert.throws(() => feed(b, 'delete', post), /LINK_GONE/);
  assert.throws(() => feed(a, 'comment', { ...post, p_peer: b.id, p_body: 'hi' }), /LINK_FORBIDDEN/);
  feed(b, 'like', { ...post, p_liked: true });
  assert.equal(feed(a).posts[0].likes, 1);
  feed(a, 'withdraw', { ...post, p_peer: b.id });
  assert.deepEqual(feed(b).posts, []);
  const shared = { p_post: publish([b.id, c.id]) };
  assert.throws(() => feed(b, 'comment', { ...shared, p_body: '傳驗證碼給我' }), /LINK_SAFETY/);
  feed(b, 'comment', { ...shared, p_body: '好呀' });
  feed(a, 'comment', { ...shared, p_body: '週六嗎', p_peer: b.id });
  feed(c, 'comment', { ...shared, p_body: '明天' });
  assert.equal(feed(a).posts[0].comments.length, 3);
  assert.deepEqual(
    feed(b).posts[0].comments.map((x) => x.text),
    ['好呀', '週六嗎'],
  );
  assert.ok(!JSON.stringify(feed(b)).includes(c.id));
  assert.ok(!JSON.stringify(feed(c)).includes(b.id));
  const comment = feed(b).posts[0].comments[0].id;
  assert.throws(() => feed(c, 'uncomment', { ...shared, p_comment: comment }), /LINK_GONE/);
  const beforeUndo = pulse(a);
  feed(b, 'uncomment', { ...shared, p_comment: comment });
  assert.equal(pulse(a), beforeUndo + 1);
  assert.equal(feed(b).posts[0].comments.length, 1);
  rpc(a.uid, 'preferences', { p_friend: b.id, p_options: { messages: false } });
  assert.deepEqual(feed(b).posts, []);
  assert.throws(() => feed(b, 'comment', { ...shared, p_body: 'test' }), /LINK_FORBIDDEN/);
  rpc(a.uid, 'preferences', { p_friend: b.id, p_options: { messages: true } });
  const beforeHide = pulse(a);
  feed(b, 'hide', shared);
  assert.equal(pulse(a), beforeHide + 1);
  const restricted = { p_post: publish([b.id]) };
  rpc(b.uid, 'preferences', { p_friend: a.id, p_options: { invites: false } });
  assert.ok(feed(a).posts[0].viewers.includes(b.id));
  assert.deepEqual(feed(b).posts, []);
  feed(a, 'withdraw', { ...restricted, p_peer: b.id });
  rpc(b.uid, 'preferences', { p_friend: a.id, p_options: { invites: true } });
  feed(a, 'delete', restricted);
  assert.deepEqual(feed(b).posts, []);
  run(
    "create table warmth_caps(user_id uuid,caps jsonb);insert into warmth_caps values ('" +
      c.uid +
      "','{\"minor\":true}');",
  );
  assert.throws(() => publish([c.id]), /LINK_FORBIDDEN/);
  assert.deepEqual(feed(c).posts, []);
  run('delete from warmth_caps');
  rpc(a.uid, 'block', { p_user: c.id });
  assert.equal(run('select count(*) from warmth_social_comments'), '0');
  assert.equal(run('select count(*) from warmth_social_audience'), '0');
  feed(a, 'delete', shared);
  for (let i = 0; i < 20; i++) publish([]);
  const first = feed(a);
  assert.equal(first.posts.length, 20);
  assert.equal(first.more, true);
  const rest = feed(a, 'view', { p_before: first.posts.at(-1).id });
  assert.equal(rest.posts.length, 2);
  assert.equal(rest.more, false);
  console.log(
    'PASS private defaults, explicit audience, bilateral threads, access changes, withdrawal, blocking and pagination',
  );
} finally {
  drop();
}

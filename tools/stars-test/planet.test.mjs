import { starsFixture } from './fixture.mjs';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { emptyProfile } from '../../os/social/stars/catalog.mjs';
const { a, b, c, drop, run, stars, planet, enroll } = starsFixture();
const star = 'music';
const join = (u) => stars(u, 'join', { p_planet: star });
const create = (u, kind, text, props = {}, target = null) =>
  planet(u, 'post', { p_planet: star, p_ref: target, p_data: { kind, text, ...props } });
const list = (u, filter = 'all') => planet(u, 'list', { p_planet: star, p_data: { filter } });
const act = (u, action, p, p_data = {}) => planet(u, action, { p_ref: p.id, p_data });
const checkAnon = (obj, users = [a, b, c]) => {
  const s = JSON.stringify(obj);
  for (const u of users) for (const secret of [u.uid, u.id, u.nickname, u.code]) assert(!s.includes(secret));
};
try {
  assert.throws(() => list(a), /LINK_FORBIDDEN/);
  enroll(a);
  enroll(b);
  enroll(c, randomUUID());
  assert.throws(() => create(a, 'post', '一起聽新音樂'), /LINK_FORBIDDEN/);
  join(a);
  join(b);
  join(c);
  assert.throws(() => create(a, 'post', '加 LINE 123456'), /LINK_SAFETY/);
  assert.throws(() => create(a, 'post', '測試', { anonymous: false }), /LINK_FORBIDDEN/);
  const first = create(a, 'post', '你最近有什麼新發現？');
  assert.equal(first.mine, true);
  const seen = list(b);
  checkAnon(seen);
  assert.equal(seen[0].mine, false);
  assert.equal(seen[0].alias, '匿名旅人');
  assert.equal(list(c).length, 0);
  assert.throws(() => act(c, 'view', first), /LINK_GONE/);
  assert.throws(() => act(b, 'invite', first), /LINK_GONE/);
  assert.equal(act(b, 'like', first).likes, 1);
  assert.equal(act(b, 'like', first).likes, 1);
  assert.equal(act(b, 'unlike', first).likes, 0);
  act(b, 'reply', first, { text: '最近開始嘗試木吉他。' });
  const detail = act(a, 'view', first);
  assert.equal(detail.count, 1);
  assert.equal(detail.replies[0].text, '最近開始嘗試木吉他。');
  checkAnon(detail);
  act(b, 'erase_reply', detail.replies[0]);
  assert.equal(act(a, 'view', first).count, 0);
  act(b, 'erase', first);
  assert.equal(act(a, 'view', first).id, first.id);
  act(a, 'erase', first);
  assert.throws(() => act(b, 'view', first), /LINK_GONE/);
  console.log(
    'PASS scoped feed, opt-in membership, no account fields, anonymous replies and owner withdrawal',
  );
  const poll = create(a, 'poll', '一起聽哪一類音樂？', { choices: ['鋼琴', '木吉他', '爵士'] });
  assert.throws(() => act(c, 'vote', poll, { option: 1 }), /LINK_GONE/);
  assert.throws(() => act(b, 'vote', poll, { option: 4 }), /LINK_BAD/);
  assert.deepEqual(act(b, 'vote', poll, { option: 1 }).votes, [1, 0, 0]);
  assert.deepEqual(act(b, 'vote', poll, { option: 2 }).votes, [0, 1, 0]);
  const event = create(a, 'event', '週六歌單分享', { starts: new Date(Date.now() + 86400000).toISOString() });
  assert.equal(act(b, 'attend', event).going, 1);
  assert.equal(list(b, 'events')[0].attending, true);
  assert.equal(act(b, 'unattend', event).going, 0);
  const story = create(b, 'party', '一陣雨打開通往夏天的門。', { subject: '故事接龍' });
  act(a, 'reply', story, { text: '門後聽見不遠處傳來的微弱旋律。' });
  assert.equal(list(b, 'party')[0].count, 1);
  create(a, 'chat', '有人喜歡鋼琴嗎？');
  assert.equal(list(b, 'chat')[0].text, '有人喜歡鋼琴嗎？');
  assert.equal(list(b, 'all').length, 3);
  console.log('PASS voting, changed selection, RSVP, shared story and distinct real chat stream');
  const mail = create(a, 'letter', '最近想分享哪一首歌？', { subject: '音樂信', receive: true });
  const later = create(a, 'letter', '給明天的自己。', {
    subject: '未來信',
    starts: new Date(Date.now() + 86400000).toISOString(),
  });
  assert.equal(list(a, 'out').length, 2);
  assert.equal(list(b, 'mail').length, 1);
  assert.throws(() => act(b, 'view', later), /LINK_GONE/);
  assert.equal(list(b, 'mail')[0].id, mail.id);
  act(b, 'save', mail);
  act(b, 'skip', mail);
  assert.equal(list(b, 'mail').length, 0);
  assert.equal(list(b, 'saved')[0].id, mail.id);
  act(b, 'unsave', mail);
  const request = act(b, 'invite', mail)[0];
  checkAnon(request);
  assert.equal(request.accepted, false);
  assert.throws(() => act(b, 'accept', request), /LINK_GONE/);
  assert.throws(() => act(c, 'accept', request), /LINK_GONE/);
  assert.equal(act(a, 'accept', request)[0].accepted, true);
  assert.equal(planet(b, 'meetings')[0].accepted, true);
  act(a, 'decline', request);
  assert.deepEqual(planet(b, 'meetings'), []);
  assert.throws(() => act(b, 'invite', mail), /LINK_GONE/);
  console.log(
    'PASS future mail timing, catch, skip, save, bilateral anonymous invitations, refusal and cooldown',
  );
  stars(a, 'save', { p_data: { ...emptyProfile(), alias: '天邊的雲', discoverable: true, requests: true } });
  const card = stars(b, 'people')[0];
  const question = create(b, 'question', '最想嘗試什麼樂器？', {}, card.id);
  assert.equal(list(a, 'questions')[0].text, '最想嘗試什麼樂器？');
  assert.equal(
    list(b, 'all').some((p) => p.id === question.id),
    false,
  );
  assert.throws(() => act(b, 'reply', question, { text: '重複' }), /LINK_FORBIDDEN/);
  act(a, 'reply', question, { text: '木吉他。' });
  assert.equal(act(b, 'view', question).replies[0].text, '木吉他。');
  act(b, 'report', poll, { reason: 'spam' });
  assert.equal(run('select count(*) from warmth_friend_reports'), '1');
  assert.equal(run('select count(*) from warmth_link_blocks'), '0');
  assert.throws(() => act(a, 'view', story), /LINK_GONE/);
  assert.equal(list(b).length, 1);
  console.log('PASS contact permissions, scoped anonymous questions, reciprocal hiding and moderation trail');
} finally {
  drop();
}

// 最基本的一條：兩個帳號互加好友，兩邊的外殼都打得開聊天室，說的話對方看得到。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b);
await open(a); await open(b);
for (const x of [a, b]) { await x.nav('Link.html#room=' + room); await x.frame('Link.html').waitForSelector('#lk-msgs, .lk-msgs', { timeout: 15000 }); }
const fa = a.frame('Link.html'), fb = b.frame('Link.html');
await fa.locator('textarea').first().fill('今天要一起玩遊戲嗎？'); await fa.locator('textarea').first().press('Enter'); await sleep(300);
if (!(await fa.locator('.lk-bub', { hasText: '今天要一起玩遊戲嗎？' }).count())) await fa.locator('[data-a="send"]').click();
await fb.locator('.lk-bub', { hasText: '今天要一起玩遊戲嗎？' }).waitFor({ timeout: 10000 });
assert.deepEqual([a.errors, b.errors], [[], []]); console.log('✓ 兩個真的帳號：互加好友、即時收到訊息'); await done();

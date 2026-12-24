// 聊天進階（到時間的事）：定時只送一次、送不出去說得出原因、提醒響了找得到那一則。
import { account, befriend, open, done } from './kit.mjs';
import { L, assert, clean, database, enter, holdSend, pick, randomUUID, say, sleep, toast, until } from './chat-lib.mjs';
const ok = (t) => console.log('✓ ' + t), db = await database(), job = () => db.all('select public.warmth_link__later()');
const a = await account('藍瀨'), b = await account('Haru'), c = await account('阿澈'); await befriend(a, b); const ac = await befriend(a, c), group = (await a.rpc('group_create', { p_name: '京都散步計畫', p_ids: [b.me.id, c.me.id] })).room;
const t1 = await say(b, group, '票買好了，九月十二號早上七點二十');
await open(a); await open(b); await enter(a, group); await enter(b, group); const A = L(a), B = L(b);

// ---------- 定時傳送 ----------
await A.locator('#lk-in').fill('早安，今天記得帶傘'); await holdSend(a, '定時傳送'); await A.locator('.ch-float .so-row', { hasText: '1 小時後' }).click(); await toast(a, 'Link.html', '看全部'); assert.equal(await A.locator('#lk-in').inputValue(), '');
assert.equal((await b.rpc('messages', { p_room: group })).messages.filter((m) => m.body.includes('帶傘')).length, 0); await db.all("update public.warmth_link_outbox set due = now() - interval '1 second'"); const twin = await database(); await Promise.all([job(), twin.all('select public.warmth_link__later()'), job()]); await twin.end();
await B.locator('.lk-bub', { hasText: '帶傘' }).waitFor(); await sleep(400); assert.equal(await B.locator('.lk-bub', { hasText: '帶傘' }).count(), 1); ok('定時傳送：時間到了對方收到，工作同時跑三次也只有一則');
await a.rpc('later_put', { p_id: randomUUID(), p_room: ac, p_body: '書放在警衛室', p_due: new Date(Date.now() + 36e5).toISOString() }); await c.rpc('unfriend', { p_friend: a.me.id }); await db.all("update public.warmth_link_outbox set due = now() - interval '1 second' where state = 'wait'"); await job();
await toast(a, 'Link.html', '沒有送出去'); await A.locator('.ch-float .so-toast button').click(); await A.locator('.ch-plan .bad').waitFor(); assert.match(await A.locator('.ch-plan .bad').innerText(), /書放在警衛室/); assert.ok((await A.locator('.ch-plan .bad .why').innerText()).length > 4); await clean(a, 'Link.html', '提醒與定時', true); await a.shot('e-plan');
await a.p.evaluate(() => WarmthOS.back()); await sleep(300); ok('不是好友了就不送，馬上告訴我原因');

// ---------- 提醒 ----------
await pick(a, t1.id, '提醒'); await A.locator('.ch-float .so-row', { hasText: '1 小時後' }).click(); await toast(a, 'Link.html', '提醒你'); await db.all("update public.warmth_link_reminders set due = now() - interval '1 second'"); await job();
await A.locator('.ch-strip', { hasText: '票買好了' }).waitFor(); await clean(a, 'Link.html', '提醒響了'); await A.locator('.ch-strip .g', { hasText: '票買好了' }).click(); await A.locator('.lk-msg.hi[data-id="' + t1.id + '"]').waitFor(); await until(async () => !(await A.locator('.ch-strip', { hasText: '票買好了' }).count()), '看過就收起來'); await until(async () => (await a.rpc('later_list')).reminders.length === 0, '伺服器那邊也收了'); ok('提醒：時間到了自己出現，點了跳到那一則');
assert.deepEqual([a.errors, b.errors], [[], []]); await db.end(); await done(); console.log('全部通過'); process.exit(0);

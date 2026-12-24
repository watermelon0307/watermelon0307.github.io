// 聊天進階（留下來的）：收藏離開聊天室還在、對方撤回就收回去；標籤、備註、傳給別人、刪除能復原；在一個聊天室找不夠就到全部的聊天裡找。
import { account, befriend, open, done } from './kit.mjs';
import { L, S, assert, clean, enter, pick, randomUUID, row, say, sleep, toast, until } from './chat-lib.mjs';
const ok = (t) => console.log('✓ ' + t);
const a = await account('藍瀨'), b = await account('Haru'), c = await account('阿澈'), room = await befriend(a, b); await befriend(a, c); const group = (await a.rpc('group_create', { p_name: '吃東西小隊', p_ids: [b.me.id, c.me.id] })).room;
const first = await say(b, room, '生日那天去吃你說的那間鰻魚飯，我請客'); await say(c, group, '鰻魚飯那間星期二沒開');
const way = randomUUID(); await a.rpc('channel_save', { p_room: group, p_id: way, p_data: { name: '路線', kind: 'text', open: true, roles: [] } }); const road = await say(b, way, '吃完鰻魚飯從河堤走回來'); await say(c, way, '好啊', { reply: road.id }); await say(b, way, '大概四十分鐘', { reply: road.id });
await open(a); await enter(a, room); const A = L(a), clips = A.locator('.ch-clips .pc');

// ---------- 收藏 ----------
await pick(a, first.id, '收藏'); await toast(a, 'Link.html', '收藏好了'); const lock = await say(b, room, '我家的密碼鎖改成 4471'); await row(a, lock.id).waitFor(); await pick(a, lock.id, '收藏'); await toast(a, 'Link.html', '收藏好了'); await b.rpc('recall', { p_id: lock.id });
await A.locator('.ch-float .so-toast button').click(); await clips.first().waitFor(); assert.equal(await clips.count(), 2); const all = await A.locator('.ch-clips').innerText(); assert.ok(all.includes('鰻魚飯') && all.includes('對方撤回了') && !all.includes('4471'), '撤回的只剩日期'); await clean(a, 'Link.html', '收藏', true); ok('收藏：對方撤回了，那一張就收回去');
await A.locator('.ch-clips .in', { hasText: '鰻魚飯' }).click(); await A.locator('.ch-clip').waitFor(); await A.getByRole('button', { name: '加標籤' }).click(); await A.locator('.ch-newtag input').fill('吃的'); await A.getByRole('button', { name: '好了' }).click(); await A.locator('.ch-clip .tg', { hasText: '#吃的' }).waitFor(); await A.locator('.ch-clip textarea').fill('Haru 請客'); await sleep(1200); await clean(a, 'Link.html', '打開收藏', true); await a.shot('e-clip');
assert.deepEqual((await a.rpc('favs')).favs.map((f) => [f.tags, f.note]).at(-1), [['吃的'], 'Haru 請客']); await A.getByRole('button', { name: '傳給別人' }).click(); await A.locator('.so-sheet .so-row', { hasText: '吃東西小隊' }).click(); await A.locator('.so-sf button').click(); await toast(a, 'Link.html', '傳給「吃東西小隊」了'); assert.ok((await c.rpc('messages', { p_room: group })).messages.some((m) => m.body.includes('鰻魚飯，我請客')), '群裡的人收到了');
await a.p.evaluate(() => WarmthOS.back()); await A.locator('.ch-tags button', { hasText: '吃的' }).click(); await until(async () => (await clips.count()) === 1, '只看這個標籤'); ok('收藏：標籤、備註、傳給別人');
await A.locator('.ch-clips .in').focus(); await a.p.keyboard.press('Shift+F10'); await A.getByRole('menuitem', { name: '刪除' }).click(); await toast(a, 'Link.html', '刪掉了'); assert.equal(await clips.count(), 0); assert.equal((await a.rpc('favs')).n, 1); await A.locator('.so-toast.on button', { hasText: '復原' }).click(); await until(async () => (await clips.count()) === 1, '復原了'); assert.equal((await a.rpc('favs')).n, 2); ok('收藏：刪掉可以復原');
await a.p.evaluate(() => WarmthOS.back()); await A.locator('.lk-msg').first().waitFor();

// ---------- 群組的頻道也是聊天室 ----------
await enter(a, way); await row(a, road.id).locator('.ch-n', { hasText: '2 則回覆' }).waitFor(); await pick(a, road.id, '書籤'); await row(a, road.id).locator('.ch-rib').waitFor(); await pick(a, road.id, '收藏'); await toast(a, 'Link.html', '收藏好了'); await pick(a, road.id, '回覆串'); await until(async () => (await A.locator('.ch-thread li').count()) === 2, '回覆都在');
assert.deepEqual((await a.rpc('favs')).favs.filter((f) => f.mid === road.id).map((f) => [f.place, f.live]), [['吃東西小隊 #路線', true]]); assert.equal((await a.rpc('bookmarks', { p_room: way })).marks.length, 1); await a.p.evaluate(() => WarmthOS.back()); ok('頻道裡一樣能收藏、夾書籤、看回覆串');

// ---------- 全部的聊天 ----------
await enter(a, room); const sections = (f) => f.locator('.so-view:not([inert]) #lk-sr section'); await A.locator('[data-a=info]').first().click(); await A.locator('[data-a=search]').first().click(); await A.locator('#lk-q').fill('鰻魚飯'); await A.locator('#lk-sr [data-a=jump]').first().waitFor(); await A.getByRole('button', { name: '到所有聊天裡找' }).click(); await until(async () => (await sections(A).count()) === 3, '換成全部的聊天，字還在'); ok('在這個聊天室找不夠，可以到全部的聊天裡找');
await a.nav('Social.html#search'); await S(a).locator('#lk-q').fill('鰻魚飯'); await until(async () => (await sections(S(a)).count()) === 3, '私聊、群、頻道都有'); await clean(a, 'Social.html', '搜尋聊天', true); await a.shot('e-all'); await sections(S(a)).filter({ hasText: '#路線' }).locator('[data-a=jump]').last().click();
await until(async () => L(a)?.evaluate((id) => window.WarmthLinkExt?.S.chat?.id === id && !!document.querySelector('.lk-msg.hi'), way), '從別的頁面回到那個頻道的那一則'); ok('搜尋全部聊天，點了到那個頻道');
assert.deepEqual(a.errors, []); await done(); console.log('全部通過'); process.exit(0);

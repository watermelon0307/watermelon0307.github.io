// 聊天進階（找回來的）：查找落在對的那一則、很久以前的也到得了；往下捲接回最新；月曆和書籤跳得回去。
import { account, befriend, open, done } from './kit.mjs';
import { L, assert, clean, database, enter, pick, row, say, sleep, toast, until } from './chat-lib.mjs';
const ok = (t) => console.log('✓ ' + t), db = await database();
const a = await account('藍瀨'), b = await account('Haru'), room = await befriend(a, b);
const first = await say(b, room, '生日那天去吃你說的那間鰻魚飯，我請客');
await db.all("insert into public.warmth_link_messages (room_id, sender_id, kind, body) select $1, case when i % 3 = 0 then $2::uuid else $3::uuid end, 'text', (array['好','我等等看','晚點說','路上小心','嗯嗯'])[1 + i % 5] || '（' || i || '）' from generate_series(1, 230) i", [room, a.me.id, b.me.id]);
await db.all("update public.warmth_link_messages set created_at = now() - interval '20 days' + (id - $2::bigint) * interval '2 hours' where room_id = $1 and id >= $2::bigint", [room, first.id]);
const web = await say(b, room, 'https://example.com/unagi 地圖在這裡，下車走三分鐘');
await open(a); await enter(a, room); const A = L(a), bottom = () => A.evaluate(() => { const x = document.getElementById('lk-msgs'); return x.scrollHeight - x.scrollTop - x.clientHeight; });

// ---------- 查找 ----------
assert.equal(await row(a, first.id).count(), 0, '那一則很久了，還沒載入'); await A.locator('[data-a=info]').first().click(); await A.locator('[data-a=search]').first().click(); await A.locator('#lk-q').waitFor(); await A.locator('.ch-cal .g button').first().waitFor(); await clean(a, 'Link.html', '查找', true); await a.shot('e-find');
await A.locator('#lk-q').fill('鰻魚飯'); const hit = A.locator('#lk-sr [data-a=jump]'); await hit.first().waitFor(); assert.equal(await hit.count(), 1); assert.equal(await A.locator('#lk-sr mark').first().innerText(), '鰻魚飯'); await clean(a, 'Link.html', '找到的', true); await a.shot('e-hits');
await hit.click(); await A.locator('.lk-msg.hi[data-id="' + first.id + '"]').waitFor(); const box = await row(a, first.id).boundingBox(); assert.ok(box.y > 80 && box.y < 720, '那一則在畫面裡：' + Math.round(box.y));
await A.locator('.ch-live.isle').waitFor(); assert.equal(await row(a, web.id).count(), 0, '先只放那一則前後的'); await clean(a, 'Link.html', '以前的對話');
const late = await say(b, room, '你在忙嗎'); await until(async () => (await A.locator('.ch-live').innerText()).trim() === '1 則新訊息', '新的先收著'); assert.equal(await row(a, late.id).count(), 0); await A.locator('.ch-live').click(); await row(a, late.id).waitFor(); await until(async () => (await bottom()) < 60, '回到最下面'); assert.equal(await row(a, first.id).count(), 0); ok('查找：跳到二十天前的那一則，別人說話不會把畫面拉走，再回到最新');
await A.evaluate((id) => window.WarmthLinkExt.jump(id), first.id); await A.locator('.ch-live.isle').waitFor(); for (let i = 0; i < 12 && await A.locator('.ch-live.isle').count(); i++) { await A.evaluate(() => { const x = document.getElementById('lk-msgs'); x.scrollTop = x.scrollHeight; }); await sleep(350); }
await row(a, late.id).waitFor(); assert.equal(await A.evaluate(() => { const ids = [...document.querySelectorAll('#lk-msgs .lk-msg[data-id]')].map((x) => +x.dataset.id); return ids.every((x, i) => !i || x > ids[i - 1]) && new Set(ids).size === ids.length; }), true, '一則不漏、不重複、照順序'); ok('往下捲會一段一段接回最新的');

const open_ = async () => { await A.locator('[data-a=info]').first().click(); await A.locator('[data-a=search]').first().click(); await A.locator('#lk-q').waitFor(); };
await open_(); assert.equal(await A.locator('.ch-old .w').first().innerText(), '鰻魚飯'); await A.locator('.ch-filter button').first().click(); await A.getByRole('menuitem', { name: '連結' }).click(); await until(async () => (await hit.count()) === 1, '只剩連結'); assert.equal(+(await hit.getAttribute('data-id')), web.id);
await A.locator('.ch-filter button').first().click(); await A.getByRole('menuitem', { name: '全部' }).click(); await A.locator('#lk-q').fill('不會有人說過的話'); await A.locator('#lk-sr .so-empty').waitFor(); await A.locator('#lk-q').fill('');
const day = new Date(Date.now() - 20 * 864e5), now = new Date(); if (day.getMonth() !== now.getMonth()) await A.getByRole('button', { name: '上個月' }).click(); await A.getByRole('button', { name: '跳到 ' + (day.getMonth() + 1) + ' 月 ' + day.getDate() + ' 日' }).click(); await A.locator('.lk-msg.hi[data-id="' + first.id + '"]').waitFor(); ok('最近找過、只看連結、沒有找到、從月曆跳到那一天');

// ---------- 書籤 ----------
await pick(a, first.id, '書籤'); await toast(a, 'Link.html', '夾好書籤了'); await A.locator('.ch-float .so-toast button').click(); await A.locator('#ch-mark-name').fill('鰻魚飯那間'); await A.locator('.ch-mark [role=radio]').nth(3).click(); await A.getByRole('button', { name: '夾好' }).click(); await row(a, first.id).locator('.ch-rib.m3').waitFor();
await A.locator('.ch-live').click(); await A.locator('[data-a=info]').first().click(); await A.locator('.so-row', { hasText: '書籤' }).click(); await A.locator('.ch-toc').waitFor(); assert.match(await A.locator('.ch-toc li').innerText(), /鰻魚飯那間/); await clean(a, 'Link.html', '書籤', true); await a.shot('e-toc');
await A.locator('.ch-toc .go').click(); await A.locator('.lk-msg.hi[data-id="' + first.id + '"]').waitFor(); assert.equal((await b.rpc('bookmarks', { p_room: room })).marks.length, 0, '只有自己看得到'); ok('書籤：取名字、換顏色，從目錄回到那一則');
assert.deepEqual(a.errors, []); await db.end(); await done(); console.log('全部通過'); process.exit(0);

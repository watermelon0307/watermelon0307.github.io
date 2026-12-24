// 共同日程：兩個真的帳號。寫一句就加好、對方馬上看到、回覆、改時間要再確認、兩個人同時改、找大家都有空的時間、只改一次、匯出再匯入、斷線、離開的人。
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { F, top, until, sees, start, items, get, put, mark, refused, more, button, back, everywhere, at, key, say, ok } from './m1-lib.mjs';
const a = await account('小安'), b = await account('阿落'), c = await account('Haru'), direct = await befriend(a, b); await befriend(a, c);
const room = (await a.rpc('group_create', { p_name: '日系同好會', p_ids: [b.me.id, c.me.id] })).room, APP = 'calendar', tz = 'Asia/Taipei';
await open(a); await open(b); until.look = [a, b];
const line = (x, t) => top(x).locator('.cal-line', { hasText: t }).first(), say_ = (x, w) => top(x).getByRole('radio', { name: w, exact: true }).click(), yes = async (x) => (await top(x).locator('.cal-group.yes .k b').innerText()) + (await top(x).locator('.cal-group.stale').count() ? ' 要再確認' : ''), events = async () => (await items(a, room, APP, 'event')).filter((x) => x.app === APP);
await Promise.all([start(a, room, APP), start(b, room, APP)]);

// 寫一句
const q = F(a).getByLabel('寫一句話新增活動'); await q.fill('明天晚上七點半 吃火鍋'); await until(async () => /19:30/.test(await F(a).locator('.cal-hint').innerText()), '寫的時候就說聽懂了什麼'); await q.press('Enter');
await line(b, '吃火鍋').waitFor({ timeout: 15000 }); assert.deepEqual((await events()).map((x) => [x.title, new Date(x.due).toISOString()]), [['吃火鍋', at(1, 19, 30)]]); assert.equal(await q.inputValue(), ''); ok('寫一句「明天晚上七點半 吃火鍋」就加好，對方不用重新整理就看到');

// 回覆：慢的網路也先照自己的動作變
await b.ctx.route('**/rpc/warmth_link_mini_mark', async (r) => { await sleep(1500); await r.continue(); }); await line(b, '吃火鍋').click(); await say_(b, '能到'); await until(async () => (await yes(b)) === '2', '自己這邊馬上算進去', 1200); await b.ctx.unroute('**/rpc/warmth_link_mini_mark');
await line(a, '吃火鍋').click(); await until(async () => (await yes(a)) === '2', '對方看到兩個人能到'); ok('回覆能到：網路慢也馬上有反應，兩邊人數一樣');
await more(a, '編輯'); await top(a).getByLabel('開始的時間').fill('20:15'); await button(a, '儲存').click(); await top(b).locator('.cal-note.bad', { hasText: '時間或地點改了，再確認一次' }).waitFor({ timeout: 15000 }); await until(async () => (await yes(a)) === '1 要再確認', '改時間之後，對方要再確認');
await say_(b, '能到'); await until(async () => (await yes(a)) === '2' && !(await top(b).locator('.cal-note.bad').count()), '再確認之後就好了'); ok('改時間：之前的回覆標成要再確認，再按一次就好');
await more(a, '取消這個活動'); await until(async () => (await top(b).locator('.cal-leaf.off').innerText()).includes('取消了'), '對方看到取消'); await F(a).locator('.so-toast button', { hasText: '復原' }).click(); await until(async () => !(await top(b).locator('.cal-leaf.off').count()), '復原'); await back(a); await back(b);

// 兩個人同時改同一個活動
const show = await put(b, room, APP, 'event', { title: '看展', due: at(2, 14), data: { tz, start: at(2, 14), end: at(2, 16) } }); await line(a, '看展').click(); await line(b, '看展').click(); await more(a, '編輯'); await more(b, '編輯');
await top(a).getByLabel('要做什麼').fill('看展，雷諾瓦'); await top(b).getByPlaceholder('哪裡碰面').fill('北美館'); await Promise.all([button(a, '儲存').click(), button(b, '儲存').click()]);
await until(async () => { const x = await get(a, show.id); return x.title === '看展，雷諾瓦' && x.data.place === '北美館'; }, '改不同的地方，兩個都留著'); await sees(a, '北美館'); await sees(b, '雷諾瓦');
await more(a, '編輯'); await more(b, '編輯'); await top(a).getByLabel('要做什麼').fill('甲的名字'); await button(a, '儲存').click(); await until(async () => (await get(b, show.id)).title === '甲的名字', '甲先存'); await sleep(700); await top(b).getByLabel('要做什麼').fill('乙的名字'); await button(b, '儲存').click();
await F(b).locator('.so-sheet', { hasText: '對方剛剛也改了' }).waitFor(); assert.match(await F(b).locator('.so-sheet').innerText(), /現在是「甲的名字」/); await F(b).locator('.so-sheet').getByText('用我的').click(); await until(async () => (await get(a, show.id)).title === '乙的名字', '選了用我的'); assert.equal((await get(a, show.id)).data.place, '北美館', '沒動到的地方不會被蓋回去'); ok('兩個人同時改：不同的地方合在一起，同一個地方會問要用誰的'); await sleep(400); await back(a); await back(b);

// 找大家都有空的時間
await more(a, '找大家都有空的時間'); await top(a).getByLabel('要做什麼').fill('桌遊夜'); await top(a).getByLabel('下個月').click(); for (const n of [4, 5, 11]) await top(a).locator('.cal-pg button').nth(n).click(); await button(a, '加進日程').click();
await F(b).locator('.cal-asks button', { hasText: '桌遊夜' }).first().click(); await top(b).locator('.cal-mini').first().waitFor(); for (const n of [0, 2]) { await top(b).locator('.cal-mini').nth(n).click(); await sleep(120); }
await F(a).locator('.cal-asks button', { hasText: '桌遊夜' }).first().click(); await top(a).locator('.cal-mini').nth(2).click(); await until(async () => /2 人可以/.test(await top(a).locator('.cal-mini.top').innerText()), '最多人的那一天標出來');
const find = (await events()).find((x) => x.title === '桌遊夜'); await everywhere(a, '找時間'); await top(a).getByRole('button', { name: /^定在 / }).click(); await until(async () => { const x = await get(b, find.id); return x.state === '' && new Date(x.due).toISOString() === find.data.slots[2] && !x.data.slots; }, '定下來'); await until(async () => (await yes(b)) === '2', '圈過那一天的人算能到'); ok('找時間：各自圈有空的日子，最多人的標出來，定下來就變成活動，圈過的人不用再回一次'); await back(a); await back(b);

// 重複：只改這一次、只刪這一次
const wk = await put(a, room, APP, 'event', { title: '讀書會', due: at(3, 20), data: { tz, start: at(3, 20), end: at(3, 21), repeat: 'week' } }); await line(a, '讀書會').waitFor(); const seen = await top(a).locator('.cal-d[aria-pressed="true"]').getAttribute('data-k'), week = (k, n) => new Date(Date.parse(k) + n * 7 * 864e5).toISOString().slice(0, 10); let on1 = key(3); while (on1 < seen) on1 = week(on1, 1); const on2 = week(on1, 1); /* 日曆停在剛剛定下來的那一天，點到的是那天以後的第一次 */ await line(a, '讀書會').click(); await more(a, '編輯'); await F(a).getByText('只改這一次').click(); await top(a).getByPlaceholder('哪裡碰面').fill('改在咖啡店'); await button(a, '儲存').click();
await until(async () => (await events()).some((x) => x.data.of === wk.id && x.data.place === '改在咖啡店' && !x.data.repeat), '單獨放出來的那一次'); await until(async () => (await get(a, wk.id)).data['x' + on1] === 1, '原本那一次拿掉'); await sleep(400); assert.ok((await top(a).innerText()).includes('讀書會')); await more(a, '刪除'); await F(a).getByText('只刪這一次').click(); await until(async () => (await get(a, wk.id)).data['x' + on2] === 1, '下一次拿掉');
await F(a).locator('.so-toast button', { hasText: '復原' }).click(); await until(async () => !(await get(a, wk.id)).data['x' + on2], '復原'); ok('每週重複：只改這一次、只刪這一次、復原，其他次照舊');

// 匯出、匯入
const [dl] = await Promise.all([a.p.waitForEvent('download'), more(a, '全部匯出')]), file = await dl.path(), text = readFileSync(file, 'utf8'); assert.ok(/\.ics$/.test(dl.suggestedFilename()) && text.includes('RRULE:FREQ=WEEKLY') && text.includes('SUMMARY:桌遊夜'));
await start(b, direct, APP); const [fc] = await Promise.all([b.p.waitForEvent('filechooser'), more(b, '從檔案匯入')]); await fc.setFiles({ name: 'all.ics', mimeType: 'text/calendar', buffer: Buffer.from(text) }); await F(b).getByRole('button', { name: /^放進 \d+ 個/ }).click();
const plain = (l) => l.filter((x) => x.kind === 'event').map((x) => x.title + '|' + new Date(x.due).toISOString() + '|' + (x.data.repeat || '') + '|' + (x.data.place || '')).sort(); await until(async () => JSON.stringify(plain(await items(b, direct, APP))) === JSON.stringify(plain((await events()).filter((x) => x.state === ''))), '匯入之後一模一樣', 15000); ok('匯出成 .ics，匯入另一個聊天室，活動、時間、重複都一樣');

// 斷線
await a.ctx.setOffline(true); await q.fill('後天 買蛋糕'); await q.press('Enter'); await F(a).locator('.so-toast', { hasText: /網路|連不上|連線/ }).waitFor({ timeout: 15000 }); assert.equal(await q.inputValue(), '後天 買蛋糕', '寫的字還在'); await a.ctx.setOffline(false); await sleep(500); await q.press('Enter'); await until(async () => (await events()).filter((x) => x.title === '買蛋糕').length === 1, '連上之後只有一個'); ok('斷線：會說，寫的字留著，連上再送只有一個');

// 草稿、從通知點進來、離開的人
await more(a, '找大家都有空的時間'); await top(a).getByLabel('要做什麼').fill('寫到一半的活動'); await back(a); await sleep(200); await more(a, '找大家都有空的時間'); assert.equal(await top(a).getByLabel('要做什麼').inputValue(), '寫到一半的活動'); await everywhere(a, '新的活動'); await back(a);
await start(b, room, APP, show.id); await sees(b, '乙的名字'); await everywhere(b, '一個活動'); await start(a, room, APP); await everywhere(a, '月曆');
await a.rpc('kick', { p_room: room, p_user: b.me.id }); await refused(b.rpc('mini', { p_room: room, p_app: APP, p_since: 0 }), 'LINK_', '離開的人看不到'); await refused(mark(b, show, 'join', { s: 'yes' }), 'LINK_', '離開的人不能回覆'); await say_(b, '能到').catch(() => {}); await until(async () => /不在|離開|看不到|沒有權限|進不去|不能/.test(await F(b).locator('body').innerText()), '畫面上會說'); ok('草稿留著、從通知點進那個活動、離開的人看不到也不能回');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();

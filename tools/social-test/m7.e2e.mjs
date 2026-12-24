// 旅行手帳：兩個人一起排行程。對方那邊自己更新，同時改同一站不會蓋掉，拖得動也復原得了。
import { account, befriend, sleep, done } from './kit.mjs';
import { until, check, audits, panel, dayKey, start, guard, visit } from './m7-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); await start(a); await start(b, { width: 820, height: 1180 }); guard('m7', a, b);
const go = (x, item) => visit(x, 'Mini.html#room=' + room + '&app=travel' + (item ? '&item=' + item : ''));
const rows = async (kind) => (await a.rpc('mini', { p_room: room, p_app: 'travel' })).items.filter((x) => x.kind === kind && !x.gone);

// ---- 開一本：對方的桌上自己出現 ----
let A = await go(a), B = await go(b); await A.waitForSelector('.trip-none'); await B.waitForSelector('.trip-none'); await audits(a, '空的桌面'); await audits(b, '寬畫面，空的桌面');
await A.getByRole('button', { name: '開一本手帳' }).click(); await A.getByPlaceholder('京都', { exact: true }).fill('京都');
await A.getByLabel('出發', { exact: true }).fill(await dayKey(a, -1)); await A.getByLabel('回來', { exact: true }).fill(await dayKey(a, 2)); await sleep(300); await audits(a, '開一本'); await A.getByLabel('這本叫什麼').fill('京都看櫻花'); await A.getByRole('button', { name: '開始寫' }).click();
await until(A, '打開新的這一本', () => document.querySelectorAll('.trip-day[data-day]').length === 4);
await until(B, '對方的桌上自己出現這一本', () => document.querySelector('.trip-book')?.getAttribute('aria-label').startsWith('京都看櫻花')); check((await B.locator('.trip-when').textContent()) === '第 2 天', '旅行中的寫著今天是第幾天'); await sleep(400); await b.shot('m7-desk-wide'); await audits(b, '寬畫面的桌面');
await B.locator('.trip-book').click(); await until(B, '對方也打開了', () => document.querySelectorAll('.trip-day[data-day]').length === 4);

// ---- 排行程 ----
const put = async (f, d, text) => { const box = f.getByLabel(`第 ${d} 天，加一站`); await box.fill(text); await box.press('Enter'); };
for (const x of ['9:30 清水寺', '12:30 湯豆腐', '23:50 八坂神社']) await put(A, 2, x);   // 最後一站排得很晚：不管幾點跑這支測試，今天都還沒走完
 await until(B, '三站都自己出現', () => document.querySelectorAll('.trip-day[data-day="2"] [data-stop]').length === 3);
await put(A, 2, '10:50 二年坂'); await until(A, '有寫時間的插在對的位置', () => [...document.querySelectorAll('.trip-day[data-day="2"] [data-stop] .x b')].map((x) => x.textContent).join() === '清水寺,二年坂,湯豆腐,八坂神社');
await Promise.all([put(A, 3, '嵐山竹林'), put(B, 3, '渡月橋').then(() => put(B, 1, '關西機場'))]); for (const f of [A, B]) await until(f, '兩邊同時加的都在', () => document.querySelectorAll('.trip-day[data-day="3"] [data-stop]').length === 2);
check((await rows('stop')).length === 7, '伺服器上剛好七站，沒有重複');
// 兩個人同時改同一站：改不同的欄位合在一起，改同一欄才問
await A.locator('[data-stop]', { hasText: '湯豆腐' }).click(); await panel(A).getByRole('button', { name: '修改' }).click(); await panel(A).getByLabel('去哪裡').fill('南禪寺湯豆腐'); const tofu = (await rows('stop')).find((x) => x.title === '湯豆腐');
await b.rpc('mini_put', { p_room: room, p_app: 'travel', p_kind: 'stop', p_id: tofu.id, p_item: { body: '要先排隊' }, p_ver: tofu.ver }); await sleep(500); await audits(a, '改一站'); await panel(A).getByRole('button', { name: '儲存' }).click();
await until(B, '兩個人改的都留著', () => { const x = [...document.querySelectorAll('[data-stop]')].find((q) => q.textContent.includes('南禪寺湯豆腐')); return x?.textContent.includes('要先排隊'); });
await A.locator('[data-stop]', { hasText: '湯豆腐' }).click(); await panel(A).getByRole('button', { name: '修改' }).click(); await panel(A).getByLabel('去哪裡').fill('奧丹湯豆腐'); let now = (await rows('stop')).find((x) => x.id === tofu.id);
await b.rpc('mini_put', { p_room: room, p_app: 'travel', p_kind: 'stop', p_id: tofu.id, p_item: { title: '順正湯豆腐' }, p_ver: now.ver }); await sleep(500); await panel(A).getByRole('button', { name: '儲存' }).click();
await A.getByText('蘇柚剛剛也改了同一個地方。').waitFor(); await sleep(350); await a.shot('m7-clash'); await audits(a, '改到同一格'); await A.locator('.so-sheet').last().getByText('奧丹湯豆腐').click(); await until(B, '選了留我的，對方那邊跟著換', () => document.body.textContent.includes('奧丹湯豆腐')); await sleep(400);
// 怎麼過去
await A.locator('.trip-day[data-day="2"] .trip-leg').first().click(); await A.getByRole('menuitem', { name: '怎麼過去' }).click(); await panel(A).getByRole('radio', { name: '巴士' }).click(); await panel(A).getByLabel('幾分鐘').fill('15'); await panel(A).getByLabel('班次').fill('市巴士 206'); await sleep(250); await audits(a, '怎麼過去'); await panel(A).getByRole('button', { name: '儲存' }).click();
await until(B, '交通寫在兩站中間', () => document.querySelector('.trip-leg.by-bus')?.textContent.includes('市巴士 206'));
// 到了：在 a 按，b 看得到
await A.locator('.trip-ticket').getByRole('button', { name: '到了' }).click(); await until(B, '對方看得到誰到過', () => !!document.querySelector('.trip-stop.been')); await sleep(300); await a.shot('m7-plan'); await b.shot('m7-plan-wide'); await audits(a, '行程'); await audits(b, '寬畫面的行程');

// ---- 拖 ----
const drag = async (x, f, name, to) => { const q = await f.locator('[data-stop]', { hasText: name }).boundingBox(), t = await to.boundingBox(), m = x.p.mouse; await m.move(q.x + q.width / 2, q.y + q.height / 2); await m.down(); await sleep(420); await m.move(q.x + q.width / 2, q.y + q.height / 2 - 12, { steps: 3 }); await m.move(t.x + t.width / 2, t.y + t.height / 2, { steps: 8 }); await sleep(120); if (name === '二年坂') await x.shot('m7-drag'); await m.up(); await sleep(300); };
await A.locator('.trip-day[data-day="2"]').scrollIntoViewIfNeeded(); await sleep(300); await drag(a, A, '二年坂', A.locator('[data-chip="4"]')); await until(B, '拖到上面的日期，就搬到那一天', () => document.querySelector('.trip-day[data-day="4"]')?.textContent.includes('二年坂'));
check(await A.getByText('移到').count() > 0, '說了搬去哪一天'); await A.locator('.so-toast').getByRole('button', { name: '復原' }).click(); await until(A, '復原就回到原本的位置', () => [...document.querySelectorAll('.trip-day[data-day="2"] [data-stop] .x b')].map((x) => x.textContent)[1] === '二年坂');
await A.locator('[data-stop]', { hasText: '八坂神社' }).scrollIntoViewIfNeeded(); await sleep(250); await drag(a, A, '八坂神社', A.locator('.trip-day[data-day="2"] [data-stop]', { hasText: '清水寺' })); await until(A, '同一天裡換了順序', () => [...document.querySelectorAll('.trip-day[data-day="2"] [data-stop] .x b')].findIndex((x) => x.textContent === '八坂神社') < 2);
check(!(await panel(A).count()), '放開的那一下不會變成點開'); await A.getByRole('button', { name: '照時間排好' }).click(); await until(B, '順序照時間排回來', () => [...document.querySelectorAll('.trip-day[data-day="2"] [data-stop] .x b')].map((x) => x.textContent).join() === '清水寺,二年坂,奧丹湯豆腐,八坂神社');
await A.locator('[data-stop]', { hasText: '二年坂' }).focus(); await a.p.keyboard.press('Alt+ArrowDown'); await until(A, '鍵盤也搬得動', () => [...document.querySelectorAll('.trip-day[data-day="2"] [data-stop] .x b')][2]?.textContent === '二年坂');

for (const x of [a, b]) check(!x.errors.length, x.nick + '那邊沒有程式錯誤', x.errors.join('；')); await done(); process.exit(0);

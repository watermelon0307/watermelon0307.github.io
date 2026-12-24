// 觀影清單：加片子、排一天看（進共同日程）、各打各的分數。我剪票之前，伺服器不會把對方打的送出來。
import { account, befriend, done, sleep } from './kit.mjs';
import { audits, check, clean, go, guard, key, more, panel, poll, rows, start, tap, until, view } from './m13-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); guard('m13-watch', a, b); await start([a, {}], [b, { width: 820, height: 1180, reduced: true }]);
const film = async (t, x = a) => (await rows(x, room, 'watch', 'film')).find((i) => i.title === t), reviews = async (x, id) => (await rows(x, room, 'watch', 'review')).filter((r) => r.parent === id);
const cut = async (f, n) => { const l = view(f).locator('.watch-strip.live .watch-nums'), q = await l.boundingBox(); await l.click({ position: { x: q.width * (n - .5) / 10, y: q.height / 2 } }); };

// ---- 空的片單，加第一部 ----
const [A, B] = await Promise.all([go(a, room, 'watch'), go(b, room, 'watch')]); await A.waitForSelector('.watch-blank'); await audits(a, '空的片單'); await audits(b, '寬畫面，空的片單');
await tap(view(A), '加第一部'); await panel(A).getByLabel('片名', { exact: true }).fill('花樣年華'); await panel(A).getByLabel('導演').fill('王家衛'); await panel(A).getByLabel('年份').fill('2000'); await panel(A).getByLabel('片長幾分鐘').fill('98'); await sleep(300); await audits(a, '加片子'); await tap(panel(A), '加進片單');
await until(A, '打開新的這一部', () => document.querySelector('.so-view:last-of-type .watch-hero h1')?.textContent === '花樣年華'); await until(B, '對方的片單自己多了一部', () => document.querySelector('.watch-tile')?.getAttribute('aria-label') === '花樣年華，小滿想看'); await audits(b, '寬畫面，想看的海報牆'); await B.locator('.watch-tile').click(); await tap(view(B), '我也想看');
await until(A, '我這邊看到他也想看', () => /都想看/.test(document.querySelector('.so-view:last-of-type .watch-wish')?.textContent || '')); await audits(a, '一部片子'); const id = (await film('花樣年華')).id;

// ---- 兩個人改同一部的不同地方 ----
await more(A, '改片子'); await panel(A).getByLabel('哪裡看').fill('光點台北'); await b.rpc('mini_put', { p_room: room, p_app: 'watch', p_kind: 'film', p_id: id, p_item: { data: { alt: 'In the Mood for Love' } }, p_ver: (await film('花樣年華')).ver }); await sleep(500); await tap(panel(A), '儲存'); await poll('兩邊改的都留著', async () => { const d = (await film('花樣年華')).data; return d.alt === 'In the Mood for Love' && d.at === '光點台北'; });

// ---- 排今天，進共同日程 ----
await sleep(350); await tap(view(A), '排一天看'); await panel(A).getByRole('radio', { name: /今天/ }).click(); await panel(A).getByLabel('在哪裡').fill('小滿家'); await sleep(250); await audits(a, '排一天看'); await tap(panel(A), '排進去');
const ev = await poll('共同日程有這一筆', async () => (await rows(b, room, 'calendar', 'event')).find((x) => x.title === '看《花樣年華》')); check(ev.data.place === '小滿家' && !ev.data.allDay, '地點和時間都帶過去'); await until(B, '對方那一頁自己寫著今天', () => /今天/.test(document.querySelector('.so-view:last-of-type .watch-slot')?.textContent || ''));

// ---- 看完、各自剪票 ----
await tap(view(A), '看完了'); await sleep(350); await audits(a, '看完了，哪一天和誰'); await tap(panel(A), '撕票'); for (const f of [A, B]) await until(f, '兩個人都拿到票根', () => !!document.querySelector('.so-view:last-of-type .watch-ticket .watch-strip.live')); check((await film('花樣年華')).data.day === key(), '記成今天看的');
await cut(A, 9); await view(A).getByLabel('寫一句').fill('樓梯那幾段看了三次。'); await tap(view(A), '剪票'); await until(B, '對方只看得到我剪好了', () => !!document.querySelector('.so-view:last-of-type .watch-strip.shut'));
const shut1 = (await reviews(b, id))[0]; check(shut1.sealed && !JSON.stringify(shut1).includes('樓梯那幾段') && shut1.data?.r === undefined, '伺服器沒有把分數和短評送給還沒剪票的人'); check(!(await view(B).textContent()).includes('樓梯那幾段'), '畫面上也沒有'); await audits(b, '寬畫面，對方剪好了還蓋著'); await a.shot('m13-watch-mine');
await cut(B, 7); await view(B).getByLabel('寫一句').fill('旗袍換了幾件，我數到一半就亂了。'); await tap(view(B), '剪票'); await until(B, '我剪了，對方的就打開', () => document.querySelector('.so-view:last-of-type .watch-says')?.textContent.includes('樓梯那幾段看了三次。')); await until(A, '先剪的那一邊也自己打開', () => document.querySelector('.so-view:last-of-type .watch-says')?.textContent.includes('我數到一半就亂了') && /差 2 分/.test(document.querySelector('.so-view:last-of-type .watch-sum')?.textContent || ''));
await sleep(500); await audits(a, '兩張票都剪了'); await audits(b, '寬畫面，兩張票都剪了'); await a.shot('m13-watch-ticket'); clean(a, b); await done();

// 共同坑單：兩個人一起追。對方那邊自己更新、同時按不會少一筆、改同一部的不同地方都留著、斷線說得清楚、拿掉可以復原。
import { account, befriend, done, sleep } from './kit.mjs';
import { F, audits, check, clean, drag, go, guard, mark, more, panel, poll, rows, start, tap, until, view } from './m13-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); guard('m13', a, b); await start([a, {}], [b, { width: 820, height: 1180 }]);
const work = async (t) => (await rows(a, room, 'library', 'work')).find((x) => x.title === t), at = async (who, t = '葬送的芙莉蓮') => mark(await work(t), 'mine', who)?.p;

// ---- 空的坑單，加第一部 ----
const [A, B] = await Promise.all([go(a, room, 'library'), go(b, room, 'library')]); await A.waitForSelector('.library-blank'); await audits(a, '空的坑單'); await audits(b, '寬畫面，空的坑單');
await tap(view(A), '加第一部'); await panel(A).getByLabel('名稱', { exact: true }).fill('葬送的芙莉蓮'); await panel(A).getByLabel('一共多少').fill('28'); await panel(A).getByRole('tab', { name: '在看' }).click(); await panel(A).getByLabel('看到第幾集').fill('5');
await audits(a, '加作品'); await tap(panel(A), '加進坑單'); await until(A, '打開新的這一部', () => document.querySelector('.library-dig .tag.me')?.textContent === '第5集');
await until(B, '對方的坑裡自己多了一部', () => document.querySelector('.library-cut')?.textContent.includes('葬送') || [...document.querySelectorAll('.library-row b')].some((x) => x.textContent === '葬送的芙莉蓮')); await audits(b, '寬畫面，坑的剖面');
await B.locator('.library-row').first().click(); await B.waitForSelector('.library-dig'); await view(B).getByRole('tab', { name: '在看' }).click(); await poll('對方開始看', async () => mark(await work('葬送的芙莉蓮'), 'mine', b)?.s === 'doing');
await until(A, '我這邊看到他也下來了', () => document.querySelector('.so-view:last-of-type .library-dig')?.textContent.includes('蘇柚'));

// ---- 同時按、往下拉 ----
await Promise.all([tap(view(A), '看完第 6 集'), tap(view(B), '看完第 1 集')]); await poll('同時按，兩邊都算數', async () => (await at(a)) === 6 && (await at(b)) === 1);
for (const [f, who, n] of [[A, '蘇柚', 1], [B, '小滿', 6]]) await until(f, who + '的位置自己更新', ([who, n]) => [...document.querySelectorAll('.so-view:last-of-type .library-dig .tag')].some((t) => t.textContent.includes(who) && t.textContent.includes('第 ' + n + ' 集')), [who, n]);
await sleep(300); await drag(a, view(A).locator('.man.me'), 0, 64); const deep = await poll('把自己往下拉，放手才算數', async () => { const n = await at(a); return n > 6 && n; }); await until(A, '標示跟著換', (n) => document.querySelector('.so-view:last-of-type .tag.me')?.textContent === '第' + n + '集', deep);
await view(A).locator('.tag.me').click(); await panel(A).getByLabel('第幾集').fill('8'); await sleep(250); await audits(a, '改到第幾集'); await tap(panel(A), '記下來'); await poll('直接打數字', async () => (await at(a)) === 8);
await audits(a, '一部作品'); await audits(b, '寬畫面，一部作品');

// ---- 兩個人改同一部的不同地方：都留著 ----
await more(A, '改作品'); await panel(A).getByLabel('作者或製作').fill('山田鐘人、阿部司'); const old = await work('葬送的芙莉蓮'); await b.rpc('mini_put', { p_room: room, p_app: 'library', p_kind: 'work', p_id: old.id, p_item: { data: { y: '2023' } }, p_ver: old.ver }); await sleep(600);
check((await panel(A).getByLabel('作者或製作').inputValue()) === '山田鐘人、阿部司', '別人改了同一部，我打到一半的字還在'); await tap(panel(A), '儲存'); await poll('兩邊改的都留著', async () => { const d = (await work('葬送的芙莉蓮')).data; return d.y === '2023' && d.by === '山田鐘人、阿部司'; });

// ---- 斷線：說清楚，數字不會假裝存好 ----
await a.ctx.setOffline(true); await tap(view(A), '看完第 9 集'); await until(A, '斷線說得清楚', () => /網路|連線|連不上/.test(document.querySelector('.so-toast.on')?.textContent || '')); await until(A, '沒存到就回到原本的數字', () => document.querySelector('.so-view:last-of-type .tag.me')?.textContent === '第8集'); await a.ctx.setOffline(false); await sleep(700);
await tap(view(A), '看完第 9 集'); await poll('連上再按一次就好', async () => (await at(a)) === 9);

// ---- 拿掉、復原 ----
await more(A, '從坑單拿掉'); await until(B, '對方那一頁說已經不在了', () => document.querySelector('.so-view:last-of-type')?.textContent.includes('這部已經不在坑單裡了'));
await A.locator('.so-toast').getByRole('button', { name: '復原' }).click(); await until(B, '復原，對方的頁面跟著回來', () => !!document.querySelector('.so-view:last-of-type .library-dig')); check((await at(a)) === 9 && (await at(b)) === 1, '兩個人的進度都還在'); check(F(a) === A, '從頭到尾沒有重新載入'); clean(a, b); await done();

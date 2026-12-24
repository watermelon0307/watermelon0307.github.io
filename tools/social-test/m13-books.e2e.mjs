// 閱讀清單：兩個人讀同一本，各記各的頁數；筆記照每個人讀到第幾頁打開，內容在那之前不會離開伺服器。
import { account, befriend, done, sleep } from './kit.mjs';
import { audits, back, check, clean, go, guard, mark, panel, poll, rows, start, tap, until, view } from './m13-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); guard('m13-books', a, b); await start([a, {}], [b, { width: 820, height: 1180, reduced: true }]);
const books = (x) => rows(x, room, 'books', 'book'), notes = (x) => rows(x, room, 'books', 'note'), page = async (who) => mark((await books(a))[0], 'page', who);
const QUOTE = '花開了，就像花睡醒了似的。', FAR = '她什麼也沒有做錯，她只是坐得太直了。', LAST = '讀完我們去吃一次東北菜。';

// ---- 第一本 ----
const [A, B] = await Promise.all([go(a, room, 'books'), go(b, room, 'books')]); await A.waitForSelector('.books-blank'); await audits(a, '空的書單'); await audits(b, '寬畫面，空的書單');
await tap(view(A), '加第一本'); await panel(A).getByLabel('書名').fill('呼蘭河傳'); await panel(A).getByLabel('作者').fill('蕭紅'); await panel(A).getByLabel('一共幾頁').fill('288'); await panel(A).getByRole('tab', { name: '現在開始' }).click(); await tap(panel(A), '多寫一點'); await panel(A).getByLabel('目錄').fill('1 第一章　嚴冬\n47 第二章　盛舉\n79 第三章　祖父的園子\n129 第四章　荒涼的院子\n167 第五章　小團圓媳婦\n219 第六章　有二伯'); await sleep(400);
await until(A, '目錄認得出六章', () => document.querySelector('.so-sheet')?.textContent.includes('6 章')); await audits(a, '加書'); await tap(panel(A), '加進書單'); await until(A, '打開這一本', () => document.querySelector('.so-view:last-of-type .books-title h1')?.textContent === '呼蘭河傳'); await until(B, '對方的書單自己多了一本', () => document.querySelector('.books-board')?.getAttribute('aria-label').includes('呼蘭河傳'));

// ---- 各讀各的，同時記頁數 ----
await B.locator('.books-board').click(); await tap(view(B), '開始讀'); await panel(B).getByLabel('讀到第幾頁').fill('203'); await tap(view(A), '記頁數'); await panel(A).getByLabel('讀到第幾頁').fill('90'); await sleep(250); await audits(a, '記頁數'); await Promise.all([tap(panel(A), '記下來'), tap(panel(B), '記下來')]);
await poll('同時記，兩個人都算數', async () => (await page(a))?.p === 90 && (await page(b))?.p === 203); await until(A, '書口上自己多了對方的書籤帶', () => [...document.querySelectorAll('.so-view:last-of-type .books-block .who b')].some((x) => x.textContent === '203')); await until(A, '借閱卡上有兩筆', () => document.querySelectorAll('.so-view:last-of-type .books-card.wide .r').length === 2);

// ---- 對方寫三則：第 85 頁、第 181 頁、整本 ----
const write = async (f, n, t, talk) => { await tap(view(f), '寫筆記'); if (talk) await panel(f).getByRole('tab', { name: '想說的' }).click(); if (n) await panel(f).getByLabel('第幾頁').fill(String(n)); else await panel(f).getByRole('radio', { name: '整本' }).click(); await panel(f).getByLabel(talk ? '想說的' : '那一句', { exact: true }).fill(t); await sleep(120); await tap(panel(f), '寫好了'); await until(f, '寫好了一則', () => !document.querySelector('.so-sheet')); };
await write(B, 85, QUOTE); await write(B, 181, FAR); await write(B, 0, LAST, true); await until(A, '讀過的那一頁打得開', (q) => document.querySelector('.so-view:last-of-type .books-notes')?.textContent.includes(q), QUOTE); await until(A, '後面的只說還有幾則', () => /後面還有 2 則/.test(document.querySelector('.so-view:last-of-type .books-ahead')?.textContent || ''));
const sealed = await notes(a), leak = JSON.stringify(sealed); check(sealed.length === 3 && !leak.includes('坐得太直') && !leak.includes('東北菜'), '還沒讀到的，字不在同步的資料裡'); const far = sealed.find((n) => n.pos === 181); check(!(await a.rpc('talk_open', { p_ids: [far.id] })).posts.length, '直接跟伺服器要也不給'); check(!(await view(A).textContent()).includes('坐得太直'), '畫面上也沒有');
await sleep(400); await audits(a, '一本書，後面有封著的筆記'); await audits(b, '寬畫面，一本書'); await a.shot('m13-book');

// ---- 我也畫這句、回一句 ----
await view(A).locator('.books-note .lk').first().click(); await until(B, '對方看到我也畫了', () => !!document.querySelector('.so-view:last-of-type .books-note .n')); await view(A).locator('.books-note .tx').first().click(); await view(A).getByLabel('回一句').fill('我也停在這一段。'); await tap(view(A), '送出'); await until(A, '回覆在底下', () => document.querySelector('.so-view:last-of-type .books-re')?.textContent.includes('我也停在這一段。')); await audits(a, '一則筆記'); await back(A);
await until(B, '對方那邊有一則回覆', () => document.querySelector('.so-view:last-of-type .books-note .re i')?.textContent === '1'); clean(a, b); await done();

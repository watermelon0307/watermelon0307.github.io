// 共同農場：同時翻土只有一塊田；種、澆水、別人那邊自己看得到；同一格同時種只算一個；種子、倉庫、食譜、日誌、清單、換裝打得開。
import { account, befriend, done, sleep } from './kit.mjs';
import { F, audits, back, check, clean, go, guard, more, panel, poll, rows, start, tap, until, view } from './m13-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); guard('m9-farm', a, b); await start([a, {}], [b, { width: 820, height: 1180, reduced: true }]);
const get = (k) => rows(a, room, 'farm', k), planted = async () => (await get('plot')).filter((x) => x.data.c), cell = (f, i) => f.locator('.farm-cell').nth(i);

// ---- 翻土 ----
const [A, B] = await Promise.all([go(a, room, 'farm'), go(b, room, 'farm')]); await audits(a, '空地'); await Promise.all([tap(view(A), '翻土'), tap(view(B), '翻土')]); await poll('田開好了', async () => (await get('farm')).length > 0); await sleep(1200); check((await get('farm')).length === 1, '同時翻土，只有一塊田');
for (const f of [A, B]) await until(f, '看得到格子', () => document.querySelectorAll('.farm-cell').length > 3); await audits(a, '剛翻好的田'); await audits(b, '寬畫面，剛翻好的田');

// ---- 種：點一格空的，挑一包 ----
await cell(A, 0).click(); await A.waitForSelector('.farm-seeds button'); await sleep(500); await audits(a, '挑種子'); await a.shot('m9-farm-seeds'); await A.locator('.farm-seeds button').first().click(); await poll('甲種了一格', async () => (await planted()).length === 1); await until(B, '乙那邊看得到種了什麼', () => !/空的/.test(document.querySelector('.farm-cell')?.getAttribute('aria-label') || '空的')); await sleep(800); await audits(a, '拿著種子');

// ---- 同一格兩個人同時種 ----
await cell(B, 1).click(); await B.waitForSelector('.farm-seeds button'); await sleep(500); await audits(b, '寬畫面，挑種子'); await B.locator('.farm-seeds button').nth(1).click(); await poll('乙也種了一格', async () => (await planted()).length === 2); await sleep(600);
await Promise.all([cell(A, 2).click(), cell(B, 2).click()]); await poll('第三格種好了', async () => (await planted()).length === 3); await sleep(1500); const p3 = await planted(); check(p3.length === 3 && new Set(p3.map((x) => x.pos)).size === 3, '同一格同時種，只算一個', p3.map((x) => x.pos));

// ---- 澆水 ----
const stop = view(A).locator('.farm-dock.sow button').last(); if (await stop.count()) await stop.click(); await sleep(400); const water = view(A).getByRole('button', { name: /^澆水/ }); if (await water.count()) { const t0 = Date.now() - 60000; await water.first().click(); await poll('三格都澆到了', async () => (await planted()).every((x) => x.data.w > t0)); await water.first().waitFor({ state: 'detached' }); } else console.log('  正在下雪，田是濕的，不用澆');
await sleep(2500); await a.shot('m9-farm-home'); await b.shot('m9-farm-home-wide'); await audits(a, '種了東西的田'); await audits(b, '寬畫面，種了東西的田'); check(/小滿|我/.test(await view(B).locator('.farm-talk').innerText()), '今天誰做了什麼寫得出來');

// ---- 牌子、倉庫、食譜、日誌、清單、換裝 ----
await cell(A, 0).click(); await A.waitForSelector('.farm-tag'); await sleep(500); await audits(a, '田裡的牌子'); await a.shot('m9-farm-tag'); await panel(A).getByRole('button', { name: '關閉' }).click(); await sleep(400);
for (const n of ['倉庫', '食譜', '日誌']) { const v0 = await A.locator('.so-view, .so-sheet').count(); await view(A).locator('.farm-dock button').filter({ hasText: n }).click(); await poll(n + '打開了', async () => (await A.locator('.so-view, .so-sheet').count()) > v0); await sleep(600); await audits(a, n); await a.shot('m9-farm-' + n); if (await A.locator('.so-sheet').count()) { await panel(A).getByRole('button', { name: '關閉' }).click(); await sleep(400); } else await back(A); }
await more(A, '用清單照顧'); await sleep(600); await audits(a, '清單'); if (await A.locator('.so-sheet').count()) { await panel(A).getByRole('button', { name: '關閉' }).click(); await sleep(400); } else await back(A);
await more(A, '我在田裡的樣子'); await sleep(600); await audits(a, '換裝'); await a.shot('m9-farm-dress');
clean(a, b); await done();

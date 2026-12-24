// 共同坑單：排一起補的時間（進共同日程、停一次往後延）、幾個書架、抽一部。
import { account, befriend, done, sleep } from './kit.mjs';
import { F, audits, back, check, clean, go, guard, key, mark, more, panel, poll, put, rows, start, tap, until, view } from './m13-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); guard('m13-plan', a, b); await start([a, {}], [b, { width: 820, height: 1180 }]);
const work = async (t) => (await rows(a, room, 'library', 'work')).find((x) => x.title === t);
const one = await put(a, room, 'library', 'work', { title: '葬送的芙莉蓮', data: { kind: 'anime', total: 28 } }); for (const [x, p] of [[a, 8], [b, 1]]) await x.rpc('mini_mark', { p_id: one.id, p_kind: 'mine', p_value: { s: 'doing', p } }); const [A, B] = await Promise.all([a, b].map((x) => go(x, room, 'library', one.id)));

// ---- 一起補：每週五兩集，進共同日程 ----
await view(A).locator('.library-plan0').click(); await until(A, '預設每週五兩集', () => /每週五/.test(document.querySelector('.library-sum')?.textContent || '')); await panel(A).locator('input[type="date"]').fill(key()); await sleep(300); await audits(a, '排一起補的時間'); await tap(panel(A), '排進去');
const ev = await poll('共同日程有這一筆', async () => (await rows(b, room, 'calendar', 'event')).find((x) => x.title === '一起補《葬送的芙莉蓮》')); check(ev.data.repeat === 'week' && new Date(ev.data.start).getDay() === 5 && ev.data.stop, '每週五重複，補完那天停'); await until(B, '對方的頁面自己有時間表', () => !!document.querySelector('.so-view:last-of-type .library-days li'));
const p = (await work('葬送的芙莉蓮')).data.plan; check(p.n === 2 && p.d.join() === '5' && p.base === 1, '從看得比較少的人那裡接著排', p);
await view(A).locator('.library-days .d').first().click(); await A.getByRole('menuitem', { name: '這次先停，往後延' }).click(); const skip = await poll('停一次，後面往後延', async () => (await work('葬送的芙莉蓮')).data.plan.skip); await poll('日程那一次也拿掉', async () => (await rows(a, room, 'calendar', 'event')).find((x) => x.id === ev.id)?.data['x' + skip[0]] === 1); await audits(a, '排好之後'); await b.shot('m13-work-wide');

// ---- 智慧書架、抽一部 ----
await put(a, room, 'library', 'work', { title: '來自深淵', data: { kind: 'anime', total: 13 } }); const w2 = await put(b, room, 'library', 'work', { title: '乒乓', data: { kind: 'anime', total: 11 } }); for (const x of [a, b]) await x.rpc('mini_mark', { p_id: w2.id, p_kind: 'want', p_value: true });
const w3 = await put(a, room, 'library', 'work', { title: '蟲師', data: { kind: 'anime', total: 26 } }); await a.rpc('mini_mark', { p_id: w3.id, p_kind: 'mine', p_value: { s: 'done', p: 26, r: 10, d: key(-30) } });
await go(a, room, 'library'); await until(A, '三個書架都算對了', () => { const t = [...document.querySelectorAll('.library-index .so-chips button')].map((x) => x.textContent.replace(/\s/g, '')); return ['只有我看過1', '都沒看過2'].every((k) => t.includes(k)) && t.some((k) => /^(都想看|大家都想看)1$/.test(k)); });
await view(A).getByRole('radio', { name: /^都沒看過/ }).click(); await until(A, '只剩都沒看過的', () => document.querySelectorAll('.library-row').length === 2); await audits(a, '有幾部的坑單'); await a.shot('m13-main');
await more(A, '抽一部'); await tap(panel(A), '抽'); await until(A, '抽到還沒看的', () => /來自深淵|乒乓/.test(document.querySelector('.so-sheet')?.textContent || '')); await sleep(400); await audits(a, '抽一部'); await tap(panel(A), '就挖這部'); await A.waitForSelector('.so-view:last-of-type .library-dig'); clean(a, b); await done();

// 共同寵物：兩個人養一隻。同時帶回家只會有一隻、名字兩個人說的一樣才定、照顧了另一邊自己看得到、日記／成長／佈置／清單打得開，送走接得回來。
import { account, befriend, done, sleep } from './kit.mjs';
import { F, audits, back, check, clean, go, guard, more, panel, poll, rows, start, tap, until, view } from './m13-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); guard('m9', a, b); await start([a, {}], [b, { width: 820, height: 1180, reduced: true }]);
const pets = () => rows(a, room, 'pet', 'pet'), cares = async (who) => (await rows(a, room, 'pet', 'care')).filter((x) => x.author === who.me.id), has = (f, what, s) => until(f, what, (t) => [...document.querySelectorAll('.so-view')].at(-1)?.innerText.includes(t), s);

// ---- 圖鑑、挑一隻 ----
const [A, B] = await Promise.all([go(a, room, 'pet'), go(b, room, 'pet')]); await audits(a, '圖鑑'); await audits(b, '寬畫面，圖鑑');
for (const f of [A, B]) await view(f).locator('.figs button').filter({ hasText: '貓' }).click();
await A.waitForSelector('.pet-pick .pet-coats'); await audits(a, '挑一隻'); await view(A).getByRole('radio').nth(1).click(); await until(A, '換得了毛色', () => document.querySelectorAll('.pet-coats [role=radio]')[1]?.getAttribute('aria-checked') === 'true'); await view(A).getByRole('tab', { name: '長大以後' }).click(); await a.shot('m9-pick');

// ---- 同時按帶回家：只有一隻 ----
await Promise.all([tap(view(A), '帶牠回家'), tap(view(B), '帶牠回家')]); await poll('帶回來了', async () => (await pets()).length > 0); await sleep(1800); check((await pets()).length === 1, '同時帶回家，只有一隻', (await pets()).length);
const name = async (f, t) => { if (!await f.locator('.so-sheet, .so-dialog').count()) await more(f, /取名字|換名字/); const box = f.locator('input:visible').last(); await box.waitFor(); await box.fill(t); await f.getByRole('button', { name: '就這個' }).click(); };

// ---- 名字：兩個人說的一樣才定 ----
await name(A, '年糕'); await has(B, '乙看得到甲想的名字', '年糕'); check(!(await pets())[0].title, '一個人說的不算'); await audits(a, '名字還沒定'); await name(B, '年糕'); await until(A, '說的一樣，名字定了', () => document.querySelector('.pet-head h2')?.textContent === '年糕'); await poll('伺服器上也是年糕', async () => (await pets())[0].title === '年糕');

// ---- 照顧：另一邊自己看得到 ----
await view(A).locator('.pet-rack button').first().click(); await poll('甲餵的有記下來', async () => (await cares(a)).length === 1); await has(B, '乙那邊寫著誰餵的', '小滿'); await sleep(3500); await audits(a, '養了一隻'); await audits(b, '寬畫面，養了一隻'); await a.shot('m9-home'); await b.shot('m9-home-wide');
await view(A).locator('.pet-rack button').first().click(); await sleep(1500); check((await cares(a)).length === 1, '剛吃飽再餵一次，不會多記');
const play = view(B).locator('.pet-rack button').nth(2); await play.click(); await sleep(400); const tray = view(B).locator('.pet-tray button'); if (await tray.count()) await tray.first().click(); await poll('乙陪玩也記下來', async () => (await cares(b)).length >= 1);

// ---- 日記、成長、佈置、清單 ----
for (const [label, cls] of [['日記', 'pet-pages'], ['成長', 'chart'], ['佈置', '']]) { await view(A).locator('.so-body button').filter({ hasText: label }).last().click(); await until(A, label + '打開了', (t) => [...document.querySelectorAll('.so-view')].at(-1)?.innerText.slice(0, 30).includes(t), label); if (cls) check(await view(A).locator('.' + cls).count() > 0, label + '有內容'); await sleep(500);
  if (cls === 'chart') check(await view(A).locator('.chart svg').evaluate((s) => s.namespaceURI.endsWith('svg') && !!s.querySelector('path.line')?.getAttribute('d') && s.querySelectorAll('text').length > 4 && s.querySelector('circle.dot').getBoundingClientRect().width > 4), '成長的線畫得出來'); await audits(a, label); await a.shot('m9-' + label); await back(A); }
await more(A, '用清單照顧'); await sleep(500); await audits(a, '清單'); await back(A);

// ---- 送走，再接回來 ----
const lead = (await a.rpc('room', { p_room: room }).catch(() => null)); void lead; await view(A).getByRole('button', { name: '更多' }).click(); const bye = A.getByRole('menuitem', { name: '幫牠找新家' });
if (await bye.count()) { await bye.click(); await A.getByRole('button', { name: '送牠去' }).click(); await until(B, '乙那邊也知道牠走了', () => !!document.querySelector('.pet-home .figs')); await A.getByRole('button', { name: '接回來' }).click(); await until(B, '接回來，兩邊都在', () => document.querySelector('.pet-head h2')?.textContent === '年糕'); } else { console.log('  沒有「幫牠找新家」'); await a.p.keyboard.press('Escape'); }
clean(a, b); await done();

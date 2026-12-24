// 交換片單：兩邊都放好了才拆得開；拆開以前，對方的裝置上什麼都沒有。拆開之後蓋章，寫的人那邊自己看到。
import { account, befriend, sleep, done } from './kit.mjs';
import { F, top, panel, button, check, until, sees, start, go, back, more, items, never, clean, refused, put, guard, fine } from './m14-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); await Promise.all([start(a), start(b)]); guard('m14-swap', a, b);
const rows = (kind) => items(a, room, 'swap', kind), line = (x, i) => top(x).locator('.swap-card.edit li').nth(i);

// ---- 開一輪 ----
await Promise.all([go(a, room, 'swap'), go(b, room, 'swap')]); await button(a, /寫第一行/).click(); await sleep(400); await clean(a, '開一輪', { tones: ['mist'] });
await panel(a).getByRole('button', { name: '冬天看的' }).or(panel(a).getByRole('radio', { name: '冬天看的' })).first().click(); await panel(a).getByRole('button', { name: '開始' }).click(); await sees(a, '各寫一份給對方'); await sees(b, '冬天看的', '對方的袋子上自己多了一行'); await sees(b, '等你寫');

// ---- 我先寫好 ----
await button(a, '寫我的片單').click(); await sleep(450); await line(a, 0).locator('input').fill('葬送的芙莉蓮'); await line(a, 0).locator('textarea').fill('前四話當成一部電影看完。'); await line(a, 0).locator('input').press('Enter');
await until('按換行就多一樣', async () => (await top(a).locator('.swap-card.edit li').count()) === 2); await line(a, 1).locator('input').fill('番茄蛋花麵'); await line(a, 1).getByRole('button', { name: /換一種/ }).click(); await F(a).getByRole('menuitem', { name: '菜' }).click(); await sleep(250); await top(a).getByLabel('寫在最後').fill('先看再煮。');
await clean(a, '寫片單', { tones: ['mist'] }); await button(a, '放進袋子').click(); await sees(a, '兩邊都還看不到裡面寫什麼', '放好了，等對方'); await sees(b, '小滿放好了，等你', '對方看得到我放好了');
await sleep(500); await never(b, ['葬送的芙莉蓮', '番茄蛋花麵', '先看再煮'], '寫了什麼沒有送到對方的裝置上');

// ---- 對方寫到一半離開，回來還在；放進去就能拆 ----
await top(b).getByRole('button', { name: /冬天看的/ }).click(); await sees(b, '小滿已經放好了'); await button(b, '寫我的片單').click(); await sleep(450); await line(b, 0).locator('input').fill('海街日記'); await sleep(1100); await back(b); await sees(b, '接著寫（放了 1 樣）', '寫到一半的還在'); await button(b, /接著寫/).click(); await sleep(450); check((await line(b, 0).locator('input').inputValue()) === '海街日記', '接著寫的時候字還在');
await button(b, '放進袋子').click(); for (const x of [a, b]) await sees(x, '兩個袋子都到了', x.nick + '那邊：兩個袋子都到了');
await button(a, '拆開').click(); await sees(a, '海街日記', '拆開就看得到對方寫的'); await button(b, '拆開').click(); await sees(b, '葬送的芙莉蓮'); await sees(b, '先看再煮。');
const mine = (await rows('pick')).find((x) => x.author === a.me.id); await refused(put(a, room, 'swap', 'pick', { data: { items: [{ k: 'work', t: '換一部' }] } }, mine.id, mine.ver), '拆開之後就不能再改');

// ---- 看完蓋章，寫的人那邊自己看到 ----
await button(a, '我寫的').or(top(a).getByRole('tab', { name: '我寫的' })).first().click(); await sees(a, '還沒動'); await top(b).getByRole('button', { name: /蓋章：葬送的芙莉蓮/ }).click(); await sleep(350); await panel(b).getByRole('radio', { name: '哭了' }).click(); await panel(b).getByLabel('留一句').fill('第四話的雪。'); await panel(b).getByRole('button', { name: '蓋章' }).click();
await sees(a, '哭了，第四話的雪。', '蓋的章和那句話自己出現在寫的人那邊'); check((await top(a).locator('.swap-seal').count()) === 1, '蓋了一顆章'); await button(b, /說謝謝/).click(); await sees(a, '蘇柚說謝謝。'); await clean(a, '拆開之後', { sizes: [[390, 844], [820, 1180]] });
await back(a); await until('拆過的那一行劃掉了', async () => (await top(a).locator('.swap-x').count()) === 1); await sees(a, '再換一次'); await clean(a, '袋子');

// ---- 斷線的時候按，連上之後再按一次就好 ----
await button(a, /再換一次/).last().click(); await sleep(350); await a.ctx.setOffline(true); await panel(a).getByRole('button', { name: '開始' }).click(); await until('斷線的時候說得清楚', async () => /網路|連線|連上/.test(await F(a).locator('.so-toast').innerText()), 15000); await a.ctx.setOffline(false); await sleep(300); await panel(a).getByRole('button', { name: '開始' }).click(); await sees(b, '說過謝謝了', '對方還在看上一輪', 3000); await until('伺服器上剛好兩輪', async () => (await rows('round')).length === 2);
await more(a, '收掉這一輪'); await panel(a).getByRole('button', { name: '收掉' }).click(); await until('收掉之後剩一輪', async () => (await rows('round')).length === 1);
fine(a, b); await done(); process.exit(0);

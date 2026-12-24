// 作品討論室：兩個人看到不同的地方。寫在後面的東西，從頭到尾都沒有送到還沒看到那裡的裝置上；看到了才打得開，兩邊自己更新。
import { account, befriend, sleep, done } from './kit.mjs';
import { F, top, panel, button, check, until, sees, start, go, back, more, put, items, never, clean, refused, guard, fine } from './m14-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); await Promise.all([start(a), start(b)]); guard('m14', a, b);
const SECRET = '海德死前的那個擁抱', LINE = '人類的壽命太短了', posts = () => items(a, room, 'talk', 'post');
const write = async (x, text) => { await top(x).getByLabel('寫一則', { exact: true }).last().fill(text); await sleep(120); await top(x).getByRole('button', { name: '送出' }).last().click(); };

// ---- 放一本上來：對方的架上自己出現 ----
await Promise.all([go(a, room, 'talk'), go(b, room, 'talk')]); await button(a, '放第一本上來').click(); await sleep(400);
await panel(a).getByLabel('書名').fill('葬送的芙莉蓮'); await panel(a).getByLabel('一共幾話').fill('28'); await panel(a).getByLabel('我看到第幾話').fill('3'); await panel(a).getByRole('button', { name: '放上來' }).click();
await sees(a, '看完第 4 話', '開好了，進度是第 3 話'); await sees(b, '葬送的芙莉蓮', '對方的架上自己出現這一本');
await top(b).getByRole('button', { name: /葬送的芙莉蓮/ }).first().click(); await sees(b, '看完第 1 話'); await button(b, '看完第 1 話').click(); await sees(b, '看完第 2 話', '對方標到第 1 話');
await until('我這邊看得到對方的書籤移動了', async () => (await items(a, room, 'talk', 'topic'))[0].marks.some((m) => m.p === b.me.id && m.v.u === 1));

// ---- 寫在第 3 話：對方只知道有一則 ----
await button(a, '寫一則').click(); await sees(a, '第三話'); await top(a).getByLabel('寫一則', { exact: true }).last().fill(SECRET + '。'); await sees(a, '還沒看到第 3 話，這則會先摺起來', '寫之前就提醒對方還沒看到'); await top(a).getByRole('button', { name: '送出' }).last().click(); await sees(a, SECRET);
await sees(b, '第 2 話之後還有 1 則', '對方看得到後面有一則'); await sleep(600); await never(b, [SECRET], '內容沒有送到對方的裝置上');
const p1 = (await posts())[0]; check(!(await b.rpc('talk_open', { p_ids: [p1.id] })).posts.length, '直接跟伺服器要也要不到'); await refused(b.rpc('talk_like', { p_id: p1.id, p_value: 'same' }), '還沒看到的不能圈記號');

// ---- 看到那裡就打開：裁、讀、圈記號、回覆 ----
await button(b, '看完第 2 話').click(); await sees(b, '看完第 3 話'); await never(b, [SECRET], '看到第 2 話，第 3 話的還是沒有送來'); await button(b, '看完第 3 話').click(); await sees(b, '看完第 4 話'); await sees(b, SECRET, '看到第 3 話，目次上就讀得到了');
await top(b).getByRole('button', { name: /第三話/ }).first().click(); await sees(b, '也看到這裡了'); await top(b).getByRole('button', { name: '圈一個記號' }).click(); await top(b).getByRole('button', { name: '哭了' }).click(); await until('我這邊自己看到對方圈的記號', async () => (await top(a).getByRole('button', { name: /哭了，蘇柚/ }).count()) + (await top(a).locator('.talk-mk', { hasText: '哭了' }).count()) > 0);
await top(b).getByRole('button', { name: '回覆', exact: true }).first().click(); await write(b, '我停在那裡很久。'); await sees(a, '我停在那裡很久。', '回覆自己出現在對方那邊');
await Promise.all([write(a, '同一秒寫的甲'), write(b, '同一秒寫的乙')]); for (const x of [a, b]) for (const t of ['甲', '乙']) await sees(x, '同一秒寫的' + t);
check((await posts()).length === 4, '伺服器上剛好四則，沒有重複');

// ---- 猜測：寫下來、對答案 ----
await top(a).getByRole('button', { name: '加圖片、台詞、時間' }).last().click(); await F(a).getByRole('menuitem', { name: /寫成猜測/ }).click(); await write(a, '費倫會比修塔爾克先哭。'); await until('對方看到猜測', async () => (await top(b).locator('.talk-post.th').count()) === 1);
await top(b).getByRole('button', { name: '對答案' }).click(); await sleep(400); await panel(b).getByRole('radio', { name: '猜中了' }).click(); await panel(b).getByRole('button', { name: '蓋章' }).click(); await sees(a, '猜中了', '章蓋在對方那邊的猜測上');
await top(a).getByRole('button', { name: '加圖片、台詞、時間' }).last().click(); await F(a).getByRole('menuitem', { name: /抄一句台詞/ }).click(); await F(a).locator('#so-ask').fill('「' + LINE + '」'); await panel(a).getByRole('button', { name: '儲存' }).click(); await sleep(350); await top(a).getByRole('button', { name: '送出' }).last().click(); await sees(b, LINE, '台詞不用自己打引號');

// ---- 斷線：寫的字不會不見 ----
await b.ctx.setOffline(true); await write(b, '網路斷掉的時候寫的'); await until('送不出去就把字還給你', async () => (await top(b).getByLabel('寫一則', { exact: true }).last().inputValue()) === '網路斷掉的時候寫的', 20000); await b.ctx.setOffline(false); await sleep(300); await top(b).getByRole('button', { name: '送出' }).last().click(); await sees(a, '網路斷掉的時候寫的', '連上之後再送，對方就收到');
// 寫到一半離開，回來還在
await top(b).getByLabel('寫一則', { exact: true }).last().fill('寫到一半'); await sleep(1700); await back(b); await top(b).getByRole('button', { name: /第三話/ }).first().click(); await until('寫到一半的還在', async () => (await top(b).getByLabel('寫一則', { exact: true }).last().inputValue()) === '寫到一半'); await top(b).getByLabel('寫一則', { exact: true }).last().fill('');

// ---- 收掉、放回來 ----
await clean(a, '第三話'); await back(a); await clean(a, '目次'); await more(a, '收掉這一本'); await panel(a).getByRole('button', { name: '收掉' }).click(); await sees(b, '這一本已經收掉了', '對方正在看的那一頁也收掉了'); await F(a).locator('.so-toast').getByRole('button', { name: '放回來' }).click(); await sees(b, SECRET, '放回來，對方那邊也回來了');
void put; fine(a, b); await done(); process.exit(0);

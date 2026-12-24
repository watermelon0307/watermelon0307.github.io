// 年度榜單：大家提名，各自投票；開票之前誰都拿不到別人的票，開票之後每個人自己拆信封，最後印成海報。
import { account, befriend, sleep, done } from './kit.mjs';
import { F, top, panel, button, check, until, sees, start, go, back, more, items, put, clean, refused, guard, fine } from './m14-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); await Promise.all([start(a), start(b)]); guard('m14-rank', a, b);
const rows = (kind) => items(a, room, 'ranking', kind), nominate = async (x, t) => { await top(x).getByRole('textbox', { name: '再提名一個' }).fill(t); await button(x, '提名').click(); }, pickOne = (x, t) => top(x).locator('.ranking-ballot .pk', { hasText: t }).click();

// ---- 開一份：挑一套、去掉幾個、自己加一個 ----
await Promise.all([go(a, room, 'ranking'), go(b, room, 'ranking')]); await clean(a, '還沒有榜單', { tones: ['mist'] }); await button(a, '開一份榜單').last().click(); await sleep(450); await panel(a).getByRole('radio', { name: '吃喝' }).click(); await sleep(150);
for (const t of ['最好喝的一杯', '年度宵夜', '貴但值得', '自己煮得最好的一道', '不會再去的']) await panel(a).getByRole('checkbox', { name: t }).click(); await panel(a).getByLabel('自己想一個獎項').fill('一起吃過最好的'); await panel(a).getByRole('button', { name: '加上' }).click(); await clean(a, '開一份榜單'); await panel(a).getByRole('button', { name: '開始提名' }).click();
await sees(a, '三個獎項'); await until('獎項照挑的順序存好', async () => (await rows('award')).sort((x, y) => x.pos - y.pos).map((x) => x.title).join() === '年度餐廳,年度早餐,一起吃過最好的'); await until('對方那邊自己出現', async () => (await top(b).locator('.ranking-top').count()) === 1); await top(b).locator('.ranking-top').click(); await sees(b, '年度餐廳');

// ---- 提名：兩個人同時 ----
for (const x of [a, b]) await top(x).getByRole('button', { name: /年度餐廳/ }).click(); await sleep(450); await Promise.all([nominate(a, '巷口麵店'), nominate(b, '老張牛肉麵')]); for (const x of [a, b]) for (const t of ['巷口麵店', '老張牛肉麵']) await sees(x, t); await nominate(b, '阿婆飯糰'); await sees(a, '阿婆飯糰'); await nominate(a, '阿婆飯糰'); await until('重複的提名會說', async () => /有了|已經/.test(await F(a).locator('.so-toast').innerText())); check((await rows('nominee')).length === 3, '沒有重複的提名');

// ---- 投票：依序蓋章，可以改；對方只知道投了沒 ----
await pickOne(a, '老張牛肉麵'); await pickOne(a, '巷口麵店'); check((await top(a).locator('.ranking-ballot .ranking-chop').count()) === 2, '蓋了兩顆章'); await clean(a, '選票'); await button(a, '投進票箱').click(); await sees(a, '投進去了'); await sees(b, '小滿', '對方看得到提名的人');
await pickOne(b, '老張牛肉麵'); await button(b, '投進票箱').click(); await sees(b, '投進去了'); const [y] = await rows('year'), idOf = async (t) => (await rows('nominee')).find((x) => x.title === t).id, mine = async (x) => Object.values((await x.rpc('ranking', { p_id: y.id })).mine).flat(); check((await mine(a)).join() === [await idOf('老張牛肉麵'), await idOf('巷口麵店')].join(), '票上的順序就是蓋章的順序');
const heard = (await Promise.all(b.heard)).join('\n'); check(!/"tally"\s*:\s*\{/.test(heard) && !/"top"\s*:\s*\[/.test(heard.replaceAll(/"mine"\s*:\s*\{[^}]*\}/g, '')), '開票之前，結果沒有送到任何人的裝置'); const theirs = await b.rpc('ranking', { p_id: y.id }); check(Object.values(theirs.mine).flat().length === 1 && theirs.tally == null && theirs.ballots == null, '問伺服器也只拿得到自己的票'); check((await items(b, room, 'ranking', 'ballot')).every((x) => !x.data?.top), '選票裡沒有寫投了誰');
await button(a, '改一下').click(); await pickOne(a, '巷口麵店'); await button(a, '改投這張').click(); await sees(a, '投進去了'); check((await mine(a)).join() === await idOf('老張牛肉麵'), '改投之後，伺服器上只剩那一個'); check((await rows('ballot')).filter((x) => x.author === a.me.id).length === 1, '改投還是同一張票');
const awards = await rows('award'); await put(b, room, 'ranking', 'nominee', { parent: awards[1].id, title: '永和豆漿' }); await put(b, room, 'ranking', 'nominee', { parent: awards[2].id, title: '兩個人的火鍋' }); await sees(a, '下一項：年度早餐'); await button(a, /下一項/).click(); await sleep(400); await pickOne(a, '永和豆漿'); await button(a, '投進票箱').click(); await sees(a, '投進去了');

// ---- 開票：對方那邊自己開好，一個信封一個信封拆 ----
await back(a); await more(a, '現在就開票'); await panel(a).getByRole('button', { name: '開票' }).click(); await sees(a, '票都開好了'); await back(b); await sees(b, '票都開好了', '對方那邊自己開好了'); await clean(b, '等著頒獎'); await refused(put(b, room, 'ranking', 'nominee', { parent: awards[0].id, title: '太晚了' }), '開票之後不能再提名');
await button(b, '開始頒獎').last().click(); await sleep(400); await button(b, '拆開').click(); await sees(b, '老張牛肉麵', '第一個信封'); await sleep(900); await sees(b, '個人投了它'); await clean(b, '頒獎', { sizes: [[390, 844], [820, 1180]] }); await button(b, '下一項').click(); await sleep(480); await button(b, '拆開').click(); await sees(b, '永和豆漿'); await sleep(480); await button(b, '印成海報').click();
await until('海報印好了', async () => (await top(b).locator('.ranking-ps section').count()) === 2); await clean(b, '海報'); await button(b, '存起來、傳出去').click(); await until('圖片做得出來', async () => await F(b).evaluate(() => { const c = document.querySelector('.mp-shown canvas'); return !!c && c.width >= 1000; }), 30000); await panel(b).getByRole('button', { name: /傳圖片到聊天/ }).click(); await until('海報傳到聊天裡了', async () => (await a.rpc('messages', { p_room: room })).messages.some((m) => m.kind === 'image'));

// ---- 結果頁：從缺、每個人的票 ----
await button(a, '先不要，直接看結果').click(); await sees(a, '從缺', '沒有人投的那一項從缺'); await clean(a, '結果', { sizes: [[390, 844], [820, 1180]] }); await top(a).getByRole('button', { name: /年度餐廳/ }).click(); await sees(a, '每個人的票', '說好公開的，開票之後看得到'); await clean(a, '一個獎項');
fine(a, b); await done(); process.exit(0);

// 群組的交換片單：報名、抽籤、只知道自己抽到誰；有人退出、期限到了都接得下去。被移出群組的人看不到。
import { account, befriend, sleep, done } from './kit.mjs';
import { F, top, panel, button, check, until, sees, start, go, items, mark, put, clean, refused, guard, fine } from './m14-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), c = await account('阿哲'), d = await account('Haru'); for (const x of [b, c, d]) await befriend(a, x);
const room = (await a.rpc('group_create', { p_name: '每月一次', p_ids: [b.me.id, c.me.id, d.me.id] })).room; await Promise.all([start(a), start(b)]); guard('m14-draw', a, b);
const rounds = () => items(a, room, 'swap', 'round'), who = { [a.me.id]: '小滿', [b.me.id]: '蘇柚', [c.me.id]: '阿哲', [d.me.id]: 'Haru' }, list = (t) => ({ data: { items: [{ k: 'song', t }] } });

// ---- 報名 ----
await Promise.all([go(a, room, 'swap'), go(b, room, 'swap')]); await button(a, /寫第一行/).click(); await sleep(400); await panel(a).getByLabel('這次的題目').fill('深夜一個人聽'); await panel(a).getByRole('radio', { name: /抽籤/ }).click(); await panel(a).getByRole('button', { name: '開始' }).click(); await sees(a, '還差 2 個人', '發起的人自動報名，還差兩個');
await sees(b, '你還沒', '對方那邊自己出現這一輪'); await top(b).getByRole('button', { name: /深夜一個人聽/ }).click(); await button(b, '我也要換').click(); await sees(a, '還差 1 個人'); const r = (await rounds())[0]; await mark(c, r.id, 'join'); await until('湊到三個人就能抽', async () => await button(a, '抽籤').isEnabled()); await clean(a, '報名的袋子');

// ---- 抽籤：一次抽好，每個人只問得到自己的 ----
await button(a, '抽籤').click(); await sleep(350); await panel(a).getByRole('button', { name: '抽籤' }).click(); await sees(b, '你抽到的人', '對方那邊自己出現紙條');
const to = {}; for (const x of [a, b, c]) to[x.me.id] = (await x.rpc('swap_to', { p_id: r.id })).to; check(Object.entries(to).every(([k, v]) => v && v !== k) && new Set(Object.values(to)).size === 3, '每個人都抽到別人，沒有重複'); check((await d.rpc('swap_to', { p_id: r.id })).to == null, '沒報名的人沒有抽到誰');
for (const x of [a, b]) check(!(await Promise.all(x.heard)).join('\n').includes('"ring"'), x.nick + '的裝置上沒有整份名單'); const again = await a.rpc('swap_draw', { p_id: r.id }); check(again.to === to[a.me.id], '再抽一次也是同一個結果');
await button(b, /打開紙條/).click(); await sees(b, who[to[b.me.id]], '打開紙條，是伺服器說的那個人'); await sees(b, '只有你看得到'); await sleep(300); await clean(b, '紙條', { sizes: [[390, 844], [820, 1180]] });

// ---- 各自寫；到齊就一起拆 ----
await button(b, /^寫給/).click(); await sleep(450); await top(b).locator('.swap-card.edit li input').first().fill('夜曲'); await button(b, '放進袋子').click(); await sees(b, '還差 2 個人'); await put(c, room, 'swap', 'pick', { parent: r.id, ...list('晴る') }); await sees(b, '還差 1 個人', '別人放好了，這邊自己更新');
check(!(await Promise.all(b.heard)).join('\n').includes('晴る'), '還沒到齊，別人的清單沒有送來'); await put(a, room, 'swap', 'pick', { parent: r.id, ...list('月光') }); for (const x of [a, b]) await sees(x, '每一份都到了', x.nick + '那邊：都到了');
await button(b, '拆開').click(); const giver = Object.keys(to).find((k) => to[k] === b.me.id); await sees(b, { [a.me.id]: '月光', [c.me.id]: '晴る' }[giver], '拿到的是抽到自己的那個人寫的'); await top(b).getByRole('tab', { name: '誰寫給誰' }).click(); await until('誰寫給誰，三行都在', async () => (await top(b).locator('.swap-ring > *').count()) === 3); await sleep(250); await clean(b, '誰寫給誰');

// ---- 期限到了、有人沒交；寫給大家 ----
const r2 = await put(b, room, 'swap', 'round', { title: '每人一首', data: { mode: 'all', n: 3 }, due: new Date(Date.now() + 9000).toISOString() }); for (const x of [a, c, d]) await mark(x, r2.id, 'join'); await b.rpc('swap_draw', { p_id: r2.id }); await put(a, room, 'swap', 'pick', { parent: r2.id, ...list('小步舞曲') }); await go(b, room, 'swap', r2.id);
await until('時間一到，沒有人按也打得開', async () => await button(b, '拆開').isVisible(), 20000); await button(b, '拆開').click(); await sees(b, '小步舞曲'); await button(b, /補上我/).click(); await sleep(450); await top(b).locator('.swap-card.edit li input').first().fill('遲到的那首'); await button(b, '放進袋子').click(); await until('遲到的還是收得下', async () => (await items(a, room, 'swap', 'pick')).some((x) => x.parent === r2.id && x.data.items?.[0]?.t === '遲到的那首'));

// ---- 被移出群組 ----
await a.rpc('kick', { p_room: room, p_user: b.me.id }); await refused(b.rpc('swap_to', { p_id: r.id }), '離開的人問不到'); await refused(b.rpc('mini', { p_room: room, p_app: 'swap', p_since: 0 }), '離開的人看不到'); void F;
fine(a, b); await done(); process.exit(0);

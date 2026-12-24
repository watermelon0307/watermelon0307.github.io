// 誰是臥底：四個人的群組。每台裝置只拿得到自己的詞；大家都說完才一起打開，都投完才開票；被移出群組的人不再收到東西。
import { account, befriend, sleep, done } from './kit.mjs';
import { F, top, tap, check, until, sees, start, go, items, never, refused, guard, fine, clean, PAD } from './m10-lib.mjs';
const a = await account('一禾'), b = await account('阿哲'), c = await account('小滿'), d = await account('Haru'); for (const x of [b, c, d]) await befriend(a, x);
const made = await a.rpc('group_create', { p_name: '週五桌遊', p_ids: [b.me.id, c.me.id, d.me.id] }), room = typeof made === 'string' ? made : made.room || made.id, all = [a, b, c, d]; await start(a); await start(b); await start(c); guard('m10-spy', a, b, c);
const act = (x, g, w, data = {}) => x.rpc('host_act', { p_id: g, p_turn: crypto.randomUUID(), p_act: w, p_data: data }), say = async (x, words) => { await top(x).locator('#host-in').fill(words); await sleep(60); await tap(x, '送出'); }, game = async () => (await items(a, room, 'host', 'game')).at(-1);

await go(a, room, 'host'); await tap(a, /^六\s*誰是臥底/); await sees(a, '每個人用一句話形容自己的詞'); await tap(a, '開演'); await sees(a, '形容你的詞'); const g = await game(); await Promise.all([go(b, room, 'host', g.id), go(c, room, 'host', g.id)]);
const words = {}; for (const x of all) words[x.me.id] = (await x.rpc('host_peek', { p_id: g.id })).word; const set = [...new Set(Object.values(words))], spy = all.find((x) => all.filter((y) => words[y.me.id] === words[x.me.id]).length === 1); check(set.length === 2 && !!spy, '四個人裡有一個的詞不一樣');
await until('按一下才看得到自己的詞', async () => (await top(b).locator('.host-slip p').innerText()).trim() === '＊＊＊'); await top(b).locator('.host-slip').click(); await until('看到的是自己的詞', async () => (await top(b).locator('.host-slip p').innerText()).trim() === words[b.me.id]);
const hidden = async () => { for (const x of [a, b, c]) await never(x, set.filter((w) => w !== words[x.me.id]).map((w) => '"' + w + '"'), x.nick + '的裝置上沒有別人的詞'); };
await Promise.all([say(a, '早上比較常見'), say(b, '我家樓下就有')]); await sees(a, '等'); await say(c, '小時候不敢碰'); await sleep(500); await hidden(); for (const x of [a, b, c]) check(!(await top(x).innerText()).includes(x === a ? '我家樓下就有' : '早上比較常見'), x.nick + '還看不到別人寫了什麼'); await act(d, g.id, 'say', { say: '最近變貴了' });
for (const x of [a, b, c]) await sees(x, '最近變貴了', '都寫完，' + x.nick + '那邊自己打開'); await sees(a, '誰的詞不一樣');
const folk = all.find((x) => x !== spy), pickOn = async (x, who) => { const l = top(x).locator('.host-votes button'); const n = await l.count(); for (let i = 0; i < n; i++) if ((await l.nth(i).innerText()).startsWith(x === who ? '我' : who.nick)) { await l.nth(i).click(); await tap(x, /^投給/); return; } throw new Error('找不到 ' + who.nick); };
await clean(a, '投票', { sizes: PAD, shot: 'm10-vote' }); for (const x of [a, b, c]) await pickOn(x, x === spy ? folk : spy); await hidden(); await act(d, g.id, 'vote', { who: (d === spy ? folk : spy).me.id });
for (const x of [a, b, c]) await sees(x, '抓到了', x.nick + '那邊自己開票'); await sees(a, set[0]); await sees(a, set[1], '結束以後，每個人的詞都打開了'); await clean(a, '誰是臥底，落幕', { shot: 'm10-spyend' });

// ---- 有人被移出群組：他那邊再也收不到，剩下的人照樣玩 ----
await tap(a, '再來一局'); await tap(a, '開演'); await sees(a, '形容你的詞'); const h = await game(); await go(c, room, 'host', h.id); await a.rpc('kick', { p_room: room, p_user: c.me.id }); await refused(c.rpc('host_peek', { p_id: h.id }), '離開的人連自己的詞都拿不到了'); await say(c, '我還在嗎').catch(() => {}); await until('離開的人送不出去，而且說得清楚', async () => (await F(c).locator('body').innerText()).match(/不在|成員|離開|找不到/)); check(!(await items(a, room, 'host', 'turn')).some((t) => t.body === '我還在嗎'), '沒有寫進群組');
await say(a, '可以吃'); await say(b, '有點甜').catch(async () => { await go(b, room, 'host', h.id); await say(b, '有點甜'); }); await act(d, h.id, 'say', { say: '冬天比較多' }); await sees(a, '冬天比較多', '少了一個人，還是會往下走'); await act(a, h.id, 'end'); await sees(b, '落幕');
fine(a, b, c); await done(); process.exit(0);

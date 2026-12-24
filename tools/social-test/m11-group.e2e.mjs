// 一起聽，三個人的群組：一半的人想跳過才換歌、只有管理者能控制的時候其他人只能放歌和投票、換順序、被移出群組就停。
import assert from 'node:assert/strict';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { TUNE_MS, ear, gap, go, img, item, list, music, put, track, until } from './m11-lib.mjs';
const ok = (t) => console.log('✓ ' + t), F = (x) => x.frame('Mini.html'), tap = (x, name) => F(x).getByRole('button', { name, exact: true }).last().click(), menu = (x, t) => F(x).locator('.so-menu button').filter({ hasText: t }).first().click();
const a = await account('藍瀨', img('aobuta-mai.jpg')), b = await account('小雨', img('aobuta-tomoe.jpg')), c = await account('阿哲'); for (const x of [b, c]) await befriend(a, x); const room = (await a.rpc('group_create', { p_name: '週末去海邊', p_ids: [b.me.id, c.me.id] })).room;
for (const x of [a, b]) { await open(x); await music(x); } const deck = (await a.rpc('deck', { p_room: room })).item.id, on = async () => (await item(a, deck)).data, songs = []; for (const [i, n] of [101, 102, 103, 104].entries()) songs.push(await put([a, b, c, b][i], room, 'music', 'track', { ...track(n), pos: 1024 * (i + 1) }));
for (const x of [a, b]) { await go(x, room, 'music'); await tap(x, '加入一起聽'); } await c.rpc('play', { p_id: deck, p_act: 'here', p_data: {} }); await tap(a, '播放'); const same = (why) => until(async () => { const [p, q] = await Promise.all([ear(a), ear(b)]); return p?.on && q?.on && Math.abs(await gap(a, b)) < .3; }, why, 14000);
await same('三個人一起聽'); assert.equal((await on()).track, songs[0]); ok('群組裡一起聽');

// 跳過：三個人在聽，要兩票
await tap(b, '想跳過'); await F(b).getByText('一半的人想跳過就會換歌').waitFor(); await sleep(500); assert.equal((await on()).track, songs[0], '一票不夠'); await F(a).locator('.music-wm-key', { hasText: '1/2' }).waitFor(); await c.rpc('play', { p_id: deck, p_act: 'skip', p_data: { from: songs[0] } }); await until(async () => (await on()).track === songs[1], '兩票就換'); await same('換到下一首還是同一秒'); assert.equal((await item(a, songs[0])).state, 'played'); ok('兩票才跳過');

// 只有管理者能控制：按鈕按不下去、繞過畫面也不行；放歌和投票照樣可以
await tap(a, '更多'); await menu(a, '播放設定'); await F(a).getByRole('switch').click(); await until(async () => (await on()).who === 'lead', '改好了'); await a.p.keyboard.press('Escape'); await until(async () => F(b).locator('.music-wm-key[aria-label="暫停"]').isDisabled(), '乙的暫停按不下去');
for (const [act, data] of [['pause', {}], ['seek', { pos: 60 }], ['turn', { from: songs[1], to: 'next' }], ['set', { who: 'any' }]]) await assert.rejects(b.rpc('play', { p_id: deck, p_act: act, p_data: data }), /LINK_FORBIDDEN/, act); const mine = await put(b, room, 'music', 'track', { ...track(105), pos: 9000 }); await b.rpc('play', { p_id: deck, p_act: 'skip', p_data: { from: songs[1] } }); assert.equal((await on()).track, songs[1]); ok('只有管理者能控制');
// 甲把乙剛放的那首移到最前面；乙那邊的順序跟著變
await a.rpc('play', { p_id: deck, p_act: 'move', p_data: { id: mine, before: songs[2] } }); await until(async () => (await F(b).locator('.music-stack .music-sp').first().innerText()).includes(track(105).title), '順序變了', 5000); ok('換順序，兩邊一樣');

// 乙被移出群組：聲音停、說清楚，不能再動；甲那邊看不到他
await a.rpc('remove', { p_room: room, p_user: b.me.id }); await until(async () => !(await ear(b))?.on, '乙的聲音停了', 32000); await F(b).getByText('你已經不在這個聊天室').first().waitFor(); await assert.rejects(b.rpc('play', { p_id: deck, p_act: 'here', p_data: {} }), /LINK_FORBIDDEN/); await assert.rejects(b.rpc('deck', { p_room: room }), /LINK_FORBIDDEN/); await until(async () => !/小雨/.test(await F(a).locator('.so-bar-t').last().innerText()), '甲看不到乙了', 9000); assert.equal((await ear(a)).on, true, '甲還在聽'); ok('被移出群組就停'); void TUNE_MS; await list(a, room, 'music');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();

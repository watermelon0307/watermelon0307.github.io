// 一起看：貼一個影片網址，兩個人進場、倒數、同一秒開始；暫停、跳、離開一下、想停一下兩邊都一樣；說的話停在那一秒；散場打分數收進觀影清單。
import assert from 'node:assert/strict';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { eye, films, gap, go, img, item, list, rate, until } from './m11-lib.mjs';
const ok = (t) => console.log('✓ ' + t), F = (x) => x.frame('Mini.html'), tap = (x, name) => F(x).getByRole('button', { name, exact: true }).last().click();
const a = await account('藍瀨', img('aobuta-mai.jpg')), b = await account('小雨', img('aobuta-tomoe.jpg')), room = await befriend(a, b); for (const x of [a, b]) { await open(x); await films(x); }
const same = async (why, most = .3) => { let g = null; await until(async () => { const [x, y] = await Promise.all([eye(a), eye(b)]); if (!x?.on || !y?.on) return false; g = await gap(a, b, eye); return Math.abs(g) < most; }, why, 14000).catch((e) => { throw new Error(e.message + '，差 ' + g); }); return Math.abs(g).toFixed(3); }, still = (why) => until(async () => !(await eye(a)).on && !(await eye(b)).on, why, 4000), over = (x) => F(x).locator('.cinema-h-over');

// 甲貼網址，片名從檔名來；乙在門口看得到，按進場
await go(a, room, 'cinema'); await tap(a, '放一部片'); await F(a).fill('.so-find input', 'https://films.example.com/%E9%9B%A8%E5%A4%9C%E8%A1%8C%E8%88%B9.webm'); await until(async () => (await F(a).locator('[aria-label="片名"]').inputValue()) === '雨夜行船', '片名從網址認出來'); await tap(a, '進放映廳');
await until(async () => (await list(a, room, 'cinema', 'show')).length === 1, '排進去了'); const id = (await list(a, room, 'cinema', 'show'))[0].id, data = async () => (await item(a, id)).data;
await go(b, room, 'cinema'); assert.match(await F(b).locator('.cinema-sign').innerText(), /雨夜行船/); await tap(b, '進場'); await over(a).getByText('小雨也坐好了').waitFor(); ok('兩個人都坐好了');
assert.equal((await eye(a)).on, false, '還沒按開始不會自己播');

// 開始：兩邊都看到倒數，倒數完同時開始
await tap(a, '開始放映'); await Promise.all([a, b].map((x) => F(x).locator('.cinema-leader:not([hidden])').waitFor({ timeout: 4000 }))); assert.equal((await eye(b)).on, false, '倒數的時候還沒開始'); ok('倒數完一起開始，差 ' + await same('一起開始') + ' 秒'); assert.equal(await F(b).locator('.cinema-leader:not([hidden])').count(), 0);

// 乙說一句：甲那邊飄過去，也留在下面；停在那一秒
await F(b).fill('.cinema-h-say input', '這個招牌我上次就想說'); const at = (await eye(b)).t; await F(b).press('.cinema-h-say input', 'Enter'); await F(a).getByText('這個招牌我上次就想說').first().waitFor({ timeout: 4000 }); const note = (await list(a, room, 'cinema', 'note'))[0]; assert.ok(Math.abs(note.pos - at) < 1.5, note.pos + ' / ' + at); ok('說的話停在 ' + note.pos + ' 秒');
for (let i = 0; i < 3; i++) await tap(b, '笑了'); await until(async () => (await list(a, room, 'cinema', 'note')).some((n) => n.data.r === '笑' && n.data.n === 3), '連按三下算一則，記三次'); ok('連按三下笑，只有一則');

// 離開一下：大家停下來等，回來再一起放
await F(a).getByRole('button', { name: '我離開一下，大家等我' }).click(); await over(b).getByText('藍瀨離開一下').waitFor(); await still('兩邊都停'); const p0 = (await data()).pos; assert.ok(Math.abs((await eye(b)).t - p0) < .4, '停在同一格'); await over(a).getByRole('button', { name: '我回來了' }).click(); ok('離開一下、回來，差 ' + await same('回來之後'));

// 只有放映的人能控制：乙只能問；甲看到，按停一下
await tap(a, '更多'); await F(a).locator('.so-menu button').filter({ hasText: '這一場的設定' }).click(); await F(a).getByRole('switch').first().click(); await until(async () => (await data()).who === 'lead', '改好了'); await F(a).locator('.so-sheet [aria-label="關閉"], .so-sheet .so-x').first().click().catch(() => a.p.keyboard.press('Escape'));
await F(b).getByRole('button', { name: '想停一下' }).click(); await F(a).getByText('小雨想停一下').waitFor(); await assert.rejects(b.rpc('play', { p_id: id, p_act: 'pause', p_data: {} }), /LINK_FORBIDDEN/, '繞過畫面也不行'); await F(a).locator('.cinema-h-ask').getByRole('button', { name: '停一下' }).click(); await still('停了'); await tap(a, '播放'); ok('問了才停，差 ' + await same('再接著放'));
await F(a).getByRole('button', { name: '往後十秒' }).click(); await sleep(400); ok('往後十秒，差 ' + await same('跳過去'));

// 乙斷線一下：畫面自己繼續；甲跳到別的地方，乙回來跟上
await b.ctx.setOffline(true); await sleep(500); await F(a).getByRole('button', { name: '往回十秒' }).click(); await sleep(900); assert.equal((await eye(b)).on, true, '斷線的時候畫面不停'); await b.ctx.setOffline(false); ok('斷線回來，差 ' + await same('補上'));

// 散場：兩邊都到片尾；甲打八分，收進觀影清單；乙看得到那一場
await tap(a, '更多'); await F(a).locator('.so-menu button').filter({ hasText: '散場' }).click(); await F(a).locator('.so-sheet, dialog, .so-dialog').getByRole('button', { name: '散場' }).last().click(); for (const x of [a, b]) await F(x).getByRole('slider', { name: '分數' }).waitFor(); await sleep(400); await rate(a, 8); await F(a).getByRole('button', { name: /收進/ }).last().click();
await until(async () => (await list(b, room, 'watch')).some((x) => x.title === '雨夜行船'), '收進觀影清單'); assert.equal((await item(a, id)).state, 'done'); assert.deepEqual((await data()).with.sort(), [a.me.id, b.me.id].sort()); ok('散場、打分數、收進觀影清單');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();

// 一起聽：兩支手機放同一首歌、停在同一秒；一個人按、兩個人都變；走掉的時間會追回來；同時放歌不會少一首；斷線回來會補上。
import assert from 'node:assert/strict';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { ear, gap, go, img, item, list, music, until, TUNE_MS } from './m11-lib.mjs';
const ok = (t) => console.log('✓ ' + t), F = (x) => x.frame('Mini.html'), tap = (x, name) => F(x).getByRole('button', { name, exact: true }).last().click();
const a = await account('藍瀨', img('aobuta-mai.jpg')), b = await account('小雨', img('aobuta-tomoe.jpg')), room = await befriend(a, b);
for (const x of [a, b]) { await open(x); await music(x); }
const same = async (why, most = .3) => { let g; await until(async () => { const [x, y] = await Promise.all([ear(a), ear(b)]); if (!x.on || !y.on) return false; g = await gap(a, b); return Math.abs(g) < most; }, why + '（差 ' + g + ' 秒）', 20000).catch((e) => { throw new Error(e.message + ' 差 ' + g); }); return Math.abs(g).toFixed(3); };
const deck = async () => (await list(a, room, 'music', 'deck'))[0];

// 甲找歌、點了就開始放；乙打開看得到，加入之後從同一秒開始
await go(a, room, 'music'); await tap(a, '放第一首歌'); await F(a).fill('.so-find input', '海風寄來'); await F(a).locator('.music-hit').filter({ hasText: '海風寄來的信' }).first().click();
await until(async () => (await ear(a)).on, '甲那邊開始放'); await until(async () => (await deck())?.data.playing === true, '伺服器上也在放'); await F(a).locator('.so-bar [aria-label="返回"]').last().click();
await go(b, room, 'music'); assert.match(await F(b).locator('.music-wm').innerText(), /加入一起聽/); assert.equal((await ear(b)).on, false, '沒按加入之前不能自己出聲'); await F(b).getByText('藍瀨在聽。加入之後會從同一秒開始。').waitFor();
await tap(b, '加入一起聽'); ok('加入之後差 ' + await same('加入之後同一秒') + ' 秒'); await F(a).locator('.so-bar-t small').last().filter({ hasText: '小雨' }).waitFor();

// 走掉的時間：差一點點用快慢追，差很多直接跳
await F(b).evaluate(async () => { const { listen } = await import('/os/mini/music/player.mjs'); listen.au.currentTime += 1.1; }); await sleep(450);
assert.ok((await ear(b)).rate !== 1, '差一秒用放快放慢追'); ok('差一秒，慢慢追回來，差 ' + await same('追回來')); assert.ok(Math.abs((await ear(b)).rate - 1) < .06);
await F(b).evaluate(async () => { const { listen } = await import('/os/mini/music/player.mjs'); listen.au.currentTime += 9; }); ok('差九秒，直接跳回來，差 ' + await same('跳回來'));

// 乙暫停、跳秒、繼續：甲那邊一樣
await tap(b, '暫停'); await until(async () => !(await ear(a)).on, '甲跟著停', 3000); const stop = (await deck()).data.pos; assert.ok(Math.abs((await ear(a)).t - stop) < .35, '停在同一秒：' + (await ear(a)).t + ' / ' + stop);
await F(b).locator('.music-wm-scrub input[type=range], .music-wm-scrub .so-range').first().evaluate((el) => { el.value = 90; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); });
await until(async () => Math.abs((await ear(a)).t - 90) < 1, '甲跳到一分半'); await tap(a, '播放'); ok('暫停、拉到一分半、再放，差 ' + await same('再放'));

// 這一秒送一句：對方看得到，停在按下去的那一秒
await F(b).click('.music-wm-hot'); await F(b).fill('.music-say input', '這句是你家'); const at = (await ear(b)).t; await F(b).press('.music-say input', 'Enter'); await F(a).locator('.music-ln', { hasText: '這句是你家' }).or(F(a).getByText('這句是你家')).first().waitFor({ timeout: 4000 });
const line = (await list(a, room, 'music', 'line'))[0]; assert.ok(Math.abs(line.pos - at) < 2.5, '記在那一秒：' + line.pos + ' / ' + at); assert.equal(line.parent, (await deck()).data.track); ok('送一句，停在 ' + line.pos + ' 秒');

// 兩個人同時放歌：一首都不少，兩邊看到的順序一樣
for (const [x, q] of [[a, '夜間巴士'], [b, '借你的傘']]) { await tap(x, '放歌'); await F(x).fill('.so-find input', q); await F(x).locator('.music-hit').filter({ hasText: q }).first().waitFor(); }
await Promise.all([[a, '夜間巴士'], [b, '借你的傘']].map(([x, q]) => F(x).locator('.music-hit').filter({ hasText: q }).first().click())); for (const x of [a, b]) await F(x).locator('.so-bar [aria-label="返回"]').last().click();
const names = (x) => F(x).locator('.music-next .music-sp b, .music-next .music-stack b').allInnerTexts(); await until(async () => (await names(a)).length === 2 && (await names(b)).length === 2, '兩首都排進去'); assert.deepEqual(await names(a), await names(b)); ok('同時放歌：' + (await names(a)).join('、'));

// 乙斷線：自己繼續放；這時甲換歌，乙回來之後補上，還是同一秒
await b.ctx.setOffline(true); await sleep(700); assert.equal((await ear(b)).on, true, '斷線了還在放'); await tap(a, '下一首'); await until(async () => (await deck()).data.track !== line.parent, '換歌了'); const now = (await deck()).data.track; assert.notEqual((await ear(b)).id, now);
await b.ctx.setOffline(false); await until(async () => (await ear(b)).id === now, '乙補上新的那首', 15000); ok('斷線回來接上新的那首，差 ' + await same('補上之後'));

// 放到底：兩支手機都會回報，但只換一次
const n = (await deck()).data.n; await a.rpc('play', { p_id: (await deck()).id, p_act: 'seek', p_data: { pos: TUNE_MS / 1000 - 2.2 } }); await until(async () => (await deck()).data.track !== now, '放完換下一首', 14000); await sleep(1200);
const left = (await list(a, room, 'music', 'track')).filter((x) => !x.state).length, on = (await deck()).data; assert.equal(left, 0, '只換一首，不會連跳兩首'); assert.equal((await item(a, on.track)).state, 'on'); assert.ok(on.n > n); ok('放完只換一次，兩邊差 ' + await same('換歌之後'));

// 離開：對方馬上看得到，自己這邊沒有聲音
await tap(b, '更多'); await F(b).locator('.so-menu button').filter({ hasText: '拔掉耳機' }).first().click(); await until(async () => !(await ear(b)).on, '離開就沒有聲音', 3000); await F(a).locator('.so-bar-t small').last().filter({ hasNotText: '小雨' }).waitFor(); assert.equal((await ear(a)).on, true); ok('離開只停自己這邊');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();

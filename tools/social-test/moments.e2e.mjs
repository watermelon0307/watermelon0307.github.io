// 真人朋友圈，從頭走一次：在朋友圈頁面切到「好友」、開放給好友、選四張照片換順序、提到一位、發布；
// 對方看到小圓點、留下一杯茶、留言；我這邊的鈴鐺跳數字、點進去就是那一則留言，回覆對方馬上看到。
import assert from 'node:assert/strict';
import { account, befriend, sleep, done } from './kit.mjs';
import { F, V, at, on, ok, until, line, toast, say, back, start, page, friends, face, photos, inks, album, drag, clean } from './moments-lib.mjs';

const a = await account('藍瀨', face('aobuta-mai.jpg')), b = await account('Haru', face('aobuta-sakuta.jpg')), c = await account('小滿');
await befriend(a, b); await befriend(a, c); await befriend(b, c); await b.rpc('moment_doors', { p_open: [a.me.id, c.me.id] });

// ---------- 角色｜好友，第一次進來 ----------
await start(a); await page(a); const tab = (x) => F(x).locator('#mroot .mo-sw [aria-selected="true"]').innerText();
assert.equal(await tab(a), '角色'); assert.ok(await F(a).locator('#mroot .hdr').first().isVisible()); assert.equal(await F(a).evaluate(() => !!document.querySelector('.mo-layer')), false); ok('打開是角色那一頁，好友那邊什麼都還沒載');
await friends(a); await say(a, '.mo-none', '今天還是空白的'); assert.equal(await F(a).evaluate(() => document.getElementById('dc-root').inert), true); ok('切到好友：空的時候說一句、給一個按鈕');
await at(a, '.so-bar [aria-label="更多"]').click(); await on(a, '.so-menu button', '誰看得到我的動態').click(); await say(a, '.mo-rules .sum', '現在沒有好友看得到你的動態。');
await at(a, '.so-row', '開放給誰看').click(); await on(a, '.so-sf button', '開放（2）').click(); await toast(a, '開放給 2 位好友了'); await say(a, '.mo-rules .sum', '2 位好友都看得到你的動態。'); await back(a); ok('新加的好友預設看不到，一次開放給大家');

// ---------- 寫：四張照片、換順序、說明、提到人 ----------
await at(a, '.mo-none button', '寫第一則').click(); await at(a, '.mo-ink textarea').waitFor(); await album(a, await photos(a, [['紅', 1200, 900], ['綠', 900, 1200], ['藍', 1000, 1000], ['黃', 1500, 1000]]));
const shots = V + '.mo-shots [data-k] img'; assert.deepEqual(await inks(a, shots), ['紅', '綠', '藍', '黃']);
await drag(a, at(a, '.mo-shots [data-k]').nth(3), at(a, '.mo-shots [data-k]').nth(0)); await until(async () => (await inks(a, shots)).join('') === '黃紅綠藍', '按住第四張拖到最前面'); await until(async () => !(await F(a).locator('.mo-shots .ghost').count()), '拖著的那一張放下來'); ok('四張照片在背景傳好；按住一張拖到最前面，其他的讓位');
await at(a, '.mo-shots [data-k] .so-pic').first().click(); await on(a, '.so-sheet h2', '第 1 張照片').waitFor(); await F(a).locator('#mo-alt').fill('傍晚的校門口'); await on(a, '.so-sf button', '完成').click(); await sleep(350);
await at(a, '.mo-ink textarea').click(); await a.p.keyboard.type('下午茶和窗邊的光。#下午茶 '); await a.p.keyboard.type('@'); await on(a, '.so-sheet h2', '提到誰').waitFor(); await on(a, '.so-sheet .so-row', 'Haru').click(); await on(a, '.so-sf button', '提到（1）').click();
await until(async () => (await at(a, '.mo-ink textarea').inputValue()) === '下午茶和窗邊的光。#下午茶 @Haru ', '名字寫進字裡'); await a.p.keyboard.type('下次一起來。'); assert.equal(await at(a, '.mo-ink textarea').inputValue(), '下午茶和窗邊的光。#下午茶 @Haru 下次一起來。', '選完人接著寫');
assert.equal(await line(at(a, '.mo-aud')), '所有好友|2 位好友看得到'); await clean(a, '寫動態'); await at(a, '.mo-send button', '發布').click(); await toast(a, '發布了'); await say(a, '.mo-e .mo-tx', '下次一起來。'); ok('打 @ 就選人，發布之後自己的那一則在最上面');

// ---------- 對方：小圓點、看、回應、留言 ----------
await start(b); await page(b); await until(async () => (await F(b).locator('#mroot .mo-sw button').nth(1).getAttribute('aria-label')) === '好友，有新的', '好友那邊的小圓點'); await friends(b); await say(b, '.mo-e .mo-tx', '下午茶和窗邊的光。');
await until(async () => (await inks(b, V + '.mo-e .mo-ph img')).join('') === '黃紅綠藍', '照片照排好的順序'); assert.equal(await at(b, '.mo-ph img').first().getAttribute('alt'), '傍晚的校門口'); assert.deepEqual(await at(b, '.mo-tx .mo-w').allInnerTexts(), ['#下午茶', '@Haru']); ok('對方看到同樣的順序、照片說明、話題和自己的名字');
await at(b, '.mo-e .give').first().click(); await on(b, '.mo-tray button', '辛苦了').click(); await at(b, '.give[aria-label="你留下了一杯茶"]').waitFor(); await at(b, '.mo-e [aria-label="留言"]').first().click(); await at(b, '.mo-say textarea').waitFor();
await until(() => F(b).evaluate(() => !!document.activeElement.closest('.mo-say')), '直接開始寫'); await b.p.keyboard.type('我也要去'); await at(b, '.mo-say [aria-label="送出"]').click(); await say(b, '.mo-c', '我也要去'); assert.equal(await at(b, '.mo-say textarea').inputValue(), ''); ok('留下一杯茶、留言');

// ---------- 我：鈴鐺、互動、那一則留言、回覆 ----------
await until(async () => (await line(at(a, '.so-bar [aria-label="互動"]'))) === '2', '鈴鐺上的 2', 25000); await at(a, '.so-bar [aria-label="互動"]').click(); await until(async () => (await at(a, '.mo-note').count()) === 2, '兩則互動');
const notes = (await at(a, '.mo-note').allInnerTexts()).map((t) => t.replace(/\s*\n\s*/g, '|')); assert.match(notes[0], /^Haru\s*\|?留言\|我也要去\|/); assert.match(notes[1], /^Haru\s*\|?留下一杯茶\|/); await clean(a, '互動');
await at(a, '.mo-note').first().click(); await at(a, '.mo-c.lit').waitFor(); await at(a, '.mo-c .w').first().click(); await say(a, '.mo-say .to', '回覆 Haru'); await a.p.keyboard.type('那就週四'); await at(a, '.mo-say [aria-label="送出"]').click(); await until(async () => (await at(a, '.mo-c').count()) === 2, '回覆出現');
await until(async () => (await at(b, '.mo-c').count()) === 2 && /回覆 Haru/.test(await line(at(b, '.mo-c').nth(1))), '對方開著的那一頁馬上有回覆', 25000); await clean(a, '單獨一則'); ok('鈴鐺跳數字；點一則互動就到那一則留言，回覆對方馬上看到');
await back(b); await until(async () => (await line(at(b, '.so-bar [aria-label="互動"]'))) === '2', '提到我、回覆我'); await back(a); await back(a); await until(async () => !(await line(at(a, '.so-bar [aria-label="互動"]'))), '看過的不再算'); ok('看過互動以後，鈴鐺上的數字收掉');

for (const x of [a, b]) assert.deepEqual(x.errors, [], x.nick + ' 的頁面有錯誤'); await done(); process.exit(0);

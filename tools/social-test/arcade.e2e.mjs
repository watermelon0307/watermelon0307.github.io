// 小遊戲（猜番、年份接龍）：今天的題目每個人一樣。翻線索會掉分、猜錯留著記號、用別名也猜得中；成績傳給朋友，朋友沒玩之前看不到片名，玩完才能對照。
// 排行只有好友、可以不出現在上面。年份接龍整局只用鍵盤，放到一半離開再回來還在。
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, done, sleep } from './kit.mjs';
import { until, database, clean } from './chat-lib.mjs';
const P = 'Profile.html', F = (x) => x.frame(P), TOP = '.so-view:not([inert]) ', tap = (x, sel, page = P) => x.frame(page).locator(TOP + sel).first().click(), foot = (x, text, page = P) => x.frame(page).locator(TOP + '.so-foot .so-btn', text ? { hasText: text } : undefined).last().click();
const see = (x, text, page = P) => until(() => x.frame(page).evaluate((t) => [...document.querySelectorAll('.so')].some((x) => x.innerText.includes(t)), text), text, 15000), text = (x, sel, page = P) => x.frame(page).locator(TOP + sel).first().innerText(), menu = (x, item, page = P) => x.frame(page).locator('.so-menu button', { hasText: item }).click();
const db = await database(), a = await account('藍瀨'), b = await account('阿洛'), c = await account('路人'), room = await befriend(a, b);
const run = async (x, game) => (await db.all("select * from public.warmth_link_arcade_runs where user_id = $1 and game = $2 order by at desc limit 1", [x.me.id, game]))[0], work = async (id) => (await db.all('select * from public.warmth_link_arcade_works where id = $1', [id]))[0], now = async (x) => { const r = await run(x, 'guess'); return work(r.asks.find((q) => !q.s).w); };

// ---------- 桌面 ----------
await open(a); await a.nav(P + '#arcade'); await F(a).waitForSelector('.gm-table'); assert.deepEqual(await F(a).evaluate(() => [...document.querySelectorAll('.gm-thing b')].filter((x) => x.closest('.cap')).map((x) => x.textContent)), ['猜番', '賓果', '成分鑑定', '年份接龍', '百題問答']); await clean(a, P, '桌面', true);

// ---------- 猜番 ----------
await tap(a, '.gm-thing.x-guess'); await see(a, '每個人都一樣'); await clean(a, P, '猜番的大廳', true); await foot(a, '開始'); await F(a).waitForSelector('.gm-card'); assert.match(await text(a, '.gm-card header'), /第一卷[\s\S]*10/);
await tap(a, '.gm-card dd button'); await until(async () => /8/.test(await text(a, '.gm-card header p')), '翻一條剩八分'); const answer = async (t) => { await F(a).fill('#gm-a', t); await F(a).press('#gm-a', 'Enter'); };
await answer('這個名字一定沒有'); await see(a, '架上沒有這個名字'); assert.match(await text(a, '.gm-card header p'), /8/, '找不到名字不應該扣分'); const one = await now(a), wrong = (await db.all("select name from public.warmth_link_arcade_works where id <> $1 and name !~ '[0-9]' and lv = 1 order by id limit 1", [one.id]))[0].name;
await answer(wrong); await until(async () => (await text(a, '.gm-wrong s')) === wrong, '猜錯的留在紙上'); assert.match(await text(a, '.gm-card header p'), /6/); await clean(a, P, '猜錯一次');
const alias = one.alts.find((t) => /[\u3040-\u30ff]/.test(t)) || one.alts.at(-1); await answer(alias); await F(a).waitForSelector('.gm-card.done.hit'); assert.ok((await text(a, '.gm-card.done')).includes(one.name), '用「' + alias + '」猜中，翻開來要是 ' + one.name); assert.match(await text(a, '.gm-mark'), /\+6/); await clean(a, P, '猜中');
for (let i = 0; i < 9; i++) { await foot(a, '下一卷'); await F(a).waitForSelector('.gm-card:not(.done)'); await tap(a, '.gm-give button'); await F(a).waitForSelector('.gm-card.done.miss'); } await foot(a, '看成績'); await F(a).waitForSelector('.gm-pile');
assert.match(await text(a, '.gm-tally'), /^6\s*分/); const mine = await run(a, 'guess'), names = mine.data.q; assert.equal(mine.score, 6); for (const n of names) assert.ok((await text(a, '.gm-pile')).includes(n), '成績上沒有 ' + n); await sleep(400); await clean(a, P, '猜番的成績', true);
console.log('✓ 翻線索、猜錯、用「' + alias + '」猜中「' + one.name + '」；分數由伺服器算');

// ---------- 傳給朋友：沒玩過的看不到片名 ----------
await foot(a, '傳給朋友'); await F(a).locator('.so-sheet .so-row', { hasText: '阿洛' }).click(); await F(a).locator('.so-sheet .so-btn', { hasText: '傳送' }).click(); await see(a, '傳給「阿洛」了'); await assert.rejects(c.rpc('arcade_run', { p_id: mine.id }), /LINK_NOT_FOUND|打不開|收起來/);
const L = 'Link.html'; await open(b); await b.nav(L + '#room=' + room); const card = b.frame(L).locator('.lk-minicard.card').last(); await card.waitFor(); assert.match(await card.innerText(), /遊戲成績[\s\S]*猜番/); await card.click(); await b.frame(L).waitForSelector('.gm-pile'); await see(b, '等你玩完今天的，就看得到答案', L);
const leak = async () => { const t = await b.frame(L).evaluate(() => document.querySelector('.gm-guess').outerHTML); return names.filter((n) => t.includes(n)); }; assert.deepEqual(await leak(), [], '還沒玩就看到片名了'); await clean(b, L, '朋友的成績');
let r = await b.rpc('arcade_start', { p_id: randomUUID(), p_game: 'guess', p_opts: { day: true } }); for (let n = 0; r.state === 'on'; n++) { const q = await now(b); if (n < 3) { r = await b.rpc('arcade_step', { p_id: r.id, p_ver: r.ver, p_act: 'guess', p_data: { t: q.name } }); } else r = await b.rpc('arcade_step', { p_id: r.id, p_ver: r.ver, p_act: 'pass', p_data: {} }); } assert.equal(r.score, 30); assert.deepEqual(r.data.q, names, '兩個人今天的題目不一樣');
await tap(b, '.so-bar > .so-ib', L); await sleep(500); await card.click(); await b.frame(L).waitForSelector('.gm-pile'); await until(async () => (await leak()).length === 10, '玩完看得到片名'); await foot(b, '和我的對照', L); await b.frame(L).waitForSelector('.gm-versus'); assert.match((await text(b, '.gm-versus', L)).replace(/\s+/g, ''), /我30.*藍瀨6/); await clean(b, L, '對照');
console.log('✓ 傳給朋友，沒玩過的只看得到顏色；玩完看得到片名、能對照；路人打不開');

// ---------- 排行 ----------
await tap(a, '.so-bar > .so-ib'); await until(async () => (await text(a, '.gm-friends')).replace(/\s+/g, '').replace(/([12])[洛瀨]/g, '$1').includes('1阿洛30分2我6分'), '好友的排行'); await tap(a, '.gm-friends .so-tb'); await F(a).locator('.so-sheet .so-row', { hasText: '讓好友看到我的成績' }).locator('.so-sw').click(); await until(async () => !(await b.rpc('arcade_board', { p_game: 'guess' })).people.some((p) => p.id === a.me.id), '不出現在好友的排行上'); assert.deepEqual(await a.audit(P), [], '排行'); await F(a).locator('.so-sheet .so-sh .so-ib').click(); await sleep(350);
assert.ok(!(await c.rpc('arcade_board', { p_game: 'guess' })).people.some((p) => !p.me), '路人的排行上有別人'); console.log('✓ 排行只有好友，可以不出現在上面');

// ---------- 年份接龍：整局用鍵盤 ----------
await a.nav('Home.dc.html'); await a.nav(P + '#arcade=order'); await see(a, '今天的十六張'); await foot(a, '開始'); await F(a).waitForSelector('.gm-hold'); const key = (k) => a.p.keyboard.press(k);
/** 按方向鍵走到第 i 個空位，再按 Enter 放下去；good＝放對的位置 */
async function place(good) { const o = (await run(a, 'order')).asks, w = await work(o.deck[o.at]), ys = []; for (const id of o.line) ys.push((await work(id)).year); let i = ys.filter((y) => y <= w.year).length; if (!good) i = i > ys.length / 2 ? 0 : ys.length; for (let k = 0; k <= i; k++) await key('ArrowDown'); await until(() => F(a).evaluate((n) => [...document.querySelectorAll('.gm-gap')].findIndex((g) => g.classList.contains('on')) === n, i), '選到第 ' + i + ' 個空位'); await key('Enter'); await until(async () => (await run(a, 'order')).asks.at === o.at + 1, '放下去了'); await sleep(260); return w; }
await F(a).locator(TOP + '.gm-gap').first().focus(); for (let i = 0; i < 4; i++) await place(true); await see(a, '放對 4 張，剩 11 張'); await clean(a, P, '接到一半', true); await a.nav('Home.dc.html'); await a.nav(P + '#arcade=order'); await foot(a, '接著玩'); await until(() => F(a).evaluate(() => document.querySelectorAll('.gm-twine .gm-slip').length === 5), '離開再回來，夾好的還在'); await F(a).locator(TOP + '.gm-gap').first().focus();
const w = await place(false); await see(a, '《' + w.name + '》是 ' + w.year + ' 年，放回去了'); await place(false); await place(false); await see(a, '夾子用完了'); await clean(a, P, '夾子用完'); await foot(a, '看成績'); await F(a).waitForSelector('.gm-order'); assert.match(await text(a, '.gm-tally'), /^4\s*張/); await clean(a, P, '接龍的成績');
await tap(a, '.so-bar-r .so-ib'); await menu(a, '以前的成績'); await F(a).waitForSelector('.gm-past button'); assert.match(await text(a, '.gm-past button'), /年份接龍/); await clean(a, P, '以前的成績');
console.log('✓ 年份接龍只用鍵盤也能玩；離開再回來還在；放錯三次就收'); for (const x of [a, b]) assert.deepEqual(x.errors, [], x.nick); await db.end(); await done();

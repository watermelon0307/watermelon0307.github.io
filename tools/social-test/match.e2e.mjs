// 同好匹配：在紙上寫一張啟事（放聯絡方式會被擋、離開再回來還在），貼出去才看得到別人的；別人的紙上只有對方預覽過的東西。
// 撕一條打招呼 → 對方在「新的朋友」看到是從哪裡來的 → 接受之後這邊自己蓋上「找到了」。跳過可以復原；自己的撕下來，別人馬上看不到。
// 保護中的帳號看到的是說明和現在就能做的事；和好友的重合照兩邊的坑單對出來。
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, done, sleep } from './kit.mjs';
import { until, database, clean } from './chat-lib.mjs';
const P = 'Profile.html', F = (x) => x.frame(P), TOP = '.so-view:not([inert]) ', tap = (x, sel, page = P) => x.frame(page).locator(TOP + sel).first().click(), sheet = (x, sel) => F(x).locator('.so-sheet ' + sel).last().click();
const see = (x, text, page = P) => until(() => x.frame(page).evaluate((t) => document.querySelector('.so').innerText.includes(t), text), text, 15000), html = (x, page = P) => x.frame(page).evaluate(() => document.querySelector('.so').outerHTML);
const back = async (x, page = P) => { await tap(x, '.so-bar > .so-ib', page); await sleep(420); }, put = (x, title, more = {}) => x.rpc('works_put', { p_items: [{ id: randomUUID(), title, kind: 'anime', state: 'done', ...more }] });
/** 別人拿到的東西裡，不可以有任何找得到這個人的線索 */
const hidden = (text, who, word) => { for (const s of [who.me.id, who.me.code, who.me.uid, who.handle]) assert.ok(s && !text.includes(String(s)), word + '：看得到 ' + who.nick + ' 的 ' + s); };

const db = await database(), a = await account('藍瀨'), b = await account('北野'), c = await account('溫小姐'), d = await account('Mika'), pal = await account('阿洛'), kid = await account('小芽');
for (const [x, handle] of [[a, 'aira_se'], [b, 'kitano_san'], [c, 'miss_wen']]) { x.handle = handle; await x.rpc('handle_set', { p_handle: handle }); } await befriend(a, pal);
for (const [t, m, n] of [['蟲師', { state: 'doing', rating: 10, tags: ['單元劇'] }, { state: 'doing', rating: 6, tags: ['單元劇'] }], ['冰菓', { rating: 9 }, { rating: 3 }], ['迷宮飯', {}, null]]) { await put(a, t, m); if (n) await put(pal, t, n); }
await b.rpc('match_join', { p_tags: [{ label: '蟲師', kind: 'work' }, '底片相機', '舊書店'], p_purposes: ['chat', 'watch'], p_line: '慢慢看的人，一集會停下來好幾次', p_look: 0 }); await c.rpc('match_join', { p_tags: ['蟲師', '拼豆'], p_look: 13 });

// ---------- 寫一張 ----------
await open(a); await a.nav(P + '#match'); await F(a).waitForSelector('.mt-n'); const post = F(a).locator(TOP + '.so-foot .so-btn', { hasText: '貼出去' });
assert.ok(await post.isDisabled(), '還沒寫興趣就能貼'); assert.equal((await a.rpc('match')).hand?.length || 0, 0, '還沒貼就拿到別人的'); await clean(a, P, '空白的啟事', true);
await tap(a, '.mt-hero'); await F(a).fill('#mt-q', '蟲'); await F(a).locator('.so-sheet .so-chip', { hasText: '蟲師' }).first().click(); await F(a).fill('#mt-q', '底片相機'); await F(a).press('#mt-q', 'Enter'); await until(() => F(a).evaluate(() => document.querySelectorAll('.mt-chosen button').length === 2), '兩個興趣'); assert.deepEqual(await a.audit(P), [], '選興趣的面板'); await sheet(a, '.so-sh .so-ib'); await sleep(350);
await tap(a, '.mt-z:has-text("選想找什麼樣的人")'); await sheet(a, '.so-row:has-text("聊天")'); await sheet(a, '.so-btn.main'); await sleep(350);
const write = async (sel, text) => { await tap(a, sel); await F(a).fill('#so-ask', text); await sheet(a, '.so-btn.main'); await sleep(350); };
await write('.mt-z:has-text("寫一句話")', '加我的 LINE ID 聊'); await post.click(); await see(a, '先不要放連結和聯絡方式'); assert.equal((await a.rpc('match')).joined, false, '放了聯絡方式還是貼出去了');
await a.nav('Home.dc.html'); await a.nav(P + '#match'); await F(a).waitForSelector('.mt-n'); await see(a, '加我的 LINE ID 聊'); assert.match(await F(a).locator(TOP + '.mt-n').innerText(), /聊天/); assert.deepEqual((await F(a).locator(TOP + '.mt-hero').getAttribute('aria-label')).slice(0, 2), '修改');
await write('.mt-line', '週末補番，不趕進度'); await post.click(); await F(a).waitForSelector('.mt-row');
console.log('✓ 寫到一半離開還在；聯絡方式會被擋下來；貼出去才拿到別人的');

// ---------- 拿到的那幾張 ----------
await until(() => F(a).evaluate(() => document.querySelectorAll('.mt-row > article').length === 2), '兩張啟事'); await see(a, '第 1 張，共 2 張'); const first = F(a).locator('.mt-row > article').first();
const said = (await first.innerText()).replace(/\s+/g, ''); for (const t of ['你們都喜歡', '蟲師', '底片相機', '北野', '慢慢看的人']) assert.ok(said.includes(t), '啟事上沒有「' + t + '」：' + said.slice(0, 120));
for (const x of [b, c]) { hidden(await html(a), x, '畫面上'); hidden(JSON.stringify(await a.rpc('match')), x, '伺服器給的'); } await clean(a, P, '拿到的啟事', true);
await F(a).press('.mt-row', 'ArrowRight'); await see(a, '第 2 張，共 2 張'); await tap(a, '.so-foot .so-btn:has-text("跳過")'); await see(a, '跳過了'); await until(() => F(a).evaluate(() => document.querySelectorAll('.mt-row > article').length === 1), '跳過的那張拿掉');
await F(a).locator('.so-toast button', { hasText: '復原' }).click(); await until(() => F(a).evaluate(() => document.querySelectorAll('.mt-row > article').length === 2), '復原'); await see(a, '第 2 張，共 2 張'); await tap(a, '.so-bar-r .so-ib'); await F(a).locator('.so-menu button', { hasText: '檢舉這張啟事' }).click(); await sheet(a, '.so-row:has-text("騷擾")'); await sheet(a, '.so-btn:has-text("送出檢舉")'); await see(a, '我們看過之後會處理'); await sheet(a, '.so-btn:has-text("完成")'); await until(() => F(a).evaluate(() => document.querySelectorAll('.mt-row > article').length === 1), '檢舉過的那張拿掉'); assert.equal((await a.rpc('match')).hand.length, 1); await sleep(400);
console.log('✓ 看得到為什麼是這一張，看不到虹信號、UID 和好友碼；跳過可以復原，檢舉過的不再出現');

// ---------- 撕一條，打招呼 ----------
await tap(a, '.mt-row > article:first-child .mt-tab:nth-child(2)'); await F(a).waitForSelector('.mt-slip'); assert.equal(await F(a).locator('.mt-slip').innerText(), '底片相機'); await sheet(a, '.mt-open button'); assert.ok((await F(a).inputValue('#mt-hi')).includes('底片相機')); await clean(a, P, '打招呼'); await F(a).fill('#mt-hi', '你也拍底片嗎？我最近開始用外公的相機'); await sheet(a, '.so-btn.main'); await see(a, '打過招呼了');
await open(b); await b.nav('Social.html#requests'); await see(b, '你也拍底片嗎', 'Social.html'); await see(b, '來自同好匹配「', 'Social.html'); hidden(await html(b, 'Social.html'), { ...a, me: { ...a.me, id: a.me.code } }, '申請上');
await b.frame('Social.html').locator('.pe-letter .so-btn', { hasText: '接受' }).last().click(); await b.frame('Social.html').locator('.so-sheet .so-btn', { hasText: '接受' }).last().click(); await see(b, '你們是好友了', 'Social.html');
await F(a).waitForSelector('.mt-found', { timeout: 15000 }); await see(a, '傳訊息'); assert.equal((await a.rpc('match')).hand.find((x) => x.name === '北野')?.state, 'friend'); assert.equal((await b.rpc('match')).hand.length, 0, '已經是好友，不會再發到對方手上'); await clean(a, P, '找到了');
await tap(a, '.so-foot .so-btn:has-text("傳訊息")'); await until(() => a.frame('Link.html')?.evaluate(() => document.querySelector('.lk-main .lk-sys, .lk-main .lk-msg') && document.body.innerText.includes('北野')), '和北野的聊天', 15000);
console.log('✓ 對方看得到是從同好匹配來的，接受之後這邊自己換成「找到了」，直接能傳訊息');

// ---------- 撕下自己的 ----------
await d.rpc('match_join', { p_tags: ['蟲師'] }); assert.ok((await d.rpc('match')).hand.some((x) => x.name === '藍瀨'), 'Mika 應該拿得到藍瀨的');
await a.nav(P + '#match'); await F(a).waitForSelector('.mt-row'); await tap(a, '.so-bar-r .so-ib'); await F(a).locator('.so-menu button', { hasText: '我的啟事' }).click(); await see(a, '貼出去了'); await clean(a, P, '我的啟事'); await tap(a, '.so-bar-r .so-ib'); await sheet(a, '.so-btn:has-text("撕下來")'); await see(a, '撕下來了'); await F(a).waitForSelector(TOP + '.mt-z');
assert.ok((await F(a).locator(TOP + '.mt-n').innerText()).includes('週末補番'), '寫過的內容沒有留下來'); assert.ok(!(await d.rpc('match')).hand.some((x) => x.name === '藍瀨'), '撕下來之後別人手上還有');
console.log('✓ 撕下來馬上從別人手上消失，寫過的還留著');

// ---------- 和好友的重合 ----------
await tap(a, '.so-bar-r .so-ib'); await F(a).locator('.so-menu button', { hasText: '和好友的重合' }).click(); await F(a).waitForSelector('.mt-pal'); assert.equal((await F(a).locator('.mt-pal').first().innerText()).replace(/\s+/g, ''), '2部阿洛' + (await a.rpc('match_friends')).people[0].titles.join('、')); await clean(a, P, '和好友的重合'); await tap(a, '.mt-pal'); await F(a).waitForSelector('.mt-now'); await see(a, '看法差最多的是'); await see(a, '單元劇'); await clean(a, P, '和阿洛', true);

// ---------- 保護中的帳號 ----------
await db.all(`insert into public.warmth_caps(user_id, caps) values ($1, '{"minor":true}') on conflict (user_id) do update set caps = excluded.caps`, [kid.session.user.id]); await assert.rejects(kid.rpc('match_join', { p_tags: ['蟲師'] }), /LINK_PROTECTED|保護中/);
await open(kid); await kid.nav(P + '#match'); await see(kid, '保護中的帳號先不開放'); await clean(kid, P, '保護中的帳號'); await tap(kid, '.so-row:has-text("小遊戲")'); await F(kid).waitForSelector('.gm-table'); await back(kid); await tap(kid, '.so-row:has-text("和好友的重合")'); await see(kid, '坑單還是空的');
console.log('✓ 和好友的重合對得起來；保護中的帳號看得到說明，另外兩個能用');
for (const x of [a, b, kid]) assert.deepEqual(x.errors, [], x.nick); await db.end(); await done();

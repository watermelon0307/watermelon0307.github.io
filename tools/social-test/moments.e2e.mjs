/* 朋友圈的真人動態：兩個帳號，發布、時間線、可見範圍、讚與留言、通知、限時、文章、封鎖、離線。
   跑法：先開本機伺服器（tools/social-test/kit.mjs 開頭有說明），再 node tools/social-test/moments.e2e.mjs */
import { account, befriend, open, sleep, done } from './kit.mjs';
import assert from 'node:assert/strict';
import { randomUUID as uuid } from 'node:crypto';

const a = await account('小安'), b = await account('藍瀨'); await befriend(a, b);
await open(a, { seed: { 'warmth.lang': 'zh-Hant' } });
let n = 0; const ok = (t) => console.log('ok ' + ++n + ' ' + t);
await a.nav('Moments.dc.html'); await sleep(1500); const f = a.frame('Moments.dc.html');
const ready = () => f.waitForFunction(() => window.WOS?.instance?.()?.__moments?.D.S.state === 'ok', null, { timeout: 45000 }); await ready();
const top = (s, o) => f.locator('.mvx-over ' + s, o), go = async (k, p = {}) => { await f.evaluate(([k, p]) => WOS.instance().__moments.open(k, p), [k, p]); await top('.so-view').last().waitFor(); await sleep(700); };
const closed = () => f.waitForFunction(() => !document.querySelector('.mvx-over:not(.out)'), null, { timeout: 15000 }), back = async () => { await f.evaluate(() => WOS.handleBack()); await sleep(450); };
const pull = () => f.evaluate(() => WOS.instance().__moments.D.pull()), feed = (u, ...x) => u.rpc('moments', ...x).then((r) => r.list), local = () => f.evaluate(() => localStorage.getItem('warmth.moments') || '');
const post = (u, p) => u.rpc('moment_post', { p: { key: uuid(), see: 'friends', type: 'text', data: {}, ...p } });

/** 時間線的卡片捲動時會位移：停下來才按 */
const press = async (l) => { let was = null; for (let i = 0; i < 60; i++) { const r = await l.boundingBox(); if (r && was && Math.abs(r.y - was.y) < .5) return a.p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); was = r; await sleep(200); } throw new Error('一直在動'); };

// 1 預設關閉：好友看不到；發布器直接說「還沒有人看得到」，並能一次開放
await f.evaluate(() => WOS.instance().openComp()); await top('.mc-text').waitFor(); await sleep(900); await top('.mc-text').fill('第一則給好友的動態');
assert.match(await top('.mc-aim').innerText(), /選擇好友[\s\S]*還沒有人看得到/); await top('.mc-aim').click(); await top('.so-row.person').first().click(); await top('.so-sf .so-btn').click(); await sleep(900);
assert.match(await top('.mc-aim').innerText(), /1 位好友/); await top('.mc-go').click(); await closed(); const one = (await feed(b))[0]; assert.equal(one.text, '第一則給好友的動態'); ok('發布前選擇好友，開放後對方看得到');

// 2 不存在本機、不給 AI：本機存檔裡沒有任何真人動態
await b.rpc('moment_allow', { p_on: [a.me.id] }); const his = await post(b, { text: '只給好友看的一句話' }); await pull(); await sleep(400);
assert.ok(await f.getByText('只給好友看的一句話').first().isVisible() || await f.getByText('只給好友看的一句話').count()); assert.ok(!(await local()).includes('只給好友看的一句話')); assert.ok(!(await local()).includes('第一則給好友的動態'));
assert.ok(await f.evaluate(() => !Object.keys(WOS.instance().NPCS || {}).some((k) => /^u_/.test(k)))); ok('好友的動態不進本機存檔，也不在 AI 角色名單裡');

// 3 篩選
const texts = (g) => f.evaluate((g) => WOS.instance().gPosts(g).map((p) => p.real || 0), g); assert.ok((await texts('real')).every(Boolean)); assert.ok((await texts('ai')).every((x) => !x)); assert.ok((await texts('all')).includes(his.id)); ok('篩選：全部、好友、AI 角色');

// 4 讚與留言（時間線上），對方收到通知
await f.evaluate((id) => WOS.instance().like(1e12 + id), his.id); await sleep(700); await go('moment', { id: his.id }); await top('textarea').fill('收到'); await top('[aria-label="送出"]').click(); await sleep(900);
const got = await b.rpc('moment', { p_id: his.id }); assert.deepEqual(got.likes, [a.me.id]); assert.equal(got.comments[0].text, '收到'); assert.equal((await b.rpc('moment_badge')).notes, 2); await back(); ok('讚、留言、對方的未讀');

// 5 通知和 AI 角色的放在同一個面板，點了打開那一則
await b.rpc('moment_say', { p_id: one.id, p_text: '看到了' }); await pull(); await sleep(400); assert.equal(await f.evaluate(() => WOS.instance().renderVals().t.unread), 1);
await f.evaluate(() => WOS.instance().renderVals().t.notes()); await sleep(1200); assert.match(await f.evaluate(() => JSON.stringify(WOS.instance().panelVals().pn.nlist)), /看到了/); await f.evaluate(() => WOS.instance().panelVals().pn.nlist[0].go()); await top('.mvx-com').first().waitFor(); assert.match(await top('.mvx-com').first().innerText(), /看到了/); await back(); assert.equal((await a.rpc('moment_badge')).notes, 0); ok('互動消息、已讀');

// 6 關掉開放：已發布的也看不到；指定給還沒開放的好友時問一次「同時允許查看動態？」
await a.rpc('moment_allow', { p_off: [b.me.id] }); assert.equal((await feed(b, { p_who: a.me.id })).length, 0);
await a.rpc('moment_allow', { p_on: [b.me.id] }); await go('compose', { type: 'mood' }); await sleep(900);
await top('.mc-sw [aria-label="自訂配色"]').click(); for (const [i, c] of ['#f7d9c4', '#d9643a'].entries()) await top('.so-sheet input[type=color]').nth(i).fill(c); await top('.so-sheet .so-btn', { hasText: '完成' }).click(); await sleep(500); assert.equal(await top('.mc-sw [aria-label="自訂配色"]').getAttribute('aria-checked'), 'true');
await top('.mc-aim').click(); await sleep(900); await a.rpc('moment_allow', { p_off: [b.me.id] });
await top('.so-row').filter({ hasText: '指定好友' }).click(); await sleep(900); await top('.so-row.person').first().click(); await top('.so-sf .so-btn').click(); await sleep(400); await top('.so-foot .so-btn').last().click(); await sleep(400); await top('.mc-go').click(); await top('.so-sheet h2').waitFor(); assert.match(await top('.so-sheet').innerText(), /同時允許查看動態/); await top('.so-sf .main').click(); await closed();
{ const m = (await feed(b))[0]; assert.equal(m.type, 'mood'); assert.deepEqual([m.data.a, m.data.b].map((x) => x.toLowerCase()), ['#f7d9c4', '#d9643a']); } ok('指定還沒開放的好友：發布時一起問；心情卡片用自訂的配色');

// 7 給 AI 角色：本機有一份、畫面上只有一張；留言不混
await go('compose', { type: 'post' }); await top('.mc-text').fill('也給角色看'); await top('.mc-aim').click(); await sleep(700); await top('[role=switch]').last().click(); await top('.so-foot .so-btn').last().click(); await sleep(500); await top('.mc-go').click(); await closed(); await sleep(1500);
assert.ok((await local()).includes('也給角色看')); assert.equal(await f.evaluate(() => WOS.instance().gPosts('all').filter((p) => p.text === '也給角色看').length), 1); const both = (await feed(b))[0]; await b.rpc('moment_say', { p_id: both.id, p_text: '好友的留言' }); await pull(); await sleep(300); assert.ok(!(await local()).includes('好友的留言')); ok('同時給 AI 角色：本機一份、畫面一張，好友留言不進本機');

// 8 限時：看過的人只有本人看得到
const story = await post(b, { story: true, text: '限時一句', data: { a: '#C9D8E4', b: '#5F7F9C' } }); await pull(); await f.evaluate(() => WOS.instance().renderVals().stories[0].go()); await top('.ms-stage').waitFor(); await sleep(900); await back(); assert.equal((await b.rpc('moment_views', { p_id: story.id })).list.length, 1); await assert.rejects(a.rpc('moment_views', { p_id: story.id })); ok('限時、看過的人');

// 9 文章：草稿、發布、閱讀頁
await go('compose', { type: 'article' }); await top('.mc-h1').fill('一篇文章'); await top('.mc-body').fill('開頭\n\n## 一\n\n內容 <img src=x onerror=alert(1)>\n\n## 二\n\n[壞連結](javascript:alert(1))\n\n## 三\n\n結尾'); await sleep(900); await back(); await closed(); await go('compose', { type: 'article' }); assert.equal(await top('.mc-h1').inputValue(), '一篇文章'); await top('.mc-go').click(); await closed();
const art = (await feed(b))[0]; assert.equal(art.type, 'article'); assert.equal(art.text, ''); await go('moment', { id: art.id }); await top('.mvx-toc').waitFor(); assert.equal(await top('.mvx-prose img').count(), 0); assert.equal(await top('.mvx-prose a[href^="javascript"]').count(), 0); const st = await top('.mvx-prose').evaluate((e) => [getComputedStyle(e).fontSize, getComputedStyle(e).lineHeight]); assert.deepEqual(st, ['18px', '32.4px']); await back(); ok('文章：草稿、目錄、內文只排文字');

// 10 時間線：留言很多只放最後幾則；刪除後「復原」在畫面裡、按得到；疊上來的頁面不會被朋友圈自己的樣式打到
{ const long = await post(a, { text: '留言很多的一則' }); for (let i = 0; i < 9; i++) await b.rpc('moment_say', { p_id: long.id, p_text: '第' + i + '則留言' }); await pull(); await f.evaluate(() => { document.querySelector('#mfeed').scrollTop = 0; });
  const card = f.locator('article[data-moment]', { hasText: '留言很多的一則' }).first(); await card.getByText('查看全部留言').waitFor(); assert.ok(!(await card.innerText()).includes('第3則留言') && (await card.innerText()).includes('第8則留言')); await card.evaluate((e) => e.scrollIntoView({ block: 'center' })); await sleep(1300); await press(card.getByText('查看全部留言')); await top('.mvx-com').nth(8).waitFor(); assert.equal(await top('.mvx-com').count(), 9);
  const leak = await f.evaluate(() => { const box = document.createElement('div'); box.className = 'gl'; box.innerHTML = '<span class="badge"></span><button class="pin"></button>'; document.querySelector('.mvx-over .so-view').append(box); const s = [getComputedStyle(box).backdropFilter || 'none', getComputedStyle(box.firstChild, '::after').content, getComputedStyle(box.lastChild).position]; box.remove(); return s; }); assert.deepEqual(leak, ['none', 'none', 'static']); await back(); await closed();
  await card.evaluate((e) => e.scrollIntoView({ block: 'center' })); await sleep(600); await press(card.locator('[aria-label="更多選項"]')); await top('.so-sheet .so-row', { hasText: '刪除' }).click(); await sleep(700); await top('.so-sheet .so-btn', { hasText: '刪除' }).last().click(); const undo = f.locator('.so-toast.on button', { hasText: '復原' }); await undo.waitFor(); await sleep(400); const r = await undo.boundingBox(); assert.ok(r.y > 0 && r.y + r.height < 844, '復原要在畫面裡'); assert.ok(!(await feed(b)).some((x) => x.id === long.id)); assert.equal(await f.evaluate(() => !!WOS.nestDrag() || getComputedStyle(document.querySelector('.mvx-over')).pointerEvents !== 'none'), false, '只剩一句提示：底下照樣點得到，左緣右滑也交給外殼'); await undo.click(); await sleep(1200); assert.ok((await feed(b)).some((x) => x.id === long.id)); ok('留言收合、刪除可復原、疊上來的頁面樣式乾淨');
  // 點留言＝回覆那個人；用畫面上的注音鍵盤打，還沒選字就按紙飛機，字一樣送得出去
  const last = card.locator('button.cmt', { hasText: '第8則留言' }); await last.evaluate((e) => e.scrollIntoView({ block: 'center' })); await sleep(600); await press(last); await f.locator('.rb').waitFor(); for (const x of 'ㄨㄛˇㄗㄞˋ') { await f.locator('.kb .key', { hasText: new RegExp('^\\s*' + x + '\\s*$') }).first().click(); await sleep(200); } await sleep(400); await f.locator('.rb [aria-label="送出"]').click();
  let got; for (let i = 0; i < 20; i++) { got = (await b.rpc('moment', { p_id: long.id })).comments.at(-1); if (got.by === a.me.id) break; await sleep(300); } assert.equal(got.text, '我在'); assert.equal(got.to, b.me.id); ok('在時間線上回覆：沒選字就送也不會少字'); }

// 11 讀到一半發布、按讚、留言：晚回來的那一份舊資料不會把剛做的事蓋掉
{ const slow = /rpc\/warmth_link_moments$/; let k = 0; await a.ctx.route(slow, async (r) => { const x = await r.fetch().catch(() => null); if (!k++) await sleep(2500); await (x ? r.fulfill({ response: x }) : r.abort()).catch(() => {}); });
  const late = f.evaluate(() => WOS.instance().__moments.D.pull()); await sleep(900); const mine = await f.evaluate(async ([id, key]) => { const { D } = WOS.instance().__moments, m = await D.post({ key, type: 'text', text: '讀到一半發的', see: 'friends', data: {} }); await D.like(id, false); await D.say(id, '讀到一半留的'); return m.id; }, [his.id, uuid()]); await late;
  const s = await f.evaluate(([x, y]) => { const { S } = WOS.instance().__moments.D, m = S.rows.get(y); return [S.ids[0] === x, m.liked, m.comments.some((c) => c.text === '讀到一半留的')]; }, [mine, his.id]); assert.deepEqual(s, [true, false, true]); await a.ctx.unroute(slow); ok('讀到一半做的事不會被舊資料蓋掉'); }

// 12 離線：內容不丟；13 封鎖：立刻看不到
await a.ctx.setOffline(true); await go('compose', {}); await top('.mc-text').fill('離線寫的'); await top('.mc-go').click(); await sleep(1800); assert.equal(await top('.mc-text').inputValue(), '離線寫的'); await a.ctx.setOffline(false); await sleep(300); await top('.mc-go').click(); await closed(); assert.equal((await feed(b))[0].text, '離線寫的'); ok('離線：內容還在，恢復後可以發');
await b.rpc('block', { p_user: a.me.id }); await pull(); await sleep(300); assert.ok(!(await texts('real')).includes(his.id)); await go('moment', { id: his.id }); await sleep(500); assert.match(await top('.so-view').last().innerText(), /看不到了/); await back(); ok('封鎖後時間線與單則都看不到');
assert.deepEqual(a.errors, []); console.log('全部通過'); await done();

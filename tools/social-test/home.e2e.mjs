// 個人主頁走一遍：在主頁上改、存草稿、發布，好友那邊馬上變；留字條、主人回覆；用別人的眼光看；兩台裝置都改過；來訪；分享連結。
import { strict as assert } from 'node:assert';
import { join } from 'node:path';
import { account, befriend, open, sleep, done, WEB } from './kit.mjs';
const PIC = join(import.meta.dirname, '../../assets/vnskin/emptybox/bg/sakura/sakura4.webp'), PAGE = 'Profile.html', TOP = '.so-view:last-of-type ';
const a = await account('藍瀨'), b = await account('Haru'), c = await account('路過的人'); await befriend(a, b);
await open(a); await open(b);
const start = async (x, hash) => { await x.nav(PAGE + '#' + hash); await x.frame(PAGE).waitForSelector('.pf-view .pf, .pf-view .so-empty', { timeout: 15000 }); await sleep(300); return x.frame(PAGE); };
const until = async (fn, why, ms = 9000) => { const t = Date.now(); for (;;) { const r = await fn(); if (r) return r; if (Date.now() - t > ms) throw new Error('等不到：' + why); await sleep(120); } };
const clean = async (x, why) => assert.deepEqual(await x.audit(PAGE), [], why);

// 好友先開著我的主頁：等一下要看它自己變
const fb = await start(b, 'u=' + a.me.id); assert.equal(await fb.locator('.pf-mag').count(), 1); assert.equal(await fb.locator('.pf-text').count(), 0);

// ---- 在主頁上改 ----
const fa = await start(a, 'edit'), at = (s, o) => fa.locator(TOP + s, o), tool = (t) => at('.pf-tools .pf-t', { hasText: t }).click(), sheet = (s, o) => fa.locator('.so-sheet:last-of-type ' + s, o), ok = async () => { await sheet('.so-sf .so-btn.main').click(); await sleep(350); };
/** 畫面下一格才會重畫，數量等到對為止 */
const has = (s, why, n = 1, o) => until(async () => (await at(s, o).count()) === n, why, 4000);
const main = at('.pf-tools .so-btn'); assert.equal(await main.isDisabled(), true, '還沒改就不能發布');
await tool('樣式'); await at('.pf-mini', { hasText: '日記' }).click(); await at('.pf-ink').nth(4).click(); await has('.so-body .pf.pf-diary.t3', '樣式和主色馬上套上去');
await tool('封面'); await at('.pf-cv', { hasText: '遠山' }).click(); await has('.so-body .pf-diary .cv svg', '封面換成遠山'); await clean(a, '封面的工具');
await tool('方塊'); await clean(a, '方塊的工具'); await at('.pf-kinds button', { hasText: '文字' }).click(); await sheet('textarea').fill('白天在書店，晚上寫字。'); await has('.pf-text', '一邊打字主頁就跟著變', 1, { hasText: '晚上寫字' }); await clean(a, '改文字的面板'); await ok();
await tool('方塊'); await at('.pf-kinds button', { hasText: '倒數' }).click(); await sheet('.pf-many input').first().fill('漫展'); await sheet('input[type="date"]').fill('2031-02-08'); await ok(); await at('.pf-acts button', { hasText: '半寬' }).click(); await has('.pf-k.half', '半寬');
const [chooser] = await Promise.all([a.p.waitForEvent('filechooser'), (async () => { await tool('方塊'); await at('.pf-kinds button', { hasText: '照片牆' }).click(); })()]); await chooser.setFiles(PIC); await until(() => sheet('.pf-thumbs .so-pic img').count(), '照片傳上去'); await sheet('.pf-looks button', { hasText: '一疊' }).click(); await ok(); await has('.pf-pile', '一疊照片');
// 只有好友看得到的一塊
await at('.pf-pick[aria-label*="日子"]').click(); await at('.pf-acts button', { hasText: '誰看得到' }).click(); await sheet('.so-row', { hasText: '另外設定' }).click(); await sleep(400); await sheet('.so-row', { hasText: '所有好友' }).click(); await sleep(150); if (await sheet('.so-sf .so-btn.main').count()) await ok();
// 拿掉再復原、用鍵盤往上搬
const ids = () => fa.evaluate(() => [...document.querySelectorAll('.so-view:last-of-type .pf-k')].map((x) => x.dataset.id).join()); const before = await ids();
await at('.pf-pick.on').waitFor(); await at('.pf-acts .bad').click(); await until(async () => (await ids()) !== before, '拿掉一塊'); await at('.so-bar .so-ib').first().waitFor(); await fa.locator(TOP + 'button[aria-label="復原"]').click(); await until(async () => (await ids()) === before, '復原');
await at('.pf-pick[aria-label*="照片"]').click(); await at('.pf-grip').focus(); await a.p.keyboard.press('ArrowUp'); await until(async () => (await ids()) !== before, '方向鍵搬得動');
// 資料、誰看得到
await tool('資料'); await at('.pf-chip', { hasText: '所在地' }).click(); await sheet('input').first().fill('台中'); await sheet('.so-sw').click(); await ok(); await at('.pf-chip', { hasText: '生日' }).click(); await sheet('select').first().selectOption('3'); await sheet('select').nth(1).selectOption('7'); await ok(); await fa.locator('.so-toast button', { hasText: '放上' }).click(); await has('.pf-chip', '生日會問要不要放星座', 1, { hasText: '雙魚座' }); await clean(a, '資料的工具');
await tool('誰看得到'); await at('.so-row', { hasText: '誰看得到主頁' }).click(); await sleep(350); await sheet('.so-row', { hasText: '所有人' }).click(); await sleep(150); if (await sheet('.so-sf .so-btn.main').count()) await ok(); await clean(a, '誰看得到的工具');
// 沒按發布：離開再進來，草稿還在；別人看到的還是舊的
await sleep(1100); assert.equal((await a.rpc('home')).rev || 0, 0); assert.equal(await fb.locator('.pf-diary').count(), 0); await a.nav('Social.html#'); await sleep(500); await start(a, 'edit'); await until(() => at('.pf.pf-diary').count(), '草稿接回來'); assert.equal(await main.isDisabled(), false);
// 用陌生人的眼光看還沒發布的
await at('button[aria-label="用別人的眼光看"]').click(); await sheet('.so-row', { hasText: '陌生人' }).click(); await at('.pf-seen').waitFor(); await until(() => at('.pf-text').count(), '預覽'); assert.deepEqual([await at('.pf-pile').count(), await at('.pf-dates, .pf-date1').count()], [1, 0], '只給好友看的那一塊，陌生人看不到'); assert.equal(await at('.so-inner, .pf', { hasText: '雙魚座' }).count(), 0, '沒公開的資料也看不到'); await clean(a, '預覽'); await at('.so-bar .so-ib').first().click(); await sleep(350);
await main.click(); await until(async () => (await a.rpc('home')).rev === 1, '發布'); await until(() => fb.locator('.pf-diary .pf-text', { hasText: '晚上寫字' }).count(), '好友那邊自己變'); assert.equal(await fb.locator('.pf-pile').count(), 1); console.log('✓ 在主頁上改、草稿、復原、預覽、發布，好友那邊馬上看到');

// ---- 字條 ----
await fb.locator(TOP + '.pf-act[aria-label="留言"]').click(); await fb.locator('.so-sheet textarea').fill('昨天那首歌我單曲循環一整晚'); await fb.locator('.pf-papers button').nth(4).click(); await clean(b, '寫字條'); await fb.locator('.so-sheet .so-sf .so-btn').click(); await until(() => fb.locator('.pf-notes .pf-slip.p4', { hasText: '單曲循環' }).count(), '貼上去'); await sleep(500); await clean(b, '留言板');
const mine = await start(a, ''); await until(() => mine.locator('.pf-book .pf-slip', { hasText: '單曲循環' }).count(), '主人的主頁上出現那一張'); await clean(a, '自己的主頁'); await mine.locator(TOP + '.pf-act[aria-label="留言板"]').click();
await mine.locator(TOP + '.pf-notes .pf-slip footer > .so-ib').click(); await mine.locator('.so-menu button', { hasText: '回覆' }).click(); await sheet('textarea').fill('下次一起去現場'); await ok(); await until(() => fb.locator('.pf-re', { hasText: '下次一起去現場' }).count(), '寫的人看到回覆'); console.log('✓ 留字條、主人回覆，兩邊都是即時的');

// ---- 兩台裝置都改過 ----
await start(a, 'edit'); await tool('樣式'); await at('.pf-mini', { hasText: '展覽' }).click(); const far = await a.rpc('home'); await a.rpc('home_set', { p_patch: { style: 'post' }, p_rev: far.rev }); await main.click(); await fa.locator('.so-sheet', { hasText: '另一台裝置發布過了' }).waitFor(); await clean(a, '兩份不一樣'); assert.equal((await a.rpc('home')).style, 'post', '還沒選之前不會蓋掉'); await sheet('.so-row', { hasText: '用這裡改的' }).click(); await until(async () => (await a.rpc('home')).style === 'wall', '用這裡改的'); console.log('✓ 兩台都改過：先問再蓋');

// ---- 來訪：兩邊都開才算 ----
const vis = await start(a, 'visitors'); await clean(a, '來訪關著'); await vis.locator(TOP + '.so-foot .so-btn').click(); await until(() => vis.locator('.pf-visit').count(), '打開來訪'); await b.rpc('visitors_set', { p_on: true }); await start(b, 'u=' + a.me.id); await until(() => vis.locator('.pf-log li', { hasText: 'Haru' }).count(), '看到誰來過', 12000); await clean(a, '簽到簿');
await b.rpc('visit_clear', { p_user: a.me.id }); await vis.locator('.so-seg button', { hasText: '我去過的' }).click(); await vis.locator('.so-seg button', { hasText: '來過我這裡' }).click(); console.log('✓ 來訪：兩邊都打開才看得到');
assert.deepEqual([a.errors, b.errors], [[], []]); await a.ctx.close(); await b.ctx.close();

// ---- 分享連結：沒加好友的人只看到公開的部分 ----
await open(c); await c.p.goto(WEB + '/?yw_open=' + encodeURIComponent('/link/social/home=' + a.me.id)); await c.p.waitForFunction(() => window.WarmthOS); const fc = await until(() => c.frame('Social.html'), '連結打開好友頁', 15000); await fc.waitForSelector('.pf-wall', { timeout: 15000 }); await fc.locator('.so-foot .so-btn', { hasText: '加好友' }).waitFor(); assert.equal(await fc.locator('.pf-dates, .pf-date1').count(), 0); assert.deepEqual(await c.audit('Social.html'), []);
await a.rpc('home_set', { p_patch: { who: 'friends' }, p_rev: null }); await c.nav('Social.html#home=' + a.me.id + '&'); await sleep(200); await c.nav('Social.html#home=' + a.me.id); await until(() => c.frame('Social.html').locator('.pf-shut').count(), '關起來的門'); assert.deepEqual(await c.audit('Social.html'), []); assert.deepEqual(c.errors, []);
console.log('✓ 分享連結：陌生人看公開的部分，改成只給好友就是關著的門'); await done();

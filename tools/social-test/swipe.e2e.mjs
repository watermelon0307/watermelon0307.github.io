// 從左緣往右拖（外殼的手勢）：一次只退一頁。好友的頁面；聊天室裡疊著的小程式；朋友圈裡疊著的一層；拖一點點放手會彈回去；面板先收；最後才關視窗。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b);
await open(a, { seed: { 'warmth.lang': 'zh-Hant' } });
const wait = async (fn, what, ms = 12000) => { const end = Date.now() + ms; for (;;) { try { const x = await fn(); if (x) return x; } catch { /* 還沒好 */ } if (Date.now() > end) throw Error('等不到：' + what); await sleep(80); } };
const top = () => a.p.evaluate(() => document.querySelector('.wos-win.top iframe')?.src.split('/').pop() || '桌面');
/** 拖到螢幕的幾成；slow＝放手前停一下（不算快速滑） */
const swipe = async (to = .8, slow = false) => { await a.p.mouse.move(3, 430); await a.p.mouse.down(); const end = 390 * to; for (let x = 18; x <= end; x += 34) { await a.p.mouse.move(x, 432); await sleep(14); } if (slow) await sleep(160); await a.p.mouse.up(); await sleep(520); };

// ---- 隱私 → 黑名單 ----
await a.nav('Social.html#privacy'); const so = () => a.frame('Social.html'); await wait(() => so().locator('.so-row', { hasText: '黑名單' }).first().isVisible(), '隱私');
const views = () => so().locator('.so-view:not(.out)').count(); assert.equal(await views(), 1);
await so().locator('.so-row', { hasText: '黑名單' }).first().click(); await wait(async () => (await views()) === 2, '黑名單'); await sleep(450);
await swipe(.2, true); assert.equal(await views(), 2, '拖一點點放手：留在原本那一頁'); assert.equal(await so().locator('.so-view').last().evaluate((n) => n.style.transform), '');
assert.equal(await so().locator('.so-view').first().evaluate((n) => n.style.visibility), 'hidden');
await swipe(); assert.equal(await views(), 1, '只退一頁'); assert.match(await top(), /Social/); assert.equal(await so().locator('.so-view').first().evaluate((n) => n.style.visibility), '');
await swipe(); assert.ok(!/Social/.test(await top()), '退到底才關視窗'); console.log('✓ 好友的頁面：一次退一頁，退到底才關');

// ---- 聊天室裡疊著的小程式 ----
await a.nav('Link.html#room=' + room); const chat = () => a.frame('Link.html'); await wait(() => chat().locator('.lk-comp').isVisible(), '聊天室'); await wait(() => chat().evaluate(() => !!window.WarmthLinkExt?.mini), '擴充');
await chat().evaluate(() => window.WarmthLinkExt.mini()); await wait(() => chat().locator('.lk-over .so-view').isVisible(), '抽屜'); await sleep(400);
await chat().evaluate(() => window.WarmthLinkExt.over.stage.push((v) => { v.title('第二頁'); v.draw(() => 'x'); })); await sleep(400); const deep = () => chat().evaluate(() => window.WarmthLinkExt.over.stage?.views.length || 0);
const n = await deep(); assert.ok(n >= 2); await swipe(); assert.equal(await deep(), n - 1); while ((await deep()) > 1) await swipe();
await swipe(.2, true); assert.equal(await deep(), 1, '拖一點點：小程式還在'); assert.equal(await chat().locator('.lk-over').evaluate((n) => n.style.transform + getComputedStyle(n).animationName), 'none');
await swipe(); await sleep(300); assert.equal(await deep(), 0); assert.equal(await chat().locator('.lk-over').count(), 0); assert.ok(await chat().locator('.lk-comp').isVisible()); assert.match(await top(), /Link/);
await chat().locator('[data-a="plus"], .cr-plus').first().click(); await wait(() => chat().evaluate(() => !!window.WarmthLinkExt.S.chat.panel), '＋面板'); await swipe(); assert.equal(await chat().evaluate(() => window.WarmthLinkExt.S.chat.panel || ''), '', '先收＋面板'); assert.match(await top(), /Link/);
await swipe(); assert.ok(!/Link/.test(await top())); console.log('✓ 聊天室：小程式一頁一頁退，再收面板，最後才離開');

// ---- 朋友圈疊著的一層 ----
await a.nav('Moments.dc.html'); const mo = () => a.frame('Moments.dc.html'), lays = () => mo().locator('.mvx-over:not(.out)').count(); await wait(() => mo().evaluate(() => !!WOS.instance()?.__moments?.open), '朋友圈');
await mo().evaluate((id) => WOS.instance().__moments.open('person', { id }), b.me.id); await wait(() => mo().locator('.mvx-over .so-view').first().isVisible(), '疊著的一層'); await sleep(500); await swipe(.2, true); assert.equal(await lays(), 1, '拖一點點：還在');
await swipe(); await sleep(300); assert.equal(await lays(), 0); assert.match(await top(), /Moments/); await swipe(); assert.ok(!/Moments/.test(await top())); console.log('✓ 朋友圈：先收疊著的那一層');
assert.deepEqual(a.errors, []); await done(); console.log('✓ 左緣右滑全部走過');

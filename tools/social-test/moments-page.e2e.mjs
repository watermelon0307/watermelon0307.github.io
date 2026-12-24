// 朋友圈頁面上的兩邊：角色那一頁照舊、好友蓋在上面；上次在哪邊下次就從哪邊打開；通知和分享的連結直接開那一則，
// 已經開著也行、同一則點兩次也行，返回是好友動態；陌生人點連結只知道看不到；切過去的時候才載聯機的程式。
import assert from 'node:assert/strict';
import { account, befriend, sleep, done } from './kit.mjs';
import { F, V, PAGE, at, on, ok, until, line, say, back, start, page, friends, reload, face, photos, media, post, refuse, inks } from './moments-lib.mjs';

const a = await account('藍瀨', face('aobuta-mai.jpg')), b = await account('Haru', face('aobuta-sakuta.jpg')), s = await account('路人'); await befriend(a, b); await b.rpc('moment_doors', { p_open: [a.me.id] }); await a.rpc('moment_doors', { p_open: [b.me.id] });
const tab = (x) => F(x).locator('#mroot .mo-sw [aria-selected="true"]').innerText(), shut = (x) => F(x).evaluate(() => !document.querySelector('.mo-layer.on') && !document.getElementById('dc-root').inert), shellBack = async (x) => { await x.p.evaluate(() => WarmthOS.back()); await sleep(320); };
/** 角色那一頁現在的樣子：每一個節點的位置和幾個主要的樣式 */
const face0 = (x) => F(x).evaluate(() => [...document.querySelectorAll('#mroot *')].filter((n) => !n.closest('.mo-sw')).map((n) => { const c = getComputedStyle(n), r = n.getBoundingClientRect(); return [n.tagName, c.display, c.color, c.backgroundColor, c.fontSize, c.padding, Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)].join(); }));

await start(a); const got = []; a.p.on('request', (r) => got.push(new URL(r.url()).pathname)); await page(a); assert.equal(await tab(a), '角色'); assert.ok(await F(a).locator('#mroot .hdr').first().isVisible()); assert.equal(got.filter((u) => /os\/(moments\/(feed|entry|compose)|link\/cards)\.mjs|moments\.css/.test(u)).length, 0, '還沒切過去就載了好友的程式');
await F(a).evaluate(() => Promise.race([Promise.allSettled(document.getAnimations().filter((x) => x instanceof CSSTransition).map((x) => x.finished)), new Promise((ok) => setTimeout(ok, 1500))])); await sleep(300);   // 底色還在淡入的時候不算
const was = await face0(a); assert.ok(was.length > 40); ok('打開是角色那一頁，好友的畫面都還沒載');

// ---------- 沒切過去的人：小圓點、連結 ----------
const [red, blue] = await photos(a, [['紅', 1200, 900], ['藍', 900, 1200]]), up = await media(b, red.buffer), up2 = await media(b, blue.buffer), id = await post(b, { text: '校慶那天的天空。', photos: [{ id: up, w: 1200, h: 900 }, { id: up2, w: 900, h: 1200 }] });
await until(async () => (await F(a).locator('#mroot .mo-sw button').nth(1).getAttribute('aria-label')) === '好友，有新的', '好友那邊的小圓點', 25000); assert.equal(got.filter((u) => /compose\.mjs/.test(u)).length, 0); ok('好友發了新的：好友兩個字旁邊有小圓點');
await friends(a); await say(a, '.mo-e .mo-tx', '校慶那天的天空'); await until(async () => (await inks(a, V + '.mo-e .mo-ph img')).join('') === '紅藍', '照片'); await until(async () => !(await F(a).locator('#mroot .mo-sw i').count()), '看過就沒有圓點'); assert.equal(await F(a).evaluate(() => document.getElementById('dc-root').inert), true);
await at(a, '.mo-sw button', '角色').click(); await until(() => shut(a), '回到角色'); const now = await face0(a), diff = now.filter((x, i) => x !== was[i]); assert.equal(now.length, was.length); assert.deepEqual(diff.slice(0, 5), [], '角色那一頁有東西變了樣'); const dock = F(a).locator('#mroot .dock button').nth(1); await dock.click(); await until(async () => (await dock.getAttribute('aria-pressed')) === 'true', '角色那一頁的按鈕'); await shellBack(a); ok('切過去再切回來：角色那一頁的 ' + was.length + ' 個節點，位置和樣子都沒有變，按鈕照常');

// ---------- 記得在哪一邊；連結 ----------
await page(a); if (await shut(a)) await friends(a); await reload(a); await page(a); await say(a, '.mo-e .mo-tx', '校慶那天的天空'); assert.equal(await shut(a), false); ok('上次在好友，整支手機重開還是好友');
for (let n = 0; n < 2; n++) { await a.nav(PAGE + '#m=' + id); await until(async () => (await at(a, '.mo-e.solo').count()) === 1, '連結打開那一則'); assert.equal(await at(a, '.so-bar h1').innerText(), '動態'); await shellBack(a); await until(async () => (await at(a, '.mo-pen').count()) === 1, '返回是好友動態'); } ok('頁面已經開著，點通知也會打開那一則；同一則點兩次都行');
await at(a, '.mo-sw button', '角色').click(); await until(() => shut(a), '回到角色'); await reload(a); await page(a, '#m=' + id); await until(async () => (await at(a, '.mo-e.solo').count()) === 1, '連結打開那一則'); await back(a); await say(a, '.mo-e .mo-tx', '校慶那天的天空'); await reload(a); await page(a); assert.equal(await shut(a), true); ok('從連結進來不算選過：下次還是從角色開始');

// ---------- 看不到的人 ----------
await Promise.all([s.rpc('moment', { p_id: id }), s.rpc('moment_talk', { p_id: id, p_before: null }), s.rpc('moment_react', { p_id: id, p_kind: 'tea' }), s.rpc('moment_say', { p_moment: id, p_id: id, p_text: '嗨' })].map((p) => refuse(p, /LINK_NOT_FOUND/))); assert.equal(JSON.stringify(await s.rpc('moments', { p_opts: { user: b.me.id } })).includes(up), false);
await start(s); await page(s, '#m=' + id); await say(s, '.so-empty', '看不到這則動態'); assert.equal(/Haru|校慶/.test(await line(F(s).locator('.mo-layer'))), false); ok('陌生人點連結：只說看不到，沒有名字也沒有內容');

for (const x of [a, s]) assert.deepEqual(x.errors, [], x.nick + ' 的頁面有錯誤'); await done(); process.exit(0);

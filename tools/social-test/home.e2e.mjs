// 個人主頁：拖曳排序 → 發布 → 好友看到新順序；「只有自己」的看不到；沒發布的草稿看不到；作品按喜歡、留言；封鎖後找不到
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'); await befriend(a, b); const seed = { 'warmth.lang': 'zh-Hant' };
const M = (i, t, d, see = 'all') => ({ i, t, w: 'f', see, d }), work = crypto.randomUUID();
await a.rpc('work_save', { p_id: work, p_work: { kind: 'novel', title: '夜航船', body: '港口的故事', own: 'orig', see: 'all', prog: { n: 3, of: 10, u: '章', s: 'going' } } });
await a.rpc('home_save', { p_doc: { lay: 'mist', cover: { k: 'sky' }, mods: [M('one1', 'notice', { x: '第一塊' }), M('two2', 'quote', { x: '第二塊' }), M('thr3', 'text', { h: '第三塊', x: '內文' }), M('sec4', 'text', { h: '秘密', x: '不給看' }, 'me'), M('wrk5', 'works', {}), M('brd6', 'board', { who: 'friends' })] }, p_publish: true });
await open(a, { seed }); await open(b, { seed }); const order = (f) => f.evaluate(() => [...[...document.querySelectorAll('.so-view')].at(-1).querySelectorAll('.hm-m')].map((x) => x.dataset.i).join(' '));
await b.nav('Profile.html#u=' + a.me.id); const B = b.frame('Profile.html'); await B.locator('.hm-m').first().waitFor({ timeout: 20000 }); assert.equal(await order(B), 'one1 two2 thr3 wrk5 brd6'); console.log('✓ 好友看到發布的主頁，看不到只有自己的那一塊');

await a.nav('Profile.html#edit'); const A = a.frame('Profile.html'); await A.locator('.he-hit').first().waitFor({ timeout: 20000 }); await sleep(600); assert.equal(await A.locator('.hm-m[data-i="sec4"] .lock').count(), 1);
await A.evaluate(() => document.querySelector('[data-i="two2"]').scrollIntoView({ block: 'center' })); await sleep(300);
const g = await A.locator('[data-i="one1"] .grip').boundingBox(), t = await A.locator('[data-i="thr3"]').boundingBox(); await a.p.mouse.move(g.x + 20, g.y + 20); await a.p.mouse.down(); await a.p.mouse.move(g.x + 10, g.y + 60, { steps: 4 }); await a.p.mouse.move(t.x + 60, t.y + t.height - 4, { steps: 12 }); await sleep(120); assert.equal(await A.locator('.he-ghost').count(), 1);
await a.p.mouse.up(); await sleep(1800); const now = await order(A); assert.equal(now, 'two2 thr3 one1 sec4 wrk5 brd6'); assert.equal((await b.rpc('home', { p_user: a.me.id })).doc.mods[0].i, 'one1', '沒發布前好友還是看到舊的'); console.log('✓ 拖曳換了順序，草稿存好了，別人還沒看到');

await A.getByRole('button', { name: '發布', exact: true }).click(); for (let i = 0; i < 40 && (await b.rpc('home', { p_user: a.me.id })).doc.mods[0].i !== 'two2'; i++) await sleep(200); await B.evaluate(() => location.reload()); await sleep(800); const B2 = b.frame('Profile.html'); await B2.locator('.hm-m').first().waitFor({ timeout: 20000 }); for (let i = 0; i < 60 && (await order(B2)) !== 'two2 thr3 one1 wrk5 brd6'; i++) await sleep(200);   // 先畫留著的那一份，再換成新的
  assert.equal(await order(B2), 'two2 thr3 one1 wrk5 brd6'); assert.ok(!(await B2.locator('body').innerText()).includes('不給看')); console.log('✓ 發布後好友看到新的順序');

await B2.locator('[data-i="wrk5"] button').last().click(); await B2.locator('.wk-one .lk').click(); await B2.locator('.wk-one .lk.on').waitFor(); await sleep(600); assert.equal((await a.rpc('work', { p_id: work })).likes, 1); await B2.locator('.so-ib[aria-label="返回"]').last().click(); await sleep(500);
await B2.locator('[data-i="brd6"] button').last().click(); await B2.locator('.gb-say textarea').fill('路過坐一下'); await B2.getByRole('button', { name: '送出' }).click(); await B2.locator('.hm-notes li').first().waitFor(); assert.equal((await a.rpc('wall', { p_user: a.me.id })).l[0].text, '路過坐一下'); console.log('✓ 好友按了喜歡、留了言，主人看得到');
// 主頁上只放最近四則：超過的要有「全部」可以點進去，不能只剩「留一句話」
for (let i = 2; i <= 6; i++) await b.rpc('wall_say', { p_user: a.me.id, p_text: '第 ' + i + ' 則' }); await B2.evaluate(() => location.reload()); await sleep(800); const B4 = b.frame('Profile.html'); await B4.locator('[data-i="brd6"] header button', { hasText: '全部 6' }).click(); await B4.locator('.so-view:not(.out)').last().locator('.hm-notes li', { hasText: '路過坐一下' }).waitFor(); assert.equal(await B4.locator('.so-view:not(.out)').last().locator('.hm-notes > li').count(), 6); console.log('✓ 留言多的時候點得到全部');

await a.rpc('block', { p_user: b.me.id }).catch(() => a.rpc('block', { p_id: b.me.id })); await B2.evaluate(() => location.reload()); await sleep(800); const B3 = b.frame('Profile.html'); await B3.locator('.so-empty, .so-view').first().waitFor({ timeout: 20000 }); await sleep(1500); assert.equal(await B3.locator('.hm-m').count(), 0, '封鎖後連快取都不顯示'); console.log('✓ 封鎖後看不到，也不留舊畫面');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();

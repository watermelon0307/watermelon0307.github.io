// 兩種不方便的時候：連不上（看得到上次的內容、寫好的留著、連上了再送）；系統設成減少動態效果（開、退、寫、留言都照常）。
import assert from 'node:assert/strict';
import { account, befriend, sleep, done, API } from './kit.mjs';
import { F, V, at, on, ok, until, say, back, start, page, friends, pen, send, entry, post, face } from './moments-lib.mjs';

const a = await account('藍瀨', face('aobuta-mai.jpg')), c = await account('小滿', face('aobuta-tomoe.jpg')); await befriend(a, c); await a.rpc('moment_doors', { p_open: [c.me.id] }); await c.rpc('moment_doors', { p_open: [a.me.id] }); for (const t of ['操場邊的樹開花了。', '剛剛發的一則。']) await post(c, { text: t });

// ---------- 連不上 ----------
await start(a); await page(a); await friends(a); await entry(a, '剛剛發的一則').waitFor(); await sleep(700); const cut = (r) => r.abort(); await a.ctx.route(API + '/**', cut);
await F(a).evaluate(() => location.reload()); await sleep(1500); await until(() => at(a, '.mo-stale').count(), '說連不上', 30000); await say(a, '.mo-e .mo-tx', '剛剛發的一則'); await say(a, '.mo-e .mo-tx', '操場邊的樹'); ok('連不上：看得到上次的內容，也說了這是上次的');
await pen(a); await F(a).fill(V + '.mo-ink textarea', '沒有網路的時候寫的。'); await send(a); await until(async () => /連不上|網路|連線/.test(await on(a, '.so-toast').innerText()), '說沒有送出去'); assert.equal(await at(a, '.mo-ink textarea').inputValue(), '沒有網路的時候寫的。'); await back(a); await a.ctx.unroute(API + '/**', cut);
await at(a, '.mo-stale button').click(); await until(async () => !(await at(a, '.mo-stale').count()), '連上了', 30000); await pen(a); assert.equal(await at(a, '.mo-ink textarea').inputValue(), '沒有網路的時候寫的。'); await send(a); await until(async () => (await c.rpc('moments')).posts.some((p) => p.text === '沒有網路的時候寫的。'), '送出去了'); assert.equal((await c.rpc('moments')).posts.length, 3); ok('沒有網路的時候寫的不會不見，連上了再發，只有一則');

// ---------- 減少動態效果 ----------
await post(a, { text: '給小滿看的一則。', ask: true }); await start(c, { reduced: true }); await page(c); await friends(c); await entry(c, '給小滿看的一則').locator('.say').click(); await at(c, '.mo-say textarea').fill('看到了'); await at(c, '.mo-say .go').click(); await say(c, '.mo-c', '看到了');
assert.equal(await F(c).evaluate(() => document.getAnimations().filter((x) => x.playState === 'running' && x.effect.getTiming().duration > 1).length), 0); await back(c); await pen(c); await at(c, '.mo-ink textarea').fill('寫到一半'); await back(c); await pen(c); await until(async () => (await at(c, '.mo-ink textarea').inputValue()) === '寫到一半', '草稿'); ok('減少動態效果：開、退、寫、留言都照常，沒有東西在動');

for (const x of [a, c]) assert.deepEqual(x.errors, [], x.nick + ' 的頁面有錯誤'); await done(); process.exit(0);

// 自己的禮物櫃：一件、六件、四十件；還沒拆的站在櫃子上面；排最上面那一層、收起來、放回去、給誰看；主頁上的那一塊。
// 這個人把動態效果關掉了：拆開不放動畫，一樣拆得開。朋友來看的那一邊在 gifts-visit.e2e.mjs。
import { strict as assert } from 'node:assert';
import { account, befriend, sleep, done, id, ok, until, enter, put, go, last, back, look, bad } from './gifts-kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), c = await account('住在海邊那條巷子底、養了三隻貓的小滿'); await befriend(a, b); await befriend(c, b);
await enter(b, { reduced: true }); const names = (x) => x.evaluateAll((l) => l.map((n) => n.getAttribute('aria-label').split('，')[0]));

// ---------- 一件、六件、還沒拆的 ----------
const [first] = put(b, [a, c], 1, '看到就想到你'); let f = await go(b, 'gifts', '.gf-item'); assert.equal(await f.locator('.gf-item').count(), 1); assert.match(await f.locator('.so-big').innerText(), /禮物櫃\s+1 件/); put(b, [a, c], 5); f = await go(b, 'gifts', '.gf-item'); assert.equal(await f.locator('.gf-item').count(), 6); assert.match(await f.locator('.so-big').innerText(), /6 件，2 位朋友送的/);
await a.rpc('gift_send', { p_room: null, p_to: b.me.id, p_gift: 'shell', p_note: '在海邊撿的', p_wrap: 'grid-moss', p_at: null, p_client: id(), p_price: 0 }); await f.locator('.gf-top button').waitFor(); assert.match(await f.locator('.so-big').innerText(), /1 份還沒拆/); await look(b, '櫃子');
await f.locator('.gf-top button').click(); await f.locator('.gf-shut').waitFor(); await sleep(350); await look(b, '還沒拆'); await last(f, '.so-foot button').click(); await f.locator('.gf-letter', { hasText: '在海邊撿的' }).waitFor(); await last(f, '.so-foot button', { hasText: '說聲謝謝' }).waitFor(); await sleep(300); await look(b, '拆開以後'); await back(f);
await until(async () => await f.locator('.gf-item').count() === 7 && !await f.locator('.gf-top').count(), '拆開的收進櫃子裡'); ok('一件、六件；還沒拆的站在櫃子上，拆開就收進去');

// ---------- 四十件 ----------
const ids = put(b, [a, c], 33); f = await go(b, 'gifts', '.gf-item'); assert.equal(await f.locator('.gf-item').count(), 40); await f.evaluate(() => { document.querySelector('.so-body').scrollTop = 1e6; }); await sleep(400); await look(b, '四十件的最下面'); assert.equal(await f.evaluate(() => [...document.querySelectorAll('.gf-item img')].filter((i) => !i.naturalWidth).length), 0, '每一張圖都畫得出來');

// ---------- 最上面那一層 ----------
await f.locator('.so-row', { hasText: '最上面那一層' }).click(); await f.locator('.gf-goods').waitFor(); await sleep(400); const tick = last(f, '[role=checkbox]'), want = []; for (const i of [4, 0, 2]) { want.push((await names(tick))[i]); await tick.nth(i).click(); }
for (const i of [6, 8]) await tick.nth(i).click(); await tick.nth(10).click(); await f.locator('.so-toast.on', { hasText: '最多五件' }).waitFor(); await look(b, '排最上面那一層'); for (const i of [6, 8]) await tick.nth(i).click(); for (let t = 0; t < 40 && (await names(last(f, '.gf-ledge .gf-item'))).length !== want.length; t++) await sleep(100); assert.deepEqual(await names(last(f, '.gf-ledge .gf-item')), want);
await last(f, '.so-foot button').click(); const top = f.locator('.gf-shelf.top .gf-item'); await until(async () => await top.count() === 3, '擺上去了'); assert.deepEqual(await names(top), want); assert.equal(await f.locator('.gf-item').count(), 40); ok('四十件都在；自己挑的照順序擺在最上面，最多五件');

// ---------- 收起來、放回去 ----------
const word = await top.first().getAttribute('aria-label'), act = async (label, say) => { await last(f, '[aria-label="更多"]').click(); await f.getByRole('menuitem', { name: label }).click(); await f.locator('.so-toast.on', { hasText: say }).waitFor(); await sleep(300); await back(f); };
await f.evaluate(() => { document.querySelector('.so-body').scrollTop = 0; }); await top.first().click(); await f.locator('.gf-gift').waitFor(); await sleep(400); await act(/^收起來/, '收起來了'); await until(async () => await f.locator('.gf-item').count() === 39, '櫃子裡看不到'); assert.equal((await a.rpc('gifts', { p_user: b.me.id })).total, 39);
await f.locator('.so-row', { hasText: '收起來的' }).click(); const kept = last(f, 'button.gf-good'); await kept.waitFor(); await sleep(400); assert.deepEqual([await kept.count(), await kept.getAttribute('aria-label')], [1, word]); await look(b, '收起來的'); await kept.click(); await f.locator('.gf-gift').waitFor(); await sleep(400); await act(/^放回櫃子/, '放回櫃子了'); await f.locator('text=沒有收起來的').waitFor(); assert.equal((await a.rpc('gifts', { p_user: b.me.id })).total, 40); ok('收起來的只有自己找得到，放得回去');

// ---------- 給誰看 ----------
f = await go(b, 'gifts', '.gf-item'); const row = f.locator('.so-row', { hasText: '誰看得到' }); assert.match(await row.innerText(), /好友/); await row.click(); await f.locator('.so-sheet .so-row', { hasText: '只有自己' }).click(); await f.locator('.so-sheet .so-btn.main').click(); await until(async () => /只有自己/.test(await row.innerText()), '改成只有自己'); assert.equal((await a.rpc('gifts', { p_user: b.me.id })).open, false); ok('禮物櫃可以只留給自己看');

// ---------- 主頁上的那一塊 ----------
await b.rpc('gift_favs', { p_ids: [ids[2], first, ids[7], ids[9], ids[11]] }); await b.rpc('home_set', { p_patch: { layout: [{ id: 'bb1', type: 'gifts' }] }, p_rev: null }); f = await go(b, '', '.gf-ledge'); const ledge = f.locator('.gf-ledge'); await ledge.scrollIntoViewIfNeeded(); assert.equal(await ledge.locator('.gf-item').count(), 5);
assert.ok(await ledge.evaluate((n) => { const r = n.getBoundingClientRect(); return [...n.querySelectorAll('.gf-item > img')].every((i) => { const q = i.getBoundingClientRect(); return q.left > r.left - 3 && q.right < r.right + 3; }); }), '五件都在木架上，不掛在外面'); await ledge.locator('.gf-item').nth(1).click(); await f.locator('.gf-gift', { hasText: '看到就想到你' }).waitFor(); ok('主頁上擺著挑好的五件，點得開');

assert.deepEqual(bad, []); ok('每一頁：霧和夜、手機和平板都沒有東西超出、切到、太小、太淡'); assert.deepEqual(b.errors, []); await done(); process.exit(0);

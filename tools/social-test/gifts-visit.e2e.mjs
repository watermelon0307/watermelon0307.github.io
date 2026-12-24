// 朋友來看禮物櫃：看得到擺出來的、看不到設定；字條兩個人都點頭才給別人看；直接送一份；櫃門關著的時候；自己送出的清單、取消約好的。
import { strict as assert } from 'node:assert';
import { account, befriend, sleep, done, id, sql, ok, until, enter, put, go, last, back, look, bad } from './gifts-kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), c = await account('住在海邊那條巷子底、養了三隻貓的小滿'), d = await account('阿樹'); await befriend(a, b); await befriend(c, b); await befriend(d, b); await befriend(a, c);
sql(`select public.warmth_coins_add('${a.session.user.id}', 100, 'grant', 't1', '測試')`); const purse = () => +sql(`select coins from public.warmth_wallets where user_id = '${a.session.user.id}'`);
const [mine] = put(b, [a], 1, '我寫的'), [theirs] = put(b, [c], 1, '只有我們知道'), [other] = put(b, [d], 1); put(b, [a, c, d], 9); await b.rpc('gift_favs', { p_ids: [theirs, mine] }); await enter(a);

// ---------- 來看 ----------
let f = await go(a, 'gifts=' + b.me.id, '.gf-item'); assert.match(await f.locator('.so-big').innerText(), /藍瀨的禮物櫃\s+12 件/); assert.equal(await f.locator('.gf-item').count(), 12); assert.equal(await f.locator('.so-row').count(), 0, '別人看不到設定'); assert.ok(!(await f.locator('.so-body').innerText()).includes('阿樹'), '不認識的人送的不寫名字'); await look(a, '朋友來看');
const top = f.locator('.gf-shelf.top .gf-item'), note = () => f.locator('.gf-gift').innerText(); await top.first().click(); await f.locator('.gf-gift').waitFor(); await sleep(500); assert.ok(!(await note()).includes('只有我們知道')); await look(a, '朋友看一份');
await b.rpc('gift_set', { p_id: theirs, p_set: { yes: true } }); await sleep(600); assert.equal((await a.rpc('gift', { p_id: theirs })).gift.note, undefined, '只有一邊點頭還不算'); await c.rpc('gift_set', { p_id: theirs, p_set: { yes: true } }); await back(f); await top.first().click(); await f.locator('.gf-gift', { hasText: '只有我們知道' }).waitFor(); await sleep(400); await back(f);
await top.nth(1).click(); await f.locator('.gf-gift', { hasText: '我寫的' }).waitFor(); await sleep(400); assert.match(await note(), /藍瀨在 .+ 拆開/); await back(f); ok('朋友看得到擺出來的，看不到設定；字條要送的人和收的人都同意');

// ---------- 直接送一份，約好時間，再取消 ----------
await last(f, '.so-foot button').click(); await f.locator('.gf-good').first().waitFor(); await sleep(400); assert.match(await last(f, '.so-bar').innerText(), /送給 ?藍瀨/); await look(a, '挑一份'); await last(f, '.gf-good').first().click(); await f.locator('.gf-desk').waitFor(); await sleep(400); await look(a, '包起來'); await back(f);
await last(f, '.gf-good:has-text("小夜燈")').click(); await f.locator('.gf-desk').waitFor(); await sleep(300); await last(f, 'textarea').fill('晚安'); await last(f, '.so-row').click(); await f.locator('.so-sheet .so-row', { hasText: '選一個時間' }).click(); await sleep(300); await f.locator('.so-sheet .so-btn.main').click(); await until(async () => !/現在/.test(await last(f, '.so-row').innerText()), '時間選好了');
await last(f, '.so-foot button').click(); await f.locator('.so-toast.on', { hasText: '送到' }).waitFor(); assert.equal(purse(), 40); await f.locator('.so-toast button').click(); await last(f, '.so-row:has-text("小夜燈")').first().waitFor(); await sleep(400); await look(a, '送出的'); await last(f, '.so-row:has-text("小夜燈")').first().click(); await f.locator('.gf-gift', { hasText: '晚安' }).waitFor(); await sleep(400); await look(a, '約好時間的一份');
await last(f, '.so-foot button').click(); await f.locator('.so-sheet, [role=alertdialog]').getByRole('button', { name: '取消這一份' }).click(); await until(() => purse() === 100, '退回 60'); await f.locator('.so-row', { hasText: '你取消了' }).waitFor(); assert.equal((await b.rpc('gifts')).sealed.length, 0); ok('從櫃子送：約好時間、在送出的清單看得到、取消就退回來');

// ---------- 還沒拆的那一份，送的人看得到狀態 ----------
await a.rpc('gift_send', { p_room: null, p_to: b.me.id, p_gift: 'shell', p_note: '', p_wrap: 'grid-moss', p_at: null, p_client: id(), p_price: 0 }); await last(f, '.so-row').filter({ hasText: '還沒拆' }).first().waitFor(); await b.rpc('gift_open', { p_id: (await b.rpc('gifts')).sealed[0].id }); await until(async () => /貝殼\s+給 ?藍瀨，拆開了/.test(await last(f, '.so-body').innerText()), '清單自己更新成拆開了'); ok('送出的清單：對方一拆就變');

// ---------- 櫃門關著 ----------
await b.rpc('gift_seen', { p_who: 'me' }); f = await go(a, 'gifts=' + b.me.id, '.gf-leafs'); assert.match(await f.locator('.so-body').innerText(), /藍瀨的禮物櫃[\s\S]*櫃門關著/); assert.equal(await f.locator('.gf-item').count(), 0); await look(a, '櫃門關著'); await last(f, '.so-foot button').click(); await f.locator('.gf-good').first().waitFor(); f = await go(a, 'gifts=' + d.me.id, '.gf-leafs'); assert.equal(await f.locator('.so-foot button').count(), 0, '不是好友：不能看也不能送'); ok('不給看的時候櫃門關著；好友還是送得到');

assert.deepEqual(bad, []); ok('每一頁：霧和夜、手機和平板都沒有東西超出、切到、太小、太淡'); assert.deepEqual(a.errors, []); await done(); process.exit(0);

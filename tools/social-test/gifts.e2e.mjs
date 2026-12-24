// 送一份禮物，從頭到尾：挑、寫、包、送 → 對方在聊天裡拆開 → 說謝謝。再加上錢最容易出錯的地方：
// 送出後沒收到回音又按一次、改了內容再按、虹幣不夠、收回、約好時間；最後是群組（只有收的人能拆）。
import { strict as assert } from 'node:assert';
import { account, befriend, sleep, done, id, sql, ok, until, enter } from './gifts-kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), c = await account('小滿'), ab = await befriend(a, b); await befriend(a, c); await befriend(b, c);
const gid = (await a.rpc('group_create', { p_name: '週末去看海', p_ids: [b.me.id, c.me.id] })).room;
sql(`select public.warmth_coins_add('${a.session.user.id}', 200, 'grant', 't1', '測試')`);
const purse = () => +sql(`select coins from public.warmth_wallets where user_id = '${a.session.user.id}'`), count = () => +sql(`select count(*) from public.warmth_link_gifts where sender = '${a.me.id}' and receiver = '${b.me.id}'`);
await enter(a); await enter(b); for (const x of [a, b]) await x.nav('Link.html#room=' + ab);
const fa = a.frame('Link.html'), fb = b.frame('Link.html'), page = fa.locator('.so-view').last(), clear = async (x) => assert.deepEqual(await x.audit('Link.html'), []);
const shop = async () => { await fa.locator('[data-a="panel"][data-p="plus"]').click(); await fa.locator('[data-a="gift-new"]').click(); }, pick = async (name) => { await page.locator('.gf-good', { hasText: name }).click(); await fa.locator('.gf-desk').waitFor(); }, send = page.locator('.so-foot button'), note = page.locator('.gf-letter textarea');

// ---------- 挑、寫、包 ----------
await shop(); await page.locator('.gf-good').first().waitFor(); await sleep(400);
assert.match(await page.locator('.so-bar').innerText(), /送給 ?藍瀨\s+你有 200 虹幣/); await clear(a); await pick('熱可可'); await note.fill('會議辛苦了'); assert.equal(await page.locator('.gf-letter time').innerText(), '5/120');
await note.fill('長'.repeat(140)); assert.equal([...await note.inputValue()].length, 120); await note.fill('會議辛苦了');
await page.getByRole('radio', { name: '夜空' }).click(); await page.getByRole('radio', { name: '米白' }).click(); assert.equal(await page.getByRole('radio', { name: '夜空' }).getAttribute('aria-checked'), 'true'); assert.equal(await send.innerText(), '送出（20 虹幣）'); await clear(a);
ok('挑一件、寫字條（最多 120 個字）、換紙和緞帶，按鈕上寫著價錢');

// ---------- 伺服器收到了，回音卻斷在路上：再按一次，還是同一份 ----------
let cut = 2; const post = '**/rpc/warmth_link_gift_send'; await a.p.route(post, async (r) => { if (cut) { cut--; await r.fetch(); await r.abort('connectionreset'); } else await r.continue(); });
await send.click(); await until(() => count() === 1, '伺服器收到第一次'); await fa.locator('.so-toast.on').waitFor(); assert.ok(await fa.locator('.gf-desk').count(), '沒有收到回音，還留在這一頁'); await sleep(300); await send.click(); await until(() => !cut, '第二次也斷掉'); await sleep(400);
await page.getByRole('button', { name: '返回' }).click(); await fa.locator('.gf-desk').waitFor({ state: 'detached' }); await sleep(400); await pick('熱可可'); assert.equal(await note.inputValue(), '會議辛苦了'); assert.equal(await page.getByRole('radio', { name: '米白' }).getAttribute('aria-checked'), 'true'); await send.click();
await fa.locator('.gf-desk').waitFor({ state: 'detached' }); await a.p.unroute(post); assert.deepEqual([count(), purse()], [1, 180]); ok('回音斷在路上：再按、退出去重挑同一件再按，都只有一份，只扣一次');

// ---------- 兩邊的聊天 ----------
const mine = fa.locator('.gf-chat'), his = fb.locator('.gf-chat'); await mine.first().waitFor(); await his.first().waitFor(); assert.match(await mine.last().innerText(), /給 ?藍瀨\s+還沒拆/); assert.match(await his.last().innerText(), /給你\s+點一下拆開/);
const all = await fb.evaluate(() => document.documentElement.outerHTML); assert.ok(!all.includes('熱可可') && !all.includes('會議辛苦了'), '還沒拆就看不出裡面是什麼'); await clear(b);
const once = '**/rpc/warmth_link_gift_open'; await b.p.route(once, (r) => r.abort()); await his.last().click(); await fb.locator('#lktoast.on').waitFor(); await sleep(400); assert.ok(await fb.locator('.gf-chat.shut').count(), '沒拆成就還是包著'); await b.p.unroute(once);
await his.last().click(); await fb.locator('.gf-chat.open').waitFor(); await fb.evaluate(() => { window.paperNow = document.querySelector('.gf-chat.open .gf-paper'); }); await a.rpc('send', { p_room: ab, p_kind: 'text', p_body: '拆了嗎', p_meta: {}, p_client_id: 'mid' + ab }); assert.match(await his.last().innerText(), /熱可可\s+會議辛苦了\s+說聲謝謝/); await fa.locator('.gf-chat.open').waitFor(); assert.match(await mine.last().innerText(), /熱可可\s+會議辛苦了[\s\S]+拆開/);
await fa.locator('text=藍瀨 拆開了 Haru 送的熱可可').waitFor(); await fb.locator('.lk-bub', { hasText: '拆了嗎' }).waitFor(); await sleep(900); assert.ok(await fb.evaluate(() => window.paperNow.isConnected), '拆到一半有訊息進來，紙還是同一張，動作不會被打斷'); assert.equal(await fb.locator('text=藍瀨 拆開了 Haru 送的熱可可').count(), 1); await clear(b); ok('對方在聊天裡拆開，送的人馬上知道');
await fb.locator('.gf-say').click(); const sheet = fb.locator('.so-sheet'); await sheet.waitFor(); await sheet.locator('.so-chip', { hasText: '我很喜歡' }).click(); assert.equal(await sheet.locator('textarea').inputValue(), '謝謝，我很喜歡'); await sheet.locator('.so-btn.main').click();
await fb.locator('.gf-letter.back', { hasText: '謝謝，我很喜歡' }).waitFor(); await fa.locator('.lk-bub', { hasText: '謝謝，我很喜歡' }).waitFor(); await b.p.keyboard.press('Escape'); await until(async () => !await fb.locator('.gf-say').count(), '道過謝就不用再問'); ok('說聲謝謝：傳回聊天，引用那份禮物，一份一次');

// ---------- 改了內容再按 ----------
await shop(); await pick('飯糰'); await note.fill('早餐'); cut = 1; await a.p.route(post, async (r) => { if (cut) { cut--; await r.fetch(); await r.abort('connectionreset'); } else await r.continue(); });
await send.click(); await until(() => count() === 2, '第二份送到伺服器'); await sleep(500); await note.fill('早餐記得吃'); await send.click(); await fa.locator('.so-toast.on', { hasText: '剛才那一份其實送到了' }).waitFor(); assert.deepEqual([count(), purse()], [2, 160], '換過內容不會默默多扣一次'); await a.p.unroute(post);
await page.getByRole('button', { name: '返回' }).click(); await fa.locator('.gf-desk').waitFor({ state: 'detached' });

// ---------- 虹幣不夠：字條留著，換一份免費的 ----------
await page.locator('.gf-good').first().waitFor(); await sleep(300); await pick('鋼筆'); assert.equal(await note.inputValue(), '早餐記得吃'); await note.fill('寫信給我'); await send.click(); await fa.locator('.so-sheet', { hasText: '還差 20 虹幣' }).waitFor(); await sleep(300); await clear(a); assert.equal(count(), 2);
await fa.locator('.so-sheet').getByRole('button', { name: '換一份' }).click(); await fa.locator('.gf-desk').waitFor({ state: 'detached' }); await pick('貝殼'); assert.equal(await note.inputValue(), '寫信給我'); assert.equal(await send.innerText(), '送出'); await send.click(); await until(() => count() === 3, '免費的那一份'); assert.equal(purse(), 160);
await until(async () => await his.count() === 3, '第三份送到對方那邊'); ok('虹幣不夠：說差多少，字條留著，換一份免費的就送得出去');

// ---------- 還沒拆就收回：退回來 ----------
await mine.nth(1).click({ button: 'right' }); const press = fa.locator('dialog.lk-press[open]'); await press.waitFor(); await press.getByRole('menuitem', { name: '撤回' }).click(); await press.locator('[data-confirm=ok]').click(); await until(() => purse() === 180, '退回 20'); await until(async () => await his.count() === 2, '對方那邊也不見了'); ok('收回還沒拆的：虹幣退回來');

// ---------- 約好時間 ----------
await shop(); await pick('蠟燭'); await page.locator('.so-row', { hasText: '送達時間' }).click(); await fa.locator('.so-sheet .so-row', { hasText: '選一個時間' }).click(); const at = fa.locator('.so-sheet input[type=datetime-local]'); await at.waitFor(); const day = new Date(Date.now() + 864e5), key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}T21:30`;
await at.fill('2020-01-01T00:00'); await fa.locator('.so-sheet .so-btn.main').click(); await fa.locator('.so-sheet', { hasText: '要選還沒到的時間' }).waitFor(); await at.fill(key); await fa.locator('.so-sheet .so-btn.main').click(); await at.waitFor({ state: 'detached' }); assert.match(await page.locator('.so-row', { hasText: '送達時間' }).innerText(), /21:30/);
await send.click(); await until(() => purse() === 160, '先扣下來'); await sleep(900); assert.equal(await his.count(), 2, '還沒到時間，對方不知道'); sql(`update public.warmth_link_gifts set due = now() - interval '1 minute' where state = 'wait' and sender = '${a.me.id}'`); sql('select public.warmth_link__gifts_due()'); await until(async () => await his.count() === 3, '時間到了就送到'); await until(async () => await mine.count() === 3, '自己這邊也出現'); ok('約好時間：先扣，時間到了才出現在聊天裡');

// ---------- 群組 ----------
await c.rpc('gift_send', { p_room: gid, p_to: b.me.id, p_gift: 'postcard', p_note: '只給你看的話', p_wrap: 'score-brick', p_at: null, p_client: id(), p_price: 0 }); for (const x of [a, b]) await x.nav('Link.html#room=' + gid);
await until(async () => await his.count() === 1 && await mine.count() === 1, '群裡兩邊都看得到'); assert.match(await mine.first().innerText(), /給 ?藍瀨/); await mine.first().click(); await fa.locator('text=/等 ?藍瀨 ?自己拆/').waitFor(); assert.ok(await fa.locator('.gf-chat.shut').count());
await his.first().click(); await fb.locator('.gf-chat.open', { hasText: '只給你看的話' }).waitFor(); await fa.locator('.gf-chat.open', { hasText: '舊明信片' }).waitFor(); assert.ok(!(await fa.evaluate(() => document.documentElement.outerHTML)).includes('只給你看的話')); ok('群裡：大家看得到包裹和裡面的東西，字條只有收的人看得到');
await shop(); await page.locator('.so-row', { hasText: '小滿' }).waitFor(); await sleep(300); await clear(a); assert.deepEqual(await page.locator('.so-row').count(), 2); await page.locator('.so-row', { hasText: '小滿' }).click(); await pick('橘子'); await send.click(); await fa.locator('.gf-chat.shut', { hasText: '小滿' }).waitFor(); await until(async () => !await fa.locator('.so-view').count(), '送出以後三頁一起收掉，回到聊天'); ok('從群裡送：先選給誰，送完回到聊天');

assert.deepEqual([a.errors, b.errors], [[], []]); await done(); process.exit(0);

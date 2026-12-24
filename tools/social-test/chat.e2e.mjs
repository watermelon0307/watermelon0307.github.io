// 聊天進階，兩個人各開一台：合併轉發看得到、訊息串兩邊同步、表情兩邊一起變。定時和提醒在 chat-later。
import { account, befriend, open, done } from './kit.mjs';
import { L, assert, clean, enter, pick, press, row, say, toast, until } from './chat-lib.mjs';
const ok = (t) => console.log('✓ ' + t);
const a = await account('藍瀨'), b = await account('Haru'), c = await account('阿澈'), ab = await befriend(a, b); await befriend(a, c); const group = (await a.rpc('group_create', { p_name: '京都散步計畫', p_ids: [b.me.id, c.me.id] })).room;
const t1 = await say(a, group, '票買好了，九月十二號早上七點二十'), t2 = await say(b, group, '我看了兩間旅館，**四條**那間比較舊'), t3 = await say(c, group, '這一句不要傳出去'), t4 = await say(c, group, '第三天我想一個人去嵐山，下午再會合可以嗎'), t5 = await say(b, group, '好啊');
await open(a); await open(b); await enter(a, group); await enter(b, group);

// ---------- 多選、合併轉發 ----------
await pick(a, t1.id, '多選'); const A = L(a), B = L(b); assert.equal(await A.locator('.ch-top b').innerText(), '選了 1 則'); await row(a, t2.id).click(); await row(a, t4.id).click(); await row(a, t3.id).click(); await row(a, t3.id).click();
assert.equal(await A.locator('.ch-top b').innerText(), '選了 3 則'); assert.equal(await row(a, t3.id).getAttribute('aria-checked'), 'false'); await clean(a, 'Link.html', '多選', true); await a.shot('e-pick');
await A.getByRole('button', { name: '合併轉發' }).click(); await A.locator('.ch-float .so-row', { hasText: 'Haru' }).click(); await A.locator('.ch-float textarea').fill('給你備份一下'); await A.locator('.ch-float .so-sf button').click(); await toast(a, 'Link.html', '傳給「Haru」了'); assert.equal(await A.locator('.ch-picking').count(), 0);
await enter(b, ab); await B.locator('.ch-bundle').waitFor(); assert.match(await B.locator('.ch-bundle').innerText(), /京都散步計畫的聊天記錄|藍瀨/); await B.locator('.lk-bub', { hasText: '給你備份一下' }).waitFor();
await B.locator('.ch-bundle').click(); await B.locator('.ch-script').waitFor(); const script = await B.locator('.ch-script').innerText(); for (const w of ['票買好了', '四條', '嵐山', '阿澈']) assert.ok(script.includes(w), '聊天記錄裡有「' + w + '」'); assert.ok(!script.includes('不要傳出去')); assert.ok(!script.includes('**'));
await clean(b, 'Link.html', '聊天記錄', true); await b.shot('e-bundle'); ok('選三則合併轉發：對方打得開，沒選的那一則不在裡面');
await b.p.evaluate(() => WarmthOS.back()); await B.locator('.ch-bundle').waitFor(); await enter(b, group);

// ---------- 訊息串 ----------
await pick(b, t4.id, '引用'); await B.locator('.ch-rq').waitFor(); await B.locator('#lk-in').fill('那我們約四點在渡月橋'); await B.locator('[data-a=send]').click(); await row(a, t4.id).waitFor(); await A.locator('.lk-quote.ch-ref', { hasText: '嵐山' }).waitFor();
await say(c, group, '好，四點見', { reply: t4.id }); await until(async () => (await row(a, t4.id).locator('.ch-n').innerText()) === '2 則回覆', '回覆數變成 2'); await until(async () => (await row(b, t4.id).locator('.ch-n').innerText()) === '2 則回覆', '對方那邊也是 2');
await row(a, t4.id).locator('.ch-n').click(); await A.locator('.ch-thread').waitFor(); await until(async () => /四點見/.test(await A.locator('.ch-thread').innerText()), '訊息串的內容'); await clean(a, 'Link.html', '訊息串', true);
await A.locator('.ch-reply textarea').fill('我帶大家去吃豆腐'); await A.locator('.ch-reply .go').click(); await until(async () => (await row(b, t4.id).locator('.ch-n').innerText()) === '3 則回覆', '在訊息串裡回的，聊天那邊也多一則'); await B.locator('.lk-bub', { hasText: '吃豆腐' }).waitFor();
await say(b, group, '豆腐可以', { reply: t4.id }); await until(async () => /豆腐可以/.test(await A.locator('.ch-thread').innerText()), '別人回的馬上進來'); await a.p.evaluate(() => WarmthOS.back()); ok('訊息串：兩邊的數字和內容一起變');

// ---------- 表情 ----------
{ const menu = await press(a, t5.id); await menu.getByRole('button', { name: '更多表情' }).click(); await A.locator('.ch-faces').getByRole('button', { name: '🎉' }).click(); await row(b, t5.id).locator('.lk-reactions button', { hasText: '🎉' }).waitFor(); await row(b, t5.id).locator('.lk-reactions button').click(); await until(async () => /🎉 2/.test(await row(a, t5.id).locator('.lk-reactions').innerText()), '對方跟著回'); await row(b, t5.id).locator('.lk-reactions button').click(); await until(async () => /🎉 1/.test(await row(a, t5.id).locator('.lk-reactions').innerText()), '再點一下收回'); }
ok('表情：可以挑更多，點訊息下面的就跟著回');
assert.deepEqual([a.errors, b.errors], [[], []]); await done(); console.log('全部通過'); process.exit(0);

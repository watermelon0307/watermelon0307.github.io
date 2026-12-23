// 裝扮：A 在聊天室裡換頭像框、氣泡、進場特效 → B 的聊天室與列表看得到；背景要 B 答應才一起換；B 可以選擇不看別人的；表情透明不變白
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b), seed = { 'warmth.lang': 'zh-Hant' };
const say = (x, t) => x.rpc('send', { p_room: room, p_kind: 'text', p_body: t, p_meta: {} }); await say(a, '今天的雲好低'); await say(b, '剛剛下過雨');
await open(a, { seed }); await open(b, { seed }); for (const x of [a, b]) { await x.nav('Link.html#room=' + room); await x.frame('Link.html').waitForSelector('.lk-bub', { timeout: 15000 }); }
const A = a.frame('Link.html'), B = b.frame('Link.html'), back = (f) => f.locator('button[aria-label="返回"]').last().click();
const info = async (f, act) => { await f.locator('.lk-top [data-a="info"]').click(); await f.locator('[data-a="' + act + '"]').click(); };

await info(A, 'wear-open'); await A.locator('.of-g .of-c').nth(4).waitFor({ timeout: 15000 }); await A.locator('.of-g .of-c').nth(4).click();
await A.locator('.of-tabs button', { hasText: '氣泡' }).click(); await A.locator('.of-g.bubs .of-c').nth(5).click(); await A.locator('.of-tabs button', { hasText: '進場' }).click(); await A.locator('.of-g .of-c').nth(3).click();
await A.locator('.so-foot .so-btn', { hasText: '穿上' }).click(); await A.locator('.so-foot .so-btn', { hasText: '穿上' }).waitFor({ state: 'detached', timeout: 8000 });
const now = (await a.rpc('outfit')).now; assert.ok(now.frame?.src && now.bub?.mi && now.enter, '三樣都存到伺服器');
await B.locator('.lk-msg.bsh:not(.me)').first().waitFor({ timeout: 15000 }); await B.locator('.lk-msg:not(.me) i.wr > img').first().waitFor({ timeout: 15000 }); assert.equal(await B.locator('.lk-msg.me.bsh').count(), 0, 'B 自己的氣泡不變');
// 另一台換了強調色：開著的裝扮間跟著變。沒有還沒存的改動，不能又冒出「穿上」，按返回也不能被問「還沒穿上」
await a.rpc('wear', { p_patch: { acc: '#C97F8E' } }); await A.waitForFunction(() => /C97F8E/i.test(document.querySelector('.of-top .of-cd')?.style.getPropertyValue('--c') || ''), null, { timeout: 15000 }); await sleep(600);
assert.equal(await A.locator('.so-foot .so-btn', { hasText: '穿上' }).count(), 0, '收到通知後不能以為還有沒存的改動'); console.log('✓ 另一台換了，這裡跟著變，不會叫我再存一次');
await back(A); await A.locator('[data-a="back"]').first().click(); console.log('✓ A 換了頭像框和氣泡，B 開著的聊天室馬上跟著變');

await info(A, 'bg-set'); await A.locator('.of-g .of-c', { hasText: '落櫻' }).or(A.locator('.of-g .of-c').nth(7)).first().click(); await A.locator('.so-foot .so-btn', { hasText: '用這張' }).click(); await A.locator('.so-foot .so-btn', { hasText: '邀請' }).click();
await A.locator('.sw-bg .bd').waitFor({ timeout: 8000 }); assert.equal(await B.locator('.sw-bg .bd').count(), 0); await B.locator('[data-a="bg-yes"]').click({ timeout: 15000 }); await B.locator('.sw-bg .bd').waitFor({ timeout: 8000 }); await A.locator('.sw-card.bg small', { hasText: '換上了' }).waitFor({ timeout: 12000 });
console.log('✓ 背景先只有自己看得到，對方按了換上才一起變，A 看得到回覆');

await info(B, 'wear-open'); await B.locator('.of-tabs button', { hasText: '氣泡' }).click(); await B.locator('.of-end [role="switch"]').click(); await back(B); await B.locator('[data-a="back"]').first().click(); await B.locator('.lk-bub').first().waitFor();
await sleep(500); assert.equal(await B.locator('.lk-msg.bsh').count(), 0); assert.equal(await B.locator('.lk-msg i.wr > img').count(), 0); console.log('✓ B 關掉「看別人的裝扮」，聊天室回到自己的樣子');

const png = await A.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#c33'; g.beginPath(); g.arc(32, 32, 20, 0, 7); g.fill(); const u = await window.WarmthLink.stickerFrom(c.toDataURL('image/png')), im = new Image(); im.src = u; await im.decode(); const d = document.createElement('canvas'); d.width = d.height = 64; const x = d.getContext('2d'); x.drawImage(im, 0, 0, 64, 64); return [x.getImageData(1, 1, 1, 1).data[3], x.getImageData(32, 32, 1, 1).data[3]]; });
assert.deepEqual(png, [0, 255]); console.log('✓ 透明的表情傳出去還是透明');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();

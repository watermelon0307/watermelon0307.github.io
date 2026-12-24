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
// 穿上之後去別頁再回來，不能說「還沒穿上」（現成的氣泡字色是手挑的，跟自動算的不一樣）
await A.locator('.of-tabs button', { hasText: '整套' }).click(); await A.locator('.so-row', { hasText: '主題工坊' }).click(); await A.locator('.so-view.ws').waitFor({ timeout: 15000 }); await sleep(500); await back(A); await A.locator('.so-view.ws').waitFor({ state: 'detached', timeout: 8000 }); await A.locator('.of-tabs button', { hasText: '氣泡' }).click(); await sleep(400); assert.equal(await A.locator('.so-foot .so-btn', { hasText: '穿上' }).count(), 0, '已經穿上了，不能再要他穿一次');
await B.locator('.lk-msg.bsh:not(.me)').first().waitFor({ timeout: 15000 }); await B.locator('.lk-msg:not(.me) i.wr > img').first().waitFor({ timeout: 15000 }); assert.equal(await B.locator('.lk-msg.me.bsh').count(), 0, 'B 自己的氣泡不變');
// 另一台換了強調色：開著的裝扮間跟著變。沒有還沒存的改動，不能又冒出「穿上」，按返回也不能被問「還沒穿上」
await a.rpc('wear', { p_patch: { acc: '#C97F8E' } }); await A.waitForFunction(() => /C97F8E/i.test(document.querySelector('.of-top .of-cd')?.style.getPropertyValue('--c') || ''), null, { timeout: 15000 }); await sleep(600);
assert.equal(await A.locator('.so-foot .so-btn', { hasText: '穿上' }).count(), 0, '收到通知後不能以為還有沒存的改動'); console.log('✓ 另一台換了，這裡跟著變，不會叫我再存一次');
// 剛存的那套就是身上穿的，要標出來，點名字也能換；主題工坊公開的一個都沒有時，先看到好友發的
await b.rpc('theme_save', { p_id: crypto.randomUUID(), p_name: '藍瀨的冬天', p_note: '', p_see: 'friends', p_data: { bub: now.bub } });
await A.locator('.of-tabs button', { hasText: '整套' }).click(); await A.locator('.of-new').click(); await A.getByPlaceholder('例如：上班、夜裡').fill('冬天'); await A.getByRole('button', { name: '存起來', exact: true }).last().click(); await A.locator('.of-set.on .nm', { hasText: '冬天' }).waitFor();
await A.locator('.of-set .nm', { hasText: '冬天' }).click(); await A.getByText('換成「冬天」').first().waitFor(); assert.equal(await A.locator('.of-set.on').count(), 1);
await A.locator('.so-row', { hasText: '主題工坊' }).click(); await A.locator('.so-view.ws .of-tm1').first().waitFor({ timeout: 15000 }); await A.locator('.so-view.ws').getByText('好友', { exact: true }).first().click(); await A.locator('.so-view.ws .of-tm1', { hasText: '藍瀨的冬天' }).waitFor(); await back(A); await A.locator('.so-view.ws').waitFor({ state: 'detached', timeout: 8000 }); console.log('✓ 剛存的那套有標示、點名字能換、工坊先看到好友發的');
await back(A); await A.locator('[data-a="back"]').first().click(); console.log('✓ A 換了頭像框和氣泡，B 開著的聊天室馬上跟著變');

await info(A, 'bg-set'); await A.locator('.of-g .of-c', { hasText: '落櫻' }).or(A.locator('.of-g .of-c').nth(7)).first().click(); await A.locator('.so-foot .so-btn', { hasText: '用這張' }).click(); await A.locator('.so-foot .so-btn', { hasText: '邀請' }).click();
await A.locator('.sw-bg .bd').waitFor({ timeout: 8000 }); assert.equal(await B.locator('.sw-bg .bd').count(), 0); await B.locator('[data-a="bg-yes"]').click({ timeout: 15000 }); await B.locator('.sw-bg .bd').waitFor({ timeout: 8000 }); await A.locator('.sw-card.bg small', { hasText: '換上了' }).waitFor({ timeout: 12000 });
console.log('✓ 背景先只有自己看得到，對方按了換上才一起變，A 看得到回覆');

await info(B, 'wear-open'); await B.locator('.of-tabs button', { hasText: '氣泡' }).click(); await B.locator('.of-end [role="switch"]').click(); await back(B); await B.locator('[data-a="back"]').first().click(); await B.locator('.lk-bub').first().waitFor();
await sleep(500); assert.equal(await B.locator('.lk-msg.bsh').count(), 0); assert.equal(await B.locator('.lk-msg i.wr > img').count(), 0); console.log('✓ B 關掉「看別人的裝扮」，聊天室回到自己的樣子');

const png = await A.evaluate(async () => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#c33'; g.beginPath(); g.arc(32, 32, 20, 0, 7); g.fill(); const u = await window.WarmthLink.stickerFrom(c.toDataURL('image/png')), im = new Image(); im.src = u; await im.decode(); const d = document.createElement('canvas'); d.width = d.height = 64; const x = d.getContext('2d'); x.drawImage(im, 0, 0, 64, 64); return [x.getImageData(1, 1, 1, 1).data[3], x.getImageData(32, 32, 1, 1).data[3]]; });
assert.deepEqual(png, [0, 255]); console.log('✓ 透明的表情傳出去還是透明');
// AI 生成表情：用自己填的生圖服務（這裡是假的），只送那一句話；先看過，按了才放進表情包
const draws = []; let pic = ''; await a.ctx.route('**/fake-image/v1/images/generations', (r) => { draws.push(r.request().postDataJSON().prompt); return r.fulfill({ json: { data: [{ b64_json: pic }] } }); });
await a.nav('Profile.html#outfit'); const W = a.frame('Profile.html'), sheet = W.locator('.so-sheet:not(.out)').last(), main = (t) => W.locator('.so-btn:visible', { hasText: t }).last(); await W.locator('.of-tabs button', { hasText: '表情' }).click(); await main('AI 生成').click(); await sheet.getByText('還沒設定生圖服務').waitFor(); await sheet.locator('[aria-label="關閉"]').click();
pic = await W.evaluate(async () => { await window.WOS.api('/api/settings/image', { method: 'PUT', body: { baseUrl: location.origin + '/fake-image/v1', apiKey: 'only-for-test', model: 'fake' } }); const c = document.createElement('canvas'); c.width = c.height = 96; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 96, 96); g.fillStyle = '#c33'; g.arc(48, 48, 30, 0, 7); g.fill(); return c.toDataURL('image/png').split(',')[1]; }); await sleep(400);
await main('AI 生成').click(); await sheet.locator('input').fill('某某明星本人的照片'); await main('生成').click(); await sheet.getByText('不能生成成人內容或真人的樣子').waitFor(); assert.equal(draws.length, 0, '擋下來的不能送出去');
await sheet.locator('input').fill('貓咪比讚'); await main('生成').click(); await sheet.locator('.sk-ai img').waitFor(); assert.ok(draws.length === 1 && draws[0].includes('貓咪比讚') && !draws[0].includes('雲好低'), '只送那一句話'); assert.equal((await a.rpc('stickers')).mine.length, 0, '還沒按就不能存');
await main('用這張').click(); await main('放進去').click(); let got = []; for (let i = 0; i < 40 && !got.length; i++) { await sleep(200); got = (await a.rpc('stickers')).mine.flatMap((p) => p.items); } assert.equal(got.length, 1); console.log('✓ AI 生成表情：先看過才放進表情包');

// 進場特效：打開聊天室播一次對方選的；從列表再點進來是重新開一頁，五分鐘內也不重播；關掉就不播
await b.ctx.addInitScript(() => { const add = Element.prototype.append; Element.prototype.append = function (...l) { if (l.some((x) => x?.className === 'enter-fx')) window.top.__fx = (window.top.__fx || 0) + 1; return add.apply(this, l); }; });
const fx = () => b.p.evaluate(() => window.__fx || 0), again = async (n) => { await b.frame('Link.html').evaluate(() => location.reload()); await sleep(600); await b.frame('Link.html').waitForSelector('.lk-bub', { timeout: 20000 }); for (let i = 0; i < 60 && (await fx()) < n; i++) await sleep(200); await sleep(2500); return fx(); };
assert.equal(await again(1), 1, '打開聊天室要播對方選的特效'); assert.equal(await again(1), 1, '五分鐘內再打開不重播');
const E = b.frame('Link.html'); await info(E, 'wear-open'); await E.locator('.of-tabs button', { hasText: '進場' }).click(); await E.locator('.of-end [role="switch"]').click(); await sleep(900); await b.p.evaluate(() => sessionStorage.removeItem('warmth.local.enterfx')); assert.equal(await again(1), 1, '關掉就不播'); console.log('✓ 進場特效播一次、不重播、可以關');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();

// 從通知、好友頁、共同日程點進某個聊天室：好友頁已經開著、被別的頁蓋住、正在看別的聊天室，都要真的進到那一間。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('藍瀨'), b = await account('Haru'), c = await account('木棉'), ab = await befriend(a, b), ac = await befriend(a, c), ok = (t) => console.log('✓ ' + t);
await open(a); const f = () => a.frame('Link.html'), title = async () => { await sleep(900); return f().locator('.lk-tt h1').first().innerText(); }, back = () => a.p.evaluate(() => WarmthOS.back());
await a.nav('Link.html'); await f().locator('#lk-home .lk-row').first().waitFor();
await a.nav('Link.html#room=' + ab); assert.equal(await title(), 'Haru'); await a.nav('Link.html#room=' + ac); assert.equal(await title(), '木棉'); ok('好友頁開著：點哪一間就到哪一間');
await f().locator('#lk-in').fill('打到一半'); await a.nav('Link.html#room=' + ac); assert.equal(await f().locator('#lk-in').inputValue(), '打到一半'); ok('已經在那一間：留在原地，打到一半的字還在');
await f().locator('[data-a=info]').click(); await sleep(500); await f().locator('button.lk-who').click(); await sleep(1200); assert.ok(await f().locator('.so-view').count());
await a.nav('Link.html#room=' + ab); assert.equal(await title(), 'Haru'); assert.equal(await f().locator('.so-view').count(), 0); ok('上面疊著好友資料：先收起來再進聊天室');
await a.nav('Social.html#me'); await sleep(1200); await a.nav('Link.html#room=' + ac); assert.equal(await title(), '木棉'); assert.equal(await a.p.evaluate(() => WarmthOS.current), 'Link'); ok('被「我」那一頁蓋住：回到聊天，而且是點的那一間');
await back(); await sleep(700); assert.ok(await f().locator('#lk-home').isVisible()); await a.nav('Link.html#room=' + ac); assert.equal(await title(), '木棉'); ok('退回列表之後，再點同一間還是進得去');
await a.nav('Link.html#requests'); await sleep(1500); assert.match(await f().locator('.so-view h1').last().innerText(), /新的朋友/); ok('#requests 打開新的朋友');
assert.deepEqual(a.errors, []); await done(); process.exit(0);

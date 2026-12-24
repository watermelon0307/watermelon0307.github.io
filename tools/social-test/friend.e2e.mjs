// 好友頁走一遍：備註與標籤、四顆開關、共同暱稱要對方同意、一起留下、鈴聲、聊天背景、從聊天資訊進來、匯出、狀態與隱身、驗證問題、分組、檢舉並加入黑名單、不再是好友之後。兩個真的帳號。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b), id = b.me.id;
const sent = (t) => b.rpc('send', { p_room: room, p_kind: 'text', p_body: t, p_meta: {}, p_client_id: crypto.randomUUID() }); await sent('在嗎'); await sent('加我另一個帳號領獎');
const seed = { 'warmth.lang': 'zh-Hant' }; await open(a, { seed }); await open(b, { seed });
const ui = (w, page) => { const f = w.frame(page), top = () => f.locator('.so-view:not(.out)').last(), sheet = () => f.locator('.so-sheet:not(.out)').last();
  return { f, top, sheet, row: (t) => top().locator('.so-row', { hasText: t }).first(), foot: (t) => sheet().locator('.so-sf .so-btn', { hasText: t }), back: () => top().locator('.so-ib[aria-label="返回"]').click().then(() => sleep(350)) }; };
const mine = async (w, who) => (await w.rpc('contacts', { p_known: {} })).friends.find((x) => x.id === who);
const until = async (fn, why) => { for (let i = 0; i < 40; i++) { const x = await fn().catch(() => null); if (x) return x; await sleep(200); } assert.fail('等不到：' + why); };

try {
  await a.nav('Social.html#friend=' + id); let A = ui(a, 'Social.html'); await A.f.waitForSelector('.fb-post');
  // 備註與標籤：存進伺服器，對方拿不到
  await A.row('備註與標籤').click(); await A.sheet().locator('input').first().fill('小瀨'); await A.sheet().getByText('新標籤').click(); await A.sheet().locator('input').fill('遊戲搭子'); await A.foot('新增').click(); await sleep(500); await A.foot('儲存').click();
  await until(async () => (await mine(a, id)).remark === '小瀨' && (await mine(a, id)).tags.length === 1, '備註與標籤');
  await until(async () => (await A.top().locator('.fr-id h2').innerText()).trim() === '小瀨', '頁面上的名字換成備註'); assert.ok(!JSON.stringify(await b.rpc('contacts', { p_known: {} })).includes('小瀨')); assert.ok(!(await A.top().locator('.fb-post').innerText()).includes('小瀨'), '關係卡不能出現備註');
  // 四顆開關
  await A.top().getByRole('button', { name: '置頂', exact: true }).click(); await A.top().getByRole('button', { name: '免打擾', exact: true }).click(); await A.top().getByRole('button', { name: '特別關注' }).click();
  await until(async () => { const r = (await a.rpc('rooms')).rooms.find((x) => x.id === room); return r.pinned && r.muted && (await mine(a, id)).special; }, '置頂、免打擾、特別關注');
  // 允許查看動態：預設關，打開才開
  assert.equal((await mine(a, id)).see_me, false); await A.row('允許查看動態').locator('[role=switch]').click(); await until(async () => (await mine(a, id)).see_me, '允許查看動態');
  // 允許查看資料：關掉之後，對方只剩公開的（主頁本身沒關，上面的狀態收起來；哪幾塊看得到由 home.sql.test 逐塊核對），也看不出是我關的；打開就回來
  await a.rpc('mood', { p_mood: { key: 'rest', minutes: 60 } }); assert.equal((await mine(b, a.me.id)).mood?.key, 'rest'); await A.row('允許查看資料').locator('[role=switch]').click(); await until(async () => { const x = await mine(b, a.me.id); return !x.mood && x.data !== false; }, '對方看不到我的狀態');
  assert.equal((await b.rpc('home', { p_user: a.me.id })).who.mood ?? null, null, '個人空間上的狀態也收起來'); await A.row('允許查看資料').getByText('只看得到公開的內容').waitFor(); await A.row('允許查看資料').locator('[role=switch]').click(); await until(async () => (await mine(b, a.me.id)).mood?.key === 'rest', '打開就回來');
  // 共同暱稱：對方在聊天裡同意才生效
  await A.row('共同暱稱').click(); await A.sheet().locator('input').fill('雨天桌遊社'); await A.foot('送出提議').click(); await until(async () => (await b.rpc('bond', { p_friend: a.me.id })).nick.want === '雨天桌遊社', '提議');
  assert.equal((await a.rpc('bond', { p_friend: id })).nick.nick, '');
  await b.nav('Link.html#room=' + room); let B = ui(b, 'Link.html'); await B.f.locator('.fk-card', { hasText: '雨天桌遊社' }).click(); await B.foot('同意').click(); await until(async () => (await a.rpc('bond', { p_friend: id })).nick.nick === '雨天桌遊社', '同意共同暱稱');
  await A.f.locator('.fb-nick', { hasText: '雨天桌遊社' }).waitFor();
  // 記一筆，請對方一起留下
  await A.top().getByText('記一筆').click(); await A.sheet().locator('input').first().fill('一起看煙火'); await A.sheet().locator('[role=switch]').click(); await A.foot('儲存').click();
  await until(async () => (await b.rpc('days', { p_friend: a.me.id })).days.some((d) => d.title === '一起看煙火' && d.state === 'wait'), '邀請一起留下');
  await B.row('一起看煙火').click(); await B.foot('一起留下').click(); await until(async () => (await a.rpc('days', { p_friend: id })).days.some((d) => d.state === 'ok'), '一起留下');
  // 鈴聲：換一段、上傳一段太長的（留前 15 秒）
  await A.row('專屬鈴聲').click(); await A.top().locator('.fg-row', { hasText: '木琴' }).locator('button').first().click(); await until(async () => (await a.rpc('prefs'))['ring:' + id]?.v.msg === 'wood', '換鈴聲');
  const n = 8000 * 17, wav = Buffer.alloc(44 + n); wav.write('RIFF', 0); wav.writeUInt32LE(36 + n, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(n, 40); for (let i = 0; i < n; i++) wav[44 + i] = 128 + 90 * Math.sin(i / 3);
  const [box] = await Promise.all([a.p.waitForEvent('filechooser'), A.top().locator('[aria-label="上傳聲音"]').click()]); await box.setFiles({ name: '哨子.wav', mimeType: 'audio/wav', buffer: wav });
  const rings = await until(async () => { const p = await a.rpc('prefs'); return p['ring:' + id]?.v.msg.startsWith('m:') && p.rings.v; }, '自訂鈴聲'); assert.equal(rings[0].secs, 15); assert.equal(rings[0].name, '哨子'); await A.back();
  // 聊天背景：跟聊天室裡換的是同一份，好友頁直接寫著換成哪一張
  await A.row('聊天背景').click(); await A.top().locator('.of-c').nth(1).click(); await A.top().locator('.so-foot .so-btn', { hasText: '用這張' }).click(); await until(async () => (await a.rpc('worn', { p_ids: [a.me.id], p_room: room })).room?.own, '聊天背景存進帳號'); await A.back();
  await until(async () => !/預設|跟著裝扮/.test(await A.row('聊天背景').innerText()), '好友頁寫著換成哪一張');
  // 從聊天室進好友頁：聊天資訊最上面那張卡
  await a.nav('Link.html#room=' + room); const R = a.frame('Link.html'); await R.locator('.sw-bg').waitFor({ state: 'attached' }); await R.locator('header [aria-label="聊天資訊"]').click(); await R.locator('.lk-who-card.big').click(); await R.locator('.lk-over .fr-id h2', { hasText: '小瀨' }).waitFor();
  await a.nav('Social.html#friend=' + id); A = ui(a, 'Social.html'); await A.f.waitForSelector('.fb-post');
  // 匯出：有備註，沒有 Email
  await A.row('刪除好友').click(); await A.sheet().getByText('先匯出資料').click(); await A.sheet().getByText('JSON').click();
  await a.p.evaluate(() => {}); await A.f.evaluate(() => { navigator.canShare = () => false; }); const [file] = await Promise.all([a.p.waitForEvent('download'), A.foot('匯出').click()]); const out = readFileSync(await file.path(), 'utf8'); assert.ok(out.includes('小瀨') && out.includes('雨天桌遊社') && !/@example\.com|phone/i.test(out)); assert.equal(JSON.parse(out).friends.length, 1); await sleep(400); await A.foot('取消').click(); await sleep(400); assert.ok(await mine(a, id), '按取消不能刪掉');
  // 狀態與隱身
  await b.nav('Social.html#mood'); B = ui(b, 'Social.html'); await B.top().getByRole('radio', { name: '遊戲中' }).click(); await B.top().locator('.so-foot .so-btn', { hasText: '設為狀態' }).click(); await until(async () => (await mine(a, id)).mood?.key === 'game', '狀態'); await A.f.locator('.fr-mood', { hasText: '遊戲中' }).waitFor();
  await b.nav('Social.html#privacy'); B = ui(b, 'Social.html'); await B.f.locator('.fp-now').waitFor(); await B.top().getByRole('tab', { name: '好友', exact: true }).click(); await until(async () => (await b.rpc('privacy')).presence === 'online', '在線狀態'); await until(async () => (await b.rpc('privacy_more')).presence_to === 'friends', '給好友看'); await B.top().getByRole('tab', { name: '隱身' }).click(); await until(async () => (await b.rpc('privacy')).presence === 'hidden', '隱身');
  // 驗證問題：設了答案之後原樣再存一次，還是要答對
  await B.row('驗證問題').click(); await B.sheet().locator('input').nth(0).fill('我們在哪認識？'); await B.sheet().locator('input').nth(1).fill('讀書會'); await B.foot('儲存').click(); await until(async () => (await b.rpc('privacy')).ask?.exact, '驗證問題');
  await B.row('需答對').click(); await B.foot('儲存').click(); await sleep(800); assert.equal((await b.rpc('privacy')).ask?.exact, true, '沒改答案就儲存，答案不能不見');
  // 分組：從好友標籤那一頁進去
  await a.nav('Social.html#tags'); A = ui(a, 'Social.html'); await A.row('好友分組').click(); await A.top().getByText('新分組').click(); await A.sheet().locator('input').fill('社團'); await A.foot('新增').click(); await A.top().locator('.ft-open', { hasText: '社團' }).waitFor();
  await A.top().locator('[aria-label="選取"]').click(); await A.top().locator('.ft-open', { hasText: '未分組' }).click(); await A.row('小瀨').click(); await A.top().locator('.so-foot .so-btn').click(); await A.sheet().locator('.ft-open', { hasText: '社團' }).click(); await until(async () => (await mine(a, id)).folder, '移到分組');
  // 好友頁的備註裡也能直接開一個新分組
  await a.nav('Social.html#friend=' + id); A = ui(a, 'Social.html'); await A.row('備註與標籤').click(); await A.sheet().locator('.so-row', { hasText: '社團' }).click(); await A.foot('新分組').click(); await A.sheet().locator('input').fill('桌遊'); await A.foot('新增').click(); await A.sheet().locator('.so-row', { hasText: '桌遊' }).waitFor(); await A.foot('儲存').click();
  await until(async () => { const c = await a.rpc('contacts', { p_known: {} }); return c.folders.some((x) => x.name === '桌遊' && x.id === c.friends.find((y) => y.id === id).folder); }, '備註裡的新分組');
  // 檢舉、附上訊息、順便加入黑名單
  await a.nav('Social.html#friend=' + id); A = ui(a, 'Social.html'); await A.row('檢舉').click(); await A.row('詐騙').click(); await A.row('附上訊息').click(); await A.sheet().locator('.fq-line', { hasText: '領獎' }).click(); await A.foot('完成').click(); await sleep(350); await A.row('同時加入黑名單').locator('[role=switch]').click(); await A.top().locator('.so-foot .so-btn', { hasText: '送出檢舉' }).click(); await A.top().getByText('檢舉已送出').waitFor();
  assert.equal(await mine(a, id), undefined); assert.equal((await a.rpc('blocks')).blocks[0].id, id); await assert.rejects(b.rpc('bond', { p_friend: a.me.id }), (e) => /LINK_NOT_FRIEND/.test(e.message));
  await a.nav('Social.html#blocked'); A = ui(a, 'Social.html'); await A.row('藍瀨').locator('.so-btn').click(); await A.foot('解除封鎖').click(); await until(async () => !(await a.rpc('blocks')).blocks.length, '解除封鎖');
  // 不再是好友：聊天室還在，對方照樣有名字；點進去說清楚，也找得到加回來的方法
  await b.nav('Link.html#room=' + room); B = ui(b, 'Link.html'); for (let i = 0; i < 4 && await B.f.locator('.lk-over .so-view:not(.out)').count(); i++) await B.back(); await B.f.locator('header [aria-label="聊天資訊"]').click(); const card = B.f.locator('.lk-who-card.big'); await card.waitFor(); assert.match(await card.innerText(), /Haru[\s\S]*非好友/); assert.equal(await B.f.locator('.lk-row', { hasText: '刪除好友' }).count(), 0);
  await card.click(); await B.top().getByText('目前不是好友').waitFor(); await B.top().locator('.so-btn', { hasText: '邀請連結' }).click(); await B.top().getByText('建立連結').waitFor();
  assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []); console.log('✓ 好友頁：備註標籤、開關、共同暱稱、一起留下、鈴聲、聊天背景、匯出、狀態、隱身、驗證問題、分組、檢舉與黑名單、不再是好友');
} catch (e) { await a.shot('friend-e2e-a').catch(() => {}); await b.shot('friend-e2e-b').catch(() => {}); throw e; } finally { await done(); }

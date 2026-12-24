// 匯出資料：挑要裝的、打包到一半斷線再接著裝、離開那一頁也繼續、存成 zip；把 zip 解開來看內容對不對、別人的東西有沒有混進來。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done, launch, SHOTS } from './kit.mjs';
import { sql, until, tidy } from './signin.mjs';
process.env.LC_ALL = 'C.UTF-8';   // 沒有設定語系的機器上，瀏覽器會把中文檔名換成 download
const F = createRequire(import.meta.url)('../../vendor/fflate/fflate.umd.js'), pic = (n) => readFileSync(new URL('../../avatars/' + n, import.meta.url)), data = (n) => 'data:image/jpeg;base64,' + pic(n).toString('base64');

const a = await account('林夏'), b = await account('藍瀨', data('frieren-himmel.jpg')), c = await account('周予安'), d = await account('Mori'), rb = await befriend(a, b), rc = await befriend(a, c); await befriend(a, d);
const g = await a.rpc('group_create', { p_name: '週末/桌遊團', p_ids: [b.me.id, c.me.id, d.me.id] }), team = g.id || g.room || g;
const say = async (who, room, body, days = 0, kind = 'text', meta = {}) => { const m = await who.rpc('send', { p_room: room, p_kind: kind, p_body: body, p_meta: meta, p_client_id: randomUUID() }); await sql("update public.warmth_link_messages set created_at = now() - make_interval(days => $1) where id = $2", days, m.id); return m; };
await sql("update public.warmth_link_messages set created_at = now() - interval '400 days'");
// 聊天：會被當成網頁的字、網址、圖片、引用、回應、收回的、語音、已經離開的人
await say(b, team, '<img src=x onerror="window.__hacked=1"><script>window.__hacked=1</script>', 200); const shot = await say(b, team, '', 120, 'image', { img: data('frieren-frieren.jpg'), w: 640, h: 480 }); await say(a, team, '這張可以', 120, 'text', { reply: shot.id }); await b.rpc('react', { p_id: shot.id, p_emoji: '❤️' });
const b64 = (t) => Buffer.from(t).toString('base64'); await say(b, team, '', 100, 'asset', { mime: 'text/plain', name: '請柬.html', data: b64('<script>window.__hacked=1</script>') }); await say(b, team, '', 100, 'asset', { mime: 'text/markdown', name: '行程.md', data: b64('# 週六') }); await say(b, team, '我到樓下了', 100, 'asset', { mime: 'audio/webm', name: '語音訊息', secs: 7, data: b64('not really audio') });   // 名字寫著網頁的純文字、一般的檔案、錄音
await say(c, team, '訂位在這裡 https://www.example.com/a?b=1&c=2。', 40); const gone = await say(b, team, '打錯的那句'); await b.rpc('recall', { p_id: gone.id }); await sql("update public.warmth_link_messages set created_at = now() - interval '3 days' where id = $1", gone.id); await say(d, team, '我先退了，大家保重', 2);
await say(b, rb, '只有我們兩個看得到的話', 1, 'voice', { dur: 7 }); await say(c, rc, '這間不要裝', 1);
for (let i = 0; i < 130; i++) await sql("insert into public.warmth_link_messages(room_id, sender_id, kind, body, client_id, created_at) values ($1, $2, 'text', $3, $4, now() - interval '30 minutes')", rb, i % 2 ? a.me.id : b.me.id, '第 ' + (i + 1) + ' 句', randomUUID());   // 超過一頁
await sql('delete from auth.users where id = $1', d.session.user.id);
// 動態、名片、坑單、小程式；朋友只給自己看的東西不能跑進來
const photo = randomUUID(); await a.rpc('media_put', { p_id: photo, p_data: data('aobuta-mai.jpg'), p_info: { name: 'sky.jpg', w: 640, h: 480, part: 0, of: 1 } }); await a.rpc('moment_doors', { p_open: [b.me.id] }); const post = randomUUID(); await a.rpc('moment_post', { p_id: post, p_data: { who: 'friends', text: '下班路上的天空', photos: [{ id: photo, w: 640, h: 480 }] } }); await b.rpc('moment_say', { p_moment: post, p_id: randomUUID(), p_text: '可以當桌布' });
await b.rpc('moment_post', { p_id: randomUUID(), p_data: { who: 'me', text: '朋友的秘密動態' } }); await a.rpc('tag_save', { p_name: '桌遊', p_color: 1, p_members: [b.me.id] }); await a.rpc('friend_set', { p_friend: b.me.id, p_patch: { remark: '瀨瀨', memo: '不吃香菜' } }); await b.rpc('friend_set', { p_friend: a.me.id, p_patch: { memo: '朋友給我的備忘' } });
await a.rpc('works_put', { p_items: [{ id: randomUUID(), title: '葬送的芙莉蓮', kind: 'anime', state: 'doing', progress: 18, total: 28, unit: 'ep' }] }); await b.rpc('works_put', { p_items: [{ id: randomUUID(), title: '朋友的坑單', kind: 'anime', state: 'want' }] });
const rule = randomUUID(); await a.rpc('mini_put', { p_room: team, p_app: 'notes', p_kind: 'page', p_id: rule, p_item: { title: '桌遊夜規則', body: '輸的人洗杯子', data: {} }, p_ver: null }); await b.rpc('mini_put', { p_room: team, p_app: 'notes', p_kind: 'page', p_id: randomUUID(), p_item: { title: '想玩的', body: '璀璨寶石', parent: rule, data: {} }, p_ver: null });

// 主頁：好友的留言、送的禮物
await a.rpc('home_set', { p_patch: { layout: [{ id: 'g1', type: 'guests', size: 'full' }] }, p_rev: null }); await b.rpc('guestbook_put', { p_id: randomUUID(), p_user: a.me.id, p_body: '昨天那首歌 <b>單曲循環</b>', p_opts: {} }); await b.rpc('gift_send', { p_room: null, p_to: a.me.id, p_gift: 'shell', p_note: '在海邊撿的', p_wrap: 'grid-moss', p_at: null, p_client: randomUUID(), p_price: 0 });
const [gift] = await sql('select id from public.warmth_link_gifts where receiver = $1', a.me.id); await a.rpc('gift_open', { p_id: gift.id });

await open(a); const nav = async (hash, sel) => { await a.nav('Social.html#' + hash); await until(() => a.frame('Social.html'), '好友頁'); const f = a.frame('Social.html'); await f.locator('.so-view').last().locator(sel).first().waitFor({ timeout: 15000 }); return f; };   // 同一頁開過兩次的話，底下那一份還在
const f = await nav('export', '.ac-lines'), view = f.locator('.so-view').last(), foot = view.locator('.so-foot .so-btn'), line = (t) => view.locator('.ac-ln', { hasText: t }), sheet = (s, o) => f.locator('.so-sheet ' + s, o), count = (t) => line(t).locator('b').first().textContent();

// ---- 裝箱單：勾選、挑聊天室和時間，數字跟著變 ----
await tidy(a, 'export'); const all = +(await count('聊天記錄')).replace(/,/g, ''); assert.ok(all > 138, '看得到總共幾則（' + all + '）'); assert.equal(await count('好友與標籤'), '2', '註銷的朋友不算'); assert.match(await count('照片和檔案的原檔'), /KB|MB/);
await view.locator('.ac-sub').click(); await sheet('.so-row', { hasText: '周予安' }).waitFor(); await tidy(a, 'export-rooms', [[390, 844], [820, 1180]]); await sheet('.so-chip', { hasText: '最近三個月' }).click(); await until(async () => await sheet('.so-row', { hasText: '週末' }).locator('.so-row-v').textContent() === '4', '改了時間，每一間的數字也變');
await sheet('.so-chip', { hasText: '自己選' }).click(); const key = new Date(Date.now() - 60 * 864e5).toISOString().slice(0, 10); await sheet('input[type=date]').fill(key); await until(async () => await sheet('.so-row', { hasText: '週末' }).locator('.so-row-v').textContent() === '4', '自己選一天'); await sheet('.so-chip', { hasText: '全部' }).click(); await until(async () => +(await sheet('.so-row', { hasText: '週末' }).locator('.so-row-v').textContent()) >= 10, '換回全部');
await sheet('.so-row', { hasText: '周予安' }).click(); await sheet('.so-btn.main').click(); await until(async () => +(await count('聊天記錄')).replace(/,/g, '') < all, '少裝一間'); await line('坑單與收藏').locator('button').first().click(); await until(async () => (await line('坑單與收藏').locator('button').first().getAttribute('aria-checked')) === 'false', '這一箱不裝');

// ---- 打包到一半斷線 ----
let cut = true, calls = 0; await a.ctx.route('**/rpc/warmth_link_messages', (r) => { calls++; return cut && calls >= 2 ? r.abort() : r.continue(); });
await foot.filter({ hasText: '開始打包' }).click(); await foot.filter({ hasText: '接著裝' }).waitFor({ timeout: 25000 }); assert.match(await view.locator('.ac-top p').textContent(), /網路斷了/); assert.equal(await line('好友與標籤').locator('.so-check.on').count(), 1, '裝好的不用重來'); await tidy(a, 'export-wait', [[390, 844]]);
// 離開這一頁：回來還是同一份
await nav('notify', '.ac-nt'); await sleep(200); await nav('export', '.ac-lines'); await foot.filter({ hasText: '接著裝' }).waitFor(); const before = calls; cut = false; await foot.filter({ hasText: '接著裝' }).click();
await nav('safety', '.ac-pair'); await f.locator('.so-toast', { hasText: '打包好了' }).waitFor({ timeout: 60000 }); assert.ok(calls > before); await f.locator('.so-toast button', { hasText: '去看' }).click(); await view.locator('.ac-carton.shut').waitFor(); await tidy(a, 'export-done');
const [file] = await Promise.all([a.p.waitForEvent('download'), foot.filter({ hasText: '存到這台裝置' }).click()]); const at = SHOTS + '/export.zip'; await file.saveAs(at); assert.match(file.suggestedFilename(), /^餘溫-\d{4}-\d\d-\d\d\.zip$/); await until(() => view.locator('.ac-top p', { hasText: '存好了' }).count(), '存好了');
console.log('✓ 挑內容、斷線接著裝、離開那一頁也繼續、存下來');

// ---- 解開來看 ----
const zip = F.unzipSync(new Uint8Array(readFileSync(at))), names = Object.keys(zip), text = (n) => F.strFromU8(zip[n]), html = names.filter((n) => n.endsWith('.html')), every = names.filter((n) => /\.(html|json)$/.test(n)).map(text).join('\n');
assert.deepEqual(html.sort(), ['動態.html', '好友.html', '先看這裡.html', '主頁.html', '小程式/週末 桌遊團.html', '聊天/瀨瀨.html', '聊天/週末 桌遊團.html'].sort(), '勾了的都在，沒勾的不在'); assert.ok(!names.some((n) => /坑單|周予安|\\|:/.test(n)));
for (const n of names.filter((x) => x.endsWith('.json'))) JSON.parse(text(n));
const chat = text('聊天/週末 桌遊團.html'); assert.ok(!/<script|<img src=x/i.test(chat)); assert.match(chat, /&lt;img src=x onerror=/); assert.match(chat, /href="https:\/\/www\.example\.com\/a\?b=1&amp;c=2"/); assert.match(chat, /已離開的成員/); assert.match(chat, /我先退了，大家保重/); assert.equal(chat.split('撤回了一則訊息').length, 2, '撤回只寫一行'); assert.ok(!every.includes('打錯的那句'), '撤回的字不會留下'); assert.match(chat, /瀨瀨：\[圖片\]/); assert.match(chat, /❤️/);
for (const n of ['請柬.txt', '行程.md']) assert.ok(names.includes('檔案/聊天/週末 桌遊團/' + n), n); const rec = names.find((n) => / 語音\.webm$/.test(n)); assert.match(rec, /^檔案\/聊天\/週末 桌遊團\/\d{4}-\d\d-\d\d \d\d\.\d\d\.\d\d 語音\.webm$/); assert.match(chat, /語音 0:07/); assert.match(chat, /我到樓下了/); assert.ok(!names.some((n) => /^(檔案|照片)\/.*\.(html?|svg|js)$/i.test(n)), '別人取的副檔名不會讓檔案變成網頁');
const two = text('聊天/瀨瀨.html'); assert.match(two, /第 1 句/); assert.match(two, /第 130 句/); assert.equal(JSON.parse(text('原始資料/聊天/瀨瀨.json')).items.filter((m) => /^第 \d+ 句$/.test(m.body)).length, 130, '斷線的那一頁沒有漏掉，也沒有重複'); assert.match(two, /只有我們兩個看得到的話/); assert.match(two, /語音 0:07/);
assert.match(text('主頁.html'), /瀨瀨<\/b>[\s\S]*昨天那首歌 &lt;b&gt;單曲循環/); assert.match(text('主頁.html'), /貝殼[\s\S]*瀨瀨送的[\s\S]*在海邊撿的/);
assert.match(text('好友.html'), /不吃香菜/); assert.match(text('好友.html'), /桌遊/); assert.match(text('動態.html'), /可以當桌布/); assert.match(text('小程式/週末 桌遊團.html'), /輸的人洗杯子[\s\S]*璀璨寶石/); for (const other of ['朋友的秘密動態', '朋友給我的備忘', '朋友的坑單', '這間不要裝', a.session.access_token]) assert.ok(!every.includes(other), '不該有：' + other.slice(0, 12));
const pics = names.filter((n) => n.startsWith('照片/')); assert.equal(pics.length, 2); assert.deepEqual(Buffer.from(zip[pics.find((n) => /聊天/.test(n))]), pic('frieren-frieren.jpg'), '原檔一個位元組都沒動'); assert.deepEqual(Buffer.from(zip[pics.find((n) => /動態/.test(n))]), pic('aobuta-mai.jpg')); assert.match(text('原始資料/聊天/週末 桌遊團.json'), /照片\/聊天\/週末 桌遊團\//); assert.ok(!/base64/.test(text('原始資料/聊天/週末 桌遊團.json')), '原始資料裡不重複放圖');
const first = text('先看這裡.html'); assert.match(first, /林夏的餘溫/); assert.match(first, /沒有加密/); for (const [, href] of first.matchAll(/href="([^"]+)"/g)) assert.ok(names.includes(decodeURIComponent(href)), '連得到：' + decodeURIComponent(href));
// 真的打開：不連網、不跑指令碼、不會左右捲
const page = await (await (await launch()).newContext({ viewport: { width: 390, height: 844 } })).newPage(), asked = []; page.on('request', (r) => { if (!/^(data|about|blob):/.test(r.url())) asked.push(r.url()); });
for (const n of html) { await page.setContent(text(n)); assert.equal(await page.evaluate(() => window.__hacked), undefined); assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), n + ' 會左右捲'); assert.equal(await page.evaluate(async () => { await Promise.race([Promise.allSettled([...document.images].map((i) => { i.loading = 'eager'; return i.decode(); })), new Promise((ok) => setTimeout(ok, 5000))]); return [...document.images].filter((i) => !i.naturalWidth).length; }), 0, n + ' 有破圖'); } assert.deepEqual(asked, []); await page.context().close();
console.log('✓ 解開來看：內容完整、原檔沒動、別人寫的字不會變成網頁、沒有別人的東西');

// ---- 還在打包就要關掉：先問；停下來可以接著、也可以不裝 ----
await foot.filter({ hasText: '重新選' }).click(); await foot.filter({ hasText: '開始打包' }).waitFor(); await a.ctx.route('**/rpc/warmth_link_moments', async (r) => { await sleep(1500); await r.continue(); }); await foot.filter({ hasText: '開始打包' }).click(); await foot.filter({ hasText: '停下來' }).click(); await foot.filter({ hasText: '接著裝' }).waitFor(); await foot.filter({ hasText: '接著裝' }).click(); await foot.filter({ hasText: '停下來' }).click(); await foot.filter({ hasText: '不裝了' }).click(); await foot.filter({ hasText: '開始打包' }).waitFor();
assert.deepEqual(a.errors, []); await a.ctx.close();
// 什麼都還沒有的帳號
const e = await account('新來的'); await open(e); await e.nav('Social.html#export'); await until(() => e.frame('Social.html')?.locator('.so-empty').count(), '空的裝箱單'); await tidy(e, 'export-empty'); assert.deepEqual(e.errors, []);
console.log('✓ 停下來、接著裝、不裝了；空的帳號'); await done();

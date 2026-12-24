// 留言看得到誰、作者可以刪、可以關；不看一個人的動態；影片：分段上傳、有封面、按了才播、捲走就停。
import assert from 'node:assert/strict';
import { account, befriend, sleep, done } from './kit.mjs';
import { F, V, at, on, ok, until, line, toast, say, back, start, page, friends, pen, send, entry, act, post, face, clip, clean } from './moments-lib.mjs';
import { randomUUID } from 'node:crypto';

const a = await account('藍瀨', face('aobuta-mai.jpg')), b = await account('Haru', face('aobuta-sakuta.jpg')), c = await account('小滿'); await befriend(a, b); await befriend(a, c);   // Haru 和小滿互相不認識
for (const [x, to] of [[a, [b, c]], [b, [a]], [c, [a]]]) await x.rpc('moment_doors', { p_open: to.map((z) => z.me.id) });
const id = await post(a, { text: '這週的歌單，誰要先聽。' }), talk = (x, t, to) => { const k = randomUUID(); return x.rpc('moment_say', { p_moment: id, p_id: k, p_text: t, p_reply: to || null }).then(() => k); }, k1 = await talk(b, '我先聽'); await talk(c, '第三首好聽'); await talk(a, '那就從第三首開始', k1);

// ---------- 只看得到共同好友的留言 ----------
await start(b); await page(b, '#m=' + id); await until(async () => (await at(b, '.mo-c').count()) === 2, '自己的和作者的'); assert.equal(/小滿|第三首好聽/.test(await line(F(b).locator('.mo-layer'))), false); assert.match(await line(at(b, '.mo-c').nth(1)), /^藍瀨\s*\|?回覆 Haru\|/); ok('不認識的人的留言看不到，也不知道有這個人');
await start(a); await page(a, '#m=' + id); await until(async () => (await at(a, '.mo-c').count()) === 3, '作者三則都看得到');
await at(a, '.mo-c', '第三首好聽').locator('.mo-dots').click(); await on(a, '.so-menu button', '刪除').click(); await toast(a, '刪掉了'); await until(async () => (await at(a, '.mo-c').count()) === 2, '作者刪掉別人的留言'); assert.equal((await c.rpc('moment', { p_id: id })).post.said.some((x) => x.text === '第三首好聽'), false); await on(a, '.so-toast button', '復原').click(); await until(async () => (await at(a, '.mo-c').count()) === 3, '復原'); ok('作者可以刪掉別人的留言，也可以復原');
await at(a, '.mo-by .mo-dots').click(); await on(a, '.so-menu button', '關閉留言').click(); await toast(a, '不能再留言了'); await until(async () => /作者關閉了留言/.test(await line(at(b, '.so-foot'))), '對方開著的那一頁馬上不能留言', 25000); assert.equal(await at(b, '.mo-say').count(), 0); await assert.rejects(talk(b, '還想說'), /LINK_FORBIDDEN|LINK_CLOSED|留言/); ok('作者關閉留言，對方那邊的輸入框收起來，伺服器也不收');

// ---------- 影片 ----------
await back(a); const film = await clip(a); await pen(a); const [ch] = await Promise.all([a.p.waitForEvent('filechooser'), at(a, '.mo-tools button', '相簿').click()]); await ch.setFiles(film); await at(a, '.mo-got.film').waitFor({ timeout: 20000 }); await F(a).fill(V + '.mo-ink textarea', '體育課偷拍的操場。'); await clean(a, '放了影片', { wide: false }); await send(a); await toast(a, '發布了');
const p = (await b.rpc('moments')).posts.find((x) => x.video); assert.ok(p.video.poster, '有封面'); const got = await b.rpc('media', { p_id: p.video.id }); assert.ok(got.parts > 1, '要分段傳：' + got.parts); assert.equal(got.size, film.buffer.length); ok('影片 ' + Math.round(got.size / 1024) + ' KB 分成 ' + got.parts + ' 段傳上去，自己截一張封面');
await back(b); await until(() => on(b, '.mo-new').count().then((n) => n || at(b, '.mo-e', '體育課').count()), '新的那一則', 25000); if (await on(b, '.mo-new').count()) await on(b, '.mo-new').click(); const v = entry(b, '體育課'); await v.locator('.play').waitFor(); assert.equal(await v.locator('video').count(), 0, '還沒按就載了影片'); await until(() => v.locator('img').first().evaluate((n) => n.naturalWidth > 0), '封面'); await v.locator('.play').click();
await until(() => v.locator('video').evaluate((n) => !n.paused && n.currentTime > .05), '開始播', 25000); assert.equal(await v.locator('video').evaluate((n) => n.controls), true); await F(b).evaluate((v) => { const n = document.createElement('div'); n.id = 'tall'; n.style.height = '3000px'; const box = document.querySelector(v + '.so-body'); box.append(n); box.scrollTop = 2600; }, V); await until(() => v.locator('video').evaluate((n) => n.paused), '捲走就停'); await F(b).evaluate(() => document.getElementById('tall').remove()); ok('沒按之前只有封面；按了才下載、才播，捲走就停');

// ---------- 不看一個人的 ----------
await until(async () => { await F(b).evaluate((v) => { document.querySelector(v + '.so-body').scrollTop = 0; }, V); return true; }, '回到上面'); await act(b, '體育課', '不看他的動態'); await toast(b, '不會再看到藍瀨的動態'); await until(async () => !(await at(b, '.mo-e').count()), '動態收掉'); await on(b, '.so-toast button', '復原').click(); await until(async () => (await at(b, '.mo-e').count()) >= 2, '復原'); ok('不看一個人的動態：馬上收掉，復原就回來');

for (const x of [a, b]) assert.deepEqual(x.errors, [], x.nick + ' 的頁面有錯誤'); await done(); process.exit(0);

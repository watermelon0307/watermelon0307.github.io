// 發出去以後：編輯（改了字才寫「編輯過」）、刪掉六秒內復原、定時發布、24 小時、傳到聊天室（看不到的人點開也看不到）、不給轉傳、檢舉。
import assert from 'node:assert/strict';
import { account, befriend, sleep, done } from './kit.mjs';
import { F, V, at, on, ok, until, line, toast, say, back, start, page, friends, pen, send, entry, act, face, refuse, clean } from './moments-lib.mjs';

const a = await account('藍瀨', face('aobuta-mai.jpg')), b = await account('Haru', face('aobuta-sakuta.jpg')), c = await account('小滿'); await befriend(a, b); await befriend(a, c); const bc = await befriend(b, c);
for (const [x, to] of [[a, [b, c]], [b, [a, c]], [c, [a, b]]]) await x.rpc('moment_doors', { p_open: to.map((z) => z.me.id) }); const ink = V + '.mo-ink textarea', write = async (t) => { await pen(a); await F(a).fill(ink, t); };

// ---------- 編輯 ----------
await start(a); await page(a); await friends(a); await at(a, '.mo-none button').click(); await F(a).fill(ink, '圖書館靠窗的位子還空著。'); await send(a); await toast(a, '發布了'); await start(b); await page(b); await friends(b); await entry(b, '圖書館').waitFor();
await act(a, '圖書館', '誰看得到'); await on(a, '.so-sheet .so-row', '部分好友看得到').click(); await on(a, '.so-sheet .so-row', '選好友').click(); await on(a, '.so-sheet h2', '部分好友看得到').waitFor(); await on(a, '.so-sheet .so-row', 'Haru').click(); await on(a, '.so-sf button', '選好了（1）').click(); await sleep(400); await on(a, '.so-sf button', '完成').click(); await toast(a, '改成給 1 位好友');
const id = (await a.rpc('moments')).posts[0].id; await refuse(c.rpc('moment', { p_id: id }), /LINK_NOT_FOUND/); assert.equal(/編輯過/.test(await line(entry(b, '圖書館'))), false); ok('只換給誰看：另一位馬上看不到，也不會寫「編輯過」');
await act(a, '圖書館', '編輯'); await until(async () => (await at(a, '.mo-ink textarea').inputValue()) === '圖書館靠窗的位子還空著。', '原來的字'); await F(a).fill(ink, '圖書館靠窗的位子還空著，坐到五點。'); await at(a, '.so-bar [aria-label="返回"]').click(); await on(a, '.so-sheet h2', '不改了嗎').waitFor(); await on(a, '.so-sf button', '繼續寫').click(); await sleep(350); await send(a, '儲存'); await toast(a, '改好了');
await until(async () => { const t = await line(entry(b, '圖書館')); return /坐到五點/.test(t) && /編輯過/.test(t); }, '對方看到改過的字和「編輯過」', 25000); ok('改了字：離開前問一句，存了以後對方看到「編輯過」');

// ---------- 刪掉、復原 ----------
await act(a, '圖書館', '刪除'); await toast(a, '刪掉了'); await until(async () => !(await at(b, '.mo-e').count()), '對方那邊也不見', 25000); await on(a, '.so-toast button', '復原').click(); await entry(a, '坐到五點').waitFor(); await until(async () => (await at(b, '.mo-e').count()) === 1 || (await on(b, '.mo-new').count()) === 1, '對方那邊回來', 25000); if (await on(b, '.mo-new').count()) await on(b, '.mo-new').click(); await entry(b, '坐到五點').waitFor(); ok('刪掉可以復原，兩邊都回來');

// ---------- 定時、24 小時 ----------
await write('明天早上的提醒：帶傘。'); await at(a, '.mo-tools button', '更多').click(); await on(a, '.so-sheet .so-row', '什麼時候發布').click(); await on(a, '.so-sheet #so-ask').waitFor(); await on(a, '.so-sf button', '就這個時間').click(); await sleep(400); await on(a, '.so-sheet .so-row', '24 小時後消失').locator('[role="switch"]').click(); await on(a, '.so-sheet .so-sh [aria-label="關閉"]').click(); await sleep(350);
assert.match(await line(at(a, '.mo-bits')), /發布\|24 小時後消失$/); await send(a, '排進去'); await toast(a, '排好了'); assert.equal((await b.rpc('moments')).posts.length, 1); await at(a, '.so-bar [aria-label="更多"]').click(); await on(a, '.so-menu button', /^我的動態$/).click(); await say(a, '.mo-state', '還沒發布'); await clean(a, '我的動態', { wide: false });
await act(a, '帶傘', '現在就發布'); await toast(a, '發布了'); await until(async () => !(await at(a, '.mo-state').count()), '不再寫著還沒發布'); await back(a); await until(() => on(b, '.mo-new').count(), '對方看到有新的', 25000); await on(b, '.mo-new').click(); await until(async () => /還有 2[34] 小時/.test(await line(entry(b, '帶傘'))), '對方看到還剩多久'); ok('排好的只有自己看得到；現在就發布，對方看到還剩多久');

// ---------- 傳到聊天室 ----------
await act(b, '坐到五點', '傳到聊天'); await on(b, '.so-sheet .so-row', '小滿').click(); await on(b, '.so-sf button', '傳送').click(); await toast(b, '傳給「小滿」了'); const card = (await c.rpc('messages', { p_room: bc })).messages.at(-1).meta.card; assert.equal(card.t, 'moment'); assert.equal(JSON.stringify(card).includes('五點'), false, '看不到的人，卡片上也沒有字');
await start(c); await c.nav('Link.html#room=' + bc); const C = await until(() => c.frame('Link.html'), '聊天室'); await C.locator('.lk-minicard').last().click(); await C.locator('.so-empty', { hasText: '看不到這則動態' }).waitFor(); ok('傳給看不到的人：卡片上沒有內容，點開說看不到');
await act(a, '坐到五點', '不給轉傳'); await toast(a, '別人不能轉傳了'); await until(async () => { await entry(b, '坐到五點').locator('.mo-dots').click(); const t = await line(on(b, '.so-menu')); await b.p.keyboard.press('Escape'); await sleep(260); return !t.includes('傳到聊天'); }, '選單裡沒有傳到聊天', 25000); ok('作者不給轉傳，別人的選單裡就沒有這一項');

// ---------- 檢舉 ----------
await act(b, '坐到五點', '檢舉'); await on(b, '.so-sheet .re-why', '其他').click(); await on(b, '.so-sf button', '送出檢舉').click(); await on(b, '.so-sheet h2', '已送出').waitFor(); await on(b, '.so-sf button', '完成').click(); await sleep(350); assert.equal(await at(b, '.mo-e', '坐到五點').count(), 1); ok('檢舉送得出去');

for (const x of [a, b, c]) assert.deepEqual(x.errors, [], x.nick + ' 的頁面有錯誤'); await done(); process.exit(0);

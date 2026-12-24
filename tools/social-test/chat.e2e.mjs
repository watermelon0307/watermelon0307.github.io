// 真人聊天進階：兩個人各開一個瀏覽器，把長按選單、引用、編輯、撤回、轉發、多選、收藏、書籤、提醒、訊息串、定時、靜音、常用回覆、草稿、查找、離線補送走一遍。
// 跑法跟其他 e2e 一樣（先開 tools/social-test/server.mjs）。定時與提醒的「時間到」要直接改測試資料庫，沒有給 DEV_DB 就跳過那兩項。
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { account, befriend, open, sleep, done } from './kit.mjs';

const sql = (q) => execFileSync('psql', ['-qAt', '-d', process.env.DEV_DB, '-c', q], { env: { PGHOST: '127.0.0.1', PGPORT: '55471', PGUSER: 'warmth', ...process.env } }).toString().trim();
let db = !!process.env.DEV_DB; if (db) try { sql('select 1'); } catch { db = false; }
const [A, B, C] = await Promise.all(['Haru', '藍瀨', '小禾'].map((n) => account(n))), room = await befriend(A, B), r2 = await befriend(A, C); let n = 0;
const say = (who, body, meta = {}, r = room, kind = 'text') => who.rpc('send', { p_room: r, p_kind: kind, p_body: body, p_meta: meta, p_client_id: 'e' + ++n });
const until = async (fn, what, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(120)) { const v = await fn(); if (v) return v; } throw new Error('等不到：' + what); };
const last = async (who, r = room, k = 30) => (await who.rpc('messages', { p_room: r, p_limit: k })).messages;
await say(B, '今天要一起玩遊戲嗎？'); const plan = await say(B, '週六下午兩點，老地方門口集合');

const enter = async (a) => { await a.nav('Link.html#room=' + room); const f = await until(() => a.frame('Link.html'), '聊天頁'); await f.waitForSelector('.lk-bub', { timeout: 20000 }); await f.waitForFunction(() => !!window.WarmthLinkExt?.S.chat?.mine, null, { timeout: 20000 }); return f; };
await open(A, { seed: { 'warmth.lang': 'zh-Hant' } }); await open(B, { seed: { 'warmth.lang': 'zh-Hant' } }); const f = await enter(A), g = await enter(B);
const press = async (w, t) => { await w.waitForSelector('.lkc-menu', { state: 'detached' }); await sleep(120); await w.evaluate((t) => { const m = [...document.querySelectorAll('#lkroot .lk-msg')].reverse().find((x) => x.querySelector('[data-menu]')?.innerText.includes(t)), e = m.querySelector('[data-menu]'), r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, composed: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 10 })); }, t); await w.waitForSelector('.lkc-menu[open]'); };
const act = async (w, label) => { const it = w.getByRole('menuitem', { name: label, exact: true }); if (!await it.count()) await w.locator('.lkc-more').click(); await it.click(); };
const type = async (w, t) => { await w.fill('#lk-in', t); await w.click('#lkmain .lk-send'); };
const bub = (w, t) => w.locator('.lk-msg', { has: w.locator('.lk-bub', { hasText: t }) }).first();
const sees = (w, t) => w.locator('.lk-msg', { hasText: t }).last().waitFor();
const shut = async () => { await f.evaluate(() => window.WarmthLinkExt.over.close(true)); await sleep(150); };

// 長按選單：先六個，其他在「更多」；沒有「撤回」別人的話
await press(f, '老地方'); assert.equal(await f.locator('.lkc-acts [role=menuitem]').count(), 6); assert.equal(await f.getByRole('menuitem', { name: '撤回' }).count(), 0);
assert.ok(await f.evaluate(() => { const c = document.querySelector('.lkc-lift .lk-bub'), o = [...document.querySelectorAll('#lk-msgs .lk-bub')].find((x) => x.textContent === c.textContent); return Math.abs(c.offsetWidth - o.offsetWidth) <= 1 && c.offsetHeight === o.offsetHeight; }), '浮起來的那一則跟原來一樣大，沒有折行、沒有被切');
await f.locator('.lkc-faces button').nth(1).click(); await until(async () => (await last(B)).find((m) => m.id === plan.id)?.reactions?.length, '表情回應');
// 引用 → 對方即時看到；編輯在輸入框裡；撤回後可以重新編輯
await press(f, '老地方'); await act(f, '引用'); await type(f, '收到，準時到'); await sees(g, '收到，準時到'); await g.locator('.lk-quote', { hasText: '老地方' }).waitFor();
await press(f, '準時到'); await act(f, '編輯'); assert.equal(await f.inputValue('#lk-in'), '收到，準時到'); await type(f, '收到，會早點到'); await sees(g, '會早點到');
await type(f, '打錯的一句'); await sees(g, '打錯的一句'); await press(f, '打錯的一句'); await act(f, '撤回'); await f.click('[data-confirm=ok]'); await until(async () => !await g.locator('.lk-msg', { hasText: '打錯的一句' }).count(), '對方那邊收回');
await f.click('.lkc-redo'); assert.equal(await f.inputValue('#lk-in'), '打錯的一句'); await f.fill('#lk-in', '');

// 收藏、書籤、提醒：只有自己看得到
await press(f, '老地方'); await act(f, '收藏'); await press(f, '老地方'); await act(f, '書籤'); await f.getByRole('button', { name: '新增主題' }).click(); await f.fill('#so-ask', '週末'); await f.getByRole('button', { name: '建立' }).click();
await until(async () => (await A.rpc('mine', { p_room: room })).books[plan.id], '書籤存好'); const mine = await A.rpc('mine', { p_room: room }); assert.deepEqual(mine.favs.map(Number), [plan.id]); assert.deepEqual((await B.rpc('mine', { p_room: room })).favs, []);
await press(f, '老地方'); await act(f, '提醒'); await f.getByRole('button', { name: /明天早上/ }).click(); await until(async () => (await A.rpc('mine', { p_room: room })).reminds.length, '提醒存好');
if (db) { sql(`update warmth_link_reminders set due = now() - interval '1 minute' where pid = '${A.me.id}'; select warmth_link__chat_tick()`); await f.locator('.lkc-note', { hasText: '老地方' }).waitFor(); await f.getByRole('button', { name: '完成提醒' }).click(); await until(async () => !(await A.rpc('mine', { p_room: room })).reminds.length, '提醒完成'); }

// 多選 → 合併轉發給另一個人；點開是唯讀的聊天記錄
await press(f, '老地方'); await act(f, '多選'); await bub(f, '一起玩遊戲').click(); await f.locator('.lkc-pickhead b', { hasText: '2 則' }).waitFor(); await f.getByRole('button', { name: '合併轉發' }).click(); await f.getByRole('checkbox', { name: /小禾/ }).click(); await f.locator('.so-sheet textarea, .so-sheet .so-in1').last().fill('給你看'); await f.getByRole('button', { name: '傳送', exact: true }).click();
const got = await until(async () => (await last(C, r2)).find((m) => m.meta?.card?.t === 'merge'), '合併轉發送到'); assert.equal(got.meta.card.n, 2); assert.ok((await last(C, r2)).some((m) => m.body === '給你看')); const pack = await C.rpc('bundle', { p_msg: got.id, p_path: [] }); assert.deepEqual(pack.rows.map((x) => x.body), ['今天要一起玩遊戲嗎？', '週六下午兩點，老地方門口集合']); assert.ok(!JSON.stringify(pack).includes(room), '不帶出原本聊天室');
await assert.rejects(B.rpc('bundle', { p_msg: got.id, p_path: [] }), '不在那個聊天室的人打不開');

// 置頂條寫出內容（兩邊都看得到）；一行的預覽不露出排版記號
await say(B, '**記得帶** 雨傘'); await sees(f, '雨傘'); await press(f, '雨傘'); await act(f, '置頂'); for (const w of [f, g]) await w.locator('.lk-notice', { hasText: '記得帶 雨傘' }).waitFor(); assert.match(await f.locator('.lk-notice').first().innerText(), /^置頂\s*藍瀨：記得帶 雨傘$/);

// 訊息串：回覆只在串裡；主聊天室顯示幾則回覆；對方有未讀提示
await press(f, '老地方'); await act(f, '訊息串'); await f.locator('.lkc-th .lk-in').fill('我坐捷運過去'); await f.locator('.lkc-th .lk-send').click(); await f.locator('.lkc-th .lk-msg', { hasText: '捷運' }).waitFor(); await shut();
await g.locator('.lkc-thread', { hasText: '1 則回覆' }).waitFor(); await g.locator('.lkc-note', { hasText: '1 則新回覆' }).click(); await g.locator('.lkc-th .lk-msg', { hasText: '捷運' }).waitFor(); assert.ok(!(await last(A)).some((m) => m.body === '我坐捷運過去')); assert.equal(await g.locator('.lkc-th.cr-room .lk-msg.cr-row .xp-bub').count(), 2, '訊息串跟聊天室同一套氣泡');
await g.evaluate(() => window.WarmthLinkExt.over.close(true));
// 串裡最上面那一則屬於主聊天室：在那裡引用、多選，先回到聊天室，看得到輸入列上的引用、上面的「已選 1 則」
for (const [label, look, off] of [['引用', '[data-a="cancel-reply"]', '[data-a="cancel-reply"]'], ['多選', '.lkc-pickhead', '.lkc-pickhead button']]) {
  await f.locator('.lkc-thread').first().click(); await f.locator('.lkc-th .lk-msg', { hasText: '捷運' }).waitFor(); await press(f, '老地方'); await act(f, label); await f.locator('.lkc-th').waitFor({ state: 'detached' }); await f.locator(look, { hasText: label === '引用' ? '老地方' : '1 則' }).waitFor(); await f.click(off);
}

// 靜音傳送、定時傳送、送不出去說原因
const hold = async () => { await f.locator('.so-menu').waitFor({ state: 'detached' }); await f.locator('#lkmain .lk-send').click({ button: 'right' }); await f.waitForSelector('.so-menu'); };
await f.fill('#lk-in', '先不吵你'); await hold(); await f.getByRole('menuitem', { name: '靜音傳送' }).click(); assert.equal((await until(async () => (await last(B)).find((m) => m.body === '先不吵你'), '靜音訊息')).meta.silent, true);
await f.fill('#lk-in', '生日快樂！'); await hold(); await f.getByRole('menuitem', { name: '定時傳送' }).click(); await f.getByRole('button', { name: /明天早上/ }).click(); await f.locator('.lkc-later', { hasText: '1 則定時訊息' }).waitFor(); assert.equal(await f.inputValue('#lk-in'), '');
if (db) { sql(`update warmth_link_later set run_at = now() - interval '1 minute', due = now() - interval '1 minute' where pid = '${A.me.id}'; select warmth_link__chat_tick()`); await sees(g, '生日快樂！'); }

// 常用回覆會換成對方的名字；草稿跟著帳號
await f.click('.lkc-quick'); await f.getByRole('button', { name: /今天辛苦了/ }).click(); assert.equal(await f.inputValue('#lk-in'), '藍瀨，今天辛苦了');
await until(async () => (await A.rpc('prefs', { p_prefix: 'draft:' }))['draft:' + room]?.v.t === '藍瀨，今天辛苦了', '草稿存到帳號');
// 另一台把草稿改了、又送出去了：開著的這一台跟著換，已經送出的那句不會留在輸入框裡
{ const other = (t) => A.rpc('pref_set', { p_key: 'draft:' + room, p_value: t && { t } }), now = (t, what) => until(async () => await f.inputValue('#lk-in') === t, what); await sleep(4200);   // 剛剛還在這裡打字的時候不換
  await other('藍瀨，早點睡'); await now('藍瀨，早點睡', '另一台改過的草稿'); await other(null); await now('', '另一台送出之後清掉'); assert.equal(await f.evaluate(() => Object.keys(sessionStorage).some((k) => k.startsWith('warmth.friend.draft.'))), false, '這台也不留'); }

// 查找：關鍵字、標出來、跳回去；收藏頁、書籤目錄
await f.evaluate(() => window.WarmthLinkExt.call('search')); await f.locator('.fd-top input').fill('老地方'); await f.locator('.fd-row mark', { hasText: '老地方' }).waitFor(); await f.locator('.fd-row').first().click(); await until(async () => !await f.locator('.fd-row').count(), '回到聊天');
await f.evaluate(() => window.WarmthLinkExt.call('favorites')); await f.locator('.fd-clip', { hasText: '老地方' }).waitFor(); await shut(); await f.evaluate(() => window.WarmthLinkExt.call('bookmarks')); await f.locator('.fd-toc', { hasText: '週末' }).locator('.ln', { hasText: '老地方' }).waitFor(); await shut();

// 停在最新一則：訊息多到要捲、之後版面又長高（主題的樣式比訊息晚到），還是停在最新
for (let i = 1; i < 13; i++) await say(B, '第 ' + i + ' 句'); await sees(f, '第 12 句');
const low = () => f.evaluate(() => { const l = document.querySelector('#lk-msgs'); return l.scrollHeight > l.clientHeight + 100 && l.scrollHeight - l.scrollTop - l.clientHeight < 2; }); await until(low, '停在最新一則');
await f.evaluate(() => { const s = document.createElement('style'); s.id = 'late'; s.textContent = '.lk-msg{margin-top:30px!important}'; document.head.append(s); }); await sleep(400); assert.ok(await low(), '長高之後還在最新一則'); await f.evaluate(() => document.getElementById('late').remove());

// 斷線：排隊、關掉頁面還在、照順序補送、不重複
await A.ctx.setOffline(true); await type(f, '離線一'); await type(f, '離線二'); await f.locator('.lk-st', { hasText: '等待連線' }).nth(1).waitFor(); assert.equal(await f.evaluate(() => JSON.parse(localStorage.getItem('warmth.acct.social.outbox')).v.length), 2);
await A.ctx.setOffline(false); await until(async () => (await last(B)).filter((m) => /^離線/.test(m.body)).length === 2, '補送'); assert.deepEqual((await last(B)).filter((m) => /^離線/.test(m.body)).map((m) => m.body), ['離線一', '離線二']);

// 封鎖之後：定時的不會送，並說明原因；轉發也說原因
await A.rpc('later_set', { p_id: crypto.randomUUID(), p_room: r2, p_body: '明天見', p_due: new Date(Date.now() + 36e5).toISOString(), p_meta: {} }); await C.rpc('block', { p_user: A.me.id });
if (db) { sql(`update warmth_link_later set run_at = now() - interval '1 minute', due = now() - interval '1 minute' where pid = '${A.me.id}'; select warmth_link__chat_tick()`); const w = await A.rpc('later', { p_room: r2 }); assert.equal(w[0].state, 'fail'); assert.ok(w[0].why); }
const no = await A.rpc('forward', { p_ids: [plan.id], p_rooms: [r2], p_merge: false, p_note: '', p_client: 'x1' }); assert.equal(no.rooms[0].ok, false); assert.ok(no.rooms[0].why);

// 伺服器還沒更新：聊天照常，只是少了新功能；不會壞
await A.ctx.route(/rpc\/warmth_link_(find|chat_days|mine|favorite|later_set|forward|thread)$/, (r) => r.fulfill({ status: 404, contentType: 'application/json', body: '{"code":"PGRST202","message":"Could not find the function"}' }));
await A.nav('Home.dc.html'); await A.nav('Link.html#room=' + room); const h = await until(() => A.frame('Link.html'), '聊天頁'); await h.waitForSelector('.lk-bub'); await type(h, '舊伺服器也能聊'); await sees(g, '舊伺服器也能聊'); await h.evaluate(() => window.WarmthLinkExt.call('search')); await h.waitForSelector('#lk-q');

// 離開聊天室：這一頁真的收掉，原因由下一頁說；之後再點同一個聊天室打得開（外殼會把關掉的那一頁留幾分鐘，不能停在舊畫面）
const told = (p, t) => until(() => p.p.evaluate((t) => window.WarmthOS.current !== 'Link' && [...document.querySelectorAll('iframe')].some((x) => { try { return x.contentDocument.querySelector('.wos-toast.on')?.innerText === t; } catch { return false; } }), t), '下一頁說「' + t + '」');
const again = async (p, r) => { await p.nav('Link.html#room=' + r); const w = await until(() => p.frame('Link.html'), '聊天頁'); await w.waitForFunction((r) => window.WarmthLinkExt?.S.chat?.id === r && window.WarmthLinkExt.S.chat.opened && window.WarmthLinkExt.ext.ready, r, { timeout: 20000 }); return w; };
await g.evaluate(() => window.WarmthLinkExt.call('info')); await g.locator('[data-a="block-peer"]').click(); await g.locator('.lk-sheet button', { hasText: /^封鎖$/ }).last().click(); await told(B, '已封鎖');
await B.rpc('unblock', { p_user: A.me.id }); await befriend(A, B); await h.evaluate(() => window.WOS.handleBack()); await type(await again(B, room), '又見面了'); await sees(h, '又見面了');
// 還在打開時就離開、去看別的頁：之後才失敗，不能把正在看的那一頁關掉；再點進來照樣打得開
const late = (await A.rpc('group_create', { p_name: '晚點到', p_ids: [B.me.id] })).room, slow = async (r) => { await sleep(2500); await r.abort('failed').catch(() => {}); }, at = () => B.p.evaluate(() => window.WarmthOS.current); await B.p.route(/rpc\/warmth_link_messages$/, slow);
await B.nav('Link.html#room=' + late); await sleep(700); await B.p.evaluate(() => window.WarmthOS.home()); await sleep(500); await B.nav('Diary.dc.html'); await until(async () => await at() === 'Diary', '看別的頁'); await sleep(3500); assert.equal(await at(), 'Diary'); await B.p.unroute(/rpc\/warmth_link_messages$/, slow); await B.p.evaluate(() => window.WarmthOS.home()); await sleep(500); await again(B, late);
// 外殼把收起來的聊天留著重用：裡面換過人（點了別人的橫幅、在聊天裡換過去），再點原本那一個，出來的要是原本那一個
for (const swap of [() => again(B, room), () => B.frame('Link.html').evaluate((r) => window.WarmthLinkExt.openRoom(r), room)]) { await swap(); await sleep(400); await B.p.evaluate(() => window.WarmthOS.home()); await sleep(900); await again(B, late); }
// 上次往上翻到舊的、停在資訊頁：再從同一個入口點進來，跟剛打開一樣在最新一則（正在寫的還在）
{ const w = await again(B, room), box = (fn) => w.evaluate(fn), far = () => box(() => { const b = window.WarmthLinkExt.S.chat.dom.list; return b.isConnected ? b.scrollHeight - b.scrollTop - b.clientHeight : -1; });
  for (const n of [1, 2, 3, 4, 5, 6, 7, 8]) await A.rpc('send', { p_room: room, p_kind: 'text', p_body: Array.from({ length: 7 }, (_, i) => `第 ${n} 封的第 ${i + 1} 行`).join('\n'), p_meta: {}, p_client_id: 'long-' + n }); await sees(w, '第 8 封的第 7 行');
  await w.fill('#lk-in', '還沒寫完'); await until(() => box(() => { const b = window.WarmthLinkExt.S.chat.dom.list; if (b.scrollHeight < b.clientHeight * 2) return false; b.scrollTop = 0; return true; }), '夠長可以往上翻'); await sleep(300); assert.ok(await far() > 200);
  await box(() => window.WarmthLinkExt.call('info')); await w.waitForSelector('.lk-main.v-info'); await B.p.evaluate(() => window.WarmthOS.home()); await sleep(900); await again(B, room);
  await until(async () => { const d = await far(); return d >= 0 && d < 8; }, '回到最新一則'); assert.equal(await w.inputValue('#lk-in'), '還沒寫完'); await w.fill('#lk-in', ''); }
// 看過的頭像不再傳一次：重新開這一頁，用的是這台留著的那一張；他換了新的，只有新的那一張會傳過來
{ const pic = (c) => B.p.evaluate((c) => { const x = document.createElement('canvas'); x.width = x.height = 96; const g = x.getContext('2d'); g.fillStyle = c; g.fillRect(0, 0, 96, 96); return x.toDataURL('image/png'); }, c), [red, blue, mine] = [await pic('#b33'), await pic('#33b'), await pic('#3b3')], got = [];
  B.p.on('response', async (r) => { if (/rpc\/warmth_link_room$/.test(r.url()) && r.ok()) got.push(await r.text().catch(() => '')); });
  const wear = (who, avatar) => who.rpc('profile_set', { p_nick: null, p_avatar: avatar }), show = (w, p) => w.evaluate((id) => !window.__was && window.WarmthLinkExt?.S.chat?.opened && window.WarmthLinkExt.S.chat.mem[id]?.avatar, p.me.id);
  await wear(A, red); await wear(B, mine); await again(B, late); const w = await again(B, room), anew = async (want) => { await w.evaluate(() => { window.__was = 1; location.reload(); }); await until(async () => got.length && await show(w, A).catch(() => null) === want, '換好頭像', 20000); };   // 重新載入之前的那一頁不算
  assert.equal(await show(w, A), red); await until(() => w.evaluate(async (id) => (await (await import('./social/last.mjs')).last.room(id))?.info.peer.avatar, room).then((x) => x === red), '這台留了一份');
  got.length = 0; await anew(red); assert.ok(!got.some((x) => x.includes('data:image')), '手上有的就不再傳'); assert.equal(await show(w, B), mine);
  got.length = 0; await wear(A, blue); await anew(blue); const sent = got.map((x) => [red, mine, blue].filter((c) => x.includes(c)).length && [x.includes(red), x.includes(mine)]).filter(Boolean); assert.ok(!sent.flat().includes(true), '只傳換過的那一張：' + JSON.stringify(sent)); }
// 好友頁也一樣：從共同好友走到別人那一頁、回主畫面，再點原本那個人，出來的要是原本那個人
{ const D = await account('小野'); await befriend(A, D); await befriend(B, D); const s = () => B.frame('Social.html'), who = async () => (await s()?.locator('.so-view:not(.out)').last().innerText().catch(() => '') || '').trim(), go = async (name) => { await B.nav('Social.html#friend=' + A.me.id); await until(async () => (await who()).startsWith(name), '好友頁：' + name, 20000); };
  await go('Haru'); await s().locator('.so-row', { hasText: '共同好友' }).click(); await s().locator('.so-sheet:not(.out) .so-row', { hasText: '小野' }).click(); await until(async () => (await who()).startsWith('小野'), '共同好友的頁面', 20000); await B.p.evaluate(() => window.WarmthOS.home()); await sleep(900); await go('Haru'); }
const club = (await A.rpc('group_create', { p_name: '讀書會', p_ids: [B.me.id] })).room; await again(B, club); await A.rpc('remove', { p_room: club, p_user: B.me.id }); await told(B, '你已不在「讀書會」'); await A.rpc('invite', { p_room: club, p_ids: [B.me.id] }); const w = await again(B, club);
// 在群裡把一位成員加入黑名單：他說過的話馬上收起來（這台留著的那份也是），之後說的也看不到；群還開著
const put = (t) => A.rpc('send', { p_room: club, p_kind: 'text', p_body: t, p_meta: {}, p_client_id: 'club-' + t }), kept = () => w.evaluate(async (id) => JSON.stringify((await (await import('./social/last.mjs')).last.room(id))?.msgs || null), club); await put('下週見'); await sees(w, '下週見'); await until(async () => (await kept()).includes('下週見'), '這台留了一份');
await w.evaluate((id) => window.WarmthLinkExt.ext.member({ id }, window.WarmthLinkExt.S.chat), A.me.id); await w.locator('.lk-over .so-row', { hasText: '加入黑名單' }).click(); await w.locator('.so-sheet button', { hasText: /^加入黑名單$/ }).click();
await w.locator('#lk-msgs .lk-bub', { hasText: '下週見' }).waitFor({ state: 'detached' }); await w.locator('#lktoast.on', { hasText: '已加入黑名單' }).waitFor(); await until(async () => !(await kept()).includes('下週見'), '留著的那份也拿掉'); await put('看得到嗎'); await sleep(3500);
assert.ok(!(await w.locator('#lk-msgs').innerText()).includes('看得到嗎')); assert.equal(await w.evaluate(() => window.WarmthLinkExt.S.chat?.id), club);

assert.deepEqual(A.errors, []); assert.deepEqual(B.errors, []);
await done(); console.log('chat.e2e 全部通過' + (db ? '' : '（沒有 DEV_DB：定時與提醒到點沒有測）'));

// 聊天首頁的四個分頁與通訊錄：分頁、入口、字母分段與索引、搜尋與篩選、長按（置頂、免打擾、隱藏、備註、刪除），改完在同一個帳號的另一台裝置也一樣。
// 跑法跟其他 e2e 一樣（先開 tools/social-test/server.mjs）。
import assert from 'node:assert/strict';
import { account, befriend, open, sleep, done } from './kit.mjs';

const A = await account('Haru'), names = ['藍瀨', '曾曉光', 'Akira', '單車', '夏木', '凜', '詩織', '遙', '千早', 'Mio', '777', '白石', '周末'], F = {};
for (const n of names) { F[n] = await account(n); F[n].room = await befriend(A, F[n]); }
const say = (n, text) => F[n].rpc('send', { p_room: F[n].room, p_kind: 'text', p_body: text, p_meta: {}, p_client_id: crypto.randomUUID() });
const askOf = await account('新朋友'); await askOf.rpc('request', { p_code: A.me.code, p_note: '嗨' });
const gid = (await A.rpc('group_create', { p_name: '週末看片會', p_ids: [F.藍瀨.me.id, F.Mio.me.id] })).room;
await F.藍瀨.rpc('mood', { p_mood: { key: 'study', text: '', emoji: '' } });
await A.rpc('friend_set', { p_friend: F.藍瀨.me.id, p_patch: { starred: true } });
await A.rpc('tag_save', { p_name: '同學', p_color: 1, p_members: [F.Akira.me.id, F.Mio.me.id] });
await say('藍瀨', '早安'); await say('Akira', '今晚打副本');

const seed = { 'warmth.lang': 'zh-Hant', 'warmth.cloud.asked': A.session.user.id };
const start = async (a) => { await open(a, { seed }); await a.nav('Main.dc.html'); const f = a.frame('Main.dc.html'); await f.waitForSelector('[data-wx="open"][data-k^="friend:"]', { timeout: 30000 }); return f; };
const B = { ...A, nick: 'Haru 的另一台' }, f = await start(A);
const tab = async (fr, k) => { await fr.locator(`[data-wx-tab="${k}"]:visible`).first().click(); await fr.waitForSelector(`.wx-pane.on[data-pane="wx-${k}"]`); await sleep(350); };
const pane = (fr) => fr.locator('.wx-pane.on'), key = (n) => 'friend:' + F[n].room, line = (fr, n) => fr.locator(`.wx-pane.on [data-wx="open"][data-k="${key(n)}"]`);
const until = async (fn, why, ms = 9000) => { for (const t = Date.now(); Date.now() - t < ms; await sleep(150)) if (await fn()) return; assert.fail(why); };

// 1 只有四個分頁；數字各算各的
assert.deepEqual(await f.locator('[data-wx-tab]:visible').evaluateAll((l) => l.map((b) => b.dataset.wxTab)), ['inbox', 'contacts', 'discover', 'me']);
const bd = (k) => f.locator(`[data-wx-tab="${k}"]:visible .bd`).innerText();
await until(async () => await bd('inbox') === '2' && await bd('contacts') === '1', '訊息 2、通訊錄 1');

// 2 通訊錄：入口、分段（多音的姓照姓氏念）、星標只出現在最上面、索引
await tab(f, 'contacts'); await f.waitForSelector('[data-letter="Z"]');
const part = (l) => pane(f).locator(`[data-letter="${l}"] [data-wx="bk-pal"] .cs-name`).allInnerTexts();
assert.deepEqual(await part('★'), ['藍瀨']); assert.equal((await part('L')).includes('藍瀨'), false, '星標的不重複列');
assert.deepEqual(await part('Z'), ['曾曉光', '周末']); assert.deepEqual(await part('S'), ['單車', '詩織']); assert.deepEqual(await part('#'), ['777']);
assert.match(await pane(f).locator('[data-letter="★"]').innerText(), /學習中/);
const bar = f.locator('.wf-index'), wide = await bar.boundingBox(); assert.ok(wide.width >= 44, '索引要按得到');
await bar.locator('span', { hasText: 'Z' }).click(); await sleep(200);
assert.equal(await bar.getAttribute('aria-valuetext'), 'Z'); assert.equal(await f.locator('.wf-bubble').innerText(), 'Z');
await f.evaluate(() => { document.querySelector('.wx-pane.on').firstChild.scrollTop = 0; });

// 3 搜尋與篩選
const q = f.locator('#wx-cq'); await q.fill('週末'); await f.waitForSelector('[data-letter="g"]'); assert.match(await pane(f).locator('[data-letter="g"]').innerText(), /週末看片會/); assert.equal(await bar.count(), 0);
await q.fill('同學'); await f.waitForSelector('[data-letter="t"]'); assert.equal((await part('f')).length, 2, '用標籤找得到人');
await q.fill('沒有這個人'); await f.waitForSelector('.wf-empty'); await f.locator('[data-wx="c-clear"]').click(); await f.waitForSelector('[data-letter="A"]');
await f.locator('[data-wx="bk-filter"]').click(); await f.locator('.wf-chip', { hasText: '共同群聊' }).click(); await f.waitForSelector('[data-letter="f"]'); await until(async () => (await part('f')).length === 2, '共同群聊兩位');
await f.locator('[data-wx="bk-filter"]').click(); await f.waitForSelector('[data-letter="A"]');

// 4 好友頁打得開；收起來還在通訊錄
await pane(f).locator('[data-wx="bk-pal"]', { hasText: '白石' }).click(); await until(() => A.frame('Social.html'), '好友頁'); await A.frame('Social.html').waitForSelector('text=白石');
await f.evaluate(() => window.WOS.closeNested()); await sleep(500); assert.equal(await f.locator('[data-wx-tab="contacts"]:visible').getAttribute('aria-selected') ?? 'true', 'true');

// 5 AI 角色中心不佔分頁：進得去，返回回到通訊錄
await pane(f).locator('[data-wx="hub"]').click(); await until(() => A.p.frames().some((x) => /Library/.test(x.url())), '角色中心');
assert.equal(await f.locator('[data-wx-tab]:visible.on').first().getAttribute('data-wx-tab'), 'contacts', '亮的還是通訊錄'); await sleep(700);
await A.p.evaluate(() => window.WarmthOS.back?.()); await until(async () => (await f.locator('#wx-cq:visible').count()) === 1, '返回要回到通訊錄');

// 6 發現、我的：每一列都有去處
await tab(f, 'discover'); const seen = await pane(f).innerText(); for (const s of ['朋友圈', '同好匹配', '我的坑單', '小遊戲', '掃一掃', 'AI 角色中心']) assert.ok(seen.includes(s), '發現少了 ' + s);
await tab(f, 'me'); const mine = await pane(f).innerText(); for (const s of [A.me.handle, '個人主頁', '我的名片', '我的收藏', '裝扮', '錢包', '隱私', '帳號安全', '設定']) assert.ok(mine.includes(s), '我的少了 ' + s);

// 7 長按：置頂、免打擾、隱藏；在另一台也一樣
await tab(f, 'inbox'); const g = await start(B);
const menu = async (fr, n, text) => { await line(fr, n).click({ button: 'right' }); const it = fr.locator('[role=menuitem]', { hasText: text }).first(); await it.waitFor(); await it.click(); };
const firstRow = (fr) => fr.locator('.wx-pane.on [data-wx="open"][data-k^="friend:"]').first().getAttribute('data-k');
await menu(f, '周末', '置頂'); await until(async () => await firstRow(f) === key('周末'), '置頂要到最上面'); await until(async () => await firstRow(g) === key('周末'), '另一台也置頂', 20000);
await menu(f, 'Akira', '免打擾'); await until(async () => (await line(f, 'Akira').locator('.wf-mute').count()) === 1, '免打擾的小鈴鐺'); await until(async () => await bd('inbox') === '1', '免打擾不算數字');
await until(async () => (await line(g, 'Akira').locator('.wf-mute').count()) === 1, '另一台也免打擾', 20000);
await menu(f, '藍瀨', '標為已讀'); await until(async () => (await f.locator('[data-wx-tab="inbox"]:visible .bd').count()) === 0, '已讀之後沒有數字');
await until(async () => (await A.rpc('rooms')).rooms.find((r) => r.id === F.藍瀨.room).unread === 0, '伺服器也是已讀');
await menu(f, '夏木', '隱藏'); await until(async () => (await line(f, '夏木').count()) === 0, '隱藏之後不在列表'); await until(async () => (await line(g, '夏木').count()) === 0, '另一台也隱藏', 20000);
await say('夏木', '你在嗎'); await sleep(2500); assert.equal(await line(f, '夏木').count(), 0, '有新訊息也不跳出來');
await f.locator('#wx-q').fill('夏木'); await until(async () => (await line(f, '夏木').count()) === 1, '搜名字找得到'); await f.locator('#wx-q').fill(''); await sleep(400);
// 搜以前說過的話：伺服器找全部聊天室，按了開到那一則；隱藏的不出現
await say('藍瀨', '禮拜六一起去海邊看日出嗎'); await say('藍瀨', '記得帶外套'); await say('夏木', '海邊的店關了'); await f.locator('#wx-q').fill('海邊'); const hit = f.locator('.wx-shit', { hasText: '海邊看日出' }); await hit.waitFor({ timeout: 8000 });
assert.equal(await f.locator('.wx-shit', { hasText: '海邊的店關了' }).count(), 0, '隱藏的聊天搜不到內容'); await hit.click(); await until(() => A.frame('Link.html'), '開到那個聊天室'); const said = A.frame('Link.html'); await said.waitForSelector('text=禮拜六一起去海邊看日出嗎'); assert.match(await said.evaluate(() => location.hash), /room=[\w-]+&msg=\d+/);
await A.p.evaluate(() => WarmthOS.back()); await sleep(900); await f.locator('#wx-q').fill(''); await sleep(400); await A.rpc('read', { p_room: F.藍瀨.room, p_upto: (await A.rpc('messages', { p_room: F.藍瀨.room })).messages.at(-1).id });
// 群聊的隱藏
const gk = `.wx-pane.on [data-k="friend:${gid}"]`; await f.locator(gk).click({ button: 'right' }); await f.locator('[role=menuitem]', { hasText: '隱藏' }).click(); await until(async () => (await f.locator(gk).count()) === 0, '群聊也能隱藏'); await until(async () => (await g.locator(gk).count()) === 0, '群聊的隱藏在另一台也一樣', 20000);
await until(async () => (await A.rpc('rooms')).rooms.find((r) => r.id === gid).muted === true, '隱藏的群聊不通知');
await tab(f, 'contacts'); await f.locator('.wf-lost', { hasText: '2' }).click(); await until(() => A.frame('Social.html#hidden'), '隱藏的聊天'); const s = A.frame('Social.html#hidden'); await s.waitForSelector('text=週末看片會');
await s.locator('.so-row', { hasText: '夏木' }).locator('button', { hasText: '恢復' }).click(); await s.waitForSelector('text=夏木', { state: 'detached' });
await s.locator('.so-row', { hasText: '週末看片會' }).locator('button', { hasText: '恢復' }).click(); await s.waitForSelector('text=沒有隱藏的聊天');
await until(async () => (await A.rpc('rooms')).rooms.find((r) => r.id === gid).muted === false, '恢復後通知也回來');
await f.evaluate(() => window.WOS.closeNested()); await tab(f, 'inbox'); await until(async () => (await line(f, '夏木').count()) === 1 && (await f.locator(gk).count()) === 1, '恢復之後回到列表');

// 8 遊戲搭子、星標：頁面打得開
for (const [hash, text] of [['#buddies', '還沒有遊戲搭子'], ['#stars', '藍瀨']]) { await f.evaluate((h) => window.WOS.openNested('Social', h), hash); await until(() => A.frame('Social.html' + hash), hash); await A.frame('Social.html' + hash).waitForSelector('text=' + text); await f.evaluate(() => window.WOS.closeNested()); await sleep(500); }
// 9 刪除好友要再確認一次
await menu(f, '千早', '刪除好友'); await f.locator('button:visible', { hasText: /^刪除$/ }).last().click(); await until(async () => (await line(f, '千早').count()) === 0, '刪掉了'); await until(async () => !(await A.rpc('contacts')).friends.some((x) => x.id === F.千早.me.id), '伺服器也不是好友');
// 對方封鎖我：通訊錄裡不再出現（聊天室留著、送不出去，伺服器不告訴原因）；那個聊天室還是可以隱藏、找回
await F.凜.rpc('block', { p_user: A.me.id });
await tab(f, 'contacts'); await until(async () => (await pane(f).locator('[data-wx="bk-pal"]', { hasText: '凜' }).count()) === 0, '通訊錄沒有了', 25000); await tab(f, 'inbox');
await menu(f, '凜', '隱藏'); await until(async () => (await line(f, '凜').count()) === 0, '不是好友的聊天也能隱藏');
await until(async () => (await A.rpc('prefs'))['rooms.hidden']?.v?.[F.凜.room], '記在帳號上');
// 我封鎖對方：兩邊都清掉
await A.rpc('block', { p_user: F.遙.me.id }); await until(async () => (await line(f, '遙').count()) === 0, '封鎖之後從列表消失', 25000);
// 10 朋友的字沒有進 AI 那邊
assert.equal(await f.evaluate(() => Object.entries({ ...localStorage }).filter(([k, v]) => !/^(warmth\.(link|acct)|yowen_supabase)/.test(k) && /今晚打副本/.test(v)).map(([k]) => k).join()), '', '好友的訊息只能待在好友功能自己的快取裡');
assert.deepEqual([A.errors, B.errors], [[], []]);
// 11 剛註冊、從沒打開過好友的人：通訊錄是空的、可以直接加好友，不是一直載入中；加好友那頁打開就有自己的虹信號
const N = await account('小滿', null, { fresh: true }); await open(N, { seed }); await N.nav('Main.dc.html'); const nf = N.frame('Main.dc.html'); await nf.waitForSelector('[data-wx-tab="contacts"]:visible', { timeout: 30000 });
// 「我的」打開就有自己的虹信號（不是沒有人搜得到的帳號編號）；點名字就能換頭像、暱稱、虹信號、簽名
await tab(nf, 'me'); await until(async () => /WARMTH_\d/.test(await pane(nf).innerText()), '我的：自己的虹信號', 20000); await pane(nf).locator('.cs-pgo, .wx-pcard').first().click(); await until(() => N.frame('Social.html'), '我的資料');
const my = N.frame('Social.html'), it = (t) => my.locator('.so-row', { hasText: t }).first(), put = async (t, v) => { await it(t).click(); const s = my.locator('.so-sheet:not(.out)').last(); if (v != null) await s.locator('input').fill(v); await s.locator('.so-sf .so-btn').last().click(); return s; }, now = () => N.rpc('hello', {}); await my.waitForSelector('.ad-face');
const [pick] = await Promise.all([N.p.waitForEvent('filechooser'), my.locator('.ad-face .so-btn').click()]); await pick.setFiles({ name: 'me.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAIAAACQkWg2AAAAFklEQVR4nGOI6jlBEmIY1TCqYfhqAAArnq4Qbl2QjwAAAABJRU5ErkJggg==', 'base64') }); await until(async () => (await now()).avatar?.startsWith('data:image/'), '換頭像');
await put('暱稱', '雨後的小滿'); await until(async () => (await now()).nickname === '雨後的小滿', '暱稱'); await put('個性簽名', '在日常裡收藏小小的光。'); await until(async () => (await now()).sign === '在日常裡收藏小小的光。', '簽名');
const stamp = String(Date.now()).slice(-7), hid = 'Aise_' + stamp; await A.rpc('handle_set', { p_handle: 'Haru_' + stamp });
const bad = await put('虹信號', '9lives'); await bad.locator('text=英文字母開頭').waitFor(); await bad.locator('input').fill('WARMTH_1'); await bad.locator('.so-sf .so-btn').click(); await bad.locator('text=保留給系統使用').waitFor(); await bad.locator('input').fill('haru_' + stamp); await bad.locator('.so-sf .so-btn').click(); await bad.locator('text=已有人使用').waitFor(); await bad.locator('input').fill(hid); await bad.locator('.so-sf .so-btn').click(); await until(async () => (await now()).handle === hid, '虹信號');
await it('虹信號').click(); await my.locator('.so-toast.on', { hasText: '後可再更換' }).waitFor(); assert.equal((await A.rpc('lookup', { p_by: 'auto', p_key: hid.toLowerCase() })).person.nickname, '雨後的小滿'); await nf.evaluate(() => window.WOS.closeNested()); await until(async () => (await pane(nf).innerText()).includes(hid), '回到「我的」就是新的', 15000);
await tab(nf, 'contacts'); await until(async () => /還沒有好友/.test(await pane(nf).innerText()), '空的通訊錄'); assert.ok(!/載入中/.test(await pane(nf).innerText()));
await pane(nf).locator('.wf-go').click(); await until(() => N.frame('Social.html'), '加好友'); await N.frame('Social.html').waitForSelector('text=我的虹信號'); assert.ok((await N.rpc('hello', {})).handle, '名片自動建好了'); assert.deepEqual(N.errors, []);
// 12 單獨打開的通訊錄（從連結、通知進來）：順序跟分頁裡的一樣；群聊、標籤都搜得到
await A.nav('Social.html'); const so = A.frame('Social.html'), whole = () => so.locator('.so-view:not(.out)').last().innerText(); await so.waitForSelector('text=真人好友'); const all = await whole(), at = ['新的朋友', '群聊', '好友標籤', '星標朋友', '我的 AI 角色', '遊戲搭子', '真人好友'].map((t) => all.indexOf(t));
assert.ok(at.every((x, i) => x >= 0 && (!i || x > at[i - 1])), '順序：' + at.join()); await so.locator('.so-find input').fill('週末'); await until(async () => /週末看片會/.test(await whole()), '搜得到群聊'); await so.locator('.so-find input').fill('同學'); await until(async () => /Akira/.test(await whole()) && /Mio/.test(await whole()), '用標籤找得到人'); assert.deepEqual(A.errors, []);
// 13 建群時有人關掉「允許邀請入群」：說出是誰，回到剛才選好的人，取好的名字還在；拿掉他就建得起來
await F.Akira.rpc('friend_set', { p_friend: A.me.id, p_patch: { invites: false } }); await A.nav('Social.html#newgroup'); const gf = A.frame('Social.html'), sh = () => gf.locator('.so-sheet:not(.out)').last(), who = (n) => sh().locator('.so-row', { hasText: n }), go = () => sh().locator('.so-sf .so-btn').last().click();
await who('Akira').waitFor(); await who('Akira').click(); await who('Mio').click(); await go(); await sh().locator('text=群聊名稱').waitFor(); await sh().locator('input').fill('桌遊夜'); await go(); await gf.locator('.so-toast.on', { hasText: '「Akira」未開放群聊邀請' }).waitFor();
await who('Mio').waitFor(); assert.deepEqual([await who('Akira').getAttribute('aria-checked'), await who('Mio').getAttribute('aria-checked')], ['true', 'true']); await who('Akira').click(); await go(); await sh().locator('text=群聊名稱').waitFor(); assert.equal(await sh().locator('input').inputValue(), '桌遊夜'); await go(); await until(async () => (await A.rpc('rooms')).rooms.some((r) => r.name === '桌遊夜'), '群建好了'); assert.deepEqual(A.errors, []);
await done(); console.log('contacts: 四個分頁、通訊錄、長按與兩台同步、單獨打開的通訊錄、建群 PASS');

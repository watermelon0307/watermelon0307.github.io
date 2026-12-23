// 坑單整理員：沒按「加入坑單」之前坑單一筆都不動、狀態只有本人按了才有、復原、檔案、截圖、AI 只給候選、從聊天帶過來。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b); await open(a, { seed: { 'warmth.lang': 'zh-Hant' } }); await a.nav('Profile.html#recognise');
let f = a.frame('Profile.html'); const top = (x, o) => f.locator('.so-view').last().locator(x, o), sh = (x, o) => f.locator('.so-sheet').last().locator(x, o);
const mine = () => f.evaluate(async () => { const { den } = await import('/os/den/store.mjs'); await den.ready(); return { lists: den.lists().length, items: den.items(null).map((i) => [i.title, i.state, i.cat]) }; });
const read = async (t) => { await top('.rc-pad textarea').fill(t); await top('.so-foot .main').click(); await top('.rc-say').waitFor(); await sleep(250); };
const plus = async () => { await f.locator('.so-menu').waitFor({ state: 'detached' }); await top('.rc-plus').click(); };   // 上一個選單收完再開
const states = () => top('.rc-list .st').allInnerTexts(), again = async () => { await top('.so-foot button', { hasText: '再整理一段' }).click(); await top('.rc-pad').waitFor(); };
/** 檔案選擇視窗換成假的：直接給內容 */
const give = async (click, files) => { await f.evaluate((list) => { const old = HTMLInputElement.prototype.click; HTMLInputElement.prototype.click = function () { if (this.type !== 'file') return old.call(this); HTMLInputElement.prototype.click = old; const d = new DataTransfer(); for (const x of list) d.items.add(new File([x.b64 ? Uint8Array.from(atob(x.b64), (c) => c.charCodeAt(0)) : x.text], x.name, { type: x.type || 'text/plain' })); this.files = d.files; this.dispatchEvent(new Event('change')); }; }, files); await click(); };

// ---------- 施工單上的那一句 ----------
await read('我看過陽炎Project、MILGRAM、魔法少女網站，還有實況主的逃脫遊戲。');
assert.match(await top('.rc-say').innerText(), /辨識到 4 部作品，\s*請確認收藏狀態。/); assert.deepEqual(await states(), ['待確認', '待確認', '待確認', '待確認']);
assert.deepEqual(await mine(), { lists: 0, items: [] }); console.log('✓ 四部都是待確認；坑單沒有動，連空的坑單都沒有先建');
await top('.rc-row .go').nth(2).click(); await sh('.dn-states button', { hasText: '已看完' }).click(); await sleep(500); assert.deepEqual(await states(), ['待確認', '待確認', '已看完', '待確認']); assert.deepEqual((await mine()).items, []);
await top('.rc-row .so-ib').nth(3).click(); await sleep(200); assert.equal((await states()).length, 3); await f.locator('.so-toast button').click(); await sleep(200); assert.equal((await states()).length, 4); console.log('✓ 逐部選狀態、略過、復原');
await top('.so-foot .main').click(); await top('.rc-new').waitFor(); let m = await mine();
assert.equal(m.lists, 1); assert.deepEqual(m.items.map((i) => i[1]).sort(), ['done', 'wait', 'wait', 'wait']); assert.match(await top('.rc-say').innerText(), /4 部放進[\s\S]*3 部還沒選狀態/); console.log('✓ 按了才加；沒選狀態的在坑單裡還是待確認');
await top('.so-h button', { hasText: '復原' }).click(); await top('.rc-list').waitFor(); assert.deepEqual((await mine()).items, []); await top('.so-foot .main').click(); await top('.rc-new').waitFor(); assert.equal((await mine()).items.length, 4); console.log('✓ 復原後坑單和原本一樣，還能再加');

// ---------- 沒看過、不想看、重複、錯字 ----------
await again(); await read('我沒看過咒術迴戰，也不想看鏈鋸人。看過鬼滅，巨人第二季棄了，MILGRAM 看過，想看魔法少女小園');
assert.deepEqual(await top('.rc-list .x > b').allInnerTexts(), ['鬼滅之刃', '進擊的巨人', '魔法少女小園']); assert.deepEqual(await states(), ['待確認', '待確認', '待確認']); assert.deepEqual(await top('.rc-fold > button').allInnerTexts().then((x) => x.map((t) => t.replace(/\s+/g, ' '))), ['坑單裡已有 1', '寫著沒看過、不想看 2']);
await top('.rc-row .may').click(); await sleep(200); assert.equal((await top('.rc-list .x > b').allInnerTexts())[2], '魔法少女小圓'); await top('.rc-acts button', { hasText: '照原文' }).click(); await sleep(200); assert.deepEqual(await states(), ['已看完', '棄坑', '想看']);
await top('.so-foot .main').click(); await top('.rc-new').waitFor(); m = await mine(); assert.ok(!m.items.some((i) => /咒術|鏈鋸/.test(i[0]))); assert.equal(m.items.filter((i) => i[0] === 'MILGRAM').length, 1); assert.equal(m.items.length, 7); console.log('✓ 沒看過、不想看的不會加；已有的不重複；照原文要本人按');

// ---------- 併進已有的 ----------
await again(); await read('看過「焰的故事集」'); await top('.rc-row .go').first().click(); await sh('.so-row', { hasText: '併進' }).click(); await sleep(350); await sh('.so-row', { hasText: '魔法少女小圓' }).click(); await sleep(400); await sh('.dn-states button', { hasText: '重刷中' }).click(); await sleep(400); await top('.so-foot .main').click(); await top('.rc-new').waitFor(); await sleep(200);
const madoka = () => f.evaluate(async () => { const { den } = await import('/os/den/store.mjs'); return den.items(null).filter((i) => i.title === '魔法少女小圓').map((i) => [i.state, i.alt]); });
assert.deepEqual((await madoka()).map((x) => [x[0], x[1].includes('焰的故事集')]), [['again', true]]); await top('.so-h button', { hasText: '復原' }).click(); await sleep(500); assert.deepEqual((await madoka()).map((x) => [x[0], x[1].includes('焰的故事集')]), [['want', false]]); console.log('✓ 併進已有的那一部，名字記成別名；復原連狀態一起回來');

// ---------- 檔案 ----------
await top('.so-bar-r .so-ib').click(); await f.locator('.so-menu button', { hasText: '重新開始' }).click(); await sleep(200); const before = (await mine()).items.length, file = () => top('.so-row', { hasText: '檔案' }).click();
await give(file, [{ name: '我的表.csv', text: '\ufeff片子,進展,打分\n孤獨搖滾！,看過,9\n沒人聽過的片,想看,\n' }]); await top('.rc-cols').waitFor(); await sleep(350); assert.deepEqual((await top('.rc-cols .v').allInnerTexts()), ['名稱', '狀態', '不帶入']); await top('.rc-cols select').nth(2).selectOption('score'); await sleep(150); await top('.so-foot .main').click(); await top('.rc-list').waitFor(); await sleep(400);
assert.deepEqual(await states(), ['待確認', '待確認']); assert.match(await top('.rc-row').first().innerText(), /9 分[\s\S]*看過/); assert.equal((await mine()).items.length, before); console.log('✓ 試算表先對欄位，檔案裡的「看過」還是待確認');
await plus(); await give(() => f.locator('.so-menu button', { hasText: '檔案' }).click(), [{ name: 'x.json', text: '{"a":' }]); await f.locator('.so-toast.on', { hasText: '讀不出來' }).waitFor(); assert.equal((await states()).length, 2); console.log('✓ 壞掉的檔案說明原因，手上的不會不見');

// ---------- 截圖（本機的讀字服務是假的） ----------
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', shot = [{ name: 's.png', type: 'image/png', b64: png }];
const eyes = (r) => f.evaluate((r) => { window.__sent = 0; window.WarmthOCR = { nativeReady: () => false, config: () => ({ mode: 'auto', key: '' }), localWarm: () => true, serverStatus: async () => ({ state: 'ok' }), read: async () => { window.__sent++; if (r.err) throw Object.assign(new Error(r.err), { code: r.code }); return { text: r.text }; } }; }, r);
await eyes({ text: '22:41\n我的追番\n看到第 8 話\n膽大黨\n鬼滅之刃 遊郭篇\n首頁 動態 我的' }); await plus(); await give(() => f.locator('.so-menu button', { hasText: '截圖' }).click(), shot); await top('.rc-you.pics').waitFor(); await top('.rc-list').waitFor(); await sleep(300); const got = await top('.rc-list .x > b').allInnerTexts(); assert.ok(got.includes('膽大黨') && !got.some((x) => /首頁|22|看到/.test(x)), got.join()); assert.ok(!JSON.stringify(await f.evaluate(async () => (await indexedDB.databases()).map((d) => d.name))).includes('ocr')); console.log('✓ 截圖讀出作品，按鈕與時間不算');
await eyes({ err: '後端回應錯誤（500）', code: 'upstream' }); await plus(); await give(() => f.locator('.so-menu button', { hasText: '截圖' }).click(), shot); await sh('h2', { hasText: '截圖沒有讀出來' }).waitFor(); await sh('.so-btn', { hasText: '關閉' }).click(); await sleep(300); assert.equal((await top('.rc-list .x > b').allInnerTexts()).length, got.length); console.log('✓ 讀不了會說原因、可以改貼文字');

// ---------- AI ----------
await top('.so-bar-r .so-ib').click(); await f.locator('.so-menu button', { hasText: '重新開始' }).click(); await sleep(200); const words = '最近一直在聽那個什麼監獄歌的企劃，還有想看藥師';
await f.evaluate(() => { window.__ai = []; window.YWMaker = { info: async () => ({ ready: true, official: false, name: '我的 AI' }), costText: () => '用你自己接的「我的 AI」：費用照你跟服務商的方案算，餘溫不收虹幣。', ask: async (o) => { window.__ai.push(o); return { text: '好的\n{"works":[{"from":"監獄歌的企劃","title":"MILGRAM"},{"from":"根本沒寫的","title":"海賊王"},{"from":"藥師","title":"藥師少女的獨語"}]}' }; }, json: (t) => JSON.parse(t.slice(t.indexOf('{'))) }; });
await read(words); await top('.rc-ai .so-row').click(); await sh('blockquote').waitFor(); assert.equal(await sh('blockquote').innerText(), words); assert.equal(await f.evaluate(() => window.__ai.length), 0); await sh('.so-sf .main').click(); await f.locator('.so-sheet').waitFor({ state: 'detached' }); await sleep(400);
const sent = await f.evaluate(() => window.__ai); assert.equal(sent.length, 1); assert.equal(sent[0].prompt, words); const now = await top('.rc-row .x > b').allInnerTexts(); assert.ok(!now.includes('ONE PIECE 航海王')); assert.ok(now.includes('藥師少女的獨語')); assert.ok((await states()).every((x) => x === '待確認')); console.log('✓ AI：按了才送、送的就是看到的那段；原文沒有的作品丟掉，剩下的都是待確認');

// ---------- 從聊天帶過來 ----------
await b.rpc('send', { p_room: room, p_kind: 'text', p_body: '我看過鏈鋸人跟膽大黨', p_meta: {}, p_client_id: crypto.randomUUID() }); await a.nav('Link.html#room=' + room); f = a.frame('Link.html');
const msg = f.locator('text=我看過鏈鋸人').last(); await msg.waitFor(); await sleep(900); await msg.click({ button: 'right' }); await f.locator('text=更多').last().click(); await f.locator('text=加到坑單').click(); await f.locator('.rc-list').waitFor(); await sleep(400);
assert.deepEqual(await states(), ['待確認', '待確認']); assert.equal(await top('.rc-acts button', { hasText: '照原文' }).count(), 0); assert.equal(await top('.rc-ai').count(), 0); console.log('✓ 從聊天帶過來；好友寫的「看過」不算我的，也不提供 AI');
await top('.so-bar > .so-ib').first().click(); await f.locator('.rc-list').waitFor({ state: 'detached' }); assert.equal((await mine()).items.length, before); assert.deepEqual(a.errors, []); console.log('✓ 沒加就離開，坑單沒有變'); await done();

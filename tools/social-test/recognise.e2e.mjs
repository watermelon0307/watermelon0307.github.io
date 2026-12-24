// 坑單整理員：沒按「加入坑單」之前坑單一筆都不動、狀態只有本人按了才有、復原、檔案、截圖、AI 只給候選、從聊天帶過來。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b); await open(a, { seed: { 'warmth.lang': 'zh-Hant' } });
// 使用者自己的 AI 是假的（不連外）：window.__r 決定它怎麼回，window.__ai 記下送出去的每一次
await a.p.addInitScript(() => { if (window === window.top || window.__ai) return; window.__ai = []; window.__r = { info: { ready: false } }; window.YWMaker = { info: async () => ({ ready: true, official: false, vision: true, name: '我的 AI', ...window.__r.info }), cost: () => ({ pts: 2, rc: 30 }), costText: () => '用你自己接的「我的 AI」：費用照你跟服務商的方案算，餘溫不收虹幣。', json: (t) => JSON.parse(t.slice(t.indexOf('{'))), ask: async (o) => { window.__ai.push(o); const r = window.__r; if (r.code) throw Object.assign(new Error('x'), { code: r.code }); return { text: r.text || '（沒有字）', noImage: !!r.blind }; } }; });
await a.nav('Profile.html#recognise');
let f = a.frame('Profile.html'); const top = (x, o) => f.locator('.so-view').last().locator(x, o), sh = (x, o) => f.locator('.so-sheet:not(.out)').last().locator(x, o);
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

// ---------- 截圖：交給自己的 AI 抄字（AI 是假的，不連外） ----------
const png = 'iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mP8z8BQz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC', shot = [{ name: 's.png', type: 'image/png', b64: png }], now0 = (x, o) => f.locator('.so-sheet:not(.out)').last().locator(x, o), calls = () => f.evaluate(() => window.__ai);
const brain = (r) => f.evaluate((r) => { window.__ai = []; window.__r = r; }, r);
const pickShot = () => f.locator('.so-menu button', { hasText: '截圖' }).click(), closed = () => f.locator('.so-sheet').waitFor({ state: 'detached' }), until = async (fn, what) => { for (let i = 0; i < 80; i++) { if (await fn()) return; await sleep(150); } throw new Error('沒有等到：' + what); }, send = async (files = shot) => { await plus(); await give(pickShot, files); await now0('.rc-send .pics img').first().waitFor(); };
await brain({ info: { ready: false } }); await plus(); await pickShot(); await now0('h2', { hasText: '還沒有接上 AI' }).waitFor(); await now0('.so-sf .so-btn', { hasText: '改貼文字' }).click(); await top('.rc-pad textarea').waitFor(); await closed(); await top('.so-foot button', { hasText: '取消' }).click(); await top('.rc-list').waitFor();
await brain({ info: { vision: false } }); await plus(); await pickShot(); await now0('h2', { hasText: '現在的 AI 看不到圖' }).waitFor(); await now0('[aria-label="關閉"]').click(); await closed(); console.log('✓ 沒接 AI、模型看不到圖：先說，不讓人白挑圖');
await brain({ text: '22:41\n我的追番\n看到第 8 話\n膽大黨\n鬼滅之刃 遊郭篇\n首頁 動態 我的' }); const had = (await top('.rc-you').count());
await send(); assert.match(await now0('.rc-send').innerText(), /1 張截圖，會傳給「我的 AI」讀字。餘溫不保存圖片。[\s\S]*餘溫不收虹幣/); assert.equal((await calls()).length, 0); await f.evaluate(() => window.WOS.handleBack()); await closed(); await sleep(200); assert.equal((await calls()).length, 0); assert.equal(await top('.rc-you').count(), had); console.log('✓ 截圖：先看清楚哪幾張、交給誰、怎麼算；沒按送出就什麼都沒傳');
await send(); await now0('.so-sf .main').click(); await top('.rc-you.pics').waitFor(); await top('.rc-list').waitFor(); await closed(); await sleep(300); const got = await top('.rc-list .x > b').allInnerTexts(); assert.ok(got.includes('膽大黨') && !got.some((x) => /首頁|22|看到/.test(x)), got.join());
let sentPics = await calls(); assert.equal(sentPics.length, 1); assert.equal(sentPics[0].image.mime, 'image/jpeg'); assert.ok(sentPics[0].image.data.length > 200 && !sentPics[0].image.data.startsWith('data:')); assert.ok(!JSON.stringify(sentPics[0]).includes(a.me.handle)); assert.ok((await states()).slice(-1)[0] === '待確認'); console.log('✓ 截圖讀出作品，按鈕與時間不算，一樣由本人確認');
const tall = await f.evaluate(() => { const c = document.createElement('canvas'); c.width = 300; c.height = 2400; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 300, 2400); g.fillStyle = '#222'; for (let y = 40; y < 2400; y += 60) g.fillText('第 ' + y + ' 行', 20, y); return c.toDataURL('image/png').split(',')[1]; });
await brain({ text: '孤獨搖滾！' }); await send([{ name: 'long.png', type: 'image/png', b64: tall }]); assert.match(await now0('.rc-send').innerText(), /1 張截圖分成 4 段/); await now0('.so-sf .main').click(); await until(async () => (await calls()).length === 4, '四段都送'); await closed(); await top('.rc-list').waitFor(); await sleep(300); assert.equal((await top('.rc-list .x > b').allInnerTexts()).filter((x) => x === '孤獨搖滾！').length, 1); assert.match(await top('.rc-you.pics').last().innerText(), /認出 1 部/); console.log('✓ 長截圖切成幾段讀，重複的只算一次');
const still = await top('.rc-list .x > b').allInnerTexts();
await brain({ code: 'quota', info: { official: true } }); await send([...shot, ...shot]); assert.match(await now0('.rc-send').innerText(), /2 張截圖，會傳給餘溫官方 AI 讀字。[\s\S]*約用 4 次對話額度；用完改用虹幣，最多約 60 虹幣/); await now0('.so-sf .main').click(); await now0('h2', { hasText: '截圖沒有讀出來' }).waitFor(); assert.match(await now0('.so-sb').innerText(), /額度用完/); assert.equal((await calls()).length, 1); await now0('.so-btn', { hasText: '關閉' }).click(); await closed(); assert.deepEqual(await top('.rc-list .x > b').allInnerTexts(), still);
await brain({ text: '海賊王', blind: true }); await send(); await now0('.so-sf .main').click(); await now0('h2', { hasText: '現在的 AI 看不到圖' }).waitFor(); await now0('.so-sf .so-btn').click(); await closed(); await top('.so-foot button', { hasText: '取消' }).click(); await top('.rc-list').waitFor(); assert.deepEqual(await top('.rc-list .x > b').allInnerTexts(), still); console.log('✓ 額度用完就不再送下一張；模型其實沒看到圖，它編的字不拿來用；手上的都還在');

// ---------- AI ----------
await top('.so-bar-r .so-ib').click(); await f.locator('.so-menu button', { hasText: '重新開始' }).click(); await sleep(200); const words = '最近一直在聽那個什麼監獄歌的企劃，還有想看藥師';
await brain({ text: '好的\n{"works":[{"from":"監獄歌的企劃","title":"MILGRAM"},{"from":"根本沒寫的","title":"海賊王"},{"from":"藥師","title":"藥師少女的獨語"}]}' });
await read(words); await top('.rc-ai .so-row').click(); await sh('blockquote').waitFor(); assert.equal(await sh('blockquote').innerText(), words); assert.equal(await f.evaluate(() => window.__ai.length), 0); await sh('.so-sf .main').click(); await f.locator('.so-sheet').waitFor({ state: 'detached' }); await sleep(400);
const sent = await f.evaluate(() => window.__ai); assert.equal(sent.length, 1); assert.equal(sent[0].prompt, words); const now = await top('.rc-row .x > b').allInnerTexts(); assert.ok(!now.includes('ONE PIECE 航海王')); assert.ok(now.includes('藥師少女的獨語')); assert.ok((await states()).every((x) => x === '待確認')); console.log('✓ AI：按了才送、送的就是看到的那段；原文沒有的作品丟掉，剩下的都是待確認');

// ---------- 從聊天帶過來 ----------
await b.rpc('send', { p_room: room, p_kind: 'text', p_body: '我看過鏈鋸人跟膽大黨', p_meta: {}, p_client_id: crypto.randomUUID() }); await a.nav('Link.html#room=' + room); f = a.frame('Link.html');
const msg = f.locator('text=我看過鏈鋸人').last(); await msg.waitFor(); await sleep(900); await msg.click({ button: 'right' }); await f.locator('text=更多').last().click(); await f.locator('text=加到坑單').click(); await f.locator('.rc-list').waitFor(); await sleep(400);
assert.deepEqual(await states(), ['待確認', '待確認']); assert.equal(await top('.rc-acts button', { hasText: '照原文' }).count(), 0); assert.equal(await top('.rc-ai').count(), 0); console.log('✓ 從聊天帶過來；好友寫的「看過」不算我的，也不提供 AI');
await top('.so-bar > .so-ib').first().click(); await f.locator('.rc-list').waitFor({ state: 'detached' }); assert.equal((await mine()).items.length, before); assert.deepEqual(a.errors, []); console.log('✓ 沒加就離開，坑單沒有變'); await done();

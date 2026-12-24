// 聊天排版，兩個人各開一台：粗體、表格、公式、隱藏文字傳過去就是排好的；惡意的字只會是字；表格點開能排序、複製、存進共享資料庫；長文先收起來。
import { account, befriend, open, done } from './kit.mjs';
import { L, assert, clean, enter, pick, row, say, sleep, toast, until } from './chat-lib.mjs';
const ok = (t) => console.log('✓ ' + t), a = await account('林予晴'), b = await account('藍瀨'), room = await befriend(a, b);
const TABLE = '|日期|項目|誰出|金額|\n|---|---|---|---:|\n|10/3|車票|予晴|1,240|\n|10/3|早餐|藍瀨|185|\n|10/4|民宿|藍瀨|3,600|';
const bad = [`<img src=x onerror="window.top.__bad=1;window.__bad=1">**<script>window.__bad=1</script>**`, '[點我](javascript:window.__bad=1) [點我](data:text/html,<script>window.__bad=1</script>) [好](https://example.com/"onmouseover="window.__bad=1)', '$\\href{javascript:window.__bad=1}{x}$ $\\style{x}{y}$', '|<img src=x onerror=window.__bad=1>|b|\n|-|-|\n|[x](javascript:alert(1))|<b>粗</b>|', '['.repeat(1995), '('.repeat(900) + '*[('.repeat(300), '```html\n<img src=x onerror=window.__bad=1>\n```'];
const plan = await say(b, room, '週六**早上 9:20** 集合，記得||帶泳衣||\n- [x] 車票\n- [ ] 防曬\n[菜單](https://www.example.com/menu)'), sheet = await say(b, room, TABLE), face = await say(b, room, '好累喔 *趴桌* (｡•́︿•̀｡) 1. 2. ~ \\(^o^)/ $5'), sum = await say(a, room, '$$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$$'), split = await say(b, room, '$$f(x)=\\begin{cases}x^2&x\\ge 0\\\\-x&x<0\\end{cases}$$');
for (const t of bad) await say(b, room, t); const long = await say(b, room, Array.from({ length: 30 }, (_, i) => ['海的顏色比照片裡深很多，風從左邊吹過來，帽子差點飛走。', '後來我們在堤防上坐了很久。', '**那天的麵其實是你比較會煮**'][i % 3]).join('\n')), last = await say(b, room, '先這樣');
await open(a); await open(b, { reduced: true }); await enter(a, room); await enter(b, room); const A = L(a), B = L(b);

// ---------- 排好的樣子 ----------
assert.equal(await row(a, plan.id).locator('strong').innerText(), '早上 9:20'); assert.equal(await row(a, plan.id).locator('li.ck.done').innerText(), '車票'); assert.match(await row(a, plan.id).locator('a.ri-a').innerText(), /菜單\s*example\.com/, '字和網址不一樣的連結要寫出會去哪裡');
assert.deepEqual(await row(a, sheet.id).locator('tr').evaluateAll((l) => l.map((r) => [...r.children].map((c) => c.textContent))), [['日期', '項目', '誰出', '金額'], ['10/3', '車票', '予晴', '1,240'], ['10/3', '早餐', '藍瀨', '185'], ['10/4', '民宿', '藍瀨', '3,600']]);
assert.equal(await row(b, sum.id).locator('math mfrac msqrt').count(), 1); assert.equal(await row(b, sum.id).locator('math').evaluate((m) => m.namespaceURI), 'http://www.w3.org/1998/Math/MathML');
{ const box = await row(a, split.id).locator('mtd').evaluateAll((l) => l.map((n) => { const r = n.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.height)]; })); assert.equal(box.length, 4); assert.ok(box[1][0] > box[0][0] + 10 && box[2][1] > box[0][1] + 10 && Math.max(...box.map((b) => b[2])) < 48, '分段函數排成兩列兩欄：' + JSON.stringify(box)); }
assert.equal(await row(a, face.id).locator('.lk-bub').innerHTML(), '好累喔 *趴桌* (｡•́︿•̀｡) 1. 2. ~ \\(^o^)/ $5', '一般的話一個標籤都不多'); ok('粗體、待辦、連結、表格、公式兩邊都是排好的，顏文字原封不動');
await B.locator('#lk-in').fill('**到了**再跟我說'); await B.locator('[data-a=send]').click(); await A.locator('.lk-msg:not(.me) strong', { hasText: '到了' }).waitFor(); await B.locator('.lk-msg.me strong', { hasText: '到了' }).waitFor(); ok('從輸入框打的一樣會排版');

// ---------- 惡意的字 ----------
await sleep(300); for (const x of [a, b]) assert.deepEqual(await L(x).evaluate(() => { const l = document.getElementById('lk-msgs'); return [window.__bad, window.top.__bad, l.querySelectorAll('.lk-bub :is(img, script, iframe, object, style, [onerror], [onmouseover])').length, [...l.querySelectorAll('.lk-bub a')].filter((n) => !/^(https?|mailto):$/.test(n.protocol)).length]; }), [undefined, undefined, 0, 0]);
assert.ok((await A.locator('#lk-msgs').innerText()).includes('javascript:window.__bad=1'), '不能用的連結照原本的字留著'); ok('標籤、javascript: 連結、兩千個括號都只是字');

// ---------- 隱藏的字 ----------
const veil = row(a, plan.id).locator('.ri-sp'); assert.equal(await veil.locator('span').evaluate((n) => getComputedStyle(n).opacity), '0'); await veil.scrollIntoViewIfNeeded(); await veil.click(); await until(() => veil.locator('span').evaluate((n) => getComputedStyle(n).opacity === '1'), '點了看得到'); await say(b, room, '還有零錢'); await A.locator('.lk-bub', { hasText: '還有零錢' }).waitFor(); assert.match(await row(a, plan.id).locator('.ri-sp').getAttribute('class'), /on/); assert.doesNotMatch(await row(b, plan.id).locator('.ri-sp').getAttribute('class'), /on/); ok('隱藏的字點了才看得到，重畫之後還開著，對方那邊不受影響');

// ---------- 長文 ----------
const fold = row(a, long.id).locator('.ri-fold'), top = () => row(a, long.id).evaluate((n) => Math.round(n.getBoundingClientRect().top)); await row(a, long.id).evaluate((n) => { const l = document.getElementById('lk-msgs'); l.scrollTop += n.getBoundingClientRect().top - l.getBoundingClientRect().top - 30; }); await sleep(200);
const short = (await fold.boundingBox()).height; assert.ok(short < 480, '收起來大約半個畫面：' + short); await clean(a, 'Link.html', '訊息', true);
{ const more = fold.getByRole('button', { name: '展開' }); await more.scrollIntoViewIfNeeded(); await sleep(150); const before = await top(); await more.click(); await sleep(150); assert.ok((await fold.boundingBox()).height > short + 200); assert.ok(Math.abs(await top() - before) < 2, '展開的時候這一則的開頭留在原地'); await fold.getByRole('button', { name: '收合' }).click(); await sleep(150); assert.ok((await fold.boundingBox()).height < 480); }
await fold.getByRole('button', { name: '全文' }).click(); await A.locator('.ri-read strong').first().waitFor(); assert.equal(await A.locator('.ri-read strong').count(), 10); await sleep(350); await clean(a, 'Link.html', '全文', true); await a.shot('rich-read'); await a.p.evaluate(() => WarmthOS.back()); await A.locator('.lk-over').waitFor({ state: 'detached' }); ok('長文收起來、展開不會跳、全文頁');

// ---------- 整張表格 ----------
await row(a, sheet.id).scrollIntoViewIfNeeded(); await row(a, sheet.id).locator('.ri-tb td').first().click(); await A.locator('.ri-sheet').waitFor(); await A.getByRole('button', { name: '照「金額」排序' }).click(); const money = () => A.locator('.ri-sheet tbody tr td:last-child').allInnerTexts();
assert.deepEqual(await money(), ['185', '1,240', '3,600']); await A.getByRole('button', { name: '照「金額」排序' }).click(); assert.deepEqual(await money(), ['3,600', '1,240', '185']); await A.getByRole('button', { name: '複製到試算表' }).click(); await toast(a, 'Link.html', '複製好了'); assert.equal(await a.p.evaluate(() => navigator.clipboard.readText()), '日期\t項目\t誰出\t金額\n10/4\t民宿\t藍瀨\t3,600\n10/3\t車票\t予晴\t1,240\n10/3\t早餐\t藍瀨\t185');
await sleep(300); await clean(a, 'Link.html', '整張表格', true); await a.shot('rich-table'); await A.locator('.lk-over').getByRole('button', { name: '更多' }).click(); await A.getByRole('menuitem', { name: /存到共享資料庫/ }).click();
const items = async () => (await b.rpc('mini', { p_room: room, p_app: 'table', p_since: 0 })).items; await until(async () => (await items()).filter((i) => i.kind === 'row').length === 3, '共享資料庫裡多了三列'); assert.equal((await items()).filter((i) => i.kind === 'sheet').length, 1); await A.locator('.lk-over', { hasText: '民宿' }).waitFor(); await sleep(500); await a.shot('rich-kept'); ok('整張表格：排序、複製、存成共享資料庫，對方也看得到');
await until(async () => { if (!(await A.locator('.lk-over:not(.out)').count())) return true; await a.p.evaluate(() => WarmthOS.back()); await sleep(350); return false; }, '一層一層退回聊天室');

// ---------- 長按 ----------
await pick(a, sheet.id, '複製成純文字'); await until(async () => (await a.p.evaluate(() => navigator.clipboard.readText())).startsWith('日期\t項目'), '表格複製成純文字'); await pick(a, last.id, '複製'); await until(async () => (await a.p.evaluate(() => navigator.clipboard.readText())) === '先這樣', '一般訊息照舊複製'); ok('長按：表格能複製成純文字');
assert.deepEqual([a.errors, b.errors], [[], []]); await done(); console.log('全部通過'); process.exit(0);

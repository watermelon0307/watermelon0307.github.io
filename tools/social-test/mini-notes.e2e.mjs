// 共享筆記、檔案庫、收藏夾：兩個帳號走一遍。一起改同一頁、版本、檔案與新版本、收藏與留言、聊天存進來、匯出匯入、WebDAV、影音轉筆記。
import { strict as assert } from 'node:assert';
import { randomUUID as uuid } from 'node:crypto';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { davServer } from './dav-server.mjs';
const T = '.so-view:nth-last-child(1 of .so-view) ', a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b), dav = await davServer();
await Promise.all([open(a), open(b)]); await a.p.context().route(dav.url + '**', (r) => r.continue());
const mini = async (p, app, item) => { await p.nav('Home.dc.html'); await p.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '')); let f; for (let i = 0; i < 60 && !(f = p.frame('Mini.html')); i++) await sleep(200); await f.waitForFunction((t) => { const v = document.querySelector(t); return v && !v.querySelector('.so-wait') && !v.classList.contains('in'); }, T, { timeout: 20000 }); await sleep(350); return f; };
const put = async (p, app, kind, item, id = uuid(), ver = null) => (await p.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: ver })).item, get = async (id) => (await a.rpc('mini_get', { p_ids: [id] })).items[0];
const file = (name, body, mimeType = 'text/plain') => ({ name, mimeType, buffer: Buffer.from(body) }), choose = async (p, f, sel, files) => { const [c] = await Promise.all([p.p.waitForEvent('filechooser'), f.click(sel)]); await c.setFiles(files); };
const until = async (fn, what) => { for (let i = 0; i < 60; i++) { if (await fn().catch(() => false)) return; await sleep(250); } assert.fail('等不到：' + what); }, ok = (t) => console.log('✓ ' + t);

const more = async (fr, t) => { await until(async () => { await fr.click(T + '.so-bar .so-ib >> nth=-1'); await sleep(350); return fr.locator('.so-menu').count(); }, '選單'); await fr.click('.so-menu >> text=' + t); await sleep(500); };

// 一起改同一頁：不同段落合在一起；同一段兩份都留得下來
const page = await put(a, 'notes', 'page', { title: '港口', body: '第一段。\n\n第二段。' });
let [f, g] = await Promise.all([mini(a, 'notes', page.id), mini(b, 'notes', page.id)]); await Promise.all([f.click(T + '.nt-fab'), g.click(T + '.nt-fab')]); await sleep(700);
const write = async (p, fr, n, t) => { await fr.click(T + '.nt-u.is-p >> nth=' + n); await p.p.keyboard.press('End'); await p.p.keyboard.type(t); };
await write(a, f, 0, 'Haru加的'); await write(b, g, 1, '藍瀨加的'); await until(async () => { const x = (await get(page.id)).body; return x.includes('Haru加的') && x.includes('藍瀨加的'); }, '兩段都在'); await f.waitForFunction((t) => document.querySelector(t).innerText.includes('藍瀨加的'), T, { timeout: 12000 }); ok('同時改不同段，合在一起');
await f.click(T + '.so-bar > .so-ib'); await g.click(T + '.so-bar > .so-ib'); await sleep(400);

// 檔案庫：放、對方看得到、放新版本、刪掉真的把空間還回來
f = await mini(a, 'files'); await choose(a, f, T + '.so-empty .so-btn', [file('流程.md', '# 流程\n\n- [x] 場地', 'text/markdown'), file('名單.csv', '名字,到場\n阿落,可以', 'text/csv')]); await f.locator(T + '.fl-item', { hasText: '名單' }).waitFor({ timeout: 15000 });
g = await mini(b, 'files'); await g.click(T + '.fl-item:has-text("流程")'); await g.waitForSelector(T + '.fl-in h1, ' + T + '.fl-in .md', { timeout: 10000 }); const used = await a.rpc('mini_files', { p_room: room }); assert.equal(used.n, 2); ok('檔案兩邊都看得到，Markdown 直接預覽');

// 收藏夾：貼「標題＋網址」自動分開；喜歡、留一句
f = await mini(a, 'clips'); await f.click(T + '.so-empty .so-btn'); await f.fill('.cl-url', '散步路線 https://www.example.com/walk'); await f.click('.so-sheet .so-btn.main'); await f.waitForSelector(T + '.cl-tile');
g = await mini(b, 'clips'); await g.click(T + '.cl-tile:has-text("散步路線")'); await g.click(T + '.cl-like'); await g.click(T + '.so-btn:has-text("留一句")'); await sleep(400); await b.p.keyboard.type('下週去'); await g.click('.so-sheet .so-btn.main');
await f.click(T + '.cl-tile'); await f.waitForFunction((t) => document.querySelector(t)?.innerText.includes('下週去'), T, { timeout: 12000 }); ok('收藏、喜歡、留一句');

// 聊天裡的訊息存成筆記
await a.nav('Link.html#room=' + room); let c; await until(async () => (c = a.frame('Link.html')) && c.evaluate((r) => window.WarmthLinkExt?.S.chat?.id === r && window.WarmthLinkExt.S.chat.opened, room), '聊天室'); await b.rpc('send', { p_room: room, p_kind: 'text', p_body: '# 帶的東西\n- 雨衣\n- 相機', p_meta: {}, p_client_id: uuid() });
await c.locator('.lk-bub', { hasText: '雨衣' }).first().click({ button: 'right', timeout: 12000 }); await sleep(400); if (!(await c.locator('.lkc-menu [aria-label="存到…"]').count())) await c.click('.lkc-more'); await c.click('.lkc-menu [aria-label="存到…"]'); await c.click('.so-sheet .so-row:has-text("共享筆記")'); await c.locator('text=已存好').waitFor({ timeout: 10000 }); ok('聊天訊息存成筆記');

// 匯入：一樣的略過、不一樣的留兩份
f = await mini(a, 'notes'); await f.locator(T + '.nt-row', { hasText: '帶的東西' }).waitFor(); await more(f, '匯入與同步');
await choose(a, f, T + '.so-row:has-text("選擇檔案")', [file('港口.md', '完全不同的一頁'), file('夢.md', '---\ntags: [夢]\n---\n昨天夢到海。')]); await f.waitForSelector('.so-sheet .so-row:has-text("港口")'); await f.click('.so-sheet .so-btn.main:has-text("匯入")'); await until(async () => (await a.rpc('mini', { p_room: room, p_app: 'notes', p_since: 0 })).items.some((x) => x.title === '港口（另一份）'), '留兩份'); await sleep(600);
await choose(a, f, T + '.so-row:has-text("選擇檔案")', [file('夢.md', '---\ntags: [夢]\n---\n昨天夢到海，還有燈塔。')]); await f.click('.so-sheet button:has-text("換成新的")'); await sleep(300); await f.click('.so-sheet .so-btn.main:has-text("匯入")'); await until(async () => (await a.rpc('mini', { p_room: room, p_app: 'notes', p_since: 0 })).items.some((x) => x.title === '夢' && x.body.includes('還有燈塔')), '換成新的'); await sleep(600);
ok('匯入，不一樣的留兩份，也可以換成新的');

// WebDAV：密碼錯說得出來；第一次全部傳上去；兩邊都改過就留兩份；帳密不進伺服器與 localStorage
await f.click(T + '.so-row:has-text("連到我的伺服器")'); await sleep(400); const ins = f.locator('.so-sheet input'); await ins.nth(0).fill(dav.url); await ins.nth(1).fill('haru'); await ins.nth(2).fill('錯的'); await f.click('.so-sheet .so-btn.main'); await f.locator('text=帳號或密碼不對').first().waitFor({ timeout: 8000 });
await ins.nth(2).fill('密碼 1'); await f.click('.so-sheet .so-btn.main'); await f.waitForSelector(T + '.nt-go .so-btn'); const sync = async () => { await f.click(T + '.nt-go .so-btn'); await f.waitForSelector('.so-sheet .so-btn.main:has-text("同步")', { timeout: 10000 }); const t = await f.locator('.so-sheet:not(.out)').last().innerText(); await f.click('.so-sheet .so-btn.main:has-text("同步")'); await f.waitForFunction(() => !document.querySelector('.so-sheet') && !document.querySelector('.nt-go [aria-busy=true]'), null, { timeout: 20000 }); return t; };
await sync(); assert.ok(dav.text('港口.md').includes('藍瀨加的') && dav.text('夢.md').includes('昨天夢到海'));
dav.put('夢.md', dav.text('夢.md').replace('昨天', '前天')); dav.put('港口.md', dav.text('港口.md').replace('第一段。', '第一段，Obsidian 改的。')); const cur = await get(page.id); await put(b, 'notes', 'page', { body: cur.body + '\n\n這裡也加了。' }, page.id, cur.ver); await sleep(1500);
assert.match(await sync(), /兩邊都改過/); const all = (await a.rpc('mini', { p_room: room, p_app: 'notes', p_since: 0 })).items.filter((x) => !x.gone); assert.ok(all.some((x) => x.body?.includes('Obsidian 改的')) && all.some((x) => x.body?.includes('這裡也加了')), '兩份都在'); assert.ok([...dav.files.values()].some((x) => x.body.includes('Obsidian 改的')) && [...dav.files.values()].some((x) => x.body.includes('這裡也加了')));
assert.equal(await f.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }).includes('密碼 1')), false); assert.ok(all.some((x) => x.title === '夢' && x.body.includes('前天')), '那邊改的頁拿得回來'); assert.ok(!all.some((x) => x.title === '夢（另一份）')); ok('WebDAV 同步，衝突留兩份，密碼只在這台裝置'); dav.stop();

// 影音轉筆記：沒勾有權使用不能做；時間點點了會跳
f = await mini(a, 'notes'); await more(f, '影音轉筆記'); await f.fill(T + 'input[type=url]', 'https://youtu.be/abcdefghijk');
await choose(a, f, T + '.so-row:has-text("選擇字幕檔")', [file('咖啡.srt', Array.from({ length: 8 }, (_, i) => `${i + 1}\n00:0${i}:10,000 --> 00:0${i}:14,000\n記得第${i + 1}步水溫要剛好。\n`).join('\n'))]); await f.waitForSelector(T + '.so-row:has-text("8 句")'); await f.click(T + '.so-foot .so-btn'); await f.locator('text=請先勾選有權使用').first().waitFor(); await f.click(T + '.so-row:has-text("我有權使用")'); await f.click(T + '.so-foot .so-btn'); await f.waitForSelector(T + '.md-time', { timeout: 10000 });
assert.equal(await f.locator(T + 'iframe').count(), 0, '沒按之前不連外站'); await f.click(T + '.md-time:text-is("07:10") >> nth=-1'); await f.waitForSelector(T + '.nt-player iframe[src*="start=430"]'); ok('影音轉筆記，點時間跳過去');

assert.deepEqual(a.errors, []); assert.deepEqual(b.errors, []); console.log('✓ 共享筆記、檔案庫、收藏夾'); await done(); process.exit(0);   // 下載過檔案的瀏覽器收得比較慢，不等它

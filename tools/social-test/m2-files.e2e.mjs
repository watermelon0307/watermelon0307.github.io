// 檔案庫（一）：兩個人同時用一座檔案櫃。放檔案（分段、進度、先停著、斷線、重新整理接著放）、另一邊自己出現、
// 下載回來一個位元組都不差、放新的一版舊的還在、名字和備註大家改、網頁檔不會被執行、刪掉和放回來、離開的人。
import { createHash, randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { until, check, give } from './m2-seed.mjs';
process.env.LC_ALL = 'C.UTF-8';   // 沒有設定語系的機器上，瀏覽器會把中文檔名換成 download
const a = await account('予安'), b = await account('阿原'), c = await account('美緒'); await befriend(a, b); await befriend(a, c);
const room = (await a.rpc('group_create', { p_name: '每年一次', p_ids: [b.me.id, c.me.id] })).room;
await Promise.all([open(a), open(b, { reduced: true })]);
const F = (x) => x.frame('Mini.html'), top = (x, sel) => F(x).locator('.so-view:not([inert])').last().locator(sel), sha = (u8) => createHash('sha256').update(u8).digest('hex').slice(0, 32);
const go = async (x, item) => { await x.nav('Home.dc.html'); await x.nav('Mini.html#room=' + room + '&app=files' + (item ? '&item=' + item : '')); for (let i = 0; i < 90 && !(await F(x)?.evaluate(() => document.querySelector('.files-view')).catch(() => 0)); i++) await sleep(100); };
const all = async (kind) => (await a.rpc('mini', { p_room: room, p_app: 'files', p_since: 0 })).items.filter((x) => x.kind === kind), names = (sel) => [...document.querySelectorAll(sel)].map((x) => x.textContent);
const got = async (x, act) => { const [d] = await Promise.all([x.p.waitForEvent('download', { timeout: 15000 }), act()]); return { name: d.suggestedFilename(), data: readFileSync(await d.path()) }; };
const menu = async (x, t) => { await top(x, '.so-ib[aria-label="更多"]').click(); await F(x).locator('.so-menu [role=menuitem]', { has: F(x).getByText(t, { exact: true }) }).or(F(x).locator('.so-menu').getByRole('menuitem', { name: new RegExp('^' + t) })).first().click(); };

// 1. 空的檔案櫃：點一個寫好名字的抽屜，另一邊馬上多一個抽屜
await Promise.all([go(a), go(b)]); await until(F(b), '空的櫃子', () => document.querySelectorAll('.files-drawer.blank').length === 4);
await F(a).locator('.files-drawer.blank', { hasText: '旅行' }).click(); await until(F(b), '乙看到新的抽屜', () => [...document.querySelectorAll('.files-drawer:not(.blank) .slip b')].some((x) => x.textContent === '旅行')); check(true, '甲做了一個抽屜，乙那邊自己出現');
const box = (await all('folder'))[0]; await F(a).locator('.files-drawer:not(.blank)').click(); await until(F(a), '抽屜是空的', () => document.querySelector('.files-none'));

// 2. 分段放：放到一半先停著、繼續，不會從頭來過；放完另一邊看得到
let puts = 0, gate = null; const count = async (r) => { puts++; if (gate) await gate; await r.continue().catch(() => {}); }; await a.p.route('**/rpc/warmth_link_mini_blob_put', count);
const big = randomBytes(540000 * 4 + 1234); let free; gate = new Promise((ok) => { free = ok; });
await give(a, top(a, '.so-foot .so-btn.main'), [{ name: '看房那天 母帶.mov', mimeType: 'video/quicktime', buffer: big }]); await until(F(a), '正在放', () => document.querySelector('.files-job.run')); await until(F(a), '兩段正在路上', () => true); for (let i = 0; i < 60 && puts < 2; i++) await sleep(100);
await top(a, '.files-job .so-ib[aria-label="先停著"]').click(); await until(F(a), '停下來了', () => /停在/.test(document.querySelector('.files-job.pause small')?.textContent)); const before = puts; await sleep(700); check(puts === before, '先停著：沒有再送下一段'); free(); gate = null;
await sleep(300); await top(a, '.files-job .so-ib[aria-label="繼續"]').click(); await until(F(a), '放完了', () => !document.querySelector('.files-job') && document.querySelectorAll('.files-card').length === 1, null, 20000); check(puts <= 7, '繼續之後沒有整個重來（' + puts + ' 次）');
await F(b).locator('.files-drawer:not(.blank)').click(); await until(F(b), '乙的抽屜裡有那個檔案', () => document.querySelector('.files-card .files-name')?.textContent === '看房那天 母帶.mov'); await F(b).locator('.files-card').click(); await until(F(b), '檔案的頁', () => document.querySelector('.files-catalog h2')?.textContent === '看房那天 母帶.mov');
await top(b, '.so-foot .so-btn.main').click(); const film = await got(b, async () => { await F(b).locator('.so-sheet .so-btn.main').click({ timeout: 15000 }); }); check(film.name === '看房那天 母帶.mov' && sha(film.data) === sha(big), '乙下載回來一個位元組都不差（' + film.name + '，' + film.data.length + '／' + big.length + '）');

// 3. 斷線、整頁重新整理：回來自己接著放，不用重新挑檔案
const long = randomBytes(540000 * 5 + 77); puts = 0; gate = new Promise((ok) => { free = ok; }); const half = async (r) => r.continue().catch(() => {});
await give(a, top(a, '.so-foot .so-btn.main'), [{ name: '錄影 完整版.mkv', mimeType: 'video/x-matroska', buffer: long }]); for (let i = 0; i < 60 && puts < 2; i++) await sleep(100); await a.ctx.setOffline(true); free(); gate = null; await until(F(a), '說在等網路', () => /等網路/.test(document.querySelector('.files-job small')?.textContent || ''), null, 15000); check(true, '沒有網路：說清楚在等，不是失敗');
await a.ctx.setOffline(false); await until(F(a), '自己接著放', () => document.querySelector('.files-job.run') || !document.querySelector('.files-job'), null, 15000); await a.p.unroute('**/rpc/warmth_link_mini_blob_put', count);
const drip = async (r) => { await sleep(500); await half(r); }; await a.p.route('**/rpc/warmth_link_mini_blob_put', drip); const third = randomBytes(540000 * 5 + 9); await until(F(a), '第二個放完', () => !document.querySelector('.files-job'), null, 25000);
await give(a, top(a, '.so-foot .so-btn.main'), [{ name: '重新整理也不怕.bin', mimeType: '', buffer: third }]); await until(F(a), '放了一段', () => /[1-9]\d* MB／|[5-9]\d\d KB／/.test(document.querySelector('.files-job small')?.textContent || ''), null, 15000);
await a.p.reload(); await a.p.waitForSelector('iframe', { timeout: 30000 }); await sleep(900); await a.p.unroute('**/rpc/warmth_link_mini_blob_put', drip); await go(a, box.id); await until(F(a), '重新整理之後放完了', () => !document.querySelector('.files-job') && [...document.querySelectorAll('.files-card .files-name')].some((x) => x.textContent === '重新整理也不怕.bin'), null, 30000);
{ const v = (await all('version')).find((x) => x.title === '重新整理也不怕.bin'); let buf = Buffer.alloc(0); for (const p of v.data.p) buf = Buffer.concat([buf, Buffer.from((await b.rpc('mini_blob', { p_id: p })).data.split(',')[1], 'base64')]); check(v.data.s === third.length && sha(buf) === sha(third), '重新整理之後接著放完，內容也對'); }

// 4. 一樣的、同名的都會問；當作新的一版，舊的還在，拿得回來
const v1 = Buffer.from('第一條，租期一年。\n第二條，押金兩個月。\n'), v2 = Buffer.from('第一條，租期兩年。\n第二條，押金兩個月。\n'); await give(a, top(a, '.so-foot .so-btn.main'), [{ name: '租約.txt', mimeType: 'text/plain', buffer: v1 }]); await until(F(a), '租約放好了', () => !document.querySelector('.files-job') && [...document.querySelectorAll('.files-card .files-name')].some((x) => x.textContent === '租約.txt'), null, 15000);
await give(a, top(a, '.so-foot .so-btn.main'), [{ name: '租約（備份）.txt', mimeType: 'text/plain', buffer: v1 }]); await until(F(a), '一樣的會說', () => /一樣的檔案已經有了/.test(document.querySelector('.files-job.same small')?.textContent || '')); await top(a, '.files-job .so-btn').filter({ hasText: '不放了' }).click(); await until(F(a), '不放了', () => !document.querySelector('.files-job'));
await give(a, top(a, '.so-foot .so-btn.main'), [{ name: '租約.txt', mimeType: 'text/plain', buffer: v2 }]); await until(F(a), '同名的會問', () => document.querySelector('.files-job.ask')); await top(a, '.files-job .so-btn').filter({ hasText: '當作新的一版' }).click(); await until(F(a), '新的一版放好了', () => !document.querySelector('.files-job'), null, 15000);
const lease = (await all('file')).find((x) => x.title === '租約'); check((await all('version')).filter((x) => x.parent === lease.id).length === 2, '同名的當作新的一版，沒有多一個檔案');
await go(b, lease.id); await until(F(b), '乙看到兩版', () => /放過 2 版/.test(document.querySelector('.files-due h3')?.textContent || '') && document.querySelectorAll('.files-due li').length === 2); await F(b).locator('.files-due li button').nth(1).click(); const oldOne = await got(b, async () => { await F(b).locator('.so-menu').getByText('下載這一版').click(); const s = F(b).locator('.so-sheet .so-btn.main'); await s.click({ timeout: 4000 }).catch(() => {}); }); check(oldOne.data.equals(v1) && /第 1 版/.test(oldOne.name), '舊的那一版拿得回來（' + oldOne.name + '）');

// 5. 名字、備註大家都能改，兩邊同步；星號是自己的
await menu(b, '改名字'); await F(b).locator('#so-ask').fill('和平東路 租約 2027'); await F(b).locator('.so-sheet .so-btn.main').click(); await go(a, lease.id); await until(F(a), '甲看到新名字', () => document.querySelector('.files-catalog h2')?.textContent === '和平東路 租約 2027.txt');
await F(b).locator('.files-catalog .ln.nt').click(); await F(b).locator('#files-note').fill('房東改過第一條。'); await F(b).locator('.so-sheet .so-btn.main').click(); await until(F(a), '甲看到備註，不用重新整理', () => document.querySelector('.files-catalog .note')?.textContent === '房東改過第一條。'); check(true, '乙改了名字和備註，甲那邊自己變');
await top(a, '.so-ib[aria-label="加星號"]').click(); await until(F(a), '加了星號', () => document.querySelector('.so-ib[aria-label="拿掉星號"]')); await sleep(400); check(await F(b).evaluate(() => !!document.querySelector('.so-ib[aria-label="加星號"]')), '星號是自己的，乙那邊沒有變');

// 6. 名字很壞、內容是網頁的檔案：當成字，不會執行，下載下來也只是資料
const evil = '<script>top.__pwned = 1; parent.__pwned = 1; window.__pwned = 1</script><img src=x onerror="top.__pwned=1">'; await go(a);
await give(a, top(a, '.so-foot .so-btn.main'), [{ name: '<img src=x onerror=alert(1)>.html', mimeType: 'text/html', buffer: Buffer.from(evil) }, { name: 'logo.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="top.__pwned=1"><script>top.__pwned=1</script></svg>') }]); await until(F(a), '兩個都放好', () => !document.querySelector('.files-job') && document.querySelectorAll('.files-card').length === 2, null, 15000);
const html = (await all('version')).find((x) => /html$/.test(x.title)); check(!/[<>]/.test(html.title), '檔名裡的角括號拿掉了：' + html.title); const blob = (await b.rpc('mini_blob', { p_id: html.data.p[0] })).data; check(/^data:text\/plain;base64,/.test(blob), '伺服器上記成純文字，不是網頁');
await go(b, html.parent); await until(F(b), '有說會執行程式', () => document.querySelector('.files-catalog .warn')); check(await F(b).evaluate(() => !document.querySelector('.files-one iframe, .files-one object, .files-one embed, button.files-doc')), '網頁檔沒有「打開來看」'); await go(b, (await all('file')).find((x) => x.title === 'logo').id); await until(F(b), '向量圖的頁', () => document.querySelector('.files-catalog'));
check(!(await a.p.evaluate(() => window.__pwned)) && !(await b.p.evaluate(() => window.__pwned)) && await F(b).evaluate(() => !window.__pwned && !document.querySelector('.files-one img[src^="blob:"]')), '沒有一段程式被執行，向量圖也不當成圖片畫');

// 7. 刪掉：只有放的人和管理者；另一邊正看著也說得清楚，可以放回來
await go(b, lease.id); await until(F(b), '乙正在看租約', () => document.querySelector('.files-catalog')); await top(b, '.so-ib[aria-label="更多"]').click(); check(!(await F(b).locator('.so-menu').getByText('刪掉', { exact: true }).count()), '別人放的，選單裡沒有「刪掉」'); await b.p.keyboard.press('Escape');
await go(a, lease.id); await menu(a, '刪掉'); await until(F(b), '乙那邊說檔案不在了', () => /這個檔案不在了/.test(document.querySelector('.files-one')?.textContent || '')); await F(a).locator('.so-toast button', { hasText: '復原' }).click(); await until(F(b), '甲復原，乙又看得到', () => document.querySelector('.files-one .files-catalog h2')?.textContent.startsWith('和平東路')); check(true, '刪掉、復原，正在看的人那邊都跟著變');

// 8. 離開聊天室的人：放不進來也看不到
await a.rpc('remove', { p_room: room, p_id: b.me.id }).catch(() => a.rpc('remove', { p_room: room, p_user: b.me.id })); let no = ''; await b.rpc('mini', { p_room: room, p_app: 'files', p_since: 0 }).catch((e) => { no = e.message; }); check(/FORBIDDEN/.test(no), '被移出去之後伺服器不給'); await go(b).catch(() => {}); await sleep(900); check(await F(b).evaluate(() => !document.querySelector('.files-drawer:not(.blank)')), '畫面上也看不到抽屜了');
void names; if (a.errors.length || b.errors.length) throw new Error('畫面有錯：' + [...a.errors, ...b.errors].join('；')); await done(); process.exit(0);

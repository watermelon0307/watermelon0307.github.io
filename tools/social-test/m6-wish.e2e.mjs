// 願望牆：一個人掛上去，另一個人自己看到、蓋章就說好了；定日子會進共同日程，做到了會進集章帖、共同記憶和足跡。
import { account, befriend, open, sleep, done } from './kit.mjs';
import { withExif, draw, file, choose, until, check } from './m6-lib.mjs';
process.env.LC_ALL = 'C.UTF-8';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b);
await open(a); await open(b, { width: 820, height: 1180 });
process.on('uncaughtException', async (e) => { console.log('✗', e.message); await a.shot('m6-fail-a').catch(() => {}); await b.shot('m6-fail-b').catch(() => {}); process.exit(1); });
// 已經開著的那一頁再換網址，底下會墊著舊的（os/mini/page.mjs），所以每次都重新打開
const at = (x) => x.frame('Mini.html'), go = async (x, item, app = 'wish') => { const old = at(x); await x.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '')); if (old) { await old.evaluate(() => { setTimeout(() => location.reload(), 0); }); await sleep(700); } await sleep(500); return at(x); };
const audits = async (x, what) => { for (const t of ['mist', 'night']) { await x.tone(t); const bad = await x.audit('Mini.html'); check(!bad.length, what + '，' + (t === 'mist' ? '霧' : '夜') + '檢查沒有問題' + (bad.length ? '：' + bad.join('；') : '')); } await x.tone('mist'); };
const items = async (x, app) => (await x.rpc('mini', { p_room: room, p_app: app })).items, strips = (f) => f.locator('.wish-strip:not(.idea)'), top = (f) => f.locator('.so-view').last(), toast = (f, t) => until(f, '提示「' + t + '」', (t) => [...document.querySelectorAll('.so-toast')].some((e) => e.textContent.includes(t)), t);
const day = (n) => new Date(Date.now() + n * 864e5 + 8 * 36e5).toISOString().slice(0, 10), menu = async (f, name) => { await top(f).getByRole('button', { name: '更多' }).click(); await f.getByRole('menuitem', { name }).click(); };

// ---- 空的牆：示範的那幾張點了會放進底下那一格 ----
let A = await go(a), B = await go(b); await A.waitForSelector('.wish-none'); await audits(a, '空的牆'); await sleep(200); await a.shot('m6-wish-empty');
await A.getByRole('button', { name: '用這一張：跨年一起看煙火' }).click(); check(await A.locator('.wish-quick input').inputValue() === '跨年一起看煙火', '示範的字放進了輸入格');
await sleep(1000); A = await go(a); await A.waitForSelector('.wish-quick'); check(await A.locator('.wish-quick input').inputValue() === '跨年一起看煙火', '關掉再打開，寫到一半的還在');
await A.getByRole('button', { name: '掛上去' }).click(); await until(B, '對方的牆上自己出現一張', () => document.querySelector('.wish-strip:not(.idea)')?.getAttribute('aria-label') === '看，跨年一起看煙火，1 個人想'); check(await A.locator('.wish-quick input').inputValue() === '', '掛上去之後輸入格清空');
await A.locator('.wish-quick input').fill('學做巴斯克蛋糕'); check((await A.locator('.wish-kind').getAttribute('aria-label')).includes('吃'), '照寫的字先猜分類'); await A.locator('.wish-kind').click(); await A.getByRole('menuitem', { name: '學' }).click(); await a.p.keyboard.press('Enter'); await A.locator('.wish-quick input').click(); await a.p.keyboard.press('Enter');
await until(B, '第二張', () => [...document.querySelectorAll('.wish-strip:not(.idea)')].some((e) => e.getAttribute('aria-label').startsWith('學，學做巴斯克蛋糕')));

// ---- 我也想 → 說好了 ----
await strips(B).filter({ hasText: '跨' }).click(); await B.getByRole('button', { name: '我也想' }).click(); await toast(B, '說好了'); check(await B.locator('.wish-paper .wish-agreed').count() === 1, '大家都蓋了，紙上換成「說好了」的章');
await until(A, '另一個人的牆上也說好了', () => document.querySelector('.wish-strip:not(.idea)[aria-label*="說好了"] .wish-agreed')); await sleep(400); await audits(b, '一個願望，820 寬');

// ---- 定一天：進共同日程；日程那邊改了，這裡跟著改 ----
await B.getByRole('button', { name: '定一天' }).click(); await B.locator('.so-sheet input[type="date"]').fill(day(9)); await B.locator('.so-sheet input[type="time"]').fill('22:00'); await audits(b, '定一天的表'); await B.getByRole('button', { name: '就這天' }).click(); await toast(B, '定好了');
const wish = (await items(a, 'wish')).find((x) => x.title.startsWith('跨年')), ev = (await items(a, 'calendar')).find((x) => x.id === wish.data.event); check(ev?.title === '跨年一起看煙火' && ev.data.allDay !== true && ev.marks.some((m) => m.p === b.me.id), '共同日程多了這一件，提的人先回覆會去');
await until(A, '牆上寫了日期', (t) => document.querySelector('.wish-strip em')?.textContent === t, day(9).slice(5).split('-').map(Number).join('/')); check((await A.locator('.wish-next').textContent()).includes('22:00'), '最上面說下一件是哪天幾點');
const later = day(11); await a.rpc('mini_put', { p_room: room, p_app: 'calendar', p_kind: 'event', p_id: ev.id, p_item: { due: new Date(later + 'T20:30:00+08:00').toISOString(), data: { start: new Date(later + 'T20:30:00+08:00').toISOString(), end: new Date(later + 'T20:30:00+08:00').toISOString() } }, p_ver: ev.ver });
A = await go(a, wish.id); await until(A, '日程改了，願望跟著改', (t) => document.querySelector('.wish-facts')?.textContent.includes(t), +later.slice(5, 7) + ' 月 ' + +later.slice(8) + ' 日'); check(/\d\d:30/.test(await A.locator('.wish-facts').textContent()), '時間也跟著改');
await A.getByRole('button', { name: '看共同日程' }).click(); await until(A, '連到日程上那一件', () => document.body.textContent.includes('跨年一起看煙火') && !document.querySelector('.wish-one:last-child'));

// ---- 改內容、只有自己看得到自己的草稿 ----
A = await go(a, wish.id); await menu(A, '改內容'); const sheet = A.locator('.so-sheet'); await sheet.locator('input').nth(1).fill('淡水漁人碼頭'); await sheet.locator('input').nth(2).fill('不是網址'); await A.getByRole('button', { name: '存起來' }).click(); await toast(A, '連結看起來不完整'); await sheet.locator('input').nth(2).fill('example.com/fireworks'); await sheet.getByRole('button', { name: '晚上也行' }).click(); await audits(a, '改內容'); await A.getByRole('button', { name: '存起來' }).click();
await until(B, '對方看到地點、連結和條件', () => { const t = document.querySelector('.wish-facts')?.textContent || ''; return t.includes('淡水漁人碼頭') && t.includes('example.com') && t.includes('晚上也行'); });

// ---- 做到了：照片、一句話、共同記憶、足跡 ----
await A.getByRole('button', { name: '做到了' }).click(); const photo = await draw(a, 4); await choose(a, () => A.getByRole('button', { name: '貼一張那天的照片' }).click(), [file(withExif(photo, '2026:12:20 18:00:00'), 'IMG_1.jpg')]); await until(A, '照片讀好了', () => document.querySelector('.wish-shot img')); check(await A.locator('.so-sheet input[type="date"]').inputValue() === '2026-12-20', '日期照照片拍的那天先填好');
await A.locator('.so-sheet textarea').fill('風很大，可是沒有人想走'); await audits(a, '做到了的表'); await A.getByRole('button', { name: '蓋章' }).click(); await A.waitForSelector('.wish-did .wish-seal', { timeout: 15000 }); await until(A, '那天的照片', () => document.querySelector('.wish-photo img.ok')); await sleep(400); await a.shot('m6-wish-did'); await audits(a, '做到了的那一頁');
await until(B, '對方那邊也變成做到了', () => document.querySelector('.wish-did')?.textContent.includes('風很大，可是沒有人想走'));
const now = (await items(b, 'wish')).find((x) => x.id === wish.id), mem = (await items(b, 'memory')).find((x) => x.id === now.data.memory), step = (await items(b, 'trail')).find((x) => x.id === now.data.step); check(now.state === 'done' && now.data.done === '2026-12-20', '記下是哪一天做到的');
check(mem?.title === '跨年一起看煙火' && mem.data.date === '2026-12-20' && mem.data.photos[0].id === now.data.blob && mem.body === '風很大，可是沒有人想走', '共同記憶裡多了一件，連照片一起'); check(step?.title === '跨年一起看煙火' && step.data.place === '淡水漁人碼頭', '好友足跡多了一步');
await B.getByRole('button', { name: '寫一句' }).click(); await B.locator('.so-sheet textarea').fill('下次換你帶椅子'); await B.locator('.so-sheet').getByRole('button', { name: /好|存|確定/ }).last().click(); await B.getByRole('button', { name: '喜歡' }).click();
await until(A, '對方寫的那句和喜歡', () => { const t = document.querySelector('.wish-did')?.textContent || ''; return t.includes('下次換你帶椅子') && t.includes('藍瀨喜歡'); }); await audits(b, '做到了的那一頁，820 寬');
const [png] = await Promise.all([a.p.waitForEvent('download'), A.getByRole('button', { name: '存成圖片' }).click()]); check(png.suggestedFilename() === '跨年一起看煙火.png', '這一頁可以存成圖片');
await A.getByRole('button', { name: '看共同記憶' }).click(); await until(A, '連得到那一件共同記憶', () => document.body.textContent.includes('風很大，可是沒有人想走'));

// ---- 集章帖、放回牆上、記一件已經做到的 ----
A = await go(a); await A.getByRole('tab', { name: '做到了' }).click(); await A.waitForSelector('.wish-spread img.ok'); check(await A.locator('.wish-year header b').textContent() === '2026', '照年份分'); await A.getByRole('button', { name: '記一件已經做到的' }).click(); await A.locator('.so-sheet input').first().fill('搭到終點站'); await A.locator('.so-sheet').getByRole('switch').first().click(); await A.locator('.so-sheet').getByRole('switch').last().click(); await A.getByRole('button', { name: '蓋章' }).click();
await until(A, '新的那一頁', () => document.querySelector('.wish-did')?.textContent.includes('搭到終點站'.slice(0, 1))); check((await items(a, 'memory')).length === 1, '關掉的開關就不放進共同記憶'); await menu(A, '其實還沒做到'); await until(A, '回到牆上的樣子', () => document.querySelector('.so-view:last-child .wish-paper')); await top(A).getByRole('button', { name: '返回' }).click(); await sleep(400); await audits(a, '集章帖');

// ---- 抽一個 ----
B = await go(b); for (const [t, tags] of [['在家煮一次火鍋', ['cheap', 'rain']], ['去北海道看雪', []], ['一起看完一部老電影', ['rain', 'night']]]) await b.rpc('mini_put', { p_room: room, p_app: 'wish', p_kind: 'wish', p_id: crypto.randomUUID(), p_item: { title: t, data: { cat: t.includes('鍋') ? 'eat' : t.includes('電影') ? 'see' : 'go', tags } }, p_ver: null });
await until(B, '牆上有五張', () => document.querySelectorAll('.wish-strip:not(.idea)').length === 5); await B.getByRole('button', { name: '抽一個' }).click(); await B.locator('.so-sheet').getByRole('button', { name: '下雨也行' }).click(); await until(B, '只剩符合的', () => document.querySelector('.so-sheet [role="status"]')?.textContent === '籤筒裡有 2 張'); await audits(b, '抽一個');
const got = new Set(); for (let i = 0; i < 2; i++) { await B.getByRole('button', { name: i ? '再抽一次' : '搖一搖' }).click(); await B.waitForSelector('.wish-got'); await sleep(500); got.add(await B.locator('.wish-got .wish-tall').textContent()); } check(got.size === 2, '兩次抽到不一樣的'); await b.shot('m6-wish-draw'); await B.getByRole('button', { name: '就這個' }).click(); await B.waitForSelector('.wish-one .wish-paper');

// ---- 刪掉、復原、壞掉的連結、斷線 ----
await menu(B, '刪掉'); await until(B, '拿下來了', () => document.querySelectorAll('.wish-strip:not(.idea)').length === 4); await B.getByRole('button', { name: '復原' }).click(); await until(B, '又掛回去', () => document.querySelectorAll('.wish-strip:not(.idea)').length === 5);
A = await go(a, crypto.randomUUID()); await toast(A, '這個願望已經不在了'); await A.waitForSelector('.wish-lines'); await a.ctx.setOffline(true); await A.locator('.wish-quick input').fill('離線時想到的'); await A.getByRole('button', { name: '掛上去' }).click(); await sleep(1200); const kept = await A.locator('.wish-quick input').inputValue(), hung = await A.locator('.wish-strip[aria-label*="離線時想到的"]').count();
check(kept === '離線時想到的' || hung === 1, '斷線的時候寫的字沒有不見'); await a.ctx.setOffline(false); await sleep(600); if (kept) await A.getByRole('button', { name: '掛上去' }).click(); await until(B, '連上之後對方看得到', () => document.querySelector('.wish-strip[aria-label*="離線時想到的"]'), null, 15000);
await sleep(300); await a.shot('m6-wish-wall'); await audits(a, '牆'); await audits(b, '牆，820 寬');
check(!a.errors.length && !b.errors.length, '兩邊都沒有錯誤' + a.errors.concat(b.errors).join('；')); await done();

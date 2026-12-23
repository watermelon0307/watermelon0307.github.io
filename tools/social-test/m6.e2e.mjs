// 共同相冊：兩個人一起放照片。放進去、對方那邊自己出現、重複的不多放、斷線接得回來、從聊天拿、搬、刪、復原、存出去。
import { account, befriend, open, sleep, done } from './kit.mjs';
import { withExif, draw, file, choose, until, check } from './m6-lib.mjs';
process.env.LC_ALL = 'C.UTF-8';   // 沒有設定語系的機器上，瀏覽器會把中文檔名換成 download
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b);
await open(a); await open(b, { width: 820, height: 1180 });
process.on('uncaughtException', async (e) => { console.log('✗', e.message); await a.shot('m6-fail-a').catch(() => {}); await b.shot('m6-fail-b').catch(() => {}); process.exit(1); });
const at = (x) => x.frame('Mini.html'), go = async (x, item) => { await x.nav('Mini.html#room=' + room + '&app=album' + (item ? '&item=' + item : '')); await sleep(500); return at(x); };
const audits = async (x, what) => { for (const t of ['mist', 'night']) { await x.tone(t); const bad = await x.audit('Mini.html'); check(!bad.length, what + '，' + (t === 'mist' ? '霧' : '夜') + '檢查沒有問題' + (bad.length ? '：' + bad.join('；') : '')); } await x.tone('mist'); };
const photos = (f) => f.locator('.album-fig:not(.wait)'), top = (f) => f.locator('.so-view').last(), menu = async (f, name) => { await top(f).getByRole('button', { name: '更多' }).click(); await f.getByRole('menuitem', { name }).click(); };

// ---- 第一本 ----
let A = await go(a); await A.waitForSelector('.album-none'); await audits(a, '空的書架');
const p = []; for (let i = 1; i < 8; i++) p.push(await draw(a, i, i % 2 ? 1600 : 1200, i % 2 ? 1200 : 1600));
await choose(a, () => A.getByRole('button', { name: '放照片' }).click(), [file(withExif(p[0], '2026:12:14 07:42:10'), 'IMG_1.jpg'), file(withExif(p[1], '2026:12:14 17:05:00'), 'IMG_2.jpg'), file(withExif(p[2], '2026:12:15 09:10:00'), 'IMG_3.jpg'), file(withExif(p[0], '2026:12:14 07:42:10'), 'IMG_1 (1).jpg')]);
await until(A, '名字照拍攝的日子先想好', () => document.querySelector('.so-sheet input')?.placeholder.includes('12 月 14 日至 15 日'));
await A.locator('.so-sheet input').fill('花蓮三日'); await A.getByRole('button', { name: '開新的一本' }).click();
await until(A, '三張都放好', () => document.querySelectorAll('.album-fig:not(.wait)').length === 3 && !document.querySelector('.album-line'), null, 20000);
check((await A.locator('.so-toast').last().textContent()).includes('1 張本來就在相冊裡'), '同一張挑兩次只放一張，而且有說');
check((await A.locator('.album-day > b').allTextContents()).join() === '14,15', '照 EXIF 的日期分成兩天');
await sleep(500); await a.shot('m6-album-book'); await audits(a, '相冊裡面');
const rows = (await a.rpc('mini', { p_room: room, p_app: 'album' })).items, photo = rows.filter((x) => x.kind === 'photo'), album = rows.find((x) => x.kind === 'album');
check(photo.every((x) => x.data.blob && x.data.thumb && x.data.taken && x.data.hash && x.data.c), '每張都有大圖、小圖、日期、指紋、平均色');
const raw = (await a.rpc('mini_blob', { p_id: photo[0].data.blob })).data; check(!Buffer.from(raw.split(',')[1], 'base64').includes('Exif'), '送出去的圖沒有帶 EXIF');

// ---- 對方 ----
let B = await go(b); await B.waitForSelector('.album-hero'); check(/花蓮三日，3 張/.test(await B.locator('.album-hero').getAttribute('aria-label')), '對方的書架上看得到這一本'); await sleep(500); await b.shot('m6-album-shelf-wide'); await audits(b, '寬畫面的書架');
await B.locator('.album-hero').click(); await until(B, '對方看得到三張', () => document.querySelectorAll('.album-fig').length === 3);
await choose(b, () => B.getByRole('button', { name: '加照片' }).click(), [file(withExif(p[3], '2026:12:16 10:00:00'), 'IMG_9.jpg')]);
await until(A, '對方放的那張自己出現', () => document.querySelectorAll('.album-fig').length === 4, null, 15000); check((await A.locator('.album-fig .by').allTextContents()).includes('藍瀨'), '旁邊寫著是藍瀨放的'); await sleep(400); await audits(b, '寬畫面的相冊裡面');
// 看大圖、喜歡、留言
const mine = photo.sort((x, y) => (x.data.taken < y.data.taken ? -1 : 1))[0]; await b.size(1180, 820); B = await go(b, mine.id); await B.waitForSelector('.album-look'); await until(B, '大圖讀到了', () => document.querySelector('.album-slide[aria-hidden="false"] img'));
await B.getByRole('button', { name: '喜歡', exact: true }).click(); await B.getByRole('button', { name: '留言', exact: true }).click(); await B.locator('.album-side input').fill('這張的光好漂亮'); await b.p.keyboard.press('Enter'); await sleep(500); await b.shot('m6-album-view-wide'); await audits(b, '橫的平板看大圖和留言');
await until(A, '喜歡的小紅心', () => document.querySelector('.album-fig .by .so-i')); await A.locator('.album-fig .ph').first().click(); await A.waitForSelector('.album-foot .do'); await sleep(500);
check((await A.locator('.album-foot').textContent()).includes('我放的'), '寫著是誰、什麼時候放的'); await A.getByRole('button', { name: '1 則留言' }).click(); check((await A.locator('.so-sheet .album-notes').textContent()).includes('這張的光好漂亮'), '對方的留言在照片底下');
await A.locator('.so-sheet input').fill('那天超早起'); await A.locator('.so-sheet').getByRole('button', { name: '送出' }).click(); await until(B, '留言自己出現', () => document.querySelector('.album-side')?.textContent.includes('那天超早起')); await sleep(300); await a.shot('m6-album-notes'); await audits(a, '看大圖和留言');
await A.locator('.so-sheet').getByRole('button', { name: '關閉' }).click(); await sleep(350);
// 滑到下一張
const box = await A.locator('.album-look').boundingBox(); await a.p.mouse.move(box.x + 300, box.y + 400); await a.p.mouse.down(); await a.p.mouse.move(box.x + 60, box.y + 404, { steps: 6 }); await a.p.mouse.up(); await until(A, '滑到第二張', () => document.querySelector('.album-top .no')?.textContent.startsWith('2'));
await a.p.keyboard.press('Escape'); await sleep(400);

// ---- 斷線：先排著，連上自己放 ----
await a.ctx.setOffline(true); await choose(a, () => A.getByRole('button', { name: '加照片' }).click(), [file(withExif(p[4], '2026:12:16 18:00:00'), 'IMG_5.jpg')]);
await until(A, '說在等網路', () => document.querySelector('.album-line')?.textContent.includes('等網路')); check(await A.locator('.album-fig.wait').count() === 1, '還沒放好的那張先排在書裡'); await sleep(300); await a.shot('m6-album-offline'); await audits(a, '斷線時');
await a.ctx.setOffline(false); await until(A, '連上之後自己放完', () => document.querySelectorAll('.album-fig:not(.wait)').length === 5 && !document.querySelector('.album-line'), null, 20000);

// ---- 從聊天拿 ----
await b.rpc('send', { p_room: room, p_kind: 'image', p_body: '', p_meta: { img: 'data:image/jpeg;base64,' + (await draw(b, 9, 900, 700)).toString('base64'), w: 900, h: 700 }, p_client_id: crypto.randomUUID() });
await A.getByRole('button', { name: '從聊天' }).click(); await A.locator('.album-pick').first().click(); await until(A, '縮圖出來了', () => document.querySelector('.album-pick img')); await audits(a, '從聊天挑照片'); await A.getByRole('button', { name: '放進來（1）' }).click();
await until(A, '聊天的照片進了相冊', () => document.querySelectorAll('.album-fig:not(.wait)').length === 6, null, 15000); const chat = (await a.rpc('mini', { p_room: room, p_app: 'album' })).items.find((x) => x.data.msg); check(chat.data.by === b.me.id && chat.author === a.me.id, '記得原本是藍瀨傳的、Haru 放進來的');

// ---- 選幾張：搬到別本、刪掉、復原、打包 ----
await menu(A, '選照片'); await A.locator('.album-fig .ph').nth(0).click(); await A.locator('.album-fig .ph').nth(1).click(); await a.shot('m6-album-pick'); await audits(a, '選照片');
const [zip] = await Promise.all([a.p.waitForEvent('download'), (async () => { await A.getByRole('button', { name: '存下來' }).click(); await A.getByRole('button', { name: '下載 ZIP' }).click(); })()]); const zipped = await (await import('node:fs/promises')).readFile(await zip.path()); check(zip.suggestedFilename() === '花蓮三日.zip' && zipped.includes('照片清單.txt') && zipped.toString('latin1').includes('2026-12-14-01.jpg'), 'ZIP 裡照日期排好檔名，附一張清單');
await menu(A, '選照片'); await A.locator('.album-fig .ph').nth(0).click(); await A.getByRole('button', { name: '搬到別本' }).click(); await A.locator('.so-sheet input').fill('最喜歡的幾張'); await A.getByRole('button', { name: '開新的一本' }).click(); await until(A, '搬走一張', () => document.querySelectorAll('.album-fig').length === 5);
await A.locator('.album-fig .ph').first().click({ button: 'right' }); await A.getByRole('button', { name: '刪掉' }).click(); await until(A, '刪掉一張', () => document.querySelectorAll('.album-fig').length === 4); await A.getByRole('button', { name: '復原' }).click(); await until(A, '復原了', () => document.querySelectorAll('.album-fig').length === 5);
B = await go(b); await until(B, '對方看到兩本', () => [...document.querySelectorAll('.so-view')].at(-1).querySelectorAll('.album-hero, .album-small:not(.new)').length === 2);
// 封面和名字：一個人改，另一個人馬上看到
await menu(A, '選封面'); await A.locator('.album-covers .album-pick').nth(2).click(); await sleep(400); await menu(A, '相冊的名字和順序'); await A.locator('.so-sheet input').first().fill('花蓮，那三天'); await audits(a, '改名字'); await A.getByRole('button', { name: '儲存' }).click(); await until(B, '新名字', () => document.body.textContent.includes('花蓮，那三天'));
// 照片不見了的連結
A = await go(a, crypto.randomUUID()); await until(A, '說照片不在了，留在書架', () => document.querySelector('.so-toast')?.textContent.includes('不在了') && document.querySelector('.album-hero'));
check(!a.errors.length && !b.errors.length, '兩邊都沒有錯誤' + [...a.errors, ...b.errors].join('；')); await done();

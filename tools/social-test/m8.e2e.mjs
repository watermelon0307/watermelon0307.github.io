// 回憶拼貼：從挑照片到傳出去，兩個人同時拼同一張。
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { album, shots, items, until } from './m8-seed.mjs';
const a = await account('予安'), b = await account('小棠'), room = await befriend(a, b); let bad = 0;
const check = (ok, what) => { console.log((ok ? '✓ ' : '✗ ') + what); if (!ok) { bad++; process.exitCode = 1; } };
process.on('uncaughtException', async (e) => { console.log('✗', e.message); await a.shot('m8-fail-a').catch(() => {}); await b.shot('m8-fail-b').catch(() => {}); process.exit(1); });
await open(a); await open(b, { width: 820, height: 1180 });
const at = (x) => x.frame('Mini.html'), go = async (x, item) => { await x.nav('Mini.html#room=' + room + '&app=collage' + (item ? '&item=' + item : '')); await sleep(400); return at(x); };
const audits = async (x, what) => { for (const t of ['mist', 'night']) { await x.tone(t); await sleep(220); const r = await x.audit('Mini.html'); check(!r.length, what + '，' + (t === 'mist' ? '霧' : '夜') + '檢查沒有問題' + (r.length ? '：' + r.join('；') : '')); } await x.tone('mist'); };
const rows = async () => (await items(a, room, 'collage')).filter((x) => !x.gone), els = (x) => Object.entries(x.data).filter(([k]) => k.startsWith('e:')).map(([k, v]) => ({ ...v, id: k.slice(2) }));
const tab = (f, t) => f.locator('.cl-tabs .cl-tb', { hasText: t }).click(), menu = async (f, name) => { await f.locator('.so-view').last().getByRole('button', { name: '更多' }).click(); await f.getByRole('menuitem', { name }).click(); };
/** 紙上的座標（寬 1000）→ 螢幕 */
const spot = (f, x, y) => f.evaluate(([x, y]) => { const r = document.querySelector('.cl-sheet').getBoundingClientRect(), k = r.width / 1000; let fx = 0, fy = 0, s = 1; for (let w = window; w !== w.top; w = w.parent) { const e = w.frameElement, b = e.getBoundingClientRect(); fx = b.left + fx * (b.width / e.offsetWidth); fy = b.top + fy * (b.width / e.offsetWidth); s *= b.width / e.offsetWidth; } return [fx + (r.left + x * k) * s, fy + (r.top + y * k) * s]; }, [x, y]);
const drag = async (x, from, to) => { const m = x.p.mouse; await m.move(...from); await m.down(); for (let i = 1; i <= 6; i++) await m.move(from[0] + (to[0] - from[0]) * i / 6, from[1] + (to[1] - from[1]) * i / 6); return () => m.up(); };

// ---- 空的、挑照片、挑版型 ----
let A = await go(a); await A.waitForSelector('.cl-none'); await audits(a, '還沒有拼貼');
await a.nav('Home.dc.html'); await album(a, b, room, a.p, ['sea', 'road', 'table']); const extra = await shots(a.p, ['night', 'window']), dir = mkdtempSync(join(tmpdir(), 'm8-')), files = extra.map((s) => { const f = join(dir, s.name + '.jpg'); writeFileSync(f, Buffer.from(s.data.split(',')[1], 'base64')); return f; });
A = await go(a); await A.locator('.cl-none .so-btn').click(); await A.waitForSelector('.mp-cell'); check(await A.locator('.mp-cell').count() === 3, '相冊裡的三張挑得到');
const chooser = a.p.waitForEvent('filechooser'); await A.getByRole('button', { name: '從手機挑' }).click(); await (await chooser).setFiles(files); await until(async () => await A.locator('.mp-cell[aria-pressed="true"]').count() === 2, '手機的照片');
for (let i = 0; i < 3; i++) { await A.locator('.mp-cell[aria-pressed="false"]').first().click(); await until(async () => await A.locator('.mp-cell[aria-pressed="true"]').count() === 3 + i, '挑到第 ' + (3 + i) + ' 張'); } await audits(a, '挑照片'); await A.locator('.so-sheet .so-btn.main').click(); await A.waitForSelector('.cl-plan'); await sleep(500); await audits(a, '挑版型');
check(await A.locator('.cl-plan').count() >= 5, '五張照片至少有五個直式版型'); await A.getByRole('button', { name: '用「桌上」' }).click(); await A.waitForSelector('.cl-el.ok');
const one = await until(async () => (await rows()).find((x) => els(x).length), '存下來'); check(els(one).filter((e) => e.t === 'p').length === 5 && one.data.tpl.id === 'desk', '五張照片都在，記得用了哪個版型'); check(/^\d{4}-\d\d-\d\d$/.test(one.data.day), '日期照照片的日子');
await until(async () => await A.locator('.cl-el.ok').count() === els(one).length, '全部畫好'); await a.shot('m8-collage'); await audits(a, '編輯');

// ---- 兩個人同時動不同的東西 ----
let B = await go(b, one.id); await B.waitForSelector('.cl-el.ok'); check(await B.locator('.so-bar-t h1, .so-bar-t b').last().textContent() !== '回憶拼貼', '從卡片點進來直接打開那一張'); await until(async () => await B.locator('.cl-el.ok').count() === els(one).length, '對方那邊也畫好');
await until(async () => /小棠也在拼/.test(await A.locator('.so-view').last().innerText()), '看得到對方也在'); await b.shot('m8-collage-wide'); await audits(b, '平板編輯');
const ph = els(one).filter((e) => e.t === 'p').sort((x, y) => x.z - y.z), p1 = ph.at(-1), p2 = ph.find((p) => Math.abs(p.x - p1.x) + Math.abs(p.y - p1.y) > 420), pa = await spot(A, p1.x, p1.y), pb = await spot(B, p2.x, p2.y);
const upA = await drag(a, pa, [pa[0] - 24, pa[1] + 30]), upB = await drag(b, pb, [pb[0] + 26, pb[1] - 18]); await until(async () => await B.locator('.cl-peer').count() === 1, '對方看得到我正在動哪一樣'); await b.shot('m8-collage-peer'); await upA(); await upB();
const two = await until(async () => { const x = (await rows())[0], q = els(x), m = (id) => q.find((e) => e.id === id), d = (p) => Math.hypot(m(p.id).x - p.x, m(p.id).y - p.y); return d(p1) > 20 && d(p2) > 20 && x; }, '兩個人的改動都存到'); check(true, '兩個人同時搬不同的照片，兩邊都留著');
const pose = (f) => f.evaluate(() => { const k = document.querySelector('.cl-sheet').offsetWidth; return [...document.querySelectorAll('.cl-el')].map((e) => { const m = /translate3d\(([-\d.]+)px, ([-\d.]+)px/.exec(e.style.transform); return [+e.style.zIndex, (+m[1] + parseFloat(e.style.width) / 2) / k * 1000, (+m[2] + parseFloat(e.style.height) / 2) / k * 1000]; }).sort((x, y) => x[0] - y[0]); });
const alike = async () => { const [x, y] = await Promise.all([pose(A), pose(B)]); return x.length === y.length && x.every((p, i) => p.every((v, j) => Math.abs(v - y[i][j]) < 4)); };
await until(alike, '兩邊的位置一樣'); check(true, '兩邊畫面一樣');
await a.p.mouse.click(...await spot(A, els(two).find((e) => e.id === p2.id).x, els(two).find((e) => e.id === p2.id).y)); await sleep(250); check(/小棠正在動這一樣/.test(await A.locator('.so-toast').last().textContent()), '對方正在動的那一樣，我先不能動');
await A.getByRole('button', { name: '復原' }).click(); const un = await until(async () => { const q = els((await rows())[0]); return Math.hypot(q.find((e) => e.id === p1.id).x - p1.x, q.find((e) => e.id === p1.id).y - p1.y) < 1 && q; }, '復原存到'); check(Math.hypot(un.find((e) => e.id === p2.id).x - p2.x, un.find((e) => e.id === p2.id).y - p2.y) > 20, '復原只動自己做過的'); await A.getByRole('button', { name: '重做' }).click(); await tab(A, '放開');

// ---- 寫字、素材、裁切、邊框、底紙 ----
await tab(A, '文字'); await A.locator('.so-sheet textarea').fill('海風有點鹹'); await A.locator('.so-sheet .so-btn.main').click(); await until(async () => els((await rows())[0]).some((e) => e.s === '海風有點鹹'), '字存到'); await tab(A, '字體'); await A.locator('.cl-tile', { hasText: '楷體' }).click(); await until(async () => els((await rows())[0]).some((e) => e.s === '海風有點鹹' && e.f === 'kai'), '換字體'); await audits(a, '選到字'); await tab(A, '放開');
await tab(A, '素材'); await A.locator('.cl-panel .so-chip', { hasText: '壓花' }).click(); await A.locator('.cl-art').first().click(); await until(async () => els((await rows())[0]).filter((e) => e.t === 'a').length > els(two).filter((e) => e.t === 'a').length, '素材放上去'); await tab(A, '拿掉'); await until(async () => els((await rows())[0]).filter((e) => e.t === 'a').length === els(two).filter((e) => e.t === 'a').length, '拿掉素材');
await tab(A, '底紙'); await A.getByRole('button', { name: '紙的紋路：方格' }).click(); await until(async () => (await rows())[0].data.bg.p === 'grid', '換底紙');
const top = els((await rows())[0]).filter((e) => e.t === 'p').sort((x, y) => y.z - x.z)[0]; let q = await spot(A, top.x, top.y); await a.p.mouse.dblclick(...q); await A.waitForSelector('.cl-stage.cropping'); await A.locator('.cl-crop input[type=range]').evaluate((e) => { e.value = 200; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }); const upC = await drag(a, q, [q[0] + 20, q[1] + 10]); await upC(); await audits(a, '裁切'); await A.getByRole('button', { name: '裁好了' }).click();
await until(async () => { const e = els((await rows())[0]).find((e) => e.id === top.id); return e.c?.[2] === 2 && e.c[0] < .5; }, '裁切存到'); check(true, '點兩下裁切，放大和位置都存得到'); await A.locator('.cl-tile', { hasText: '拍立得' }).click(); await until(async () => els((await rows())[0]).find((e) => e.id === top.id).m === 'pola', '換成拍立得'); await tab(A, '放開');

// ---- 斷線：改的先留著，連上了自己送 ----
await a.ctx.route('**/rpc/**', (r) => r.abort()); await tab(A, '底紙'); await A.getByRole('button', { name: '紙的紋路：點陣' }).click(); await until(async () => /還沒存到/.test(await A.locator('.so-view').last().innerText()), '說還沒存到'); await a.ctx.unroute('**/rpc/**'); await until(async () => (await rows())[0].data.bg.p === 'dot', '連上之後自己送出去', 12000); check(true, '斷線時改的，連上了自己送出去');

// ---- 改名字、換版型、換形狀 ----
await menu(A, '改名字'); await A.locator('#so-ask').fill('花蓮的三天'); await A.locator('.so-sheet .so-btn.main').click(); await until(async () => { const x = (await rows())[0]; return x.title === '花蓮的三天' && els(x).some((e) => e.o === 'title' && e.s.replace(/\n/g, '') === '花蓮的三天'); }, '紙上的標題跟著改');
await tab(A, '版型'); await A.locator('.cl-tile', { hasText: '窗' }).click(); const three = await until(async () => { const x = (await rows())[0]; return x.data.tpl?.id === 'window' && x; }, '換版型'); check(els(three).some((e) => e.s === '海風有點鹹') && els(three).filter((e) => e.t === 'p').length === 5, '換版型，自己加的字留著，照片一張不少');
await A.locator('.cl-panel .so-chip', { hasText: '方形' }).click(); await A.locator('.cl-tile', { hasText: '照現在的排' }).click(); await until(async () => (await rows())[0].data.f === 'square', '換成方形'); await until(alike, '對方也換成方形'); await a.shot('m8-collage-square');

// ---- 傳出去 ----
await A.getByRole('button', { name: '傳出去' }).click(); await A.waitForSelector('.mp-shown canvas'); check(await A.locator('.mp-shown canvas').evaluate((c) => c.width >= 2400 && c.width === c.height), '輸出 2700 × 2700'); await until(async () => !(await A.locator('.so-row', { hasText: '存成圖片' }).isDisabled()), '圖準備好'); await audits(a, '傳出去');
const dl = a.p.waitForEvent('download').catch(() => null); await A.locator('.so-row', { hasText: '存成圖片' }).click(); const file = await Promise.race([dl, sleep(5000)]); check(!!file, '存得到檔案'); await A.locator('.so-sheet').waitFor({ state: 'detached' });
await A.getByRole('button', { name: '傳出去' }).click(); await A.waitForSelector('.mp-shown canvas'); await A.locator('.so-row', { hasText: '傳圖片到聊天' }).click(); await until(async () => (await b.rpc('history', { p_room: room, p_before: null, p_query: '', p_filter: 'images' })).length === 1, '聊天裡看得到圖'); check(true, '圖片傳到聊天，對方看得到');
await A.locator('.so-sheet').waitFor({ state: 'detached' }); await A.getByRole('button', { name: '返回' }).last().click(); await until(async () => { const c = (await rows())[0].data.cover; return c?.b && c.h; }, '離開時存縮圖', 9000); check(true, '離開時順手存了清單用的縮圖'); await sleep(500); await a.shot('m8-collage-shelf'); await audits(a, '架上');

// ---- 刪掉、復原；不再是好友就只能看 ----
await A.locator('.cl-leaf').first().click(); await A.waitForSelector('.cl-el.ok'); await menu(A, '刪掉這張'); await A.locator('.so-sheet .so-btn.bad').click(); await until(async () => /已經拿掉了/.test(await B.locator('.so-view').last().innerText()), '對方看到已經拿掉'); await b.shot('m8-collage-gone'); check(true, '對方正開著也知道被刪了');
await A.locator('.so-toast button').last().click(); await until(async () => (await rows()).length === 1 && await B.locator('.cl-el').count() > 5, '復原回來'); check(true, '復原之後對方那邊自己回來');
await b.rpc('unfriend', { p_friend: a.me.id }); await a.nav('Home.dc.html'); A = await go(a, one.id); await A.waitForSelector('.cl-ro'); check(await A.locator('.cl-tray').count() === 0 && await A.getByRole('button', { name: '傳出去' }).count() === 1, '不是好友了：能看、能存，不能改'); await until(async () => await A.locator('.cl-el.ok').count() > 5, '看得到'); await a.shot('m8-collage-over'); await audits(a, '只能看');
check(!a.errors.length && !b.errors.length, '沒有程式錯誤' + [...a.errors, ...b.errors].join('；')); console.log(bad ? bad + ' 項沒過' : '全部都對'); await done();

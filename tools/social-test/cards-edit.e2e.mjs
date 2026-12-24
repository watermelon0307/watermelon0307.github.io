// 編輯名片：放照片、在卡片上拖、放大、復原、拖動換順序、拿掉一格；斷線先留在這台、連上補存、兩台都改過會問；存成的圖片跟畫面一樣。
import { strict as assert } from 'node:assert';
import { account, open, sleep, done, SHOTS } from './kit.mjs';
import { put, wait } from './cards-lib.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
const P = 'Profile.html', ok = (t) => console.log('✓ ' + t), a = await account('藍瀨'), id = await put(a, 'watch', { photo: null }), now = async () => (await a.rpc('cards')).cards.find((c) => c.id === id);
await open(a, { scale: 2 }); const F = () => a.frame(P), sheet = () => F().locator('.so-sheet').last(), top = () => F().locator('.so-view').last(), tab = (t) => F().locator('.pc-ed-t [role=tab]', { hasText: t }).click();
const saved = async (fn, why) => { for (let i = 0; i < 60; i++) { const c = await now(); if (fn(c)) return c; await sleep(200); } throw new Error('沒有存到：' + why + ' ' + JSON.stringify(await now()).slice(0, 400)); };
const edit = async () => { await top().locator('.so-foot button', { hasText: '編輯' }).click(); await wait(F(), '.pc-ed-d .pc-art'); await sleep(500); };
await a.nav(P + '#cards'); await wait(F(), '.pc-leaf .pc-art'); await sleep(600); await edit();

// ---------- 照片 ----------
await tab('照片'); const [pick] = await Promise.all([a.p.waitForEvent('filechooser'), F().locator('button', { hasText: '放一張照片' }).click()]); await pick.setFiles(new URL('../../avatars/aobuta-rio.jpg', import.meta.url).pathname);
await wait(F(), '.pc-ed-d [data-part="photo"] img'); let c = await saved((x) => x.photo, '照片'); assert.deepEqual(c.crop, {}); await sleep(300);
await F().locator('.pc-zoom input').evaluate((el) => { el.value = 2; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }); c = await saved((x) => x.crop.s === 2, '放大');
const at = await F().locator('.pc-ed-d [data-part="photo"]').boundingBox(), before = c.crop; await a.p.mouse.move(at.x + at.width / 2, at.y + at.height / 2); await a.p.mouse.down(); for (let i = 1; i <= 6; i++) await a.p.mouse.move(at.x + at.width / 2 + i * 7, at.y + at.height / 2 + i * 4); await a.p.mouse.up();
c = await saved((x) => x.crop.x < before.x - .02 && x.crop.y < before.y - .01, '拖動之後的位置'); const after = c.crop; await top().locator('[aria-label="復原"]').click(); await saved((x) => x.crop.x === before.x && x.crop.s === 2, '復原拖動'); assert.notDeepEqual(after, before);
ok('照片：放上去、放大、在卡片上拖、復原');

// ---------- 內容 ----------
await tab('內容'); await wait(F(), '.pc-li.f'); const names = () => F().locator('.pc-li.f b').allInnerTexts(); assert.deepEqual(await names(), ['正在追', '想補', '喜歡', '雷', '常看時段']);
const order = (x) => x.fields.map((y) => y.l).join(), pull = async (n, hold = 0) => { const g = await F().locator('.pc-grip').first().boundingBox(), row = await F().locator('.pc-li.f').first().boundingBox(), x = g.x + g.width / 2, y = g.y + g.height / 2; await a.p.mouse.move(x, y); await a.p.mouse.down(); for (let i = 1; i <= 8; i++) { await a.p.mouse.move(x, y + row.height * n * i / 8); await sleep(16); } await sleep(hold); await a.p.mouse.up(); };
await pull(1.1); await saved((x) => order(x) === '想補,正在追,喜歡,雷,常看時段', '拖動換順序'); assert.deepEqual(await names(), ['想補', '正在追', '喜歡', '雷', '常看時段']);
await pull(2.2, 1500); await saved((x) => order(x) === '正在追,喜歡,雷,常看時段,想補', '按在清單底下會自己捲到最後'); await top().locator('[aria-label="復原"]').click(); await saved((x) => order(x) === '想補,正在追,喜歡,雷,常看時段', '復原順序');
await F().locator('.pc-ed-d [data-part="f:3"]').first().click(); await sheet().locator('button', { hasText: '拿掉這一格' }).click(); await saved((x) => x.fields.length === 4, '拿掉一格'); await F().locator('.so-toast button', { hasText: '復原' }).click(); await saved((x) => x.fields.length === 5 && x.fields[3].l === '雷', '復原拿掉的那一格');
await F().locator('.pc-li.add').click(); await F().locator('.pc-kinds button', { hasText: '標籤' }).click(); await sleep(400); await sheet().locator('input').first().fill('慢熱、毒舌'); await sheet().locator('input').first().press('Enter'); await sheet().locator('input').last().fill('個性'); await sheet().locator('[aria-label="關閉"]').click();
await saved((x) => x.fields.length === 6 && x.fields[5].l === '個性' && x.fields[5].v.join() === '慢熱,毒舌', '加一格'); await sleep(300);
const plus = async (kind) => { await F().locator('.pc-li.add').click(); await F().locator('.pc-kinds button', { hasText: kind }).click(); await sleep(400); }, shut = async () => { await sheet().locator('[aria-label="關閉"]').click(); await sleep(300); }, box = (i) => sheet().locator('input').nth(i), last = (v, why) => saved((x) => JSON.stringify(x.fields.at(-1).v) === JSON.stringify(v), why);
await plus('表格'); await box(0).fill('頭貼'); await box(1).fill('800 起'); await sheet().locator('button', { hasText: '加一行' }).click(); await box(2).fill('半身'); await box(3).fill('1,500 起'); await shut(); await last([['頭貼', '800 起'], ['半身', '1,500 起']], '表格');
await plus('連結'); await box(0).fill('作品集'); await box(1).fill('example.com/haru'); await shut(); await last({ t: '作品集', u: 'https://example.com/haru' }, '連結，自己補上 https');
await plus('時段'); await sheet().locator('.so-chip', { hasText: '平日' }).click(); await sheet().locator('select').first().selectOption('20'); await sheet().locator('select').last().selectOption('23'); await shut(); await saved((x) => { const v = x.fields.at(-1).v; return v.d === '1111100' && +v.a === 20 && +v.b === 23; }, '時段');
ok('內容：拖動換順序、拿掉、復原、加標籤、表格、連結、時段');

// ---------- 斷線與兩台裝置 ----------
const retitle = async (t) => { await F().locator('.pc-ed-d [data-part="title"]').first().click(); await sheet().locator('[data-w="title"] input').fill(t); await sheet().locator('[aria-label="關閉"]').click(); await sleep(300); };
await a.ctx.setOffline(true); await retitle('離線改的'); await F().locator('.so-view').last().getByText('先留在這台裝置').first().waitFor({ timeout: 15000 }); await a.rpc('card_save', { p_id: id, p_data: { line: '另一台改的', done: true } }); await a.ctx.setOffline(false);
await sheet().getByText('這張名片在別的裝置改過了').waitFor({ timeout: 15000 }); await sheet().locator('.so-row', { hasText: '用這台改的' }).click(); c = await saved((x) => x.title === '離線改的', '選這台的'); assert.equal(c.line, '把喜歡的片段反覆看很多遍的人', '整張用這台的');
await a.ctx.setOffline(true); await retitle('斷線就離開'); await top().locator('.so-tb', { hasText: '完成' }).click(); await wait(F(), '.pc-leaf .pc-art'); await F().waitForFunction(() => document.querySelector('.pc-leaf[data-on] .pc-art')?.textContent.includes('斷線就離開'), null, { timeout: 10000 }); assert.equal((await now()).title, '離線改的');
await a.ctx.setOffline(false); await saved((x) => x.title === '斷線就離開', '連上網路自己補存');
ok('斷線：先留在這台裝置，連上自己補存；兩台都改過會問要用哪一份');

// ---------- 存成的圖片 ----------
await sleep(1200); await edit(); await sleep(500); await F().locator('.pc-ed-d .pc-box').evaluate((el) => { el.scrollIntoView({ block: 'nearest' }); }); const shot = await F().locator('.pc-ed-d .pc-box').screenshot();
const r = await F().evaluate(async ({ shot, id }) => {
  const { picture } = await import('./profile/cards/send.mjs'), my = await import('./profile/cards/store.mjs'), card = my.peek().cards.find((x) => x.id === id), blob = await picture(card, { code: false, scale: 3 });
  const load = (src) => new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = no; i.src = src; }), A = await load(URL.createObjectURL(blob)), B = await load('data:image/png;base64,' + shot), N = 72, M = Math.round(N * B.height / B.width), p = 26 * 3;
  const read = (im, x, y, w, h) => { const c = document.createElement('canvas'); c.width = N; c.height = M; const t = c.getContext('2d'); t.imageSmoothingQuality = 'high'; t.drawImage(im, x, y, w, h, 0, 0, N, M); return t.getImageData(0, 0, N, M).data; };
  const x = read(A, p, p, A.width - p * 2, A.height - p * 2), y = read(B, 0, 0, B.width, B.height); let d = 0; for (let i = 0; i < x.length; i += 4) for (let j = 0; j < 3; j++) d += Math.abs(x[i + j] - y[i + j]);
  const url = await new Promise((yes) => { const q = new FileReader(); q.onload = () => yes(q.result); q.readAsDataURL(blob); }); return { diff: d / (N * M * 3) / 255, w: A.width, h: A.height, url };
}, { shot: shot.toString('base64'), id });
writeFileSync(SHOTS + '/export.png', Buffer.from(r.url.split(',')[1], 'base64')); writeFileSync(SHOTS + '/export-screen.png', shot); assert.equal(r.w, (360 + 52) * 3); assert.ok(r.diff < .035, '圖片跟畫面差 ' + (r.diff * 100).toFixed(1) + '%'); assert.ok(readFileSync(SHOTS + '/export.png').length > 60000);
ok('存成的圖片跟畫面一樣（平均差 ' + (r.diff * 100).toFixed(1) + '%）');
assert.deepEqual(a.errors, []); console.log('編輯名片 e2e 全部通過'); await done();

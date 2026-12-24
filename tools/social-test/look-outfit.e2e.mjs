// 裝扮：頭像框、氣泡、背景、進場、像素形象、表情包。挑了先看、按「換上」才存、可以復原；沒存完的草稿會留著；
// 每一頁在霧和夜、手機和 iPad 都沒有超出、切字、按不到、看不清楚。
import assert from 'node:assert/strict';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { L, clean, enter, press, until } from './chat-lib.mjs';
import { buffer, choose, ok, pictures, top, visit } from './look-lib.mjs';

const pic = await pictures(), a = await account('小安', pic.a), b = await account('藍瀨', pic.b), ab = await befriend(a, b), look = async () => (await a.rpc('outfit')).look;
await open(a); let f = await visit(a, 'outfit=frame', '.lo-tabs'); const tab = async (n) => { await top(f, '.lo-tabs button').nth(n).click(); await sleep(450); }, wear = () => top(f, '.so-foot .main').click(), settle = () => f.waitForFunction(() => !document.querySelector('.so-toast.on'), null, { timeout: 9000 });

// ---------- 頭像框：從工坊的框庫挑 ----------
await top(f, '.frs .lo-cell img.ok').first().waitFor({ timeout: 20000 }); await clean(a, 'Profile.html', '頭像框', true); assert.ok(await top(f, '.so-foot .main').isDisabled(), '還沒挑就不能按');
await top(f, '.frs .lo-cell').nth(3).click(); await f.waitForSelector('.lo-sc .lo-w img'); await f.waitForSelector('.lo-sc[data-mode="face"] .lo-w img'); await wear(); await until(async () => (await look()).frame?.m, '頭像框存好');
const frame = (await look()).frame, media = await a.rpc('media', { p_id: frame.m, p_part: 0 }); assert.ok(media.size <= 61440 && /^data:image\/png/.test(media.data), '框存成 60 KB 以內的圖，朋友不用下載整個工坊：' + media.size); await until(() => f.evaluate(() => /"cfg"|\{/.test(localStorage.getItem('warmth.frames.equip') || '')), '工坊戴的也換成同一個');
await f.locator('.so-toast button', { hasText: '復原' }).click(); await until(async () => !(await look()).frame, '復原'); ok('頭像框：框庫挑一個、換上、復原；工坊那邊戴的也跟著換');

// ---------- 氣泡 ----------
await tab(1); assert.equal(await top(f, '.bubs .lo-cell').count(), 22); await top(f, '.bubs .lo-cell').filter({ hasText: '郵票' }).click(); assert.ok(await f.locator('.lo-sc .lo-msg.me .sk-stamp').count(), '預覽馬上換'); await top(f, '.lo-sws [role=radio]').nth(4).click(); await top(f, '.lo-dials button').filter({ hasText: '線色' }).click(); await sleep(250); await clean(a, 'Profile.html', '氣泡', true);
await top(f, '.bubs .lo-cell').filter({ hasText: '素面' }).click(); await top(f, '.lo-dials button').filter({ hasText: '形狀' }).click(); await top(f, '.lo-shape button').nth(2).click(); await clean(a, 'Profile.html', '氣泡的形狀'); await wear(); await until(async () => (await look()).bubble?.t === 'tail', '小尾巴'); assert.equal((await look()).bubble.k, 'plain'); assert.ok((await look()).bubble.c, '換款式的時候，自己挑的顏色留著');
await settle(); await top(f, '.lo-dials button').filter({ hasText: '主色' }).click(); await top(f, '.lo-sws [role=radio]').nth(6).click(); await clean(a, 'Profile.html', '主色'); await wear(); await until(async () => (await look()).acc === '#a35f2a', '主色'); ok('氣泡：22 種、底色、線色、三種角、主色，換款式會留著自己挑的顏色');

// ---------- 背景：紙和照片 ----------
await settle(); await tab(2); await top(f, '.bgs .lo-cell').filter({ hasText: '河岸燈火' }).click(); await clean(a, 'Profile.html', '背景', true); await wear(); await until(async () => (await look()).bg?.k === 'river', '紙'); await settle();
await choose(a, top(f, '.bgs .lo-cell').nth(1), buffer(pic.shore, 'shore.jpg')); await top(f, '.lo-slides input').first().waitFor(); await top(f, '.lo-slides input').first().fill('8'); await top(f, '.lo-slides input').nth(1).fill('50'); await sleep(300); await clean(a, 'Profile.html', '照片背景'); await wear(); await until(async () => (await look()).bg?.m, '照片', 15000); const bg = (await look()).bg; assert.deepEqual([bg.k, bg.blur, bg.dim], ['photo', 8, 50]); const shot = await a.rpc('media', { p_id: bg.m, p_part: 0 }); assert.ok(shot.size < 1500000); ok('背景：挑一張紙、放自己的照片，模糊和變淡都會存');

// ---------- 進場 ----------
await settle(); await tab(3); await top(f, '.ents .lo-cell').nth(3).click(); await top(f, '.lo-say input').fill('下班了'); await a.p.waitForTimeout(3300); await clean(a, 'Profile.html', '進場', true); await top(f, '.lo-tip button').click(); await until(async () => (await a.rpc('privacy')).presence === 'online', '改成在線'); await wear(); await until(async () => (await look()).enter?.t === '下班了', '進場的字'); ok('進場：挑一種、寫自己的話；隱身的時候會說別人看不到，可以馬上改');

// ---------- 像素形象 ----------
await settle(); await tab(4); await top(f, '.px-hair .lo-cell').nth(5).click(); await top(f, '.lo-pal button').nth(2).click(); for (const [n, name] of [[2, '頭髮'], [0, '身形'], [4, '上衣'], [7, '帶著']]) { await top(f, '.lo-parts button').nth(n).click(); await sleep(150); assert.ok(await top(f, '.lo-grid .lo-cell').count() >= (n ? 12 : 4), name + '的選項'); } await clean(a, 'Profile.html', '像素形象', true);
await wear(); await until(async () => /^p1[0-9a-z]{8,40}$/.test((await look()).pixel || ''), '小人'); const [png] = await Promise.all([a.p.waitForEvent('download'), f.locator('.lo-tools button[aria-label="存成圖片"]').click()]); assert.match(png.suggestedFilename(), /\.png$/); ok('像素形象：一個部位一個部位換、存成一小段代碼、可以存成圖片');

// ---------- 表情包 ----------
await settle(); await tab(5); await clean(a, 'Profile.html', '還沒有表情', true); const cut = async (button, img, name) => { await choose(a, button, buffer(img)); await f.locator('.so-sheet .cr-box').waitFor(); await sleep(400); await f.locator('.so-sheet .so-sf button').click(); await f.locator('.lo-cut canvas').waitFor(); await sleep(300); await top(f, 'input[maxlength]').fill(name); };
await cut(top(f, '.so-empty button'), pic.cat, '坐好了'); await top(f, '[role=switch]').nth(1).click(); await sleep(250); await clean(a, 'Profile.html', '做一張表情', true); await top(f, '.so-foot button').click(); await top(f, '.lo-pack .g img[src]').first().waitFor({ timeout: 12000 }); await cut(top(f, '.lo-pack .add'), pic.mug, '喝茶'); await top(f, '.so-foot button').click(); await until(async () => (await a.rpc('sticker_packs')).packs[0]?.items.length === 2, '第二張', 12000); await clean(a, 'Profile.html', '一包表情', true);
const packs = async () => (await a.rpc('sticker_packs')).packs, names = async () => (await packs())[0].items.map((s) => s.name).join(); assert.equal(await names(), '坐好了,喝茶'); await top(f, '.lo-stk-t button[title="往前一格"]').click(); await until(async () => await names() === '喝茶,坐好了', '換順序'); await top(f, '.lo-stk-t button[title="刪掉這一張"]').click(); await until(async () => await names() === '坐好了', '刪掉'); await f.locator('.so-toast button', { hasText: '復原' }).click(); await until(async () => await names() === '喝茶,坐好了', '刪掉可以復原');
const cat = await a.rpc('media', { p_id: (await packs())[0].items[1].m, p_part: 0 }); assert.ok(/^data:image\/(png|webp)/.test(cat.data) && cat.size < 74000, '透明背景、夠小');
await open(b); await enter(b, ab); await enter(a, ab); await L(a).locator('[data-p="stk"]').click(); await L(a).locator('.lk-stkseg [data-t="my"]').click(); await L(a).locator('.sk-stk .g button').nth(1).click(); const got = L(b).locator('.lk-msg:not(.me) .lk-stk img').last(); await got.waitFor(); await clean(a, 'Link.html', '聊天室的表情面板');
const id = +await L(b).locator('.lk-msg:not(.me)').last().getAttribute('data-id'), keep = async () => { const menu = await press(b, id); await menu.getByRole('menuitem', { name: '加到我的表情包' }).click(); await menu.waitFor({ state: 'detached' }); }; await keep(); await L(b).getByText('放進「收到的」了').waitFor(); await sleep(3500); await keep(); await L(b).getByText('已經在「收到的」裡了').waitFor(); assert.deepEqual((await b.rpc('sticker_packs')).packs.map((p) => [p.name, p.items.length, p.items[0].name]), [['收到的', 1, '坐好了']]); ok('表情包：照片剪一張、去背、白邊、換順序、刪掉復原、傳到聊天；對方長按收進自己的，不會重複');

// ---------- 還沒換上就離開 ----------
f = await visit(a, 'outfit=bubble', '.lo-tabs'); await top(f, '.bubs .lo-cell').filter({ hasText: '折角' }).click(); await sleep(2300); f = await visit(a, 'outfit=bubble', '.lo-tabs'); assert.equal(await top(f, '.bubs [aria-checked="true"]').innerText(), '折角', '重新打開，草稿還在'); await top(f, '.so-bar .so-ib').first().click(); const sheet = f.locator('.so-sheet'); await sheet.getByText('還沒換上').waitFor(); await clean(a, 'Profile.html', '還沒換上'); await sheet.getByRole('button', { name: '不換了' }).click(); await sleep(600); assert.equal((await look()).bubble.k, 'plain');
f = await visit(a, 'outfit=bubble', '.lo-tabs'); assert.equal(await top(f, '.bubs [aria-checked="true"]').innerText(), '素面', '不換了就不留草稿'); ok('沒存完：重開還在；離開會問，不換了就清掉');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();

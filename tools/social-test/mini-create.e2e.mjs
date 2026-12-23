// 共同畫板與共同創作，兩個真的帳號：從聊天室的「＋」打開畫板、同時畫、重新整理後一模一樣；
// 接力小說輪流寫、另一種寫法大家選；OC 設定稿兩邊補；漫畫一頁就是一張畫板；解除好友之後只能看。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b); const ok = (t) => console.log('✓ ' + t);
const top = '.so-view:last-of-type ', step = (u, sel) => u.f.locator(top + sel).last();
const go = async (u, app, item) => { await u.nav('Mini.html#room=' + room + '&app=' + app + (item ? '&item=' + item : '')); u.f = u.frame('Mini.html'); };
const put = async (who, app, kind, item, id = crypto.randomUUID()) => { const r = await who.rpc('mini_put', { p_room: room, p_app: app, p_kind: kind, p_id: id, p_item: item, p_ver: null }); return r.item; };
await open(a); await open(b);

// ---------- 畫板：從聊天室的「＋」進去 ----------
await a.nav('Link.html#room=' + room); a.f = a.frame('Link.html'); await a.f.waitForSelector('#lk-msgs, .lk-msgs', { timeout: 15000 });
await a.f.locator('[data-a="plus"], [aria-label="更多功能"], [aria-label="更多"]').last().click(); await a.f.getByText('共同畫板', { exact: true }).first().click(); await a.f.waitForSelector('.dr-first');
await a.f.locator('.dr-shapes button').first().click(); await a.f.waitForSelector('.dr-tools', { timeout: 15000 });
const id = (await a.rpc('mini', { p_room: room, p_app: 'draw', p_since: 0 })).items.find((x) => x.kind === 'canvas').id; await go(b, 'draw', id); await b.f.waitForSelector('.dr-tools', { timeout: 15000 }); await sleep(700);
const line = async (u, y, k) => { const r = await u.f.locator('.dr-paper').boundingBox(), at = (i) => [r.x + r.width * (.1 + i * .04), r.y + r.height * (y + Math.sin(i * .9 + k) * .06)]; await u.p.mouse.move(...at(0)); await u.p.mouse.down(); for (let i = 1; i < 20; i++) await u.p.mouse.move(...at(i), { steps: 2 }); await u.p.mouse.up(); };
await Promise.all([line(a, .3, 0), line(b, .6, 1)]); await Promise.all([line(a, .45, 2), line(b, .5, 0)]);
const paint = (u) => u.f.evaluate(async () => { const out = []; for (const c of document.querySelectorAll('.dr-layer')) { const d = new Uint8Array(c.getContext('2d').getImageData(0, 0, c.width, c.height).data.buffer), x = new Uint8Array(await crypto.subtle.digest('SHA-256', d)); out.push([...x.slice(0, 6)].join('.')); } return out.join(' '); });
const count = async () => (await a.rpc('draw', { p_canvas: id, p_since: 0, p_here: null })).rows.reduce((n, r) => n + r[3].length, 0);
for (let i = 0; i < 40 && await count() < 4; i++) await sleep(150); assert.equal(await count(), 4); await sleep(1900);
const one = await paint(a); assert.equal(await paint(b), one, '兩邊畫面一樣'); await go(b, 'draw', id); await b.f.waitForSelector('.dr-tools', { timeout: 15000 }); await sleep(900); assert.equal(await paint(b), one, '重新打開還是一樣');
await a.f.locator('[aria-label="復原"]').click(); await sleep(2200); const two = await paint(a); assert.notEqual(two, one); assert.equal(await paint(b), two, '復原只拿掉自己的那一筆，兩邊一樣'); ok('從「＋」打開畫板，兩個人同時畫，每一層的每一點都一樣；重新打開、復原之後也一樣');

// ---------- 接力小說 ----------
await go(a, 'cowrite'); await a.f.waitForSelector('.cw-kinds'); await a.f.locator('.cw-kinds button').first().click(); await a.f.locator('.so-sheet input').first().fill('雨停之前'); await a.f.locator('.so-sheet [role=tab]', { hasText: '輪流' }).click(); await a.f.locator('.so-sheet .main').click();
await a.f.waitForSelector('.cw-story'); await step(a, '.so-foot .main').click(); await a.f.locator('.cw-ink').fill('雨是從星期二開始下的。'); await step(a, '.so-foot .main').click(); await a.f.waitForSelector('.cw-part'); await a.f.locator('.cw-turn').waitFor();
await go(b, 'cowrite'); await b.f.locator('.cw-book').click(); await step(b, '.so-foot .main').click(); await b.f.locator('.cw-ink').fill('<b>門響了</b>，進來的人沒有帶傘。'); await step(b, '.so-foot .main').click();
await a.f.locator('.cw-part', { hasText: '<b>門響了</b>' }).waitFor({ timeout: 10000 }); await a.f.locator('.cw-turn').waitFor({ state: 'detached' });
await a.f.locator('.cw-part').nth(1).locator('.tx').click(); await a.f.locator('.cw-bar [aria-label="這一段"]').click(); await a.f.locator('.so-menu button', { hasText: '另一種寫法' }).click(); await a.f.locator('.cw-ink').fill('門沒有響，燈先熄了。'); await step(a, '.so-foot .main').click();
await b.f.locator('.cw-alts').waitFor({ timeout: 10000 }); await b.f.locator('.cw-alts [aria-label="下一種寫法"]').click(); await b.f.locator('.cw-alts .so-chip').click(); await a.f.locator('.cw-part', { hasText: '燈先熄了' }).waitFor({ timeout: 10000 });
ok('接力小說：輪到誰才寫得了，另一種寫法被選中之後兩邊都換成那一條；標籤只會是字');

// ---------- 設定稿、漫畫 ----------
const oc = await put(a, 'cowrite', 'work', { title: '澪', data: { t: 'oc', age: '17' } }), page = await put(b, 'draw', 'canvas', { title: '第一頁', data: { w: 1500, h: 2130, frame: 'four' } }), comic = await put(b, 'cowrite', 'work', { title: '末班車', data: { t: 'comic' } }); await put(b, 'cowrite', 'part', { parent: comic.id, body: '月台空鏡', data: { canvas: page.id } });
await go(a, 'cowrite', oc.id); await go(b, 'cowrite', oc.id); await a.f.locator('.cw-lack button', { hasText: '性格' }).click(); await b.f.locator('.cw-lack button', { hasText: '外觀' }).click();
await a.f.locator('.so-sheet textarea').fill('話很少'); await b.f.locator('.so-sheet textarea').fill('深藍短髮'); await Promise.all([a.f.locator('.so-sheet .main').click(), b.f.locator('.so-sheet .main').click()]);
for (const u of [a, b]) for (const t of ['話很少', '深藍短髮']) await u.f.locator('.cw-text', { hasText: t }).waitFor({ timeout: 10000 }); ok('設定稿：兩個人同時改不同欄，兩邊都留著');
await go(a, 'cowrite', comic.id); await a.f.locator('.cw-pages .pg').waitFor(); await a.f.getByText('從頭讀').click(); await a.f.waitForSelector('.cw-read .cw-pic'); await step(a, '.so-bar > button').click(); await sleep(500); await a.f.locator('.cw-pages .pg').click(); await a.f.waitForSelector('.dr-tools', { timeout: 15000 }); ok('漫畫：讀得到，點一頁就在畫板上畫');

// ---------- 不是好友之後 ----------
await b.rpc('unfriend', { p_friend: a.me.id }); await go(a, 'cowrite', oc.id); await a.f.locator('.cw-hero').waitFor(); await step(a, '.mi-lock').waitFor(); assert.equal(await a.f.locator(top + '.cw-lack').count(), 0); await assert.rejects(put(a, 'cowrite', 'part', { parent: oc.id, body: '偷寫', data: { at: 'tale' } })); ok('解除好友：看得到、改不了');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();

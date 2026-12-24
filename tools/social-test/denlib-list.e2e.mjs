// 一張清單：從坑單挑、寫一句、拖順序、草稿、分享代碼；沒加好友的人用代碼打開、喜歡、一次放進想看、收成自己的；不公開的作品不會跟著出去。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { hands, seed } from './denlib-seed.mjs';
const a = await account('Haru'), b = await account('小雨'), c = await account('藍瀨'); await befriend(a, b); await seed(a); const U = () => crypto.randomUUID();
await c.rpc('works_put', { p_items: [{ id: U(), title: '寄生上流', kind: 'film', state: 'done', rating: 9 }, { id: U(), title: '三體', kind: 'novel', state: 'doing', progress: 3 }] });
await open(a); const { see, by, visit, tap, toast, undo, shut, roll, every, quiet } = hands(a); const until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await sleep(150); } throw new Error('等不到：' + what); }, mine = async () => (await a.rpc('lists')).lists;

// 開一張新的，從坑單挑五部（其中一部不公開）
await visit('library', '.dl-lists'); await see('.dl-lists-0').click(); await sleep(400); await see('.so-sheet input').fill('入坑指南'); await tap('button', '建立', 900); await see('.dl-none-b').waitFor(); await every('list-empty'); await see('.dl-none-b').click(); await sleep(500);
for (const t of ['三體', '寄生上流', '排球少年', '孤獨搖滾', '只有我知道的事']) { await see('.so-sheet .so-find input, .so-sheet input[type="search"]').first().fill(t.slice(0, 3)); await sleep(200); await see('.dl-pickrow', { hasText: t }).first().click(); } await every('pick'); await tap('button', '加進去（5）', 700); await see('.dl-it').nth(4).waitFor(); const L = (await mine())[0].id;
// 編輯：封面的做法、每部一句、拖到最上面；沒存就離開，草稿會回來
await tap('button', '編輯', 700); await by('radio', '一疊書').click(); await see('.dl-ed input').nth(0).fill('第一部慢熱，撐到古箏行動。'); await see('.dl-ed .g').nth(3).scrollIntoViewIfNeeded(); await sleep(200);
{ const p = await see('.dl-ed .g').nth(3).boundingBox(), h = await see('.dl-ed').first().evaluate((el) => el.offsetHeight); await a.p.mouse.move(p.x + p.width / 2, p.y + p.height / 2); await a.p.mouse.down(); for (let i = 1; i <= 8; i++) { await a.p.mouse.move(p.x + p.width / 2, p.y + p.height / 2 - (h * 3 * i) / 8); await sleep(30); } await a.p.mouse.up(); await sleep(250); } assert.match(await see('.dl-ed').first().innerText(), /孤獨搖滾/); await roll(0); await every('edit');
await by('button', '返回').click(); await sleep(400); await tap('button', /先留著草稿/, 700); assert.equal((await a.rpc('list', { p_id: L })).items[0].title, '三體', '還沒存'); await tap('button', '編輯', 700); await toast('接著上次沒存的'); assert.match(await see('.dl-ed').first().innerText(), /孤獨搖滾/); await quiet(); await tap('button', '儲存', 900); await until('存好', async () => { const r = await a.rpc('list', { p_id: L }); return r.items[0].title === '孤獨搖滾！' && r.items[1].line === '第一部慢熱，撐到古箏行動。'; });
await see('.dl-it .say').waitFor(); await every('list');

// 連結：打開開關才有代碼
await tap('button', '分享', 700); assert.equal(await see('.dl-code').count(), 0); await by('switch', /用連結分享/).click(); await see('.dl-code').waitFor(); await every('share'); const code = (await a.rpc('list', { p_id: L })).list.code; assert.equal(code.length, 10); assert.match(await see('.so-sheet').innerText(), /有 1 部只有你看得到/); await shut();

// 不認識的人用代碼打開：四部（不公開的那部不在）、看過幾部、喜歡、放進想看、收成自己的
await open(c); const C = hands(c); await C.visit('list=' + code, '.dl-ov'); assert.equal(await C.see('.dl-it').count(), 4); assert.ok(!(await C.see('.dl-prog').innerText()).includes('只有我知道的事')); assert.match(await C.see('.dl-ov').innerText(), /^你看過 1 部/, '不是好友：只說自己的，不洩漏對方看到哪'); await C.every('theirlist');
await C.by('button', '喜歡這張清單').click(); await until('喜歡', async () => (await a.rpc('list', { p_id: L })).list.likes === 1); await C.tap('radio', /還沒有的/); await C.tap('button', '這 2 部都放進想看', 900); await C.toast('放進 2 部'); await until('放進想看', async () => (await c.rpc('works')).works.filter((w) => w.state === 'want').length === 2); await C.undo(); await until('整批拿掉', async () => (await c.rpc('works')).works.filter((w) => !w.gone).length === 2);
await C.quiet(); await C.tap('button', '收進我的清單', 1200); await C.toast('收進你的清單了'); await C.see('.dl-from', { hasText: 'Haru' }).waitFor(); assert.deepEqual((await c.rpc('lists')).lists.map((l) => [l.title, l.n]), [['入坑指南', 4]]);
// 檢舉有路可走；連結關掉之後，不認識的人就打不開
await C.visit('list=' + code, '.dl-ov'); await C.tap('button', '更多', 260); await C.tap('menuitem', '檢舉', 700); await C.see('.so-view, .so-sheet', { hasText: '檢舉' }).last().waitFor(); await tap('button', '分享', 600); await by('switch', /用連結分享/).click(); await until('關掉連結', async () => !(await a.rpc('list', { p_id: L })).list.code); await shut(); assert.equal(await c.rpc('list', { p_code: code }).then(() => '開著', (e) => String(e.body?.message).slice(0, 14)), 'LINK_NOT_FOUND');
// 刪掉、放回來
await quiet(); await tap('button', '更多', 260); await tap('menuitem', '刪掉', 700); await toast('刪掉了'); assert.equal((await mine()).length, 0); await undo(900); await until('放回來', async () => (await mine()).length === 1);
assert.deepEqual([a.errors, c.errors], [[], []]); console.log('✓ 清單：挑作品、排順序、草稿、代碼、喜歡、放進想看、收成自己的、不公開的不外流、刪掉放回'); await done();

// 興趣檔案：整理、換紙、自己寫開頭、挑要放的、存成圖片（真的有畫出來）；打開給朋友看，朋友從書架走得到。主頁和次元小窩上的那一塊。
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { hands, seed } from './denlib-seed.mjs';
const a = await account('Haru'), b = await account('小雨'), n = await account('阿澄'); await befriend(a, b); const list = await seed(a), L = crypto.randomUUID(); await a.rpc('list_save', { p_id: L, p_list: { title: '入坑指南', style: 3, ink: 4, items: [] } }); await a.rpc('list_add', { p_id: L, p_works: list.slice(0, 8).map((w) => w.id) });
await open(a); const { f, see, by, visit, tap, toast, undo, shut, back, roll, every, quiet } = hands(a), until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await sleep(150); } throw new Error('等不到：' + what); }, set = async () => (await a.rpc('archive')).set;

await visit('archive', '.dl-ar'); await every('archive'); await roll(1150); await every('archive-2'); await roll(2300); await every('archive-3'); assert.ok(!(await see('.dl-ar').innerText()).includes('只有我知道的事'), '不公開的不能排進去'); await roll(0);
// 調整：墨色的紙、書名、開頭、少放兩節、給好友看；關掉再開都還在
await tap('button', '調整', 500); await see('.dl-pp button').nth(2).click(); await tap('button', /^書名/, 500); await see('#so-ask').fill('半夜的書架'); await tap('button', '儲存', 500); await tap('button', /^開頭的話/, 500); await see('#so-ask').fill('看得慢，記得久。'); await tap('button', '儲存', 500); await by('switch', /^標籤/).click(); await by('switch', /^停在半路/).click().catch(() => see('.so-sheet [role="switch"]').last().click()); await every('adjust');
await tap('button', /^誰看得到/, 600); await tap('checkbox', /所有好友/, 200); await tap('button', '完成', 600); await until('存好', async () => { const s = await set(); return s.title === '半夜的書架' && s.line === '看得慢，記得久。' && s.paper === 2 && s.off?.length === 2 && s.who === 'friends'; }); await shut(); await see('.dl-ar h1[aria-label="半夜的書架"]').waitFor(); await every('archive-ink');

// 存成圖片：長圖一張、分開好幾張；都是真的 PNG，而且不是空白的
const ink = (sel) => f().evaluate(async (sel) => { const im = [...document.querySelectorAll(sel)].at(-1); await im.decode(); const c = document.createElement('canvas'); c.width = 60; c.height = 90; const g = c.getContext('2d'); g.drawImage(im, 0, 0, 60, 90); const d = g.getImageData(0, 0, 60, 90).data, s = new Set(); for (let i = 0; i < d.length; i += 4) s.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); return { w: im.naturalWidth, h: im.naturalHeight, n: s.size }; }, sel);
await tap('button', '存成圖片', 300); await see('.dl-made img').first().waitFor({ timeout: 30000 }); let p = await ink('.dl-made img'); assert.ok(p.w >= 700 && p.h > p.w * 3 && p.n > 12, JSON.stringify(p)); const [file] = await Promise.all([a.p.waitForEvent('download'), by('button', '存圖片').click()]); assert.match(file.suggestedFilename(), /^興趣檔案 .*\.png$/); assert.equal(readFileSync(await file.path()).subarray(1, 4).toString(), 'PNG');
await tap('tab', '分成幾張', 300); await see('.dl-made.many img').nth(2).waitFor({ timeout: 30000 }); p = await ink('.dl-made.many img'); assert.ok(p.h > p.w * 1.6 && p.h < p.w * 2.6 && p.n > 6, JSON.stringify(p)); await every('pictures', ['mist']); await shut();

// 朋友：書架右上角有入口，看到我寫的開頭；沒加好友的人看不到
await open(b); const B = hands(b), F = list.find((w) => w.title === '三體').id; await B.visit('work=' + F, '.dl-their'); await B.tap('button', '更多', 260); await B.tap('menuitem', '看他的坑單', 900); await B.tap('button', 'Haru的興趣檔案', 900); await B.see('.dl-ar h1[aria-label="半夜的書架"]').waitFor({ timeout: 12000 }); const text = await B.see('.dl-ar').innerText(); assert.ok(text.includes('看得慢，記得久。') && !text.includes('只有我知道的事')); assert.equal(await B.by('button', '調整').count(), 0); await B.every('archive-theirs', ['mist']);
assert.equal(await n.rpc('archive', { p_user: a.me.id }).then(() => '看得到', (e) => String(e.body?.message).slice(0, 14)), 'LINK_NOT_FOUND');

// 次元小窩的那一塊：正在看的幾本和最近的清單，點得進去；朋友的主頁上也是同一塊
await visit('den', '.dl-home', 700); await every('den'); await see('.dl-home-b button[aria-label^="清單"]').click(); await sleep(800); await see('.dl-lt', { hasText: '部' }).waitFor(); await back(); await see('.dl-home-b button').first().click(); await sleep(800); await see('.dl-work').waitFor();
const home = await b.rpc('library_home', { p_user: a.me.id }); assert.equal(home.doing.some((w) => w.title === '只有我知道的事'), false); assert.equal(home.list.title, '入坑指南');
// 還不到三部：說還差幾部，不排一份空的
await open(n); const N = hands(n); await N.visit('archive', '.so-empty'); assert.match(await N.see('.so-empty').innerText(), /還差 3 部/); await N.every('archive-few', ['mist']);
assert.deepEqual([a.errors, b.errors, n.errors], [[], [], []]); void toast; void undo; void quiet; console.log('✓ 興趣檔案：整理、換紙、開頭、存成圖片、給朋友看；次元小窩的那一塊'); await done();

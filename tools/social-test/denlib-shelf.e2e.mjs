// 坑單的架上：四十幾部的書架、目錄、年份、篩選、一次改很多部、長按、刪掉再放回來；一千部還是順的。
import { strict as assert } from 'node:assert';
import { account, open, sleep, done } from './kit.mjs';
import { hands, seed, WORKS, day } from './denlib-seed.mjs';
const a = await account('Haru'), list = await seed(a), id = (t) => list.find((w) => w.title.startsWith(t)).id; await open(a); const { f, see, by, visit, tap, toast, undo, shut, roll, every, quiet } = hands(a);
const works = async () => (await a.rpc('works')).works.filter((w) => !w.gone), until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await sleep(150); } throw new Error('等不到：' + what); };

// 書架：正在看的排最上面，下面照狀態分層
await visit('library', '.dl-desk'); assert.equal(await see('.dl-desk article').count(), 6); await every('shelf'); await roll(620); await every('shelf-2');
// 只看一種狀態；篩選分類和評分；清掉
await tap('radio', /^看完/); assert.equal(await see('.dl-board').count() > 2, true); await roll(0); await tap('button', /篩選與排序/); await tap('button', /^電影/, 200); await every('filter'); const n = WORKS.filter((w) => w.kind === 'film' && w.state === 'done').length; await tap('button', '看這 ' + n + ' 部'); await see('.dl-hits', { hasText: '符合的 ' + n + ' 部' }).waitFor(); await tap('button', '清除篩選'); await tap('radio', /^全部/);
// 目錄、年份
await tap('tab', '目錄'); await see('.dl-line').first().waitFor(); await roll(560); await every('index'); await roll(0); await tap('tab', '年份'); await see('.dl-year').first().waitFor(); await roll(560); await every('years'); await see('.dl-year').first().click(); await see('.dl-month').first().waitFor(); await every('year'); await shut(); await roll(0); await tap('tab', '書架');
// 找：名字、作者都可以
await see('.dl-omni input').fill('宇多田'); await sleep(250); assert.equal(await see('.dl-bk').count(), 2); await tap('button', '清除');

// 一次改很多部，改錯一次復原
await tap('button', '更多', 260); await tap('menuitem', '選取'); await roll(560); const pick = ['百年孤寂', '鏈鋸人']; for (const t of pick) await see(`.dl-bk[aria-label^="${t}"]`).first().click(); await see('.so-bar', { hasText: '選了 2 部' }).waitFor(); await every('select'); await tap('button', '狀態'); await tap('button', '擱置'); await toast('2 部移到擱置'); await until('擱置', async () => (await works()).filter((w) => pick.includes(w.title)).every((w) => w.state === 'hold')); await undo(); await until('改回想看', async () => (await works()).filter((w) => pick.includes(w.title)).every((w) => w.state === 'want'));
// 長按：選單；刪掉、放回來
await quiet(); const bk = see('.dl-bk[aria-label^="百年孤寂"]').first(); await bk.scrollIntoViewIfNeeded(); const box = await bk.boundingBox(); await a.p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await a.p.mouse.down(); await sleep(620); await a.p.mouse.up(); await see('.so-menu').waitFor(); await tap('menuitem', '刪掉'); await toast('刪掉了'); await until('刪掉', async () => !(await works()).some((w) => w.title === '百年孤寂')); await undo(); await until('放回來', async () => (await works()).some((w) => w.id === id('百年'))); await see('.dl-bk[aria-label^="百年孤寂"]').first().waitFor();

// 一千部：畫面上只有看得到的那幾排，切換和找都不能卡
const many = Array.from({ length: 960 }, (_, i) => ({ id: crypto.randomUUID(), title: ['夜行', '長安', '星圖', '白鯨', '無人', '雨季', '紙飛機', '燈塔'][i % 8] + '第' + (i + 1) + '夜', kind: ['anime', 'manga', 'novel', 'series', 'film', 'game'][i % 6], state: ['done', 'want', 'done', 'hold'][i % 4], rating: 1 + (i % 10), finished: i % 4 === 0 ? day(i % 900) : undefined })); for (let i = 0; i < many.length; i += 200) await a.rpc('works_put', { p_items: many.slice(i, i + 200) });
await see('.so-bar', { hasText: String(WORKS.length + 960) + ' 部' }).waitFor({ timeout: 20000 }); await tap('radio', /^全部/); await tap('tab', '目錄', 700); assert.ok(await f().evaluate(() => document.querySelectorAll('.dl-line').length) < 120, '目錄只畫看得到的'); 
const slow = await f().evaluate(async () => { const b = [...document.querySelectorAll('.so-body')].at(-1), out = []; let last = performance.now(); for (let i = 0; i < 40; i++) { b.scrollTop += 700; await new Promise(requestAnimationFrame); const t = performance.now(); out.push(t - last); last = t; } return { mid: out.sort((x, y) => x - y)[20], left: document.querySelectorAll('.dl-line').length, at: b.scrollTop }; }); assert.ok(slow.at > 10000 && slow.left < 160, JSON.stringify(slow)); assert.ok(slow.mid < 90, '捲動一格的時間：' + slow.mid.toFixed(0) + 'ms');
await see('.dl-rail [role="slider"]').waitFor(); await every('thousand'); await tap('tab', '書架', 700); await roll(9000); assert.ok(await f().evaluate(() => document.querySelectorAll('.dl-bk').length) < 160); const t0 = Date.now(); await see('.dl-omni input').fill('燈塔第960'); await see('.dl-bk[aria-label^="燈塔第960夜"]').first().waitFor(); assert.ok(Date.now() - t0 < 2500, '找一部要馬上有');
assert.deepEqual(a.errors, []); void by; console.log('✓ 坑單的架上：三種看法、篩選、一次改很多、長按、刪掉放回、一千部（捲一格 ' + slow.mid.toFixed(0) + 'ms）'); await done();

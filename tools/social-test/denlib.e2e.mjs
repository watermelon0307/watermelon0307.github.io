// 坑單：從空的開始記一部、草稿、按一下多一集、一格又找又記；別台改的自己出現；朋友只看得到該看到的。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { hands, day } from './denlib-seed.mjs';
const a = await account('Haru'), b = await account('小雨'); await befriend(a, b); await open(a); const { f, see, by, visit, tap, toast, undo, back, every, quiet } = hands(a);
const works = async () => (await a.rpc('works')).works.filter((w) => !w.gone), one = async (t) => (await works()).find((w) => w.title === t), until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await sleep(150); } throw new Error('等不到：' + what); };

// 空的坑單：示範的書、一顆鍵、兩條搬家的路；底下還沒有找東西的那一格
await visit('library', '.dl-blank'); assert.equal(await see('.dl-omni').count(), 0); assert.equal(await see('.dl-blank .so-row').count(), 2); await every('empty');
// 寫到一半離開，再打開還在
await tap('button', '記一部'); await see('.dl-name').fill('葬送的芙莉蓮'); await by('textbox', '進度').fill('12'); await sleep(1100); await back(); await tap('button', '記一部'); assert.equal(await see('.dl-name').inputValue(), '葬送的芙莉蓮'); assert.equal(await by('textbox', '進度').inputValue(), '12');
await by('textbox', '總數').fill('28'); await every('form'); await tap('button', '放進坑單'); await toast('放進在看了'); assert.equal(await see('.dl-desk.one .dl-key-n').textContent(), '12'); await every('one');
await until('第一部送到伺服器', async () => (await one('葬送的芙莉蓮'))?.progress === 12);

// 按一下多一集；連按三下，復原回到按之前
const key = see('.dl-desk .dl-key'); for (let i = 0; i < 3; i++) { await key.click(); await sleep(130); } await toast('看到第 15 集'); assert.equal(await see('.dl-key-n').textContent(), '15'); await undo(); assert.equal(await see('.dl-key-n').textContent(), '12'); await sleep(1300); assert.equal((await one('葬送的芙莉蓮')).progress, 12, '復原也要送到伺服器');
await key.click(); await toast('看到第 13 集'); await until('多的那一集', async () => (await one('葬送的芙莉蓮')).progress === 13);

// 底下那一格：打「名字 集數」直接改；沒有的就是新的一部
const omni = see('.dl-omni input'); await omni.fill('芙莉蓮 20'); await see('.dl-quick', { hasText: '改成第 20 集' }).click(); await toast('記下了'); await until('改到二十集', async () => (await one('葬送的芙莉蓮')).progress === 20);
await omni.fill('迷宮飯 3/24'); await see('.dl-quick', { hasText: '記下《迷宮飯》' }).click(); await sleep(500); assert.equal(await see('.dl-name').inputValue(), '迷宮飯'); assert.equal(await by('textbox', '總數').inputValue(), '24'); await tap('button', '放進坑單'); await until('第二部', async () => (await one('迷宮飯'))?.total === 24); assert.equal(await see('.dl-desk article').count(), 2);
await omni.fill('沒有這部作品啦啦'); await see('.dl-none', { hasText: '坑單裡沒有' }).waitFor(); await tap('button', '清除');

// 別台（伺服器）加的、改的，不用重新整理就出現
const U = () => crypto.randomUUID(), ids = [U(), U(), U()]; await a.rpc('works_put', { p_items: [{ id: ids[0], title: '三體', kind: 'novel', state: 'done', rating: 9, finished: day(20) }, { id: ids[1], title: '只有我知道的事', kind: 'novel', state: 'doing', progress: 20, total: 300, unit: 'page', private: true }, { id: ids[2], title: '重慶森林', kind: 'film', state: 'want' }] });
await see('.dl-desk article', { hasText: '只有我知道的事' }).waitFor({ timeout: 15000 }); await see('.dl-bk[aria-label^="三體"]').first().waitFor(); await quiet();
// 頁數不能加一：問看到哪裡
await see('.dl-desk article', { hasText: '只有我知道的事' }).locator('.dl-key').click(); await by('textbox', '進度').fill('64'); await tap('button', '記下'); await until('改到 64 頁', async () => (await one('只有我知道的事')).progress === 64);

// 沒有網路也記得住：畫面照樣加，連上之後自己送
await quiet(); const fri = see('.dl-desk article', { hasText: '葬送的芙莉蓮' }); await a.ctx.setOffline(true); for (let i = 0; i < 2; i++) { await fri.locator('.dl-key').click(); await sleep(130); } assert.equal(await fri.locator('.dl-key-n').textContent(), '22'); await sleep(1400); assert.equal((await one('葬送的芙莉蓮')).progress, 20, '現在還送不出去'); await a.ctx.setOffline(false); await until('連上就送', async () => (await one('葬送的芙莉蓮')).progress === 22);

// 剛加就刪、刪了又放回來：還沒送出去的和送到一半的都一樣
const quick = await f().evaluate(async () => { const s = await import('./den/lib/store.mjs'), one = s.add({ title: '按錯的那一部', kind: 'film' }); await s.drop([one.id]); const gone = !s.get(one.id); await s.undrop([one.id]); const back = s.get(one.id)?.title, two = s.add({ title: '送到一半的', kind: 'film' }); await new Promise((r) => setTimeout(r, 90)); await s.drop([two.id]); return { gone, back }; });
assert.deepEqual(quick, { gone: true, back: '按錯的那一部' }); await until('放回來的存好', async () => !!(await one('按錯的那一部'))); await sleep(600); assert.equal(await one('送到一半的'), undefined);

// 朋友：看得到坑單，但不知道有那部不公開的；收起來之後就看不到
await b.rpc('works_put', { p_items: [{ id: U(), title: '葬送のフリーレン／葬送的芙莉蓮', alt: '葬送的芙莉蓮', kind: 'anime', state: 'doing', progress: 9, total: 28 }, { id: U(), title: '三體', kind: 'novel', state: 'done', rating: 8 }] });
await open(b); const B = hands(b); const fr = (await one('葬送的芙莉蓮')).id; await B.visit('work=' + fr, '.dl-their'); await B.tap('button', '更多', 260); await B.tap('menuitem', '看他的坑單', 700); await B.see('.dl-both').waitFor({ timeout: 15000 });
const text = await B.see('.dl-wide').last().innerText(); assert.match(text, /你們有 2 部一樣的坑/); assert.ok(text.includes('重慶森林')); assert.ok(!text.includes('只有我知道的事'), '不公開的那部連名字都不能出現'); assert.equal(await B.see('.dl-race').count(), 1); await B.every('friend');
await tap('button', '更多', 260); await tap('menuitem', /誰看得到/, 500); await tap('checkbox', /只有自己/, 200); await tap('button', '完成'); await toast('改好了'); await until('收起來', async () => (await a.rpc('works')).shelf.who === 'me');
await B.back(); await B.tap('button', '更多', 260); await B.tap('menuitem', '看他的坑單', 700); await B.see('.so-empty', { hasText: '現在看不到' }).waitFor(); assert.equal(await b.rpc('work', { p_id: fr }).then(() => '看得到', (e) => String(e.body?.message).slice(0, 14)), 'LINK_NOT_FOUND');
assert.deepEqual([a.errors, b.errors], [[], []]); console.log('✓ 坑單：空的、草稿、加一和復原、又找又記、別台同步、朋友看到的'); await done();

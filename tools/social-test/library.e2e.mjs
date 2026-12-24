// 坑單：建一份、加作品、數字跟著變、貼上的都是待確認、傳到聊天、對方看得到但看不到評分、加進自己的想看、收回就看不到、離線照樣能改、全新的裝置離線先寫的連上之後合成一份。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b), seed = { 'warmth.lang': 'zh-Hant' };
await open(a, { seed }); await open(b, { seed }); await a.nav('Profile.html#library'); const f = a.frame('Profile.html'), top = (fr, sel, o) => fr.locator('.so-view').last().locator(sel, o);
const three = async (fr) => (await top(fr, '.dn-three b').allInnerTexts()).map(Number), back = async (fr = f) => { await top(fr, '.so-bar > .so-ib').first().click(); await sleep(400); };
const menu = async (fr, x) => { await top(fr, '.so-bar-r .so-ib').last().click(); await fr.locator('.so-menu button', { hasText: x }).click(); await sleep(450); };

await f.locator('.dn-first').click(); await sleep(500);   // 空的坑單：直接開始加
for (const t of ['魔法少女小圓', '孤獨搖滾！']) { await top(f, '.so-find input').fill(t); await top(f, '.dn-plus').first().click(); await sleep(250); }
await top(f, '.so-chip', { hasText: '想看' }).click(); await top(f, '.so-find input').fill('自己打的作品'); await top(f, '.dn-plus').first().click(); await sleep(250); await top(f, '.so-foot .main').click(); await sleep(500);
await f.locator('.dn-hero').click(); await sleep(600); assert.deepEqual(await three(f), [2, 0, 1]); console.log('✓ 連續新增三部，數字由資料算出來');

await top(f, '.dn-row', { hasText: '魔法少女小圓' }).click(); await sleep(400); await top(f, '.dn-rate button').nth(3).click(); await sleep(200); await back();
await menu(f, '坑單設定'); await top(f, '.so-row', { hasText: '匯入' }).click(); await sleep(500); await top(f, '.rc-pad textarea').fill('1. 進撃の巨人\n《孤獨搖滾！》\n自己拍的短片'); await top(f, '.so-foot .main').click(); await sleep(400);
assert.match(await top(f, '.so-foot .main').innerText(), /2 部/); await top(f, '.so-foot .main').click(); await top(f, '.rc-new').waitFor(); await top(f, '.so-foot .main').click(); await sleep(700);
assert.deepEqual(await three(f), [2, 0, 1]); assert.ok(await top(f, '.dn-st', { hasText: '待確認' }).count() >= 2); await top(f, '.so-chip', { hasText: '全部' }).click(); console.log('✓ 貼上的只進待確認，沒有自己加進已看');

await menu(f, '傳到聊天'); await f.locator('.so-sheet .so-row', { hasText: '好友' }).first().click(); await sleep(1200); await f.locator('.so-sheet .so-row').first().click(); await f.locator('.so-sf .main').click(); await sleep(800);
await b.nav('Link.html#room=' + room); const g = b.frame('Link.html'); await g.locator('.ll-card').click({ timeout: 15000 }); await g.locator('.so-view .dn-three').waitFor(); assert.deepEqual(await three(g), [2, 0, 1]);
assert.equal(await top(g, '.dn-stars').count(), 0); assert.equal(await top(g, '.dn-st', { hasText: '待確認' }).count(), 0); console.log('✓ 好友從聊天卡片打開，看不到評分和待確認');
await top(g, '.dn-row', { hasText: '孤獨搖滾' }).click(); await sleep(400); await top(g, '.so-foot .main').click(); await sleep(600); await back(g); await menu(g, '和我對照'); await top(g, '.dn-vs', { hasText: '想看' }).waitFor(); console.log('✓ 加進自己的想看，對照找得到');

const id = await f.evaluate(async () => { const { den } = await import('/os/den/store.mjs'); await den.share(den.main().id, { see: 'me' }); return den.main().id; });
assert.equal(await g.evaluate(async (id) => { const { den } = await import('/os/den/store.mjs'); return den.open({ id }).catch((e) => e.code); }, id), null); console.log('✓ 收回之後對方打不開');
await a.ctx.setOffline(true); await top(f, '.dn-row', { hasText: '自己打的作品' }).click(); await sleep(350); await top(f, '.dn-states button', { hasText: '已看完' }).click(); await sleep(250); await back(); assert.deepEqual(await three(f), [3, 0, 0]); await a.ctx.setOffline(false);
assert.equal(await f.evaluate(async () => { const { den } = await import('/os/den/store.mjs'); for (let n = 0; n < 30 && (den.state !== 'ok' || den.waiting); n++) await new Promise((r) => setTimeout(r, 400)); return den.state; }), 'ok'); console.log('✓ 離線改的，連上線補同步');

// 全新的裝置（同一個帳號）：連不上的時候先加了兩部、開了周邊，連上之後和帳號裡本來的合成一份，兩邊的東西都在
const ok = (fr) => fr.evaluate(async () => { const { den } = await import('/os/den/store.mjs'); await den.sync(); for (let n = 0; n < 60 && (den.state !== 'ok' || den.waiting); n++) await new Promise((r) => setTimeout(r, 300)); await den.sync(); return den.state; });
const sum = (fr) => fr.evaluate(async () => { const { den } = await import('/os/den/store.mjs'); return { lists: den.lists().map((l) => l.title + ' ' + l.n).sort(), who: Object.fromEntries(den.items(null).map((i) => [i.title, i.state])) }; });
await f.evaluate(async () => { const { den, home } = await import('/os/den/made.mjs'), g = await home('goods'); await den.put({ list: g.id, title: '舊徽章', state: 'done' }); await den.putList({ kind: 'goods', title: '周邊收藏 2' }); await den.put({ list: den.main().id, title: '葬送的芙莉蓮', cat: 'anime', state: 'want', note: '朋友推薦' }); }); assert.equal(await ok(f), 'ok'); const had = await f.evaluate(async () => (await import('/os/den/store.mjs')).den.main().n);
const p = { ...a, nick: 'Haru 的平板' }; await open(p, { seed }); p.cut(true); await p.nav('Profile.html#library'); const t = p.frame('Profile.html'); await t.locator('.dn-first').click({ timeout: 15000 }); await sleep(500);
const add = async (x) => { await top(t, '.so-find input').fill(x); await top(t, '.dn-plus').first().click(); await sleep(250); }; await add('鬼滅之刃'); await add('葬送的芙莉蓮');
const old = await t.evaluate(async () => { const { den, home } = await import('/os/den/made.mjs'), g = await home('goods'); await den.put({ list: g.id, title: '離線買的', state: 'done' }); return [den.main().id, g.id]; });
p.cut(false); await t.evaluate(() => dispatchEvent(new Event('online'))); await sleep(400); assert.equal(await ok(t), 'ok'); await top(t, '.so-find input').fill('孤獨搖滾！'); await top(t, '.dn-st', { hasText: '已看完' }).waitFor(); await add('命運石之門');   // 新增那一頁一直開著：認得帳號裡本來有的，也能繼續加
let s = await sum(t); assert.deepEqual(s.lists, ['周邊收藏 2', '周邊收藏 2 0', '我的二次元坑單 ' + (had + 2)].sort(), JSON.stringify(s.lists));
assert.equal(s.who['鬼滅之刃'], 'done'); assert.equal(s.who['命運石之門'], 'done'); assert.equal(s.who['葬送的芙莉蓮'], 'done'); assert.ok(s.who['舊徽章'] && s.who['離線買的']);
await a.rpc('den_push', { p_lists: [], p_items: [{ id: crypto.randomUUID(), list: old[1], key: '', kt: 1000, born: 1000, v: { title: '晚到的', state: 'done' }, t: { title: 1000, state: 1000, list: 1000 } }] });   // 別台併掉之後才送進舊的那一份
await ok(t); assert.ok((await sum(t)).who['晚到的']); await ok(t); await ok(f); s = await sum(t); assert.deepEqual(await sum(f), s); console.log('✓ 新裝置離線先寫的：連上之後合成一份，兩邊的都在，開著的那一頁繼續用');
const many = await t.evaluate(async () => { const { den } = await import('/os/den/store.mjs'), l = await den.putList({ kind: 'manga', title: '搬過來的' }); await den.importItems(l.id, Array.from({ length: 1100 }, (_, i) => ({ title: '第 ' + (1001 + i) + ' 本', state: 'done' })), { ask: false }); return den.items(l.id).map((i) => i.title); });
assert.equal(many.length, 1100); assert.deepEqual(many, [...many].sort()); console.log('✓ 一次匯入一千多部，順序照原來那一份');
assert.deepEqual([a.errors, b.errors, p.errors], [[], [], []]); await done();

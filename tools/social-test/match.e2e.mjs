// 同好匹配與小遊戲：預設關、雙方都開才看得到、離開立刻消失、從匹配加好友；聊天室裡同一局成績並排、交換問卷兩邊都寫完才打開；成績卡；離線與封鎖。
import { strict as assert } from 'node:assert'; import { randomUUID } from 'node:crypto'; import { execFileSync } from 'node:child_process';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('小安'), b = await account('藍瀨'), c = await account('Akira');
// 同一個資料庫重跑時，上次的帳號還在匹配裡、作品又一樣，會排在前面：先請他們離開
if (process.env.DEV_DB) execFileSync('psql', ['-qAt', '-d', process.env.DEV_DB, '-c', 'update public.warmth_link_match_seats set on_ = false where on_'], { env: { PGHOST: '127.0.0.1', PGPORT: '55471', PGUSER: 'warmth', ...process.env } });
const WORKS = ['冰菓', '魔法少女小圓', '孤獨搖滾！', '葬送的芙莉蓮', '怪物', '迷宮飯', '鋼之鍊金術師', '蟲師', '來自深淵', '命運石之門'], stamp = (v, at) => Object.fromEntries(Object.keys(v).map((k) => [k, at]));
const shelf = async (who, names) => { const list = randomUUID(), at = Date.now() - 9000, lv = { title: '我的坑單', main: true }; await who.rpc('den_push', { p_lists: [{ id: list, kind: 'anime', v: lv, t: stamp(lv, at) }], p_items: names.map((t) => { const v = { title: t, state: 'done', topic: '奇幻', cat: 'anime' }; return { id: randomUUID(), list, key: 't:' + t + '@anime', kt: at, v, t: { ...stamp(v, at), list: at } }; }) }); return list; };
await shelf(a, WORKS); const list = await shelf(b, WORKS.slice(0, 8));
await b.rpc('match_set', { p_seat: { kinds: ['anime'], lists: [list], lines: { anime: '想找人一起重看冰菓', area: '台中', link: 'IG ranse_draws' }, show: ['nick', 'sign'] }, p_on: true });
await Promise.all([open(a), open(b)]); const tapIn = (at) => async (t, w = 350) => { await at().locator('button:visible', { hasText: t }).last().click(); await sleep(w); };

// 1. 匹配：預設關；自己沒開之前拿不到任何人；設定四步；翻開；打招呼送出好友申請
await a.nav('Profile.html#match'); let f = a.frame('Profile.html'); const tap = tapIn(() => f); await f.locator('button:visible', { hasText: '開始設定' }).waitFor();
assert.equal((await a.rpc('match')).on ?? false, false); await assert.rejects(() => a.rpc('match_draw', {}));
await tap('開始設定'); await tap('動漫'); for (let i = 0; i < 3; i++) await tap('下一步', 700);
// 地區、社交帳號：預設空的，自己填了才公開；寫成地址不給過
const own = (t) => f.locator('.mt-lines:visible label', { hasText: t }).locator('input'); assert.deepEqual([await own('地區').inputValue(), await own('社交帳號').inputValue()], ['', '']); await own('地區').fill('中正路三段'); await tap('加入匹配'); await f.locator('.so-toast', { hasText: '寫到縣市就好' }).waitFor(); assert.ok(!(await a.rpc('match')).on); await own('地區').fill('新北市');
await a.ctx.route(/rpc\/warmth_link_match$/, async (r) => { const x = await r.fetch().catch(() => null); await sleep(2500); await (x ? r.fulfill({ response: x }) : r.abort()).catch(() => {}); }); await tap('加入匹配', 1200); await tap('翻開今天的名片'); const card = f.locator('.mt-card', { hasText: '想找人一起重看冰菓' }); await card.waitFor({ timeout: 15000 }); await sleep(3000); assert.equal(await card.count(), 1, '晚回來的舊資料不能蓋掉剛翻開的名片'); await a.ctx.unroute(/rpc\/warmth_link_match$/);
{ const t = (await card.innerText()).replace(/\s+/g, ' '), at = ['都喜歡', '共同作品', '興趣類型', '共同入坑作品', '興趣相似度不代表真實的人際關係契合程度'].map((x) => t.indexOf(x)); assert.ok(at.every((x, i) => x >= 0 && (!i || x > at[i - 1])), '卡片的順序：' + t); assert.match(t, /地區 台中 社交帳號 IG ranse_draws/); const r = await a.rpc('match'), keys = []; assert.deepEqual([r.me.area, 'link' in r.me], ['新北市', false]); JSON.stringify(r, (k, x) => (keys.push(k), x)); assert.ok(r.deck.length); assert.ok(!JSON.stringify(r).includes(b.me.id), '匹配不該給帳號編號'); for (const x of ['uid', 'code', 'phone', 'tel', 'email', 'place', 'city', 'geo', 'lat', 'lng']) assert.ok(!keys.includes(x), '匹配不該給：' + x); }
await b.rpc('match_leave', {}); await card.waitFor({ state: 'detached', timeout: 15000 }).catch(async () => assert.equal(await card.count(), 0)); assert.equal((await a.rpc('match')).deck.length, 0);
await b.rpc('match_set', { p_seat: {}, p_on: true }); await a.nav('Home.dc.html'); await a.nav('Profile.html#match'); f = a.frame('Profile.html'); await f.locator('.mt-card').first().waitFor();
await tap('打招呼'); await f.locator('textarea:visible').fill('冰菓我也重看過三次'); await tap('送出申請', 1200); const got = (await b.rpc('requests')).incoming.find((x) => x.note === '冰菓我也重看過三次'); assert.ok(got); assert.equal(got.source.by, 'match'); 
// 設定頁看得到自己公開了什麼；清空就收回
await f.locator('[aria-label="匹配設定"]:visible').click(); await f.locator('.mt-card.own .mt-more', { hasText: '新北市' }).waitFor(); await f.locator('.so-row:visible', { hasText: '給對方看的' }).click(); await own('地區').fill(''); await tap('儲存', 900); await f.locator('.mt-card.own:visible').waitFor(); assert.ok(!(await f.locator('.mt-card.own').innerText()).includes('新北市')); assert.ok(!('area' in (await a.rpc('match')).me));
console.log('✓ 匹配：預設關、離開立刻消失、打招呼送到好友申請；地區與社交帳號自己填了才公開');

// 2. 聊天室的同一局：各玩各的，成績並排；沒玩之前看不到分數
const room = await befriend(a, c); await open(c); for (const x of [a, c]) await x.nav('Mini.html#room=' + room + '&app=arcade'); const A = () => a.frame('Mini.html'), C = () => c.frame('Mini.html'), ta = tapIn(A), tc = tapIn(C); await A().locator('.am-games').waitFor();
const finish = async (F) => { for (let i = 0; i < 80 && await F.locator('.ar-opts:visible').count(); i++) { const n = F.locator('.so-foot button.main:visible'); if (await n.count()) await n.click().catch(() => {}); else await F.locator('.ar-opts:visible button').first().click({ timeout: 900 }).catch(() => {}); await sleep(120); } };
await ta('剪影猜角色', 900); await finish(A()); await A().locator('.am-board b:visible').first().waitFor(); await C().locator('.am-now').waitFor(); assert.ok((await C().locator('.am-now').innerText()).includes('玩過了')); assert.equal(await C().locator('.am-board b').count(), 0);
const q = (await a.rpc('mini', { p_room: room, p_app: 'arcade', p_since: 0 })).items.find((x) => x.kind === 'round'); assert.ok(q.data.seed); await tc('開始', 900); await finish(C()); await A().locator('.am-board b:visible').nth(1).waitFor({ timeout: 15000 }); assert.equal(await A().locator('.am-board b:visible').count(), 2); console.log('✓ 同一局各玩各的，成績並排');

// 3. 猜番：從共同坑單照規則出題
await a.rpc('club_share', { p_room: room, p_put: WORKS.slice(0, 5).map((t) => ({ k: 't:' + t + '@anime', t, c: 'anime', s: 'done' })) });
await A().locator('[aria-label="返回"]').last().click(); await sleep(500); await ta('猜番', 300); await A().locator('.ar-riddle').waitFor(); const g = (await a.rpc('mini', { p_room: room, p_app: 'arcade', p_since: 0 })).items.find((x) => x.data.qs); assert.equal(g.data.qs.length, 5); for (const x of g.data.qs) assert.ok([x.title, ...x.alt].some((t) => WORKS.includes(t)) && x.clues.length >= 4); console.log('✓ 猜番的題目來自共同坑單'); await A().locator('[aria-label="返回"]').last().click(); await sleep(400); const out = A().locator('.so-sheet button:visible', { hasText: '離開' }); if (await out.count()) await out.click(); await A().locator('.am-games:visible').waitFor();

// 4. 交換問卷：各挑五題；一邊寫完時另一邊拿不到內容；都寫完才打開
await A().locator('.so-row:visible', { hasText: '各挑五題給對方' }).click(); await A().locator('.am-own input').waitFor(); await A().locator('.am-own input').fill('你最近在聽什麼？'); await A().locator('.am-own [aria-label="加入"]').click(); await ta('隨機補滿'); await ta('送出', 1200);
await C().locator('[aria-label="返回"]').last().click(); await C().locator('.so-row:visible', { hasText: '等你挑題' }).click(); await sleep(500); await tc('挑五題回給', 600); await tc('隨機補滿'); await tc('送出', 1200);
const write = async (F, t) => { await F().locator('.am-write textarea').first().waitFor(); assert.equal(await F().locator('.am-write textarea').count(), 5); for (let i = 0; i < 5; i++) await F().locator('.am-write textarea').nth(i).fill(t + i); await tapIn(F)('交出去', 900); };
await write(C, 'Akira 的答案'); const seen = (await a.rpc('mini', { p_room: room, p_app: 'arcade', p_since: 0 })).items.find((x) => x.kind === 'reply'); assert.ok(seen); assert.ok(!JSON.stringify(seen).includes('的答案')); await write(A, '小安的答案'); for (const F of [A, C]) await F().waitForFunction(() => { const t = document.querySelector('#stage').innerText; return t.includes('Akira 的答案0') && t.includes('小安的答案4'); }, null, { timeout: 15000 }); console.log('✓ 交換問卷：兩邊都寫完才打開');

// 5. 封鎖之後不能再開局；自己玩的小遊戲離線也能玩
await c.rpc('block', { p_user: a.me.id }); await assert.rejects(() => a.rpc('mini_put', { p_room: room, p_app: 'arcade', p_kind: 'round', p_id: randomUUID(), p_item: { title: 'x', data: { g: 'years', seed: '1' } }, p_ver: null }));
await a.p.reload(); await a.nav('Home.dc.html'); await a.nav('Mini.html#room=' + room + '&app=arcade'); await A().locator('.am-now:visible').waitFor({ timeout: 15000 }); assert.equal(await A().locator('.am-games:visible').count(), 0); await sleep(200); if (process.env.SHOT) await a.p.screenshot({ path: process.env.SHOT });
await a.nav('Profile.html#arcade'); f = a.frame('Profile.html'); await f.locator('.ar-games').waitFor(); await a.ctx.setOffline(true); await tap('年代挑戰', 900); assert.ok(await f.locator('.ar-years:visible').count()); await a.ctx.setOffline(false); console.log('✓ 封鎖後鎖住、離線能自己玩');
assert.deepEqual([a.errors, b.errors, c.errors], [[], [], []]);

// 6. 一台新裝置：坑單還在同步就點猜謎，照樣選得到「我的坑單」；百題寫幾題就有興趣報告，發到朋友圈
await a.ctx.close(); await open(a); await a.nav('Profile.html#arcade'); f = a.frame('Profile.html'); await f.locator('.ar-games .g-riddle').click(); await f.locator('.so-sheet .so-row', { hasText: '我的坑單' }).click(); await f.locator('.ar-riddle').waitFor(); console.log('✓ 新裝置第一次猜謎就能用自己的坑單');
await f.locator('[aria-label="返回"]:visible').last().click(); await sleep(600); { const x = f.locator('.so-sheet button:visible', { hasText: '離開' }); if (await x.count()) await x.click(); } await f.locator('.ar-games .g-hundred').click(); await f.locator('.ar-index textarea').waitFor(); await f.locator('[aria-label="全部題目"]').click(); await f.locator('.so-sheet .so-row', { hasText: '看過的' }).click(); await sleep(400); for (const t of ['葬送的芙莉蓮', '鋼之鍊金術師']) { await f.locator('.ar-index textarea').fill(t); await tap('下一題', 400); } await tap('看報告', 700);
assert.match((await f.locator('.ar-rep .sum').innerText()).replace(/\s+/g, ' '), /題材 .*奇幻.*第一名 葬送的芙莉蓮、鋼之鍊金術師.*提到/); await f.locator('[aria-label="分享"]:visible').last().click(); await f.locator('.so-sheet .so-row', { hasText: '發到朋友圈' }).click(); await f.locator('.mc-go').waitFor({ timeout: 20000 }); assert.equal(await f.locator('input:visible').count(), 0, 'App 算的成績不能改'); await f.locator('.mc-go').click(); await f.locator('.mc-go').waitFor({ state: 'detached', timeout: 20000 });
const mine = (await a.rpc('moments', { p_who: a.me.id })).list[0]; assert.equal(mine.type, 'game'); assert.equal(mine.data.game, '百題問答'); assert.equal(mine.data.score, '2'); assert.equal(mine.media.length, 1); assert.match(mine.data.note, /奇幻/); console.log('✓ 百題的興趣報告，發到朋友圈');
assert.deepEqual(a.errors, []); await done(); process.exit(0);   // 無頭瀏覽器關完偶爾會拖好幾分鐘才真的結束

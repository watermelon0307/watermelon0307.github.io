// 坑單和別的畫面接起來的地方：發動態帶著作品、放進清單、喜歡的角色；朋友在聊天室點開名片、從主頁走進書架；沒加好友的人從分享連結進來。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { hands, seed } from './denlib-seed.mjs';
const a = await account('Haru'), b = await account('小雨'), c = await account('藍瀨'), room = await befriend(a, b), open_ = await a.rpc('moment_doors', { p_open: [b.me.id] }), list = await seed(a), id = (t) => list.find((w) => w.title.startsWith(t)).id, F = id('葬送'), L = crypto.randomUUID();
await b.rpc('works_put', { p_items: [{ id: crypto.randomUUID(), title: '葬送的芙莉蓮', kind: 'anime', state: 'doing', progress: 20, total: 28 }, { id: crypto.randomUUID(), title: '三體', kind: 'novel', state: 'done' }] });
await a.rpc('list_save', { p_id: L, p_list: { title: '入坑指南', items: [] } }); await a.rpc('list_add', { p_id: L, p_works: [id('三體'), id('排球')] }); const { code } = await a.rpc('list_link', { p_id: L, p_on: true });
void open_;   // 預設不讓對方看我的動態，要先打開
const until = async (what, fn) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await sleep(150); } throw new Error('等不到：' + what); };
await open(a); const { see, by, visit, tap, toast, undo, quiet } = hands(a);

// 發動態：編輯器裡已經放好這部作品，發出去朋友的動態牆上就有
await visit('work=' + F, '.dl-work'); await tap('button', '分享', 260); await tap('menuitem', '發動態', 900); await see('.so-linkcard', { hasText: '葬送的芙莉蓮' }).waitFor({ timeout: 12000 }); await see('.so-view textarea').last().fill('終於開始補了'); await tap('button', '發布', 900);
await until('朋友看得到這一則', async () => { const m = (await b.rpc('moments')).posts?.find((x) => JSON.stringify(x).includes(F)); return m && JSON.stringify(m).includes('葬送的芙莉蓮'); });
// 放進清單；喜歡的角色
await a.nav('Profile.html#den'); await visit('work=' + F, '.dl-work'); await tap('button', '分享', 260); await tap('menuitem', '放進清單', 600); await see('.so-sheet .so-row', { hasText: '入坑指南' }).click(); await toast('放進「入坑指南」了'); assert.equal((await a.rpc('lists')).lists[0].n, 3); await quiet();
await tap('button', '改喜歡的角色', 500); for (const n of ['芙莉蓮', '費倫', '修塔爾克']) await tap('button', '拿掉 ' + n, 200); await see('.so-sheet input').fill('費倫'); await tap('button', '加上', 200); await see('.so-sheet input').fill('修塔爾克'); await tap('button', '好了', 600); await until('角色存好', async () => (await a.rpc('work', { p_id: F })).work.roles?.map((r) => r.name).join() === '費倫,修塔爾克');
// 只有自己看得到的：推薦和發動態都先說一聲，不會白選一輪
await visit('work=' + id('只有我'), '.dl-lock'); await tap('button', '推薦', 200); await toast('只有你看得到'); assert.equal(await see('.so-sheet').count(), 0);

// 朋友：聊天室裡的名片點開是這一部；主頁上看得到坑單那一塊，「全部」走進書架
await a.rpc('send', { p_room: room, p_kind: 'card', p_body: '', p_meta: { card: { t: 'work', id: F } }, p_client_id: crypto.randomUUID() }); const card = (await b.rpc('messages', { p_room: room })).messages.at(-1).meta.card; assert.deepEqual([card.t, card.title, card.kind], ['work', '葬送的芙莉蓮', 'anime']);
await open(b); const B = hands(b), C = hands(b, 'Link.html'); await b.nav('Link.html#room=' + room); await C.see('.lk-minicard', { hasText: '葬送的芙莉蓮' }).last().click(); await C.see('.dl-their').waitFor({ timeout: 12000 }); assert.match(await C.see('.dl-work').innerText(), /費倫/);
await B.visit('u=' + a.me.id, '.dl-home', 900); assert.equal(await B.see('.dl-home').innerText().then((t) => t.includes('只有我知道的事')), false); await B.see('.dl-home').scrollIntoViewIfNeeded(); await b.shot('denlib-homeblock-390-mist'); await B.see('.dl-home-b button').first().click(); await B.see('.dl-their').waitFor(); await B.back();
await B.see('section, .hm-b, .so-sec', { has: B.see('.dl-home') }).last().getByRole('button', { name: /全部/ }).click(); await B.see('.dl-both').waitFor({ timeout: 12000 }); assert.match(await B.see('.dl-both').innerText(), /2\s*部一樣的坑/);

// 沒加好友的人：從分享連結進來，看得到清單，看不到作品裡面
await open(c); const S = hands(c, 'Social.html'); await c.nav('Social.html#list=' + code); await S.see('.dl-ov').waitFor({ timeout: 15000 }); assert.equal(await S.see('.dl-it').count(), 3); await S.see('.dl-it button').first().click(); await S.see('.so-sheet').waitFor(); assert.equal(await c.rpc('work', { p_id: F }).then(() => '看得到', (e) => String(e.body?.message).slice(0, 14)), 'LINK_NOT_FOUND');
assert.deepEqual([a.errors, b.errors, c.errors], [[], [], []]); void by; void undo; console.log('✓ 接起來的地方：發動態、放進清單、角色、聊天室的名片、主頁那一塊、分享連結'); await done();

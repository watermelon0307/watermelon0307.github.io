// 自我介紹卡，從頭到尾：做一張、傳給好友、好友打開收藏、我改了他的跟著變、刪掉只剩名字、復原又回來；連結給不認識的人看，加好友記得是從名片來的。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { wait } from './cards-lib.mjs';
const P = 'Profile.html', L = 'Link.html', S = 'Social.html', ok = (t) => console.log('✓ ' + t);
const a = await account('藍瀨'), b = await account('Haru'), c = await account('阿澄'), room = await befriend(a, b);
await open(a); await open(b, { reduced: true }); const f = () => a.frame(P), top = (g) => g.locator('.so-view').last(), sheet = (g) => g.locator('.so-sheet').last();
const until = async (g, fn, arg, why) => { await g.waitForFunction(fn, arg, { timeout: 15000 }).catch(() => { throw new Error('等不到：' + why); }); };

// ---------- 做第一張：點卡片上的字就能改，版型和顏色馬上換 ----------
await a.nav(P + '#cards'); await wait(f(), '.pc-start'); assert.equal(await f().locator('.pc-start:visible').count(), 9, '九種用途');
await f().locator('.pc-start', { hasText: '追番看劇' }).click(); await wait(f(), '.pc-ed-d .pc-obi'); await sleep(300); await top(f()).locator('[aria-label="返回"]').click(); await wait(f(), '.pc-start'); await sleep(300);
assert.equal((await a.rpc('cards')).cards.length, 0, '什麼都沒改就離開，不留下空的一張');
await f().locator('.pc-start', { hasText: '追番看劇' }).click(); await wait(f(), '.pc-ed-d .pc-obi');
await f().locator('.pc-ed-d [data-part="title"]').first().click(); await sheet(f()).locator('[data-w="title"] input').fill('藍瀨同學'); await until(f(), () => document.querySelector('.pc-ed-d .pc-art').textContent.includes('藍瀨同學'), null, '卡片上的名字跟著變');
await sheet(f()).locator('[data-w="line"] textarea').fill('把喜歡的片段反覆看很多遍的人'); await sheet(f()).locator('[aria-label="關閉"]').click(); await sleep(400);
await f().locator('.pc-ed-t [role=tab]', { hasText: '內容' }).click(); await f().locator('.pc-li.f', { hasText: '正在追' }).locator('button').first().click(); await sleep(400);
const box = sheet(f()).locator('input'); await box.nth(0).fill('葬送的芙莉蓮'); await box.nth(1).fill('18'); await box.nth(2).fill('28'); await sheet(f()).locator('[aria-label="關閉"]').click(); await until(f(), () => /葬送的芙莉蓮/.test(document.querySelector('.pc-ed-d .pc-art').textContent), null, '進度印上去');
await f().locator('.pc-ed-t [role=tab]', { hasText: '樣式' }).click(); await f().locator('.pc-tpl', { hasText: '票根' }).click(); await wait(f(), '.pc-ed-d .pc-ticket'); await f().locator('.pc-ink').nth(2).click(); await sleep(200);
await top(f()).locator('.so-tb', { hasText: '完成' }).click(); await wait(f(), '.pc-leaf .pc-ticket');
let mine = (await a.rpc('cards')).cards; assert.equal(mine.length, 1); let x = mine[0]; assert.deepEqual([x.title, x.line, x.template, x.main, x.who], ['藍瀨同學', '把喜歡的片段反覆看很多遍的人', 'ticket', true, 'friends']); assert.notEqual(x.ink, 'red'); assert.deepEqual(x.fields.find((y) => y.k === 'bar').v, { t: '葬送的芙莉蓮', n: 18, of: 28, u: '集' });
ok('做一張：選用途、點字就改、換版型和顏色、沒有儲存鈕也存好了；沒改就離開不留空的');

// ---------- 傳給好友 → 他打開、收藏、寫備註 ----------
await top(f()).locator('.so-foot .main').click(); await sleep(500); await f().locator('.pc-act', { hasText: '傳給好友' }).click(); await sheet(f()).locator('.so-row', { hasText: 'Haru' }).click(); await sheet(f()).locator('.main').click(); await until(f(), () => /傳給「/.test(document.querySelector('.so-toast')?.textContent), null, '傳出去的提示');
await b.nav(L + '#room=' + room); const g = b.frame(L); await wait(g, '.pc-msg .pc-ticket'); assert.match(await g.locator('.pc-msg').innerText(), /藍瀨同學/, '聊天室裡是真的那一張縮小'); await sleep(500);
await g.locator('.pc-msg').click(); await wait(g, '.pc-see .pc-ticket'); assert.equal(await g.locator('.pc-see').getByText('被收藏').count(), 0, '收藏次數只有本人看得到');
await g.locator('[aria-label="收進名片夾"]').click(); await g.locator('.so-toast button', { hasText: '寫備註' }).click(); await sheet(g).locator('textarea').fill('線下展認識的'); await sheet(g).locator('input').last().fill('同好'); await sheet(g).locator('.main').click(); await sleep(700);
let k = await b.rpc('kept'); assert.deepEqual([k.total, k.cards[0].note, k.cards[0].folder, k.cards[0].card.title], [1, '線下展認識的', '同好', '藍瀨同學']);
ok('傳到聊天室，好友點開、收進名片夾、寫備註和資料夾');

// ---------- 我改了，他的跟著變；我刪掉，他只剩名字；我復原，他又看得到 ----------
await b.nav(P + '#kept'); const q = b.frame(P); await wait(q, '.pc-k .pc-ticket'); assert.match(await q.locator('.pc-k').innerText(), /線下展認識的/);
await sheet(f()).locator('[aria-label="關閉"]').click().catch(() => {}); await sleep(400); assert.equal((await a.rpc('card', { p_id: x.id })).card.keeps, 1);
await top(f()).locator('.so-foot button', { hasText: '編輯' }).click(); await wait(f(), '.pc-ed-d .pc-ticket'); await sleep(300); await f().locator('.pc-ed-d [data-part="title"]').first().click(); await sheet(f()).locator('[data-w="title"] input').fill('藍瀨改名了'); await sheet(f()).locator('[aria-label="關閉"]').click(); await sleep(400); await top(f()).locator('.so-tb', { hasText: '完成' }).click();
await until(q, () => /藍瀨改名了/.test(document.querySelector('.pc-k .pc-art')?.textContent), null, '收藏的那一張跟著變'); await wait(f(), '.pc-leaf'); await sleep(400);
await top(f()).locator('[aria-label="更多"]').click(); await f().locator('.so-menu button', { hasText: '刪除' }).click(); await until(q, () => document.querySelector('.pc-k.gone')?.textContent.includes('已收回'), null, '收回之後只剩名字'); assert.equal(await q.locator('.pc-k .pc-art').count(), 0); assert.match(await q.locator('.pc-k.gone').innerText(), /藍瀨/);
await f().locator('.so-toast button', { hasText: '復原' }).click(); await until(q, () => !!document.querySelector('.pc-k:not(.gone) .pc-ticket'), null, '復原之後又看得到'); assert.equal((await b.rpc('kept')).cards[0].note, '線下展認識的', '備註還在');
ok('我改了他的跟著變，刪掉他只剩名字，復原又回來');

// ---------- 連結：不認識的人打得開、加好友、關掉代碼 ----------
await wait(f(), '.pc-leaf'); await sleep(400); await top(f()).locator('.so-foot .main').click(); await sleep(500); await f().locator('.pc-act', { hasText: '複製連結' }).click(); await sleep(300); await sheet(f()).locator('.main', { hasText: '產生連結' }).click(); await until(f(), () => /連結複製好了/.test(document.querySelector('.so-toast')?.textContent), null, '連結複製好了');
const link = await a.p.evaluate(() => navigator.clipboard.readText()); x = (await a.rpc('cards')).cards[0]; assert.match(x.code, /^[2-9A-HJ-NP-Z]{12}$/); assert.equal(x.who, 'all'); assert.ok(link.endsWith('index.html?yw_open=/link/social/card=' + x.code), link);
await a.ctx.close(); await open(c); await c.p.goto(link); await c.p.waitForSelector('iframe[src*="' + S + '"]', { timeout: 30000 }); const s = () => c.frame(S); await wait(s(), '.pc-see .pc-ticket'); assert.match(await s().locator('.pc-see').innerText(), /藍瀨改名了/);
await s().locator('.pc-flip').click(); await wait(s(), '.pc-back'); await sleep(500);
await s().locator('.so-foot .main', { hasText: '加好友' }).click(); await sleep(400); await sheet(s()).locator('textarea').fill('看到你的名片，也在追芙莉蓮'); await sheet(s()).locator('.main').click(); await s().locator('.so-foot button', { hasText: '收回申請' }).waitFor({ timeout: 10000 });
const ask = (await a.rpc('requests')).incoming.find((r) => r.from.id === c.me.id); assert.equal(ask.note, '看到你的名片，也在追芙莉蓮'); assert.equal(ask.source.by, 'card', '記得是從名片來的');
await a.rpc('card_save', { p_id: x.id, p_data: { who: 'friends' } }); await s().evaluate(async (code) => { const { stageOf } = await import('./social/kit.mjs'), { go } = await import('./social/go.mjs'); go(stageOf(document.querySelector('.so-in')), 'card', { code }); }, x.code); await s().locator('.so-view').last().getByText('看不到這張名片').waitFor({ timeout: 10000 });
ok('連結給不認識的人看，翻到背面有二維碼，加好友記得是從名片來的；改成好友就打不開了');
assert.deepEqual([a.errors, b.errors, c.errors], [[], [], []]); console.log('自我介紹卡 e2e 全部通過'); await done();

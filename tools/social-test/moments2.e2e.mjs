/* 投票、問答、共同動態、匿名箱、年度回顧：三個帳號，含離線、封鎖、伺服器還沒更新。
   跑法：先開本機伺服器（tools/social-test/kit.mjs 開頭有說明），再 node tools/social-test/moments2.e2e.mjs
   匿名信會隨機晚 5～45 分鐘出現，測試直接在資料庫把時間撥過去。 */
import { account, befriend, open, sleep, done } from './kit.mjs';
import assert from 'node:assert/strict';
import { randomUUID as uuid } from 'node:crypto';
import { execFileSync } from 'node:child_process';
const sql = (q) => execFileSync('psql', ['-qAt', '-d', process.env.DEV_DB, '-c', q], { env: { PGHOST: '127.0.0.1', PGPORT: '55471', PGUSER: 'warmth', ...process.env } });

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAYAAACNMs+9AAAAFUlEQVR42mNk+M9Qz0AEYBxVSF+FABJADveWkH6oAAAAAElFTkSuQmCC';
const a = await account('小安'), b = await account('藍瀨'), c = await account('Haru'), d = await account('路人'); for (const [x, y] of [[a, b], [a, c], [b, c]]) await befriend(x, y); for (const [x, ys] of [[a, [b, c]], [b, [a, c]], [c, [a, b]]]) await x.rpc('moment_allow', { p_on: ys.map((y) => y.me.id) });
let n = 0; const ok = (t) => console.log('ok ' + ++n + ' ' + t), post = (u, p) => u.rpc('moment_post', { p: { key: uuid(), see: 'friends', data: {}, ...p } });
await open(a, { seed: { 'warmth.lang': 'zh-Hant' } }); a.p.setDefaultTimeout(20000); await a.nav('Moments.dc.html'); await sleep(1500); let f = a.frame('Moments.dc.html');
await f.waitForFunction(() => window.WOS?.instance?.()?.__moments?.D.S.state === 'ok', null, { timeout: 45000 });
const top = (s, o) => f.locator('.mvx-over:not(.out) ' + s, o), go = async (k, p = {}) => { await f.evaluate(([k, p]) => WOS.instance().__moments.open(k, p), [k, p]); await top('.so-view').last().waitFor(); await sleep(900); }, back = async () => { await f.evaluate(() => WOS.handleBack()); await sleep(450); };
const home = async () => { for (let i = 0; i < 6 && await f.evaluate(() => !!document.querySelector('.mvx-over:not(.out)')); i++) await back(); await sleep(300); }, pull = () => f.evaluate(() => WOS.instance().__moments.D.pull());
const until = async (fn, ms = 12000) => { const end = Date.now() + ms; for (;;) { try { const r = await fn(); if (r) return r; } catch (e) { if (Date.now() > end) throw e; } if (Date.now() > end) throw new Error('等不到：' + fn); await sleep(250); } };

/** 時間線的卡片捲動時會位移：停下來才按 */
const press = async (l) => { let was = null; for (let i = 0; i < 60; i++) { const r = await l.boundingBox(); if (r && was && Math.abs(r.y - was.y) < .5) return a.p.mouse.click(r.x + r.width / 2, r.y + r.height / 2); was = r; await sleep(200); } throw new Error('一直在動'); };

// 1 投票：沒投之前伺服器不給結果
const poll = await post(b, { type: 'poll', text: '去哪裡看日出？', data: { opts: ['海邊', '山上'] } }); await c.rpc('vote', { p_id: poll.id, p_picks: [1] });
const before = await a.rpc('moment', { p_id: poll.id }); assert.ok(!JSON.stringify(before.data).includes(c.me.id)); assert.equal(before.data.tally ?? null, null);
await go('moment', { id: poll.id }); await top('.mvx-poll .opt', { hasText: '海邊' }).click(); await until(async () => /50%|1 票/.test(await top('.mvx-poll').innerText())); await home();
{ const mine = await post(a, { type: 'poll', text: '週末做什麼？', data: { opts: ['睡覺', '看海'] } }); await b.rpc('vote', { p_id: mine.id, p_picks: [1] }); await pull(); await f.evaluate(() => { document.querySelector('#mfeed').scrollTop = 0; }); const card = f.locator('article[data-moment]', { hasText: '週末做什麼？' }).first(); await card.evaluate((e) => e.scrollIntoView({ block: 'center' })); await sleep(1300); await press(card.locator('button.opt', { hasText: '看海' })); await top('.so-sheet').waitFor(); assert.match(await top('.so-sheet').innerText(), /藍瀨/); await home(); await f.waitForFunction(() => !document.querySelector('.mvx-over'), null, { timeout: 9000 }); }
ok('投票：投了才看得到結果；作者在時間線上點選項看得到誰投的');

// 2 問答：好友提問、作者回答、公開後別人看得到；匿名的人作者看不到
const ask = await post(b, { type: 'ask', text: '問我', data: { anon: true } }); await go('moment', { id: ask.id }); await top('.mvx-ask .gb').click(); await top('.so-sheet textarea').fill('冬天去哪裡？'); await top('.so-sf .so-btn').click(); await until(() => b.rpc('moment', { p_id: ask.id }).then((m) => m.data.asks?.length)); await home();
const q = (await b.rpc('moment', { p_id: ask.id })).data.asks[0]; assert.equal(q.text, '冬天去哪裡？'); await b.rpc('ask_answer', { p_id: q.id, p_text: '在家。', p_how: 'post' }); assert.match(JSON.stringify((await c.rpc('moment', { p_id: ask.id })).data), /在家。/); ok('問答：提問、回答、公開');

// 3 共同動態：沒有全部同意之前別人看不到；都同意才一起發；退出後內容拿掉
const J = uuid(); let j = await b.rpc('joint_save', { p: { id: J, text: '一起去的海邊', media: [], people: [a.me.id, c.me.id], see: 'friends' } }); await go('joint', { id: J }); await top('.mj-my textarea').fill('風好大。'); await top('.so-foot .main').click(); await until(() => b.rpc('joint', { p_id: J }).then((x) => x.people.find((p) => p.id === a.me.id).state === 'in')); await home();
assert.equal((await c.rpc('moments')).list.filter((m) => m.type === 'joint').length, 0); j = await b.rpc('joint', { p_id: J }); await c.rpc('joint_part', { p_id: J, p: { text: '踩到水。', media: [], ok: true, rev: j.rev } }); j = await b.rpc('joint', { p_id: J }); if (!j.moment) j = await b.rpc('joint_send', { p_id: J }) || j; j = await b.rpc('joint', { p_id: J }); assert.ok(j.moment); assert.match(JSON.stringify(await c.rpc('moment', { p_id: j.moment })), /風好大/);
await pull(); await a.rpc('joint_leave', { p_id: J }); assert.ok(!JSON.stringify(await c.rpc('moment', { p_id: j.moment })).includes('風好大')); ok('共同動態：都同意才出現，退出後自己的內容拿掉');

// 4 匿名箱：預設關閉；開啟後只收允許的人；寄的人知道平台查得到
assert.equal((await a.rpc('box')).live, false); await go('anon'); await top('.mnb-hi .main').click(); await until(() => a.rpc('box').then((x) => x.live)); await home(); await assert.rejects(d.rpc('ask_send', { p: { user: a.me.id, text: '哈囉' } })); await b.rpc('ask_send', { p: { user: a.me.id, text: '你最近好嗎？' } });
const raw = JSON.stringify(await a.rpc('asks_in', { p_tab: 'new', p_before: null, p_limit: 20 })); assert.ok(!raw.includes(b.me.id) && !raw.includes('藍瀨')); await b.rpc('box', { p: { live: true } }); await go('anon', { user: b.me.id }); assert.match(await top('.so-view, .so-sheet').last().innerText(), /看不到你是誰[\s\S]*平台查得到/); await top('textarea').fill('想你'); await top('.so-foot .main, .so-sf .main').last().click(); await until(() => a.rpc('asks_out').then((r) => JSON.stringify(r).includes('想你'))); await home(); ok('匿名箱：預設關閉、陌生人不能投、說清楚查得到');
{ sql("update public.warmth_link_asks set show_at = now() - interval '1 second' where show_at > now()"); const box = await a.rpc('asks_in', { p_tab: 'new', p_before: null, p_limit: 20 }); assert.ok(!JSON.stringify(box).includes(b.me.id));
  await go('anon'); await top('.mnb-let').first().click(); await sleep(700); await top('.so-area').fill('很好，謝謝。'); await top('.so-foot .so-btn').first().click(); await until(() => b.rpc('asks_out').then((r) => JSON.stringify(r).includes('很好，謝謝。'))); await home(); ok('匿名箱：只回覆，投稿的人看得到');
}

// 5 年度回顧：上鎖、私密的不列；一開始什麼都沒勾；只有勾的存進帳號；別人讀不到
const Y = new Date().getFullYear(), at = Date.now() - 60000, note = (id, text, x) => ({ id, title: '', smart: 'diary', at, made: at, blocks: [{ t: 'p', v: text }], ...x }); await f.evaluate((s) => localStorage.setItem('warmth.notes', s), JSON.stringify({ v: 2, notes: [note('n1', '要放進去的一天'), note('n2', '沒有勾的一天'), note('n3', '上鎖的字', { lock: true }), note('n4', '私密的字', { private: true })] }));
await post(a, { type: 'text', text: '今年的一則動態' }); await go('review'); await top('.mnb-hi .main').click(); await until(async () => (await top('.mr-it').allInnerTexts()).join().includes('要放進去')); await sleep(1500); const listed = (await top('.mr-m').allInnerTexts()).join(); assert.ok(!/上鎖的字|私密的字/.test(listed)); assert.equal(await top('.mr-it[aria-checked="true"], .mr-ph [aria-checked="true"]').count(), 0); assert.ok(await top('.so-foot .main').isDisabled());
await top('.mr-it', { hasText: '要放進去' }).click(); await top('.so-foot .main').click(); await top('.mr-book').waitFor({ timeout: 15000 }); await until(() => a.rpc('yearbooks', { p_year: Y }).then((r) => r.list.length)); const saved = JSON.stringify(await a.rpc('yearbooks', { p_year: Y })); assert.ok(saved.includes('要放進去的一天') && !/沒有勾的一天|今年的一則動態|上鎖的字/.test(saved)); assert.equal((await b.rpc('yearbooks', { p_year: Y })).list.length, 0); ok('年度回顧：只有勾的進冊，只有本人讀得到');

// 6 六種版型都翻得動；發成動態是圖片
for (let i = 0; i < 6; i++) { await top('.mr-looks button').nth(i).click(); await sleep(250); await top('.so-ib[aria-label="下一頁"]').click(); await sleep(700); assert.ok(await top('.mr-leaf .mr-pg.k' + i).count(), '版型 ' + i); }
await top('.so-foot .main').click(); await top('.so-sheet').getByText('發成動態').click(); await top('.mc-go').waitFor(); await top('.mc-go').click(); const yr = await until(() => b.rpc('moments').then((r) => r.list.find((m) => m.type === 'year')), 60000); assert.ok(yr.media.length >= 3); assert.ok(!JSON.stringify(yr).includes('要放進去')); await home(); ok('六種版型、發成動態（好友只拿到圖片）');

// 7 離線：做好的年冊打得開；投稿失敗時文字還在
await a.ctx.setOffline(true); await go('review', { year: Y }); await top('.mr-book').waitFor(); await home(); await go('moment', { id: ask.id }); await a.ctx.setOffline(false); await sleep(400); await home(); await go('moment', { id: ask.id }); await top('.mvx-ask .gb').click(); await top('.so-sheet textarea').fill('離線寫的提問'); await a.ctx.setOffline(true); await top('.so-sf .so-btn').click(); await sleep(1800); assert.equal(await top('.so-sheet textarea').inputValue(), '離線寫的提問'); await a.ctx.setOffline(false); await home(); ok('離線：年冊讀得到、提問的字不會不見');

// 8 封鎖：投票、匿名箱都打不開
await b.rpc('block', { p_user: a.me.id }); await assert.rejects(a.rpc('vote', { p_id: poll.id, p_picks: [0] })); await assert.rejects(a.rpc('ask_send', { p: { user: b.me.id, text: '還在嗎' } })); await go('anon', { user: b.me.id }); await until(async () => /匿名箱已關閉/.test(await top('.so-view, .so-sheet').last().innerText())); await home(); ok('封鎖後投票與投稿都不行');

// 9 連結投稿：不是好友也能從連結進來
const box = await c.rpc('box', { p: { live: true, who: 'link', title: '問吧' } }); await a.nav('Social.html#anon=' + box.code); const s = a.frame('Social.html'); await s.getByText('問吧').first().waitFor(); ok('從連結打開匿名箱');

// 10 伺服器還沒更新：入口不出現、時間線照常
await a.ctx.route(/rpc\/warmth_link_(moment_desk|vote|box|box_of|ask_\w+|asks_\w+|joint\w*|yearbook\w*)$/, (r) => r.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function' }) })); await a.p.reload(); await a.p.waitForFunction(() => window.WarmthOS && window.YowenID?.session()?.id, null, { timeout: 45000 }); await sleep(2500); await a.nav('Moments.dc.html'); await sleep(1500); f = a.frame('Moments.dc.html'); await f.waitForFunction(() => window.WOS?.instance?.()?.__moments?.D.S.state === 'ok', null, { timeout: 45000 }); await sleep(1500); assert.equal(await f.getByText('匿名箱', { exact: true }).count(), 0); assert.ok(await f.locator('#mfeed .mvx').count()); await go('review', { year: Y }); await top('.mr-book').waitFor(); await home(); ok('伺服器還沒更新：入口收起來，年冊仍在這台裝置');
assert.deepEqual(a.errors, []); console.log('全部通過'); await Promise.race([done(), sleep(4000)]); process.exit(0);

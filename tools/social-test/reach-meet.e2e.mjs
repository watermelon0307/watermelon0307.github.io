// 面對面添加：兩個人各拿一支手機，輸入一樣的四個數字，互相點一下就是好友。離開就離座、時間到就散、受保護的帳號看得到原因。
import assert from 'node:assert/strict';
import { account, done, sleep } from './kit.mjs';
import { start, F, face, until, on, see, to, clean, sql } from './reach-lib.mjs';
const a = await account('林予安', face('aobuta-mai.jpg')), b = await account('阿澤', face('aot-levi.jpg')), c = await account('Mio'), k = await account('小滿'), db = await sql();
await start(a); await start(b, { reduced: true });
const key = (x, n) => on(x, `.re-keys button`, n).click(), type = async (x, code) => { for (const n of code) await key(x, n); }, seat = (x, who) => on(x, '.re-seat', who), line = (x) => F(x).locator('.re-line').innerText();
const foes = async (x) => (await x.rpc('contacts')).friends.map((f) => f.nickname);

// ---------- 按數字 ----------
await to(a, '#meet', '.re-keys'); await type(a, '1234'); await see(a, '換一組'); await type(a, '48'); await on(a, '.re-keys button[aria-label="刪掉一個"]').click(); await until(async () => (await F(a).locator('.re-plate').getAttribute('aria-label')) === '數字 4', '不收的數字重新打，也可以刪掉一個');
await type(a, '8'); await clean(a, '按數字', { file: 'meet-code' }); await type(a, '62'); await see(a, '等對方坐下來'); const track = () => F(a).locator('.re-left').innerText().then((t) => { const [m, s] = t.split(':').map(Number); return m * 60 + s; }), t0 = await track(); assert.ok(t0 > 280 && t0 <= 300, '五分鐘倒數：' + t0);
await until(async () => (await track()) < t0, '倒數會走');

// ---------- 兩支手機互相點 ----------
await to(b, '#meet', '.re-keys'); await type(b, '4862'); await seat(a, '阿澤').waitFor(); await seat(b, '林予安').waitFor(); await c.rpc('meet', { p_code: '4862' }); await seat(a, 'Mio').waitFor();
await clean(a, '坐在一起', { file: 'meet-room' }); await seat(a, 'Mio').click(); await see(a, '等Mio也點你'); await seat(b, '林予安').click(); await until(async () => /阿澤想加你/.test((await line(a)).replace(/\s/g, '')), '對方先點了我'); assert.deepEqual(await foes(a), [], '只有一邊點不算'); await clean(a, '伸出手', { file: 'meet-hands' });
await seat(a, '阿澤').click(); await until(async () => /^和阿澤成為好友$/.test((await line(a)).replace(/\s/g, '')), '成為好友'); await until(async () => /^和林予安成為好友$/.test((await line(b)).replace(/\s/g, '')), '對方那邊也馬上看到');
assert.deepEqual(await foes(a), ['阿澤']); assert.equal((await a.rpc('contacts')).friends[0].source.by, 'meet'); assert.match(await F(a).locator('.re-left').innerText(), /^\d{4}\.\d\d\.\d\d$/, '只剩日期，不再倒數'); await sleep(500); await clean(a, '成為好友', { file: 'meet-match' });
await on(b, '.so-foot .so-btn', '傳訊息').click(); await until(async () => /Link\.html/.test(await b.p.evaluate(() => [...document.querySelectorAll('iframe')].map((f) => f.src).join())), '直接進聊天室'); console.log('✓ 兩支手機輸入一樣的數字、互相點一下就是好友；只有一邊點不算；接著聊天');
await on(a, '.so-foot .so-btn', '繼續加人').click(); await seat(a, 'Mio').waitFor(); await seat(a, '阿澤').click(); await until(async () => /成為好友的第/.test(await F(a).locator('.so-view').last().innerText()), '點已經加到的人，打開他的好友頁'); await to(a, '#blocked', '.so-empty');

// ---------- 離開就離座 ----------
const table = (await c.rpc('meet', { p_code: '4862' })).id, people = async () => (await c.rpc('meet_act', { p_id: table, p_action: 'get' })).people.map((p) => p.nickname);
await until(async () => !(await people()).includes('林予安'), '關掉那一頁就離座'); await to(a, '#meet', '.re-keys'); await type(a, '4862'); await seat(a, 'Mio').waitFor(); assert.ok((await people()).includes('林予安'));
await a.p.evaluate(() => { for (const f of document.querySelectorAll('iframe')) if (/Social\.html/.test(f.src)) f.remove(); }); await until(async () => !(await people()).includes('林予安'), '整個 App 被關掉也會離座'); console.log('✓ 關掉那一頁、關掉整個 App 都會離座');

// ---------- 時間到 ----------
await a.p.reload(); await a.p.waitForFunction(() => window.WarmthOS && window.YowenID?.session()?.id, null, { timeout: 45000 }); await sleep(1200); await to(a, '#meet', '.re-keys'); await type(a, '7352'); await see(a, '等對方坐下來');
await db.all("update public.warmth_link_meets set expires_at = now() - interval '1 second' where code = '7352'"); await until(async () => /時間到了/.test(await line(a)), '時間到了', 20000);
await clean(a, '時間到', { file: 'meet-over', wide: false }); await on(a, '.so-foot .so-btn', '再開一次').click(); await see(a, '等對方坐下來'); console.log('✓ 時間到就散，可以用同一組再開');

// ---------- 受保護的帳號 ----------
await db.all(`insert into public.warmth_caps(user_id, caps) values ($1, '{"minor":true}') on conflict (user_id) do update set caps = excluded.caps`, [k.session.user.id]); await assert.rejects(k.rpc('meet', { p_code: '4862' }), /受保護/);
await start(k, { seed: { 'warmth.acct.minor': JSON.stringify({ at: Date.now() }) } }); await to(k, '#meet', '.so-empty'); await see(k, '面對面添加沒有開放'); await clean(k, '受保護：面對面', { file: 'kid-meet', wide: false }); await on(k, '.so-btn', '我的二維碼').click(); await on(k, '.so-qr').waitFor(); console.log('✓ 受保護的帳號看得到原因，改用二維碼');

assert.deepEqual([a.errors, b.errors, k.errors], [[], [], []]); await db.end(); await done();

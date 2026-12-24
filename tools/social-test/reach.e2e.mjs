// 我的狀態、隱私、黑名單、檢舉：在畫面上做的事，換一個帳號從伺服器那邊看是不是真的變了。
import assert from 'node:assert/strict';
import { account, befriend, done, sleep } from './kit.mjs';
import { start, F, face, until, on, see, to, open, clean, sql } from './reach-lib.mjs';
const a = await account('林予安', face('aobuta-mai.jpg')), b = await account('阿澤', face('aot-levi.jpg')), c = await account('路人'), d = await account('一直私訊廣告的帳號'), db = await sql();
const room = await befriend(a, b); await start(a);
const tap = (sel, text) => on(a, sel, text).click(), find = (x, by, key) => x.rpc('lookup', { p_by: by, p_key: key }), mine = () => a.rpc('privacy');

// ---------- 我的狀態 ----------
await to(a, '#mood', '.re-hang'); await tap('.re-ic[aria-label="聽歌中"]'); assert.equal(await on(a, '.re-say').inputValue(), '聽歌中', '選圖示就先幫忙寫好字');
await on(a, '.re-say').fill('單曲循環第十二遍'); await tap('.so-chip', '4 小時'); await sleep(1700);
await to(a, '#mood', '.re-hang'); assert.equal(await on(a, '.re-say').inputValue(), '單曲循環第十二遍', '寫到一半離開，回來還在'); assert.equal(await on(a, '.re-ic[aria-label="聽歌中"]').getAttribute('aria-checked'), 'true');
const seen = async () => (await b.rpc('contacts')).friends.find((f) => f.id === a.me.id).mood;
await tap('.so-foot .so-btn', '掛上'); await on(a, '.re-hang.up').waitFor(); let m = await seen(); assert.equal(m.text, '單曲循環第十二遍'); assert.equal(m.icon, 'headphones'); assert.ok(Math.abs(Date.parse(m.until) - Date.now() - 4 * 36e5) < 9e4, '掛四小時');
await clean(a, '我的狀態', { file: 'mood' });
await tap('.so-row', '誰看得到'); await tap('.so-sheet .so-row', '只有自己'); await tap('.so-sheet .so-btn', '完成'); await tap('.so-foot .so-btn', '換上'); await until(async () => !(await seen()), '改成只有自己之後好友看不到');
await tap('.so-foot .so-btn', '收起來'); await until(async () => !(await a.rpc('hello')).mood, '收起來'); await tap('.so-toast button', '復原'); await on(a, '.re-hang.up').waitFor(); assert.equal((await a.rpc('hello')).mood.text, '單曲循環第十二遍');
await tap('.re-seg button', '忙碌'); await until(async () => (await mine()).presence === 'busy', '忙碌'); console.log('✓ 狀態：先寫好字、離開還在、掛上好友就看到、只給自己、收起來可以復原、忙碌');

// ---------- 隱私：陌生人真的找不到 ----------
await to(a, '#privacy', '.re-sum'); const says = () => F(a).locator('.re-sum').innerText(), flip = (t) => tap(`.so-sw[aria-label="${t}"]`), uid = (await a.rpc('hello')).uid;
assert.match(await says(), /^別人能從虹信號、UID、同一個群和朋友推薦找到你，你同意才算好友。$/); assert.equal((await find(c, 'auto', a.me.handle)).person.id, a.me.id); assert.equal((await find(c, 'auto', String(uid))).person.id, a.me.id);
await flip('虹信號'); await until(async () => !(await find(c, 'auto', a.me.handle)).found, '關掉虹信號就找不到'); await flip('UID'); await until(async () => !(await find(c, 'auto', String(uid))).found, '關掉 UID 就找不到'); assert.match(await says(), /^別人能從同一個群和朋友推薦找到你/);
await flip('收陌生人的訊息'); await flip('讓對方知道我讀了'); await until(async () => { const p = await mine(); return !p.strangers && !p.receipts; }, '兩個聊天開關'); await flip('陌生人看得到公開動態'); await until(async () => (await a.rpc('prefs', { p_prefix: 'moments' })).moments?.v.strangers === false, '動態的開關有存');
await tap('.so-row', '上線時'); await tap('.so-sheet .so-row', '隱身'); await until(async () => (await mine()).presence === 'hidden', '隱身');
const door = on(a, '.so-row', '誰看得到'); await door.click(); await tap('.so-sheet .so-row', '只有自己'); await tap('.so-sheet .so-btn', '完成'); await until(async () => (await a.rpc('home')).set.who === 'me', '主頁只給自己'); await clean(a, '隱私', { file: 'privacy' });
// 出題：打到一半關掉還在；存好之後陌生人要先回答
await tap('.so-row', '回答問題'); await on(a, '.so-sheet input[placeholder="我們在哪裡認識的"]').fill('我們是哪一屆'); await sleep(1700); await tap('.so-sheet .so-ib'); await until(async () => !(await F(a).locator('.so-sheet').count()), '面板關掉');
await tap('.so-row', '回答問題'); const box = F(a).locator('.so-sheet input'); assert.equal(await box.first().inputValue(), '我們是哪一屆'); await box.nth(1).fill('112'); await flip('答對就是好友'); await clean(a, '出題', { file: 'privacy-ask', wide: false }); await tap('.so-sheet .so-btn', '儲存'); await see(a, '答對問題就是好友');
await find(c, 'code', a.me.code); assert.deepEqual(await c.rpc('apply', { p_user: a.me.id, p_note: '', p_opts: {} }), { state: 'ask', question: '我們是哪一屆' }); assert.equal((await c.rpc('apply', { p_user: a.me.id, p_note: '', p_opts: { answer: '113' } })).state, 'wrong');
await tap('.so-row', '要我同意'); await until(async () => !(await mine()).ask, '題目收掉');
// 換一組好友碼
await tap('.so-btn', '換一組'); await tap('.so-sf .so-btn', '換一組'); await until(async () => !(await find(d, 'code', a.me.code)).found, '舊的碼失效'); await until(async () => (await F(a).locator('.re-code b').innerText()).replace(/\W/g, '') !== a.me.code, '畫面換成新的碼'); const code = (await F(a).locator('.re-code b').innerText()).replace(/\W/g, ''); assert.equal((await find(d, 'code', code)).person.id, a.me.id);
await flip('接受好友申請'); await see(a, '現在誰都不能加你好友。'); assert.equal((await find(d, 'code', code)).found, false); await flip('接受好友申請'); console.log('✓ 隱私：每個開關換陌生人來試都真的有用；出題、換碼、整個關掉');

// ---------- 黑名單 ----------
await to(a, '#blocked', '.so-empty'); await clean(a, '沒有封鎖的人', { file: 'blocked-none' }); await find(a, 'code', d.me.code); await find(a, 'code', c.me.code); for (const x of [c, d]) await a.rpc('block', { p_user: x.me.id });
const names = async () => (await a.rpc('blocks')).blocks.map((x) => x.nickname).sort(); await to(a, '#privacy', '.re-sum'); await until(async () => /2 位/.test(await on(a, '.so-row', '黑名單').innerText()), '黑名單人數'); await tap('.so-row', '黑名單'); await on(a, '.so-row', '路人').waitFor(); await clean(a, '黑名單', { file: 'blocked' });
await tap('[aria-label="解除封鎖 路人"]'); await until(async () => (await names()).length === 1, '解除'); await tap('.so-toast button', '復原'); await until(async () => (await names()).length === 2, '復原'); await on(a, '.so-row', '路人').waitFor(); await a.rpc('unblock', { p_user: c.me.id }); console.log('✓ 黑名單：人數、解除、復原');

// ---------- 檢舉 ----------
const kept = () => db.all('select kind, ref, reason, note, evidence from public.warmth_link_reports where reporter = $1 order by at', [a.me.id]);
await open(a, 'report', { kind: 'user', user: c.me.id, name: '路人' }); await on(a, '.re-why', '詐騙').click(); assert.equal(await F(a).locator('.re-sos').count(), 0); await on(a, '.re-why', '兒少安全').click(); await see(a, '113'); await on(a, '.re-why', '詐騙').click(); await on(a, '.so-sheet textarea').fill('一直要我先匯款'); await clean(a, '檢舉', { file: 'report' });
await tap('.so-sheet .so-ib'); await until(async () => !(await F(a).locator('.so-sheet').count()), '關掉'); await open(a, 'report', { kind: 'user', user: c.me.id, name: '路人' }); assert.equal(await on(a, '.so-sheet textarea').inputValue(), '一直要我先匯款', '寫到一半關掉還在'); assert.equal((await kept()).length, 0);
await tap('.so-sf .so-btn', '送出檢舉'); await see(a, '對方不會知道是誰檢舉的'); let rows = await kept(); assert.deepEqual([rows.length, rows[0].kind, rows[0].reason, rows[0].note], [1, 'user', '詐騙', '一直要我先匯款']); await clean(a, '檢舉送出', { file: 'report-done' });
await tap('.so-sf .so-btn', '完成'); await open(a, 'report', { kind: 'user', user: c.me.id, name: '路人' }); await on(a, '.re-why', '騷擾').click(); await tap('.so-sf .so-btn', '送出檢舉'); await see(a, '對方不會知道是誰檢舉的'); rows = await kept(); assert.deepEqual([rows.length, rows[0].reason], [1, '騷擾'], '同一個人再檢舉是改原來那一筆');
await tap('.so-sf .so-btn', '封鎖'); await until(async () => (await names()).includes('路人'), '檢舉完順手封鎖'); await tap('.so-toast button', '復原'); await until(async () => !(await names()).includes('路人'), '復原封鎖');
// 訊息：從聊天室直接開是一整頁，可以附上前五則
let last = 0; for (const t of ['在嗎', '最近有個很穩的投資', '先匯三千就好', '保證一週翻倍', '你怎麼不回', '不匯就把你的照片發出去']) last = (await b.rpc('send', { p_room: room, p_kind: 'text', p_body: t, p_client_id: 'r' + t, p_meta: {} })).id;
await a.nav('Link.html#room=' + room); const L = await until(async () => a.frame('Link.html'), '聊天室'); await L.waitForFunction(() => window.WarmthLinkExt?.over?.open, null, { timeout: 15000 });
await L.evaluate(([ref, user]) => import('./social/go.mjs').then(({ go }) => { window.WarmthLinkExt.over.open((stage) => go(stage, 'report', { kind: 'message', ref, user, name: '阿澤', text: '不匯就把你的照片發出去' })); }), [last, b.me.id]);
await L.locator('.re-why', { hasText: '騷擾' }).click(); await L.locator('.so-sw[aria-label="附上前五則訊息"]').click(); for (const t of ['night', 'mist']) { await a.tone(t); assert.deepEqual(await a.audit('Link.html'), [], '檢舉一整頁，' + t); } if (process.env.SHOTS) await a.shot('report-page');
await L.locator('.so-foot .so-btn', { hasText: '送出檢舉' }).click(); await L.locator('.re-done').waitFor(); rows = (await kept()).filter((x) => x.kind === 'message'); assert.equal(rows.length, 1); assert.equal(rows[0].ref, String(last)); assert.deepEqual(rows[0].evidence.lines.map((x) => x.text), ['在嗎', '最近有個很穩的投資', '先匯三千就好', '保證一週翻倍', '你怎麼不回', '不匯就把你的照片發出去']);
await L.locator('.so-foot .so-btn', { hasText: '完成' }).click(); await until(async () => !(await L.locator('.re-done').count()), '回到聊天室'); console.log('✓ 檢舉：寫到一半還在、同一個人只有一筆、順手封鎖可以復原、訊息可以附上前五則');

assert.deepEqual(a.errors, []); await db.end(); await done();

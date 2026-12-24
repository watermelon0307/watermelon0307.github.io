// 加好友的八種方式各走一次：虹信號、UID、手機號、二維碼、名片、邀請連結、群聊、面對面；再加上申請、婉拒、封鎖、登入前的邀請。
// 跑法跟其他 e2e 一樣（先開 tools/social-test/server.mjs）。手機號要直接寫進測試資料庫，沒有給 DEV_DB 就跳過那一項。
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { account, befriend, open, sleep, done, WEB } from './kit.mjs';

const A = await account('Haru'), names = ['藍瀨', '小滿', 'Akira', '夏木', '凜', '詩織', '遙', '千早'];
const [handle, uid, phone, qr, card, invite, group, near] = await Promise.all(names.map((n) => account(n)));
const E164 = '8869' + String(Date.now()).slice(-8);
let sql = !!process.env.DEV_DB;
if (sql) try {
  execFileSync('psql', ['-q', '-d', process.env.DEV_DB, '-c', `update auth.users set phone='${E164}' where id='${phone.session.user.id}'`], { env: { PGHOST: '127.0.0.1', PGPORT: '55471', PGUSER: 'warmth', ...process.env } });
  await phone.rpc('privacy', { p_options: { phone: true } });
} catch { sql = false; }
const mid = await account('介紹人'); await befriend(mid, card); await befriend(mid, group);
const room = await befriend(A, mid);
await mid.rpc('send', { p_room: room, p_kind: 'card', p_body: '', p_meta: { card: { t: 'person', id: card.me.id } }, p_client_id: crypto.randomUUID() });
const gid = (await mid.rpc('group_create', { p_name: '週末看片會', p_ids: [A.me.id, group.me.id] })).room;
const code = (await invite.rpc('invite_new', { p_opts: { uses: 1, hours: 24, auto: true } })).invites[0].code;

await handle.rpc('privacy', { p_options: { presence: 'online' } }); await handle.rpc('privacy_more', { p_options: { presence_to: 'all' } });   // 在線狀態選「公開」

await open(A, { seed: { 'warmth.lang': 'zh-Hant' } });
await A.nav('Social.html#add'); await sleep(700); let f = A.frame('Social.html');
const back = async () => { await f.locator('[aria-label=返回]').last().click(); await sleep(350); };
const text = (s) => f.locator(s).last().innerText();
/** 名片上按加好友、送出；對方看得到申請與來源；回傳那個申請 */
const send = async (who, by, note = '', first = note) => {
  await f.locator('.so-foot .main', { hasText: '加好友' }).last().click(); await f.waitForSelector('.so-sheet .so-sf');
  if (note) await f.locator('.so-sheet textarea').fill(note);
  await f.locator('.so-sheet .so-sf .main').click(); await f.waitForSelector('.so-foot button:has-text("撤回申請")');
  const q = (await who.rpc('requests')).incoming.find((x) => x.from.id === A.me.id);
  assert.equal(q?.source.by, by); assert.equal(q.note, first); return q;
};
const search = async (q) => { await f.locator('.so-find input').fill(q); await sleep(150); await f.locator('.so-row').first().click(); await f.waitForSelector('.ps-hero'); };

// 1 虹信號：對方接受後，名片變成好友頁
await handle.rpc('status'); await handle.rpc('wear', { p_patch: { frame: { src: 'sweet-9-2' }, acc: '#C97F8E' } }); await search('虹信號：' + handle.me.handle); assert.equal(await text('.ps-hero .nm'), '藍瀨'); await f.waitForSelector('.ps-hero .so-av > .st');   // 選「公開」的人，還不是好友也看得到在線
await f.waitForSelector('.ps-hero .so-av.wr-on'); assert.equal(await f.evaluate(() => getComputedStyle(document.querySelector('.ps-hero .sg small, .ps-hero .so-av')).getPropertyValue('--mine').trim().toUpperCase()), '#C97F8E', '名片上有他的頭像框與名片色');
const q1 = await send(handle, 'handle', '我是 Haru'); assert.equal((await A.rpc('contacts')).friends.length, 1, '還沒接受，不是好友');
await handle.rpc('respond', { p_id: q1.id, p_accept: true }); assert.ok((await A.rpc('contacts')).friends.some((x) => x.id === handle.me.id)); await f.waitForSelector('.fr-id h2:has-text("藍瀨")', { timeout: 20000 }); await back();   // 送出之後停在名片上等：對方一通過，自己換成好友頁
// 2 UID：對方婉拒，我這邊仍然是等待通過
await f.locator('.so-find input').fill('UID ' + uid.me.uid); await f.locator('.so-find input').press('Enter'); await f.waitForSelector('.ps-hero'); assert.equal(await f.locator('.ps-hero .so-av > .st').count(), 0, '沒選公開的，陌生人看不到在線'); const q2 = await send(uid, 'uid'); await uid.rpc('respond', { p_id: q2.id, p_accept: false });
assert.equal((await A.rpc('requests')).outgoing.find((x) => x.to.id === uid.me.id).status, 'pending', '婉拒不告訴申請的人'); await back();
// 3 手機號
if (sql) { await search('0' + E164.slice(3)); await send(phone, 'phone'); await back(); }
// 朋友傳來的連結，整段貼上也打得開
await search('夏木 邀請你在餘溫 WARMTH 加好友 ' + WEB + '/index.html?add=' + qr.me.code); assert.equal(await text('.ps-hero .nm'), '夏木');
await A.nav('Social.html#add'); await f.waitForSelector('.so-view:not([inert]) .so-find input');   // 從同一個入口再進來：搜尋框還有字，也要回到「新增好友」，不能停在剛才那張名片
await f.locator('[aria-label=清除]').click();
// 4 二維碼：把對方的二維碼名片畫成圖，走同一支辨識程式
const read = await f.evaluate(async (p) => {
  const [add, scan, { snap }] = await Promise.all([import('./social/add.mjs'), import('./social/scan.mjs'), import('./social/snap.mjs')]); await add.qrReady();
  const box = document.createElement('div'); box.className = 'so'; box.style.cssText = 'position:fixed;left:0;top:0;width:390px;height:600px'; box.append(add.codeCard(p, add.addLink(p.code), { sub: '', end: '' })); document.body.append(box);
  const b = await snap(box.querySelector('.ad-card'), { scale: 2, bg: '#E9EEF4', pad: 10 }); box.remove(); return scan.readCode(await scan.decodeImage(b));
}, qr.me);
assert.deepEqual(read, { kind: 'person', by: 'qr', key: qr.me.code });
await qr.rpc('lookup', { p_by: 'qr', p_key: A.me.code }); await qr.rpc('apply', { p_user: A.me.id, p_note: '掃了你的碼', p_opts: {} });
// 收到的申請：在「新的朋友」接受
await f.locator('.so-row', { hasText: '新的朋友' }).click(); await f.locator('.rq-req', { hasText: '夏木' }).locator('.so-btn').click();
await f.locator('.so-sheet .so-sf .main').click(); await sleep(700); assert.ok((await A.rpc('contacts')).friends.some((x) => x.id === qr.me.id)); await back();
// 收到的招呼在「陌生訊息」；正在看的時候對方改成申請，同一頁就換成好友申請，說過的話和打到一半的字都在
const hello = await account('小雀'), knock = async (note, o) => hello.rpc('apply', { p_user: A.me.id, p_note: note, p_opts: o }); await hello.rpc('lookup', { p_by: 'auto', p_key: A.me.handle }); await knock('請問你也看冰菓嗎', { talk: true });
await f.locator('.so-row', { hasText: '新的朋友' }).click(); await f.locator('.so-row', { hasText: '陌生訊息' }).click(); await f.locator('.so-row', { hasText: '小雀' }).click(); await f.waitForSelector('.rq-pick'); await f.locator('.rq-say input').fill('看過兩次');
await knock('想跟你聊冰菓', {}); await f.waitForSelector('.rq-letter:has-text("請問你也看冰菓嗎")', { timeout: 20000 }); assert.match(await text('.rq-lines'), /想跟你聊冰菓/); assert.equal(await f.locator('.rq-say input').last().inputValue(), '看過兩次');
await f.evaluate(() => { window.said = []; new MutationObserver(() => { const s = document.querySelector('.so-toast')?.innerText; if (s) window.said.push(s); }).observe(document.querySelector('.so-toast'), { childList: true, subtree: true, characterData: true }); });
await f.locator('.so-foot .main', { hasText: '接受' }).last().click(); await f.locator('.so-sheet .so-sf .main').click(); await f.waitForSelector('.so-view:not([inert])[aria-label="小雀"]'); assert.ok((await A.rpc('contacts')).friends.some((x) => x.id === hello.me.id));
await sleep(1500); assert.equal(await f.locator('.so-view[aria-label="小雀"]').count(), 1, '只有一頁好友'); assert.ok(!(await f.evaluate(() => window.said.join())).includes('申請已結束'), '自己按的接受，不會說申請已結束'); await back(); await f.waitForSelector('.so-view:not([inert])[aria-label="陌生訊息"]'); await back(); await back();
// 5 群聊
await f.locator('.so-row', { hasText: '群聊好友' }).click(); await f.locator('.so-row', { hasText: '週末看片會' }).click(); await f.locator('.so-row', { hasText: '遙' }).click(); await f.waitForSelector('.ps-hero');
// 打招呼：再按一次是接著同一段說（不能說「已傳送」卻沒送到）；之後才申請，說過的都還在
const hi = () => f.locator('.so-foot .so-btn', { hasText: '打招呼' }).last().click(), words = (q) => [q.note, ...q.notes.map((n) => n.body)];
await hi(); await f.locator('.so-sheet textarea').fill('你好，看片會見過'); await f.locator('.so-sheet .so-sf .main').click(); await f.waitForSelector('.so-toast.on:has-text("已傳送")');
await hi(); await f.locator('.rq-say input').fill('坐在你後面那個'); await f.locator('.rq-say button').click(); await f.waitForSelector('.rq-lines.talk .rq-bub:nth-of-type(2)');
assert.deepEqual((await group.rpc('requests')).strangers.map(words), [['你好，看片會見過', '坐在你後面那個']]); await back();
const q5 = await send(group, 'member', '下次一起看', '你好，看片會見過'); assert.equal(q5.source.ref, '週末看片會'); assert.deepEqual(words(q5), ['你好，看片會見過', '坐在你後面那個', '下次一起看']); await back(); await back(); await back();
// 6 面對面：兩邊都點才算
await f.locator('.so-row', { hasText: '面對面' }).click(); await f.waitForSelector('.mt-pad'); const r9 = () => Math.floor(Math.random() * 10), no = '4' + r9() + '1' + r9();   // 不會剛好是連號或四個一樣
for (const k of no) await f.locator('.mt-pad button', { hasText: k }).click();
await f.waitForSelector('.mt-wait'); const m = await near.rpc('meet', { p_code: no }); await f.locator('.mt-one', { hasText: '千早' }).locator('button').click(); await sleep(400);
assert.ok(!(await A.rpc('contacts')).friends.some((x) => x.id === near.me.id), '只有一邊點不算');
await near.rpc('meet_act', { p_id: m.id, p_action: 'pick', p_user: A.me.id }); await f.waitForSelector('.mt-ok:has-text("已是好友")'); await back();
assert.equal((await near.rpc('meet_act', { p_id: m.id })).people.length, 0, '離開之後對方看不到我');
// 7 聊天裡的名片
await A.nav('Link.html#room=' + room); f = A.frame('Link.html'); await f.waitForSelector('.lp-card'); await f.locator('.lp-card').click(); await f.waitForSelector('.lk-over .ps-hero');
const q7 = await send(card, 'card'); assert.equal(q7.source.ref, '介紹人');
// 封鎖之後找不到人
await card.rpc('block', { p_user: A.me.id }); assert.equal((await A.rpc('lookup', { p_by: 'auto', p_key: card.me.handle })).found, false);
// 8 邀請連結：登出時點，登入後自動打開；免審核按一下就是好友
const sess = await A.p.evaluate(() => { const s = localStorage.getItem('yowen_supabase_auth_v1'); for (const k of Object.keys(localStorage)) if (/^yowen_/.test(k)) localStorage.removeItem(k); return s; });
await A.p.goto(WEB + '/index.html?add=' + code); await A.p.waitForURL(/\/intro\//);
await A.p.evaluate((s) => localStorage.setItem('yowen_supabase_auth_v1', s), sess); await A.p.goto(WEB + '/?from=intro', { timeout: 30000 });
for (let i = 0; i < 60 && !(f = A.frame('Social.html')); i++) await sleep(250);
await f.waitForSelector('.ps-hero', { timeout: 15000 }); await f.locator('.so-foot .main').click(); await f.locator('.so-sheet .so-sf .main').click(); await sleep(900);
assert.ok((await A.rpc('contacts')).friends.some((x) => x.id === invite.me.id)); assert.equal((await near.rpc('lookup', { p_by: 'invite', p_key: code })).why, 'used');
assert.deepEqual(A.errors, []);
// 未成年帳號：隱私頁的搜尋開關關著、按不動，有一句說明；虹信號搜不到
if (sql) {
  const kid = await account('小學生'); execFileSync('psql', ['-q', '-d', process.env.DEV_DB, '-c', `insert into public.warmth_caps(user_id,caps) values('${kid.session.user.id}','{"minor":true}') on conflict (user_id) do update set caps='{"minor":true}'`], { env: { PGHOST: '127.0.0.1', PGPORT: '55471', PGUSER: 'warmth', ...process.env } });
  await A.ctx.close(); await open(kid, { seed: { 'warmth.lang': 'zh-Hant' } }); await kid.nav('Social.html#privacy'); f = kid.frame('Social.html'); await f.waitForSelector('text=未成年帳號不開放搜尋');
  for (const t of ['虹信號', 'UID', '手機號', '群聊成員', '好友推薦名片', '接受陌生訊息']) { const s = f.locator('.so-row', { hasText: t }).first().locator('[role=switch]'); assert.equal(await s.getAttribute('aria-checked'), 'false', t); assert.ok(await s.isDisabled(), t + '不能打開'); }
  assert.equal((await near.rpc('lookup', { p_by: 'auto', p_key: kid.me.handle })).found, false); assert.deepEqual(kid.errors, []);
}
await done();
console.log('八種加好友方式 ok' + (sql ? '' : '（手機號略過：沒有 DEV_DB）'));

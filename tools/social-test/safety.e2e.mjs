// 帳號安全走一遍：兩步驟（開啟→登出→登入要第二步）、登出別台立刻失效、AI 一鍵收回、匯出的壓縮檔、申請註銷→橫條→取消。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { account, befriend, open, sleep, done, API, WEB } from './kit.mjs';
import { totp } from './auth2.mjs';
const { unzipSync, strFromU8 } = createRequire(import.meta.url)('../../vendor/fflate/fflate.umd.js');
const post = (path, body, ua) => fetch(API + path, { method: 'POST', headers: { 'content-type': 'application/json', apikey: 'local-public', ...(ua && { 'user-agent': ua }) }, body: JSON.stringify(body) }).then((r) => r.json());
const until = async (fn, why) => { for (let i = 0; i < 50; i++) { const x = await fn().catch(() => null); if (x) return x; await sleep(200); } assert.fail('等不到：' + why); };
const seed = { 'warmth.lang': 'zh-Hant' }, say = (p, room, body, kind = 'text', meta = {}) => p.rpc('send', { p_room: room, p_kind: kind, p_body: body, p_meta: meta, p_client_id: crypto.randomUUID() });
const a = await account('Haru'), b = await account('藍瀨'), room = await befriend(a, b), PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
await say(a, room, '週六去看展'); await say(b, room, '好啊幾點'); await say(b, room, '', 'image', { img: PNG, w: 1, h: 1 }); const oops = await say(b, room, '說錯的那句'); await b.rpc('recall', { p_id: oops.id });
await b.rpc('remark', { p_friend: a.me.id, p_remark: '我的秘密備註' });
// 名片上的語音自介、自己的表情：匯出要拿得到檔案，不能只剩編號
const media = async (data, info) => { const id = crypto.randomUUID(); await a.rpc('media_put', { p_id: id, p_data: data, p_info: info }); return id; }, talk = await media('data:audio/webm;base64,GkXfo0AAAA==', { secs: 3 }), face = await media(PNG, { w: 1, h: 1 }), pack = crypto.randomUUID();
await a.rpc('card_save', { p_id: crypto.randomUUID(), p_card: { purpose: 'daily', title: '匯出用的名片', see: 'friends', data: [{ k: 'name', v: 'Haru' }, { k: 'talk', v: { snd: talk, secs: 3 } }] } }); await a.rpc('sticker_pack_save', { p_id: pack, p_name: '貓貓包' }); await a.rpc('stickers_put', { p_pack: pack, p_items: [{ id: crypto.randomUUID(), m: face, name: '收到', w: 1, h: 1 }] }); await a.rpc('badges');
let two = null;
try {
  await open(a, { seed }); const p = a.p, F = () => a.frame('Social.html'), top = () => F().locator('.so-view:not(.out)').last(), sheet = () => F().locator('.so-sheet:not(.out)').last();
  const btn = (box, name) => box.getByRole('button', { name, exact: true }), file = async () => { const [d] = await Promise.all([p.waitForEvent('download'), btn(top(), '儲存').click()]); return unzipSync(readFileSync(await d.path())); };

  // ---------- 沒申請註銷的帳號沒有橫條 ----------
  await until(() => p.evaluate(() => localStorage['warmth.acct.closing']), '問過註銷狀態'); assert.equal(await p.locator('.yid-banner').count(), 0, '沒有申請就不能出現橫條');

  // ---------- AI 一鍵收回 ----------
  for (const x of [a, b]) await x.rpc('ai_scope', { p_room: room, p_feature: 'digest', p_on: true, p_past: true });
  const read = () => b.rpc('ai_read', { p_room: room, p_feature: 'digest' }); assert.equal((await read()).ok, true);
  await a.nav('Social.html#ai'); await F().getByText('AI 可讀取 1 個聊天').waitFor(); await F().locator('.sf-uses').getByText('藍瀨使用', { exact: false }).waitFor();
  await btn(top(), '收回全部授權').click(); await btn(sheet(), '全部收回').click(); await F().getByText('AI 讀不到你的真人聊天').waitFor(); const no = await read(); assert.ok(!no.ok && !no.lines, '收回之後 AI 讀不到'); console.log('✓ AI 一鍵收回，對方的 AI 也讀不到了');

  // ---------- 匯出 ----------
  await a.nav('Social.html#export'); await btn(top(), '開始匯出').click(); await F().getByText('整理好了').waitFor({ timeout: 40000 }); await F().evaluate(() => { navigator.canShare = () => false; });
  const zip = await file(), names = Object.keys(zip), text = names.filter((n) => /\.(html|json)$/.test(n)).map((n) => strFromU8(zip[n])).join('\n');
  assert.ok(names.includes('打開我.html') && names.some((n) => n.startsWith('圖片/') && zip[n][1] === 0x50), '有目錄、圖片是真的 PNG：' + names.join(' ')); const data = JSON.parse(strFromU8(zip['資料.json']));
  assert.equal(data.data.account.account.email, a.cred.email); assert.ok(data.chats[0].messages.some((m) => m.text === '好啊幾點'));
  for (const bad of [b.cred.email, '我的秘密備註', '說錯的那句', b.session.user.id]) assert.ok(!text.includes(bad), '匯出裡不能有：' + bad);
  assert.ok(names.some((n) => n.startsWith('圖片/名片/') && n.endsWith('.webm')) && names.some((n) => n.startsWith('圖片/裝扮與貼圖/')), '語音自介和表情也是檔案：' + names.join(' ')); assert.ok(strFromU8(zip['網頁/個人主頁.html']).includes('推門') && !Object.values(zip).some((x, i) => /^網頁/.test(names[i]) && strFromU8(x).includes('<h2>其他</h2>')), '每一段都有名字');
  assert.match(strFromU8(zip['網頁/名片.html']), /<b>名字<\/b><div><p>Haru</, '名片寫的字打開網頁就讀得到，不是只有圖片');
  for (const [, href] of strFromU8(zip['打開我.html']).matchAll(/href="([^"]+)"/g)) assert.ok(zip[decodeURIComponent(href)], '目錄連得到：' + href); console.log('✓ 匯出：壓縮檔打得開、圖片在、沒有對方的信箱、備註與撤回的話');

  // ---------- 註銷 ----------
  await a.nav('Social.html#close'); await btn(top(), '繼續註銷').click(); await btn(sheet(), '傳送驗證碼').click(); await sheet().locator('input').fill('000000'); await btn(sheet(), '確認註銷').click(); await sleep(500); assert.equal(await a.call('warmth_account_state').then((x) => x.closing), null, '驗證碼錯不能送出');
  await sheet().locator('input').fill('123456'); await btn(sheet(), '確認註銷').click(); await btn(top(), '取消註銷').waitFor(); const c = (await a.call('warmth_account_state')).closing; assert.equal(Math.round((Date.parse(c.due) - Date.parse(c.asked)) / 864e5), 10);
  assert.ok((await b.rpc('messages', { p_room: room })).messages.some((m) => m.kind === 'system' && /註銷/.test(m.body)), '好友看得到');
  await p.goto(WEB + '/index.html?from=intro'); const bar = p.locator('.yid-banner[data-kind=closing]'); await bar.waitFor({ timeout: 30000 }); assert.match(await bar.innerText(), /帳號將在 10 天後刪除/);
  await a.nav('Social.html#contacts'); assert.ok(!(await bar.isVisible()), '開著 App 時不蓋住返回鈕'); await p.evaluate(() => WarmthOS.home()); await until(() => bar.isVisible(), '回主畫面又看得到'); await bar.getByText('查看').click();
  await until(async () => btn(top(), '取消註銷').isVisible(), '從橫條進到註銷頁'); await btn(top(), '取消註銷').click(); await btn(top(), '繼續註銷').waitFor(); assert.equal((await a.call('warmth_account_state')).closing, null); await p.evaluate(() => WarmthOS.home()); await sleep(600); assert.equal(await p.locator('.yid-banner').count(), 0); console.log('✓ 註銷：驗證本人、等 10 天、橫條只在主畫面、可以取消');

  // ---------- 登入裝置：登出別台，那一台立刻不能用 ----------
  two = { nick: 'Haru 平板', session: await post('/auth/v1/token?grant_type=password', a.cred, 'Mozilla/5.0 (iPad; CPU OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1') }; await open(two, { seed });
  const other = (fn) => two.p.evaluate(async ([API, fn]) => { const r = await fetch(API + '/rest/v1/rpc/' + fn, { method: 'POST', headers: { apikey: 'local-public', 'Content-Type': 'application/json', Authorization: 'Bearer ' + JSON.parse(localStorage.yowen_supabase_auth_v1).access_token }, body: '{}' }); return r.ok ? 'ok' : (await r.json()).message; }, [API, fn]);
  assert.equal(await other('warmth_link_contacts'), 'ok'); await a.nav('Social.html#safety'); await F().locator('.so-row', { hasText: '登入裝置' }).click(); await btn(top(), '登出 iPad').click(); await btn(sheet(), '登出').click(); await F().getByText('已登出').waitFor();
  assert.match(await other('warmth_link_contacts'), /LINK_AUTH/, '權杖還沒過期也不能用'); await two.nav('Social.html#requests').catch(() => {}); await two.p.waitForURL(/\/intro\//, { timeout: 15000 }); console.log('✓ 登出別台：那一台立刻不能用，回到登入畫面');

  // ---------- 兩步驟：開啟 → 登出 → 登入要第二步 ----------
  await btn(top(), '返回').click(); await sleep(400); await top().locator('.so-row', { hasText: '兩步驟驗證' }).click(); await btn(top(), '開始設定').click(); await btn(sheet(), '手動輸入').click(); const secret = (await sheet().locator('.sf-key code').textContent()).replace(/ /g, '');
  await sheet().locator('input').fill('000000'); await btn(sheet(), '開啟').click(); await sleep(500); assert.equal(await sheet().locator('.sf-key').count(), 1, '錯的驗證碼開不了'); await sheet().locator('input').fill(totp(secret)); await btn(sheet(), '開啟').click(); await top().getByText('已開啟', { exact: true }).waitFor();
  assert.match(await a.rpc('contacts', { p_known: {} }).then(() => 'ok', (e) => e.message), /LINK_/, '開之前拿到的登入不能再用');
  await p.evaluate(() => YowenID.logout()).catch(() => {}); await sleep(1500); await p.goto(WEB + '/intro/').catch(() => {});
  await until(async () => (await p.evaluate(() => { const x = document.getElementById('app')?.dataset.state; if (x === 'intro' || x === 'short') document.getElementById('skipBtn').click(); else if (x !== 'auth') [...document.querySelectorAll('button,a')].find((y) => /靜音進入/.test(y.textContent))?.click(); return x; })) === 'auth', '登入畫面');
  await sleep(1200); await p.locator('[data-am=pass]').click({ timeout: 25000 }); await p.locator('#pwEmail').fill(a.cred.email); await p.locator('#pwInput').fill(a.cred.password); await p.evaluate(() => { document.getElementById('agree').checked = true; }); await p.locator('#pwGo').click();
  await p.locator('.y2').waitFor({ timeout: 15000 }); await p.locator('.y2 input').fill('111111'); await until(() => p.locator('.y2 .er').innerText(), '錯的第二步要說'); assert.ok(await p.locator('.y2').isVisible(), '錯的第二步進不去');
  await p.locator('.y2 input').fill(totp(secret)); await p.waitForFunction(() => window.WarmthOS && window.YowenID?.session()?.id, null, { timeout: 40000 }); assert.equal(await p.evaluate(async (API) => (await fetch(API + '/rest/v1/rpc/warmth_link_contacts', { method: 'POST', headers: { apikey: 'local-public', 'Content-Type': 'application/json', Authorization: 'Bearer ' + (await YowenID.accessToken()) }, body: '{"p_known":{}}' })).ok, API), true); console.log('✓ 兩步驟：開了之後登入一定要第二步，過了才進得去');
  assert.deepEqual(a.errors, []);
} catch (e) { await a.shot?.('safety-e2e-a').catch(() => {}); await two?.shot?.('safety-e2e-b').catch(() => {}); throw e; } finally { await done(); }

// AI 權限中心、通知、註銷帳號：在畫面上按，再看伺服器和別人那邊是不是真的變了。
//   npm 沒有另外的指令：node tools/social-test/run.mjs account
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { sql, until, tidy } from './signin.mjs';

const a = await account('林夏'), b = await account('藍瀨'), c = await account('周予安'), rb = await befriend(a, b); await befriend(a, c); await befriend(b, c);
const group = async (name) => { const r = await a.rpc('group_create', { p_name: name, p_ids: [b.me.id, c.me.id] }); return r.id || r.room || r; }, team = await group('週末桌遊團'), trip = await group('台南三天兩夜');
const say = (who, room, text) => who.rpc('send', { p_room: room, p_kind: 'text', p_body: text, p_meta: {}, p_client_id: randomUUID() });
await say(a, team, '七點，老地方見'); await say(b, team, '好，我帶那個新的擴充');
await sql("update public.warmth_link_members set joined_at = now() - interval '200 days'");
await open(a); const page = async (hash, sel) => { await a.nav('Social.html#' + hash); await until(() => a.frame('Social.html'), '好友頁'); const f = a.frame('Social.html'); await f.locator('.so-view').last().locator(sel).first().waitFor({ timeout: 15000 }); return f; };   // 同一頁開過兩次的話，底下那一份還在
const top = (f) => f.locator('.so-view').last(), sheet = (f, s, o) => f.locator('.so-sheet:last-of-type ' + s, o);

// ---- AI 權限中心 ----
{
  const f = await page('ai', '.so-empty'); assert.match(await top(f).textContent(), /沒有任何 AI 能讀你的聊天/); await tidy(a, 'ai-none');
  const given = async () => (await a.rpc('ai_mine')).rooms.flatMap((r) => r.features.map((x) => r.name + ' ' + x.feature)).sort();
  await a.rpc('ai_scope', { p_room: team, p_feature: 'digest', p_on: true, p_past: false }); await a.rpc('ai_scope', { p_room: rb, p_feature: 'translate', p_on: true, p_past: true });
  await b.rpc('ai_scope', { p_room: team, p_feature: 'digest', p_on: true, p_past: true });   // 別人同意了什麼，我這裡看不到也動不到
  await sql("update public.warmth_link_ai_scopes set since = now() - interval '74 days' where feature = 'digest' and user_id = $1", a.me.id);
  await until(async () => (await f.locator('.ac-room').count()) === 2, '別處按的同意，這一頁自己長出來'); const since = (await a.rpc('ai_mine')).rooms.find((r) => r.room === team).features[0].since;
  assert.equal(await f.locator('.ac-say > b').textContent(), '2'); await tidy(a, 'ai');
  const digest = f.locator('.ac-room', { hasText: '週末桌遊團' }).locator('.so-sw'); await digest.click(); await until(async () => (await given()).join() === '藍瀨 translate', '收回聊天摘要'); assert.equal(await f.locator('.ac-room').count(), 2, '收回的留在原地，還能再打開');
  await digest.click(); await until(async () => (await given()).length === 2, '再打開'); assert.equal((await a.rpc('ai_mine')).rooms.find((r) => r.room === team).features[0].since, since, '再打開還是原本的範圍，不會多給');
  await top(f).locator('.so-foot .so-btn', { hasText: '全部收回' }).click(); await until(async () => !(await given()).length, '全部收回'); await until(() => f.getByText('現在沒有任何 AI').count(), '大字跟著變'); assert.equal((await b.rpc('ai_mine')).rooms.length, 1, '收回的只有我自己的');
  await f.locator('.so-toast button', { hasText: '復原' }).click(); await until(async () => (await given()).length === 2, '復原'); console.log('✓ AI 權限：看得到、一項一項收回、全部收回、復原');
}

// ---- 通知 ----
{
  const push = readFileSync(new URL('../../supabase/sql/push.sql', import.meta.url), 'utf8'); for (const t of ['warmth_push_subs', 'warmth_push_queue']) await sql(new RegExp(`create table if not exists public\\.${t} \\([\\s\\S]*?\\n\\);`).exec(push)[0]);
  await sql('insert into public.warmth_push_subs(user_id, device_id, endpoint, p256dh, auth, ua) values ($1, $2, $3, $4, $4, $5) on conflict do nothing', a.session.user.id, 'phone-1', 'https://push.invalid/' + randomUUID(), 'k', 'iPhone');
  /** 換成別種裝置：只換外殼的 YWDevice、YWPushSched 說的話 */
  const device = (x) => a.p.evaluate((x) => {
    const Y = window.__realY ||= window.YWDevice, S = window.__realS ||= window.YWPushSched, give = (o, more) => Object.defineProperties(Object.create(o), Object.fromEntries(Object.entries(more).map(([k, v]) => [k, { value: v, configurable: true }])));
    let on = !!x.on, chosen = !!x.on, perm = x.on ? 'granted' : x.perm || 'default'; window.__asked = 0;
    window.YWDevice = give(Y, { info: { ...Y.info, native: false, inApp: false, os: 'ios', osVersion: 18.5, standalone: true, device: 'phone', ...x.info }, capabilities: async () => ({ push: { level: on ? 'yes' : 'setup' } }), on: () => () => {}, permission: give(Y.permission, { request: async (k) => { window.__asked = k; return { ok: true }; } }),
      privacy: give(Y.privacy, { paused: false, chosen: () => chosen, enabled: () => chosen, set: (k, v) => { chosen = on = v; } }), notify: give(Y.notify, { status: async () => ({ permission: perm, channel: on ? 'webpush' : 'none' }), enable: async () => { if (x.refuse) { perm = 'denied'; return { ok: false, code: 'denied' }; } on = chosen = true; perm = 'granted'; return { ok: true }; } }) });
    window.YWPushSched = give(S, { deviceId: () => 'phone-1', test: async () => { window.__asked = 'test'; return { ok: true }; }, run: () => {} });
  }, x);
  const foot = (f) => top(f).locator('.so-foot .so-btn'), saved = async () => (await a.rpc('prefs')).notify?.v || {}, set = (t) => until(async () => t(await saved()), '伺服器存到新的設定');
  await device({ info: { standalone: false } }); let f = await page('notify', '.ac-nt'); await foot(f).filter({ hasText: '怎麼加到主畫面' }).click(); assert.equal(await a.p.evaluate(() => window.__asked), 'install'); assert.match(await f.locator('.ac-lock .say').textContent(), /iPhone 要先把餘溫加到主畫面/); await tidy(a, 'notify-install', [[390, 844]]);
  const again = async (x) => { await device(x); await a.nav('Social.html#safety'); await sleep(300); f = await page('notify', '.ac-nt'); };
  await again({ refuse: true }); await foot(f).filter({ hasText: '開啟通知' }).click(); await until(() => f.locator('.ac-lock .say', { hasText: '允許通知' }).count(), '系統不給的時候說要去哪裡改');
  await again({}); await foot(f).filter({ hasText: '開啟通知' }).click(); await until(() => f.locator('.ac-lock .do .so-btn').count(), '打開了'); assert.equal(await foot(f).count(), 0, '開好了就不用再按'); await f.locator('.do .so-btn', { hasText: '傳一則試試' }).click(); assert.equal(await a.p.evaluate(() => window.__asked), 'test');
  // 推播服務把這台刪了：這台自己不會知道，要能重新連接
  await sql("delete from public.warmth_push_subs where device_id = 'phone-1'"); await again({ on: true }); await foot(f).filter({ hasText: '重新連接' }).waitFor(); await sql('insert into public.warmth_push_subs(user_id, device_id, endpoint, p256dh, auth, ua) values ($1, $2, $3, $4, $4, $5)', a.session.user.id, 'phone-1', 'https://push.invalid/' + randomUUID(), 'k', 'iPhone'); await again({ on: true });

  // 勿擾時段：打開、抓著一頭拖、用鍵盤調；伺服器照這個時間送
  const queue = () => sql("select kind, body, due_at > now() + interval '20 minutes' as late from public.warmth_push_queue where user_id = $1 and sent_at is null and cancelled_at is null", a.session.user.id), empty = () => sql('delete from public.warmth_push_queue');
  await empty(); await say(b, rb, '在嗎'); assert.deepEqual((await queue()).map((x) => x.late), [false], '平常馬上送');
  await f.locator('.ac-quiet .so-sw').first().click(); await set((x) => x.quiet?.on === true); const first = (await saved()).quiet; assert.deepEqual([first.from, first.to, first.except, first.remind], ['23:00', '07:00', true, true]); assert.ok(first.tz, '記得是哪裡的時間');
  const end = f.locator('.ac-end.to'), box = await end.boundingBox(), band = await f.locator('.ac-band').boundingBox(); await a.p.mouse.move(box.x + box.width / 2, box.y + 24); await a.p.mouse.down(); await a.p.mouse.move(box.x + box.width / 2 + band.width / 24, box.y + 24, { steps: 6 }); await a.p.mouse.move(box.x + box.width / 2 + band.width / 12, box.y + 24, { steps: 6 }); assert.match(await f.locator('.ac-hm.to b').textContent(), /^0[89]:/, '拖的時候數字跟著走'); await a.p.mouse.up();
  await set((x) => x.quiet.to === '09:00'); await end.focus(); await a.p.keyboard.press('ArrowLeft'); await set((x) => x.quiet.to === '08:45'); await f.locator('.ac-hm.from input').fill('22:30'); await f.locator('.ac-hm.from input').dispatchEvent('change'); await set((x) => x.quiet.from === '22:30');
  await tidy(a, 'notify');
  const hm = (min) => { const d = new Date(Date.now() + min * 60e3); return new Intl.DateTimeFormat('en-GB', { timeZone: first.tz, hour: '2-digit', minute: '2-digit' }).format(d); };
  await f.locator('.ac-hm.from input').fill(hm(-60)); await f.locator('.ac-hm.from input').dispatchEvent('change'); await f.locator('.ac-hm.to input').fill(hm(120)); await f.locator('.ac-hm.to input').dispatchEvent('change'); await set((x) => x.quiet.to === hm(120) || x.quiet.to === hm(119));
  await empty(); await say(b, rb, '睡了嗎'); assert.deepEqual((await queue()).map((x) => x.late), [true], '勿擾的時候壓到結束才送'); await f.locator('.ac-lock .say', { hasText: '現在勿擾' }).waitFor();
  await a.rpc('friend_set', { p_friend: b.me.id, p_patch: { special: true } }); await empty(); await say(b, rb, '快醒醒'); assert.deepEqual((await queue()).map((x) => x.late), [false], '特別關注的人叫得醒'); await a.rpc('friend_set', { p_friend: b.me.id, p_patch: { special: false } });
  // 種類：訊息關掉就完全不排
  await f.locator('.so-row[role=checkbox]', { hasText: '訊息' }).first().click(); await set((x) => x.message === false); await empty(); await say(b, rb, '？'); assert.equal((await queue()).length, 0, '關掉的種類不會送'); await f.locator('.so-row[role=checkbox]', { hasText: '訊息' }).first().click(); await set((x) => x.message === true);
  // 靜音的聊天：別處靜音，這裡看得到；解除、復原
  const muted = async () => (await a.rpc('rooms')).rooms.find((r) => r.id === trip).muted; await a.rpc('room_update', { p_room: trip, p_patch: { muted: true } }); const off = f.locator('button[aria-label="解除靜音，台南三天兩夜"]'); await off.waitFor(); await off.click(); await until(async () => !(await muted()), '解除靜音'); await f.locator('.so-toast button', { hasText: '復原' }).click(); await until(muted, '復原成靜音');
  await a.p.evaluate(() => { window.YWDevice = window.__realY; window.YWPushSched = window.__realS; }); console.log('✓ 通知：裝置的情形、勿擾時段（拖、鍵盤、時間）、種類、靜音，伺服器都照著做');
}

// ---- 註銷：交出群，再到原本的刪除頁 ----
{
  const f = await page('close', '.ac-bye'), foot = top(f).locator('.so-foot .so-btn'); await until(() => f.locator('.ac-ghost p', { hasText: '老地方見' }).count(), '用自己說過的話示範'); await tidy(a, 'closing');
  assert.match(await foot.textContent(), /交出 2 個群/); await f.locator('.ac-bye .so-row', { hasText: '週末桌遊團' }).click(); await sheet(f, '.so-row', { hasText: '周予安' }).click(); await until(async () => { const r = await b.rpc('room', { p_room: team }); return r.members.find((m) => m.id === c.me.id).owner; }, '別人那邊看到群主換人了');
  await until(() => f.locator('.ac-bye .so-row', { hasText: '現在的群主是周予安' }).count(), '留在原位寫著現在是誰的'); await until(async () => /交出 1 個群/.test(await foot.textContent()), '還剩一個');
  await foot.click(); await sheet(f, '.so-row', { hasText: '解散這個群' }).click(); await f.locator('.so-sheet .so-btn.bad').click(); await until(async () => !(await c.rpc('rooms')).rooms.some((r) => r.id === trip), '解散之後別人的清單裡也沒有了');
  await until(async () => /繼續註銷/.test(await foot.textContent()), '都交出去了'); assert.equal((await a.rpc('rooms')).rooms.some((r) => r.id === team), true, '交出去不等於退群'); await tidy(a, 'closing-ready', [[390, 844]]);
  await foot.click(); await until(() => a.p.frames().find((x) => /Account/.test(x.url())), '開到帳號頁'); const acc = a.p.frames().filter((x) => /Account/.test(x.url())).at(-1); await acc.waitForSelector('.ac-del', { timeout: 15000 }); assert.match(await acc.locator('.ac-del').first().textContent(), /刪除帳號/); assert.match(await acc.locator('.ac-del').first().textContent(), /已離開的成員/);
  assert.ok((await a.rpc('hello')).id, '到這裡為止什麼都還沒刪'); console.log('✓ 註銷：群主交給別人、解散、接到原本的刪除頁');
}
assert.deepEqual(a.errors, []); await done();

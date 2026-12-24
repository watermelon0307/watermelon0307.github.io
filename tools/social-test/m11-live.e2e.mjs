// 直播間：真的把鏡頭（假的裝置）從一個瀏覽器傳到另一個；舉手上麥、關鏡頭、留言、把直播交給別人、結束之後的節目單；離開就停。
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done } from './kit.mjs';
import { go, img, item, list, until } from './m11-lib.mjs';
const ok = (t) => console.log('✓ ' + t), F = (x) => x.frame('Mini.html'), tap = (x, name) => F(x).getByRole('button', { name, exact: true }).last().click(), menu = (x, t) => F(x).locator('.so-menu button').filter({ hasText: t }).first().click();
const a = await account('藍瀨', img('aobuta-mai.jpg')), b = await account('小雨', img('aobuta-tomoe.jpg')), c = await account('阿哲'); for (const x of [b, c]) await befriend(a, x); const room = (await a.rpc('group_create', { p_name: '週末去海邊', p_ids: [b.me.id, c.me.id] })).room;
// 記下每一條從裝置拿到的聲音和畫面：結束之後要全部停掉
for (const x of [a, b]) { await open(x); await x.ctx.addInitScript(() => { const m = navigator.mediaDevices; if (!m) return; window.__got = []; for (const k of ['getUserMedia', 'getDisplayMedia']) { const was = m[k]?.bind(m); if (was) m[k] = async (...o) => { const s = await was(...o); window.__got.push(...s.getTracks()); return s; }; } }); }
const held = (x) => F(x).evaluate(() => (window.__got || []).filter((t) => t.readyState === 'live').map((t) => t.kind)), pic = (x) => F(x).evaluate(() => { const v = document.querySelector('.live-glass video'); return v ? { w: v.videoWidth, t: v.currentTime, on: !v.paused, mine: v.muted } : null; });
const moving = (x, why) => until(async () => { const p = await pic(x); if (!p?.w || !p.on) return false; await sleep(300); return (await pic(x)).t > p.t; }, why, 20000), sound = (x, i = 0) => F(x).evaluate(async (i) => { const els = [document.querySelector('.live-glass video'), ...document.querySelectorAll('.live-stage > audio')], s = els[i]?.srcObject, t = s?.getAudioTracks()[0]; return t ? { live: t.readyState, muted: t.muted, on: !els[i].paused } : null; }, i);

// 甲開台：先看得到自己，還沒有人看得到；按了才開始，群裡的人收到
await go(a, room, 'live'); await tap(a, '開台'); assert.deepEqual(await held(a), [], '還沒按之前不碰鏡頭'); await F(a).locator('.live-ti input').fill('畫畫到睡著為止'); await tap(a, '打開鏡頭'); await F(a).getByRole('button', { name: '開始直播' }).waitFor(); assert.deepEqual((await held(a)).sort(), ['audio', 'video']); assert.equal((await list(b, room, 'live', 'live')).length, 0, '還沒開始，別人看不到');
await tap(a, '開始直播'); await F(a).getByText('你在直播').waitFor(); const x0 = (await list(b, room, 'live', 'live'))[0], id = x0.id; assert.deepEqual([x0.state, x0.title], ['on', '畫畫到睡著為止']); ok('開台了');

// 乙進去看：畫面真的在動，有聲音
await go(b, room, 'live'); await F(b).locator('.live-tv.on').waitFor(); await tap(b, '進去看'); await moving(b, '乙看得到畫面'); const p = await pic(b); assert.equal(p.mine, false, '看的人聽得到聲音'); assert.equal((await sound(b)).muted, false); assert.deepEqual(await held(b), [], '看的人不碰自己的鏡頭、麥克風'); await F(a).getByRole('button', { name: '1 個人在看' }).waitFor(); ok('畫面傳過去了，寬 ' + p.w);
const [s1, s2] = await Promise.all([a, b].map((x) => F(x).locator('.live-say input').fill('同時說話，' + x.nick).then(() => F(x).press('.live-say input', 'Enter')))); void s1; void s2; for (const x of [a, b]) { await F(x).locator('.live-line', { hasText: '同時說話，藍瀨' }).waitFor(); await F(x).locator('.live-line', { hasText: '同時說話，小雨' }).waitFor(); } ok('兩個人同時留言，兩邊都看得到');

// 乙舉手，甲請他上麥，乙同意才開麥克風；甲聽得到
await F(b).getByRole('button', { name: '舉手想說話' }).click(); await F(a).getByText('小雨舉手').waitFor(); await tap(a, '請上麥'); await F(b).getByText('藍瀨請你上麥').waitFor(); assert.deepEqual(await held(b), [], '答應之前不碰麥克風'); await tap(b, '打開麥克風'); await F(b).getByText('你的麥克風開著').waitFor({ timeout: 12000 }); assert.deepEqual(await held(b), ['audio']);
await until(async () => { const s = await sound(a, 1); return s && s.live === 'live' && !s.muted && s.on; }, '甲聽得到乙', 20000); await moving(b, '上麥之後畫面還在'); ok('舉手、上麥、聽得到');
// 甲關鏡頭：乙看到的是說明，不是黑畫面；再打開
await F(a).getByRole('button', { name: '先關掉畫面' }).click(); await F(b).getByText('藍瀨先離開畫面一下').waitFor(); await F(a).getByRole('button', { name: '打開畫面' }).click(); await F(b).getByText('藍瀨先離開畫面一下').waitFor({ state: 'detached' });
// 乙自己放下麥克風：裝置馬上放掉
await F(b).locator('.live-voices .me').click(); await menu(b, '放下麥克風'); await until(async () => (await held(b)).length === 0, '麥克風放掉了'); await moving(b, '放下麥克風之後還是在看'); ok('關鏡頭、放下麥克風');

// 換手：甲把直播交給乙，乙答應、選鏡頭；角色對調，甲看到乙
await F(a).getByRole('button', { name: '1 個人在看' }).click(); await F(a).getByRole('button', { name: '對小雨做什麼' }).click(); await menu(a, '把直播交給他'); await F(a).locator('.so-sheet [aria-label="關閉"]').click(); await F(b).getByText('藍瀨想把直播交給你').waitFor(); await tap(b, '接手'); await F(b).locator('.so-sheet, dialog').getByText('鏡頭', { exact: true }).last().click();
await F(b).getByText('你在直播').waitFor({ timeout: 12000 }); await until(async () => (await held(a)).length === 0, '甲的鏡頭放掉了', 12000); await moving(a, '甲看得到乙'); assert.equal((await item(a, id)).data.host, b.me.id); ok('交給別人播');

// 外人不能看、不能亂結束；乙離開就是結束
await a.rpc('remove', { p_room: room, p_user: c.me.id }); await assert.rejects(c.rpc('live', { p_id: id, p_act: 'enter', p_session: randomUUID(), p_data: {} }), /LINK_FORBIDDEN/); await assert.rejects(a.rpc('live', { p_id: id, p_act: 'set', p_session: null, p_data: { title: '亂改' } }), /LINK_FORBIDDEN/);
await F(b).locator('.live-top [aria-label="返回"]').click(); await F(b).getByText('結束直播？').waitFor(); await F(b).getByRole('button', { name: '結束', exact: true }).last().click(); for (const x of [a, b]) await F(x).getByText('節目單').first().waitFor({ timeout: 9000 }); await until(async () => (await held(b)).length === 0, '結束之後鏡頭放掉了'); const end = await item(a, id); assert.equal(end.state, 'done'); assert.deepEqual(end.data.hosts.map((h) => h.p), [a.me.id, b.me.id]); for (const x of [a, b]) await F(x).locator('.live-sheet').getByText('同時說話，小雨').waitFor(); ok('結束之後兩邊都是節目單，留言都在');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();

// 聊天室跟一起聽、一起看、直播間接起來：頂列下面看得到現在誰在聽、誰在播；以前的「一起聽歌、一起看片」走新的；電影票點了就到那一場，同一個位子只有一個人坐得到。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done, SHOTS } from './kit.mjs';
import { img, item, list, put, track, until } from './m11-lib.mjs';
void SHOTS; const ok = (t) => console.log('✓ ' + t), L = (x) => x.frame('Link.html'), a = await account('藍瀨', img('aobuta-mai.jpg')), b = await account('小雨', img('aobuta-tomoe.jpg')), room = await befriend(a, b);
for (const x of [a, b]) {
  await open(x);   // ext.mjs 的清單還沒加 onair.mjs 那一行之前，先幫它加上；加了之後這裡什麼都不做
  await x.ctx.route('**/os/link/ext.mjs*', async (r) => { const res = await r.fetch(), t = await res.text(); await r.fulfill({ response: res, body: t.includes('./onair.mjs') ? t : t.replace("  () => import('./person.mjs'),", "  () => import('./onair.mjs'),\n  () => import('./person.mjs'),") }); });
}
const chat = async (x) => { await x.nav('Link.html#room=' + room); await L(x).waitForFunction((id) => { const X = window.WarmthLinkExt; return X?.S.chat?.id === id && X.S.chat.info && X.ext.ready; }, room, { timeout: 15000 }); }, back = async (x) => { await L(x).locator('.lk-over .so-bar [aria-label="返回"]').last().click(); await sleep(400); };

// 沒有人在聽就沒有那一條；乙開始聽，甲的聊天室自己出現
await chat(a); await sleep(900); assert.equal(await L(a).locator('.oa').count(), 0); const deck = (await b.rpc('deck', { p_room: room })).item, song = await put(b, room, 'music', 'track', { ...track(101), pos: 1024 }); await b.rpc('play', { p_id: deck.id, p_act: 'here', p_data: {} }); await b.rpc('play', { p_id: deck.id, p_act: 'play', p_data: {} });
const bar = L(a).locator('.oa.music'); await bar.waitFor({ timeout: 6000 }); assert.match(await bar.innerText(), /小雨在聽[\s\S]*海風寄來的信[\s\S]*一起聽/); assert.deepEqual(await a.audit('Link.html'), []); await a.shot('m11-chat-bar'); await bar.click(); await L(a).locator('.music-view .music-wm').waitFor(); assert.match(await L(a).locator('.music-wm').innerText(), /加入一起聽/); await back(a); ok('聊天室看得到小雨在聽，點了就過去');
await b.rpc('play', { p_id: deck.id, p_act: 'here', p_data: { on: false } }); await bar.waitFor({ state: 'detached', timeout: 8000 }); ok('沒有人在聽，那一條就收掉'); void song;

// ＋面板裡只有新的那一套，以前的四個入口不再出現
assert.equal(await L(a).evaluate(async () => { document.querySelector('[data-p="plus"]').click(); await new Promise((q) => setTimeout(q, 300)); const n = document.querySelectorAll('.lk-tool').length && document.querySelectorAll('.lk-tool:is([data-type=draw],[data-type=music],[data-type=video],[data-type=study])').length; document.querySelector('[data-p="plus"]').click(); return n; }), 0);
for (const [type, view, name] of [['music', '.music-view', '一起聽'], ['cinema', '.cinema-view', '一起看'], ['study', '.lk-over .so-view', '一起學習']]) { await L(a).locator('[data-p="plus"]').click(); const k = L(a).locator('.lk-tool[data-a="mini-' + type + '"]'); await k.evaluate((e) => e.scrollIntoView()); await sleep(300); await k.click(); await L(a).locator(view).waitFor(); await back(a); ok(name + '打開的是新的'); }

// 甲排一場、把票發到聊天；乙看到票，點了就到那一場劃位子
const due = new Date(Date.now() + 26 * 36e5).toISOString(), show = await put(a, room, 'cinema', 'show', { title: '海街的雨季', due, data: { src: { t: 'yt', id: 'M7lc1UVf-VE' }, len: 7680000, tz: 'Asia/Taipei' } }); await a.rpc('play', { p_id: show, p_act: 'seat', p_data: { s: 'B3' } });
await a.rpc('send', { p_room: room, p_kind: 'card', p_body: '', p_meta: { card: { t: 'ticket', id: show, title: '假的片名' } }, p_client_id: randomUUID() }); await chat(b); const tk = L(b).locator('.oa-ticket'); await tk.waitFor(); const words = await tk.innerText(); assert.match(words, /海街的雨季/); assert.match(words, /藍瀨坐 B 排 3 號/); assert.doesNotMatch(words, /假的/, '內容由伺服器填'); assert.deepEqual(await b.audit('Link.html'), []); await b.shot('m11-chat-ticket');
await tk.click(); await L(b).locator('.cinema-page .cinema-seats').waitFor(); const seat = (r, n) => L(b).locator('.cinema-seats [data-row="' + r + '"] .seat').nth(n - 1); assert.equal(await seat('B', 3).isDisabled(), true, '有人坐的位子不能點');
const both = await Promise.allSettled([a.rpc('play', { p_id: show, p_act: 'seat', p_data: { s: 'C4' } }), b.rpc('play', { p_id: show, p_act: 'seat', p_data: { s: 'C4' } })]); assert.equal(both.filter((r) => r.status === 'rejected').length, 1); assert.match(both.find((r) => r.status === 'rejected').reason.message, /LINK_TAKEN/); await sleep(500);
await seat('C', 5).click(); await until(async () => (await item(a, show)).marks.some((m) => m.k === 'seat' && m.p === b.me.id && m.v.s === 'C5'), '劃到 C5'); ok('同一個位子只有一個人坐得到，換一個就好'); await list(a, room, 'cinema');
// 以前發出去的邀請卡片照樣打得開
for (let i = 0; i < 4 && await L(b).locator('.lk-over .so-view').count(); i++) await back(b); const voice = await a.rpc('send', { p_room: room, p_kind: 'asset', p_body: '', p_meta: { name: '語音訊息.webm', mime: 'audio/webm', data: readFileSync(new URL('./m11-film.webm', import.meta.url)).toString('base64') }, p_client_id: randomUUID() }); await a.rpc('create_activity', { p_room: room, p_type: 'music', p_client_id: randomUUID(), p_track: voice.id });
await L(b).locator('[data-a=activity]').filter({ hasText: '一起聽歌' }).click(); await L(b).locator('#lksheet').getByText('接受邀請並加入', { exact: true }).waitFor(); ok('舊的邀請卡片還是打得開');
assert.deepEqual([a.errors, b.errors], [[], []]); await done();

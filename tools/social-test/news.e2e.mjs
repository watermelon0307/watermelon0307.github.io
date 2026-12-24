// 真人好友的新訊息提醒：人不在那個聊天室時，靈動島跳出來、響鈴、通知中心有一則、主畫面「聊天」的數字跟著變；
// 正在看的不吵、被小程式蓋著會跳、免打擾不跳、來電響到對方掛斷、關掉訊息通知就只剩數字、登出就停。
import assert from 'node:assert/strict';
import { account, befriend, open, sleep, done } from './kit.mjs';

const [A, B, C] = await Promise.all(['Haru', '藍瀨', '小禾'].map((n) => account(n))), ab = await befriend(A, B), ac = await befriend(A, C); let n = 0;
const say = (who, room, body, meta = {}) => who.rpc('send', { p_room: room, p_kind: 'text', p_body: body, p_meta: meta, p_client_id: 'n' + ++n });
const until = async (fn, what, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { const v = await fn(); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (t) => console.log('  ✓ ' + t);
await say(B, ab, '以前的訊息');

await open(A, { seed: { 'warmth.lang': 'zh-Hant' }, scale: 2 }); const p = A.p, set = (v) => p.evaluate((v) => YWPreferences.save(v), v);
await set({ dnd: false });   // 預設 23:00–08:00 勿擾：測試不看現在幾點
// 數一數外殼真的放了幾次聲音（loop＝來電）
await p.evaluate(() => { window.__rings = []; const go = AudioBufferSourceNode.prototype.start, end = AudioBufferSourceNode.prototype.stop; AudioBufferSourceNode.prototype.start = function (...a) { if (this.context instanceof AudioContext && this.buffer?.duration > .2) { this.__n = window.__rings.push(this.loop ? 'call' : 'msg'); } return go.apply(this, a); }; AudioBufferSourceNode.prototype.stop = function (...a) { if (this.__n) window.__rings[this.__n - 1] += ' stop'; return end.apply(this, a); }; });
const banner = () => p.evaluate(() => document.querySelector('#wos-island .isl-x')?.innerText.replace(/\s+/g, ' ') || ''), rings = () => p.evaluate(() => window.__rings.slice());
const home = () => p.evaluate(() => document.querySelector('iframe[src*="Home.dc.html"]').contentWindow.WOS.instance().A.chat.badge || 0), notes = () => p.evaluate(() => WarmthNotify.count());
const calm = async (what) => { await sleep(1800); assert.equal(await banner(), '', what); }, gone = () => until(async () => !await banner(), '橫幅收起來', 12000);

// 這台裝置沒打開過聊天：自己問一次伺服器，數字先出現；以前的不補跳
await until(() => p.evaluate(() => !!window.WarmthNews), '外殼開始盯著', 20000); await until(async () => await home() === 1, '主畫面的數字'); assert.equal(await banner(), ''); assert.deepEqual(await rings(), []);
ok('新裝置打開就有數字，以前的訊息不補跳');

await say(B, ab, '晚上要不要一起吃飯'); await until(async () => /藍瀨.*晚上要不要一起吃飯/.test(await banner()), '主畫面跳出橫幅'); if (process.env.SHOTS) await A.shot('news-home');
assert.deepEqual(await rings(), ['msg']); assert.equal(await notes(), 1); await until(async () => await home() === 2, '數字加一');
await say(B, ab, '七點？'); await until(async () => /七點/.test(await banner()), '同一個人接著傳，換成最新那句'); assert.equal(await notes(), 1, '同一個聊天室疊成一則');
ok('主畫面：橫幅、響一聲、通知中心一則、數字跟著變');

// 點橫幅 → 進聊天室；讀過以後數字和通知都收掉
await p.click('#wos-island .isl-x'); const f = await until(() => A.frame('Link.html'), '聊天室'); await f.locator('.lk-bub', { hasText: '七點' }).waitFor({ timeout: 20000 }); await until(async () => await notes() === 0, '看過就拿掉通知'); await until(async () => await home() === 0, '數字歸零');
await f.waitForFunction(() => window.WarmthLinkExt?.ext?.ready); const heard = (await rings()).length; await say(B, ab, '我訂好位子了'); await f.locator('.lk-bub', { hasText: '訂好位子' }).waitFor(); await calm('正在看的聊天室不跳'); assert.equal((await rings()).length, heard, '也不響');
ok('點橫幅進聊天室；正在看的不吵');

// 在別人的聊天室：跳出來，點了直接換過去（同一個視窗）
await say(C, ac, '作業借我看'); await until(async () => /小禾.*作業借我看/.test(await banner()), '別人傳來的'); if (process.env.SHOTS) await A.shot('news-room'); await p.click('#wos-island .isl-x');
await until(() => f.evaluate((r) => WarmthLinkExt.S.chat?.id === r, ac), '換到小禾的聊天室'); await f.locator('.lk-bub', { hasText: '作業借我看' }).waitFor(); assert.equal(await p.evaluate(() => document.querySelectorAll('.wos-win iframe[src*="Link.html"]').length), 1);
ok('在別的聊天室：點橫幅直接換過去');

// 上面蓋著小程式：會跳、不算看過；點橫幅收起小程式
const read = async () => (await C.rpc('messages', { p_room: ac, p_limit: 5 })).seen; await until(async () => await read() > 0, '已讀'); const was = await read();
await f.evaluate(() => WarmthLinkExt.mini('todo')); await f.locator('.lk-over').waitFor(); await sleep(600); await say(C, ac, '快點啦'); await until(async () => /快點啦/.test(await banner()), '小程式蓋著也看得到'); assert.equal(await read(), was, '蓋著的時候還沒讀');
await p.click('#wos-island .isl-x'); await f.locator('.lk-over').waitFor({ state: 'detached' }); await until(async () => await read() > was, '收起來才算讀過');
ok('小程式蓋著：會提醒，收起來才算已讀');

// 剛在聊天裡看過就點開小程式：那一則不再跳。橫幅還在的時候自己走進那個聊天室：看過就收，不會一直蓋著上面的返回鍵
await gone(); await say(C, ac, '看看這份待辦'); await f.locator('.lk-bub', { hasText: '看看這份待辦' }).waitFor(); await f.evaluate(() => WarmthLinkExt.mini('todo')); await f.locator('.lk-over').waitFor(); await calm('剛看過的不再跳'); await f.evaluate(() => WarmthLinkExt.over.close(true));
await p.evaluate(() => { const go = window.WarmthIsland; window.__off = []; window.WarmthIsland = { ...go, friendOff: (k) => { window.__off.push(k); go.friendOff(k); } }; WarmthOS.home(); }); await sleep(900);
await say(C, ac, '等你'); await until(async () => /等你/.test(await banner()), '主畫面的橫幅'); await p.evaluate((r) => WarmthOS.nav(new URL('os/Link.html#room=' + r, document.baseURI).href, {}), ac); await until(() => p.evaluate((r) => window.__off.includes('room:' + r), ac), '看過就收起橫幅'); await gone();
ok('自己走進聊天室看過：橫幅跟著收起來');

// 免打擾不跳不響；設成特別關注就會
await p.evaluate(() => WarmthOS.home()); await sleep(900); await A.rpc('room_update', { p_room: ab, p_patch: { muted: true } }).catch(() => A.rpc('mute', { p_room: ab, p_on: true }));
const count = (await rings()).length; await say(B, ab, '免打擾的訊息'); await calm('免打擾不跳'); assert.equal((await rings()).length, count); assert.equal(await home(), 0, '免打擾不算進數字');
await A.rpc('friend_set', { p_friend: B.me.id, p_patch: { special: true } }); await say(B, ab, '特別關注的訊息'); await until(async () => /特別關注的訊息/.test(await banner()), '特別關注還是會跳'); await gone();
ok('免打擾安靜，特別關注例外');

// 來電：一直響到對方掛斷
const call = await B.rpc('create_activity', { p_room: ab, p_type: 'voicecall', p_client_id: 'call1' }), id = call.meta.activity; await until(async () => /藍瀨.*邀請你語音通話/.test(await banner()), '來電橫幅'); if (process.env.SHOTS) await A.shot('news-call');
await until(async () => (await rings()).at(-1) === 'call', '來電鈴聲'); await B.rpc('call', { p_id: id, p_action: 'end', p_sdp: null }); await until(async () => (await rings()).at(-1) === 'call stop' && !await banner(), '掛斷就停');
ok('來電響到對方掛斷');

// 裝置設定：只顯示名稱；整個關掉就只剩數字
await set({ dnd: true, dndFrom: '00:00', dndTo: '23:59' }); const night = (await rings()).length; await say(B, ab, '半夜的訊息'); await until(async () => /半夜的訊息/.test(await banner()), '勿擾時段還是看得到'); assert.equal((await rings()).length, night, '勿擾時段不出聲'); await set({ dnd: false }); await gone();
await set({ preview: 'name' }); await say(B, ab, '不想被看到的內容'); await until(async () => /藍瀨.*傳了一則訊息/.test(await banner()), '只顯示名稱'); assert.ok(!(await p.evaluate(() => JSON.stringify(localStorage))).includes('不想被看到的內容'), '內容也不留在這台裝置'); await gone();
await set({ preview: 'full', notify: false }); const now = await home(), quietly = (await rings()).length; await say(B, ab, '關掉通知以後'); await until(async () => await home() === now + 1, '數字照樣加'); await calm('訊息通知關著就不跳'); assert.equal((await rings()).length, quietly);
ok('深夜勿擾只是不出聲；只顯示名稱、關掉訊息通知都照設定');

// 登出就停
await p.evaluate(() => YowenID.logout()).catch(() => {}); await until(() => p.evaluate(() => !window.WarmthNews).catch(() => true), '登出以後不再盯著');
ok('登出就停');
assert.deepEqual(A.errors, []); await done();

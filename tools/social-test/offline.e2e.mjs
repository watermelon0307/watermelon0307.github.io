// 沒有網路：聊天列表、最近打開過的聊天室照樣看得到（這台裝置留著的那一份），寫的話先排隊；連上之後補送、補收，跟伺服器對齊。
// 伺服器說已經不在那個聊天裡，留著的那份馬上刪；登出之後，好友寫的內容不留在這台。
import assert from 'node:assert/strict';
import { account, befriend, open, sleep, done } from './kit.mjs';

const [A, B, C] = await Promise.all(['Haru', '藍瀨', '小禾'].map((n) => account(n))), ab = await befriend(A, B), ac = await befriend(A, C); let n = 0;
const say = (who, room, body) => who.rpc('send', { p_room: room, p_kind: 'text', p_body: body, p_meta: {}, p_client_id: 'o' + ++n });
const until = async (fn, what, ms = 25000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { const v = await fn().catch(() => null); if (v) return v; } throw new Error('等不到：' + what); };
const ok = (t) => console.log('  ✓ ' + t);
const kept = () => A.p.evaluate(async () => { if (!(await indexedDB.databases()).some((d) => d.name === 'warmth-social')) return []; const db = await new Promise((ok, no) => { const r = indexedDB.open('warmth-social'); r.onsuccess = () => ok(r.result); r.onerror = no; }); const keys = await new Promise((ok) => { const q = db.transaction('kv').objectStore('kv').getAllKeys(); q.onsuccess = () => ok(q.result); }); db.close(); return keys.map(String); });
const group = (await A.rpc('group_create', { p_name: '週末看海', p_ids: [B.me.id, C.me.id] })).room;
await say(B, ab, '明天要不要去海邊'); await say(A, ab, '好啊，幾點'); await say(B, ab, '早上九點車站集合'); await say(C, group, '我帶相機'); await say(C, ac, '週末見');

await open(A, { seed: { 'warmth.lang': 'zh-Hant' }, scale: 2 }); const p = A.p;
const list = () => A.frame('Main.dc.html'), inbox = async () => (await list().locator('.wx-pane.on').innerText()).replace(/\s+/g, ' '), room = () => A.frame('Link.html');
const enter = async (name) => { await list().locator('.wx-pane.on button', { hasText: name }).first().click({ timeout: 30000 }); return until(async () => room(), '聊天室'); };
const leave = async () => { await room().locator('[data-a=back]').first().click({ timeout: 30000 }); await until(async () => !(await p.evaluate(() => [...document.querySelectorAll('iframe[src*="Main.dc.html"]')].some((f) => f.contentDocument.querySelector('.wos-nest.on')))), '回到列表'); };
const lines = async () => (await room().locator('#lk-msgs').innerText()).replace(/\s+/g, ' '), head = async () => (await room().locator('#lk-chead').innerText()).replace(/\s+/g, ' ');
const fresh = async () => { await p.reload({ timeout: 45000 }); await p.waitForFunction(() => window.WarmthOS && window.YowenID?.session()?.id, null, { timeout: 45000 }); await p.waitForSelector('iframe[src*="Home.dc.html"]'); await sleep(600); await A.nav('Main.dc.html'); };

await A.nav('Main.dc.html'); await until(async () => /藍瀨.*九點車站集合/.test(await inbox()) && /週末看海/.test(await inbox()), '聊天列表');
await enter('藍瀨'); await until(async () => /九點車站集合/.test(await lines()), '訊息'); await until(async () => (await kept()).some((k) => k.includes('room:' + ab)), '留了一份');
await leave(); await say(B, ab, '對了，要帶泳衣嗎'); await until(async () => /藍瀨.*要帶泳衣嗎/.test(await inbox()), '列表有新的一則');   // 聊天室沒再打開：這台只有列表知道
ok('有網路：列表和聊天室照常');

// ---------- 沒有網路，整個 App 重開 ----------
await sleep(1000); A.cut(true); await fresh(); const first = await until(inbox, '聊天列表那一頁', 40000);
assert.ok(!/還很安靜|去找角色/.test(first), '不知道有沒有聊天時不說「很安靜」：' + first);
await until(async () => /藍瀨.*要帶泳衣嗎/.test(await inbox()) && /小禾/.test(await inbox()) && /週末看海.*我帶相機/.test(await inbox()), '離線的聊天列表').catch(async (e) => { throw new Error(e.message + '：' + await inbox()); });
if (process.env.SHOTS) await A.shot('offline-list');
await enter('藍瀨'); await until(async () => /明天要不要去海邊.*好啊，幾點.*九點車站集合/.test(await lines()), '離線的訊息');
await until(async () => /連不上伺服器/.test(await head()), '頂列說連不上'); await until(async () => /九點車站集合.*還有新訊息，連上後顯示/.test(await lines()), '說清楚還有沒收到的'); assert.ok(!/登入|重新登入/.test(await room().locator('body').innerText()), '不會叫人重新登入');
const mine = await room().locator('.lk-msg.cr-mine, .lk-msg.mine').count(); assert.ok(mine >= 1, '分得出哪邊是自己說的');
if (process.env.SHOTS) await A.shot('offline-room');
ok('沒有網路：列表、聊天室都打得開，頂列寫著連不上');

// ---------- 離線寫的話排隊；離開再進來還在 ----------
await room().locator('#lk-in').fill('我會早點到'); await room().locator('.lk-send').click(); await until(async () => /我會早點到/.test(await lines()), '自己的話先出現');
await until(async () => /等待連線/.test(await room().locator('#lk-msgs').innerText()), '標成等待連線'); if (process.env.SHOTS) await A.shot('offline-wait');
await fresh(); await enter('藍瀨'); await until(async () => /九點車站集合.*我會早點到/.test(await lines()), '重開之後排隊的那句還在');
ok('離線寫的話排隊，重開 App 還在');

// ---------- 這段時間對方也說話；連上之後兩邊對齊，不重複 ----------
await say(B, ab, '記得帶外套'); await say(C, ac, '到了跟我說'); A.cut(false); await p.evaluate(() => window.dispatchEvent(new Event('online')));
await until(async () => /記得帶外套/.test(await lines()), '補收', 40000); await until(async () => !/連不上/.test(await head()), '頂列恢復');
const got = await until(async () => { const l = (await B.rpc('messages', { p_room: ab, p_limit: 20 })).messages.filter((m) => m.body === '我會早點到'); return l.length && l; }, '補送', 40000); assert.equal(got.length, 1, '只送一次');
await sleep(1500); const text = await lines(); assert.equal(text.split('我會早點到').length, 2, '畫面上也只有一句'); assert.ok(!/等待連線/.test(text));
ok('連上之後補送、補收，不重複');

// ---------- 被移出群聊：留著的那份刪掉 ----------
await leave(); await enter('週末看海'); await until(async () => /我帶相機/.test(await lines()), '群聊'); await until(async () => (await kept()).some((k) => k.includes('room:' + group)), '群聊留了一份');
// 小程式在這兩個聊天室各留了一份內容、一份成員名單，還有一張看過的照片
const UID = A.session.user.id, extra = () => p.evaluate(async () => { const db = await new Promise((ok, no) => { const r = indexedDB.open('warmth-social'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }), all = (s) => new Promise((ok) => { const q = db.transaction(s).objectStore(s).getAllKeys(); q.onsuccess = () => ok(q.result); }); const out = [...(await all('kv')).filter((k) => /^(mini|room):/.test(k)), ...await all('blob')]; db.close(); return out; });
await p.evaluate(async ([u, a, b]) => { const db = await new Promise((ok, no) => { const r = indexedDB.open('warmth-social'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); await new Promise((ok, no) => { const t = db.transaction(['kv', 'blob'], 'readwrite'), kv = t.objectStore('kv'); for (const id of [a, b]) { kv.put({ at: Date.now(), rev: 1, items: [] }, 'mini:' + u + ':' + id + ':wish'); kv.put({ id }, 'room:' + u + ':' + id); } kv.put({ id: 'ch', parent: b }, 'room:' + u + ':channel-of-b'); t.objectStore('blob').put({ at: Date.now() }, 'photo-1'); t.oncomplete = ok; t.onerror = () => no(t.error); }); db.close(); }, [UID, group, ab]);
await leave(); await A.rpc('leave', { p_room: group });
await until(async () => !(await kept()).some((k) => k.startsWith('last:') && k.includes('room:' + group)), '不在群裡，留著的那份刪掉', 30000);
await until(async () => !(await extra()).some((k) => k.includes(group)), '小程式的內容和成員名單也刪掉', 15000); const rest = await extra(); assert.ok(rest.includes('mini:' + UID + ':' + ab + ':wish') && rest.includes('room:' + UID + ':channel-of-b'), '還在的聊天室不動：' + rest); assert.ok(!rest.includes('photo-1'), '照片也不留');
assert.ok((await kept()).some((k) => k.includes('room:' + ab)), '其他的還在'); await A.rpc('clear', { p_room: ab }); await until(async () => !(await kept()).some((k) => k.startsWith('last:') && k.includes('room:' + ab)), '在別台清空過，這台的也刪掉', 30000);
ok('退群、在別台清空過：這台留著的那份跟著刪');

// ---------- 登出：好友寫的內容不留在這台 ----------
// 登出後的頁面看到的是別塊儲存區（yw-idn.js），所以這裡看實際的鍵名與資料庫
const me = A.session.user.id, ALT = '11111111-1111-4111-8111-111111111111';
const whole = () => p.evaluate(async () => {
  const kv = {}, R = window.__ywIdbRaw; for (const { name } of await R.dbs.call(indexedDB)) if (name.startsWith('warmth-social')) {
    const db = await new Promise((ok, no) => { const r = R.open.call(indexedDB, name); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    kv[name] = await new Promise((ok) => { const t = db.transaction(['kv', 'blob', 'face']), out = []; for (const s of ['kv', 'blob', 'face']) t.objectStore(s).getAllKeys().onsuccess = (e) => out.push(...e.target.result.map((k) => s + ' ' + k)); t.oncomplete = () => ok(out); }); db.close();
  }
  const ls = Object.keys(localStorage); return { kv, box: ls.filter((k) => k.includes('acct.social.')).map((k) => k.split('acct.social.')[1]), bell: ls.filter((k) => k.endsWith('notify.v1')).flatMap((k) => JSON.parse(localStorage[k]).list.map((e) => e.kind)), mark: ls.some((k) => k.endsWith('warmth.acct.left')), plans: ls.some((k) => k.endsWith('warmth.acct.link.plans')) };
});
// 檔案庫：對方傳的檔案打開過，就留在這台（warmth-files）
const files = () => p.evaluate(async () => { const R = window.__ywIdbRaw; let n = 0; for (const { name } of await R.dbs.call(indexedDB)) if (name.startsWith('warmth-files')) { const db = await new Promise((ok, no) => { const r = R.open.call(indexedDB, name); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); n += await new Promise((ok) => { const q = db.transaction('f').objectStore('f').count(); q.onsuccess = () => ok(q.result); }); db.close(); } return n; });
const fid = crypto.randomUUID(); await B.rpc('mini_file_put', { p_room: ab, p_id: fid, p_part: 0, p_data: Buffer.from('她寫的稿子').toString('base64'), p_info: { name: '稿子.txt', mime: 'text/plain', size: 15, of: 1 } });
assert.equal(await p.evaluate(async (id) => (await (await import('/os/mini/files-store.mjs')).fileBlob(id)).text(), fid), '她寫的稿子'); await until(async () => (await files()) === 1, '看過的檔案留在這台');
// 筆記的 WebDAV：同步紀錄裡有朋友寫的頁名，登出要清掉；網址和帳密是自己的，留著（warmth-dav）
const dav = () => p.evaluate(async () => { const R = window.__ywIdbRaw, out = []; for (const { name } of await R.dbs.call(indexedDB)) if (name.startsWith('warmth-dav')) { const db = await new Promise((ok, no) => { const r = R.open.call(indexedDB, name); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); out.push(...await new Promise((ok) => { const q = db.transaction('d').objectStore('d').getAll(); q.onsuccess = () => ok(q.result); })); db.close(); } return out; });
await p.evaluate(async (room) => (await import('/os/mini/notes-dav.mjs')).setting.set(room, { url: 'https://dav.example/', user: '我', pass: '密', was: { x: { path: '她寫的頁名.md' } }, pics: { '她的圖.jpg|1': 'x' } }), ab);
await p.evaluate(async ({ me, ALT }) => {   // 平常要用很久才會有的：看過的名片、轉成文字的語音、草稿、通知、小號的資料庫
  const put = (k, v) => localStorage.setItem('warmth.acct.social.' + k, JSON.stringify({ u: me, t: 1, v })); put('cardseen', { cards: [{ id: 'x' }] }); put('heard', { 9: '她說的話' }); put('diary.draft.x.new', '我寫到一半'); put('outbox', []); localStorage.setItem('warmth.acct.link.plans', JSON.stringify({ v: 1, u: me, t: 1, d: { rooms: [{ id: 'x', name: '藍瀨' }] }, rows: [] }));
  WarmthNotify.timer(); await new Promise((r) => setTimeout(r, 400));
  localStorage.setItem('yw.idn', JSON.stringify({ acct: me, origin: 'main', active: 'main', list: [{ identity_id: 'main', status: 'active' }, { identity_id: ALT, status: 'active' }] }));
  await new Promise((ok) => { const r = __ywIdbRaw.open.call(indexedDB, 'warmth-social~' + ALT, 1); r.onupgradeneeded = () => { for (const s of ['blob', 'face', 'kv']) r.result.createObjectStore(s); r.transaction.objectStore('kv').put({ list: [] }, 'last:' + me + ':rooms'); }; r.onsuccess = () => { r.result.close(); ok(); }; });
}, { me, ALT });
const before = await until(async () => {   // 每次對過未讀，沒有未讀的聊天室會從通知裡拿掉；這一間是假的，剛好碰上就再放一次
  await p.evaluate(async () => { WarmthNotify.friend({ key: 'room:x', room: 'x', id: 1, name: '藍瀨', text: '明天見', full: true }); await new Promise((r) => setTimeout(r, 300)); }); const w = await whole(); return w.bell.includes('friend') && w;
}, '通知中心有好友的一則');
assert.ok(before.kv['warmth-social'].some((k) => k.startsWith('kv last:' + me)) && before.box.includes('contacts') && before.plans, JSON.stringify({ plans: before.plans, ...before }).slice(0, 600));
// 從設定的「退出登入」那一列登出：先問，按取消什麼都不變，按確定才登出
await A.nav('Settings.dc.html'); const set = await until(async () => A.frame('Settings.dc.html'), '設定'); await set.locator('.sh-cat[data-cat=account]').click({ timeout: 30000 });
const tap = async (yes) => { const ask = p.waitForEvent('dialog', { timeout: 30000 }).then(async (d) => { await d[yes ? 'accept' : 'dismiss'](); return d.message(); }); set.locator('[data-wos=logout]').click().catch(() => {}); assert.match(await ask, /要退出登入嗎/); };
await tap(false); await sleep(400); assert.ok(await p.evaluate(() => !!YowenID.session()?.id && WarmthOS.current === 'Settings'), '按取消還登入著');
await tap(true); await until(async () => /\/intro\//.test(p.url()), '回到登入頁', 45000);
let after; await until(async () => !(after = await whole()).mark, '登入頁把剩下的刪完', 45000);
assert.deepEqual(Object.values(after.kv).flat().filter((k) => /^kv (last|mini|room|faces|th|forge):|^(blob|face) /.test(k)), [], '資料庫'); assert.ok('warmth-social~' + ALT in after.kv);
assert.deepEqual(after.box.filter((k) => /^(me|contacts|moments|bonds|cardseen|heard|looks|home\..*|badge)$/.test(k)), [], '小快取'); assert.ok(after.box.includes('outbox') && after.box.includes('diary.draft.x.new'), '自己寫的還在：' + after.box); assert.ok(!after.plans, '好友約定與寵物的那一份');
assert.ok(!after.bell.includes('friend') && after.bell.includes('timer'), '通知中心：' + after.bell);
assert.equal(await files(), 0, '對方傳的檔案也刪了'); assert.deepEqual(await dav(), [{ url: 'https://dav.example/', user: '我', pass: '密', was: {}, pics: {} }], 'WebDAV 只留自己的網址和帳密');
ok('登出之後不留好友的聊天、名片與通知；自己寫的還在');
assert.deepEqual(A.errors, []); await done(); console.log('離線看聊天：通過');

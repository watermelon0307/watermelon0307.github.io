// until 20270310
// 新的畫面先上線、資料庫還沒更新：原本的聯機聊天照常能用，新的畫面說「等更新」，不會白掉、不會一直轉。
import { strict as assert } from 'node:assert';
import { account, befriend, open, sleep, done } from './kit.mjs';
const a = await account('藍瀨'), b = await account('Haru'), c = await account('木棉'), direct = await befriend(a, b); await befriend(a, c);
const room = (await a.rpc('group_create', { p_name: '週三讀書會', p_ids: [b.me.id, c.me.id] })).room;
await open(a); await open(b); const ok = (t) => console.log('✓ ' + t), bad = [];
const bubble = (f, t) => f.locator('.lk-bub', { hasText: t }).first().waitFor({ timeout: 10000 });

// ---------- 原本的聊天 ----------
await a.nav('Link.html'); let f = a.frame('Link.html'); await f.locator('#lk-home').waitFor(); await f.locator('text=週三讀書會').first().waitFor(); await sleep(500);
await a.shot('old-home'); ok('好友首頁列得出原本的聊天');
for (const [id, word] of [[direct, '今天要一起玩遊戲嗎？'], [room, '週三見']]) {
  for (const x of [a, b]) { await x.nav('Link.html#room=' + id); await x.frame('Link.html').waitForSelector('#lk-msgs, .lk-msgs', { timeout: 15000 }); }
  const fa = a.frame('Link.html'), fb = b.frame('Link.html'); await fa.locator('textarea').first().fill(word); await fa.locator('[data-a="send"]').click();
  await bubble(fb, word); await fb.locator('textarea').first().fill('收到 ' + word.slice(0, 2)); await fb.locator('[data-a="send"]').click(); await bubble(fa, '收到 ' + word.slice(0, 2));
}
ok('私聊、群聊都能傳、即時收得到'); f = a.frame('Link.html');
await f.locator('.lk-bub', { hasText: '收到 週三' }).first().click({ button: 'right' }).catch(() => {}); await sleep(500); await a.shot('old-menu'); await a.p.keyboard.press('Escape'); await sleep(300);
await a.nav('Link.html#room=' + direct); await sleep(800); await f.locator('button[data-p=plus]').click(); await sleep(500); await a.shot('old-plus');
const tools = await f.locator('.lk-tool b').allInnerTexts(); for (const t of ['一起畫畫', '一起聽歌', '一起看片']) assert.ok(tools.includes(t), '原本的還在：' + t + '　' + tools.join()); for (const t of ['小程式', '一起聽', '共同畫板', '虛擬禮物']) assert.ok(!tools.includes(t), '還用不了的不放：' + t);
await f.locator('[data-a="info"]').first().click(); await sleep(700); await a.shot('old-info'); assert.ok(await f.locator('[aria-label="查找聊天記錄"]').count()); await f.locator('[data-a="preferences"]').click(); await f.locator('text=允許傳訊息').waitFor(); await f.locator('[role=switch]', { hasText: /允許邀請/ }).or(f.locator('[aria-label="允許邀請"]')).first().click(); await sleep(600);
assert.equal((await a.rpc('friends')).friends.find((x) => x.id === b.me.id).invites, false, '分組與權限改得動'); await a.shot('old-pref'); await a.p.keyboard.press('Escape'); await sleep(300); ok('＋面板、聊天資訊打得開');
assert.deepEqual([a.errors, b.errors], [[], []]);

// ---------- 每一個新的畫面 ----------
const state = (f) => f.evaluate(() => { const v = [...document.querySelectorAll('.so-view')].at(-1); return { title: v?.querySelector('h1')?.textContent || '', wait: !!v?.querySelector('.so-wait'), text: ((v?.querySelector('.so-body') || v)?.textContent || '').replace(/\s+/g, ' ').trim(), toast: document.querySelector('.so-toast.on')?.textContent || '' }; });
async function look(page, name, hash) {
  a.errors.length = 0; let f = a.frame(page); await f.evaluate((x) => { document.querySelectorAll('.so-toast.on').forEach((t) => t.classList.remove('on')); location.hash = x; }, hash); const t = Date.now(); let s;
  do { await sleep(200); s = await state(a.frame(page)); } while ((s.wait || !s.text) && Date.now() - t < 6000);
  if (/還沒載入/.test(s.toast)) bad.push(name + '　檔案載不到'); if (s.wait) bad.push(name + '　一直在讀取'); else if (!s.text) bad.push(name + '　整頁是空的　' + s.toast); if (!s.title) bad.push(name + '　沒有標題'); for (const e of a.errors) bad.push(name + '　' + e.slice(0, 160));
  if (process.env.VERBOSE) console.log(name.padEnd(20), s.text.slice(0, 90), s.toast && '／' + s.toast);
}
const SKIP = new Set(['join', 'card', 'list', 'work']), ID = { u: b.me.id, friend: b.me.id, members: room, search: direct, bookmarks: direct, group: room, schedule: direct, guestbook: a.me.id, gifts: a.me.id };
const keys = (page, file) => a.frame(page).evaluate(async (file) => Object.keys((await import(file)).ROUTES), file);
await a.nav('Social.html#me'); await sleep(1200); for (const k of await keys('Social.html', './social/app.mjs')) if (!SKIP.has(k)) await look('Social.html', 'social/' + (k || 'contacts'), '#' + k + (ID[k] ? '=' + ID[k] : ''));
await a.nav('Profile.html#den'); await sleep(1200); for (const k of await keys('Profile.html', './profile/app.mjs')) if (!SKIP.has(k)) await look('Profile.html', 'profile/' + (k || 'home'), '#' + k + (ID[k] ? '=' + ID[k] : ''));
await a.nav('Mini.html#room=' + direct); await sleep(1200); await look('Mini.html', 'mini', '#room=' + direct); await look('Mini.html', 'mini/todo', '#room=' + direct + '&app=todo');
console.log(bad.length ? bad.map((x) => '✗ ' + x).join('\n') : '✓ 每一個新的畫面都說得清楚，沒有白頁、沒有一直轉'); await done(); process.exit(bad.length ? 1 : 0);

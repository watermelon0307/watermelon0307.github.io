#!/usr/bin/env node
/* Instagram、X 排版：列表的分類和選單、底列、首頁動態、通知頁、整則貼文都接在真的功能上；換回別款不留痕跡。
   PLAYWRIGHT_MODULE=… node tools/check/chat-igx.e2e.mjs [dusk|ink] */
import assert from 'node:assert/strict';
import { start, sleep } from '../look-test/rig.mjs';
const only = process.argv[2], ok = (t) => console.log('✓ ' + t);
const until = async (fn, what) => { for (let i = 0; i < 80; i++) { if (await fn()) return; await sleep(120); } throw new Error('等不到：' + what); };

async function run(K) {
  const ig = K === 'dusk', r = await start({ width: 390, height: 844, chat: false }), P = r.page; await r.provider(); await r.nav('Main.dc.html', 1800);
  await P.evaluate(async (K) => {
    const db = YWVecMemApp.db, now = Date.now(), out = [];
    for (const name of ['甲未讀', '乙置頂']) out.push(((x) => (x.character || x).id)(await (await fetch('/api/characters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, kind: 'custom', data: { age: '26', persona: '溫和' } }) })).json()));
    out.forEach((id, i) => { const c = db.get("SELECT id FROM conversations WHERE members=? AND type='direct'", JSON.stringify([id])).id; db.run('DELETE FROM messages WHERE conversation_id=?', c); db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)', 'ix' + i, c, id, 'text', '在嗎', '{}', now - (i + 1) * 6e4); db.run('UPDATE conversations SET last_message_at=?, last_read_at=?, pinned=? WHERE id=?', now - i, i ? now + 1 : 0, i, c); });
    localStorage.setItem('warmth.chat.look.style', K); localStorage.setItem('warmth.mem.hint', '1');
  }, K);
  await r.boot(); let m = await r.nav('Main.dc.html', 1800); const pane = '.wx-pane.on ', click = async (f, s) => { await f.locator(s).first().click(); await sleep(450); };
  const names = () => m.evaluate(() => [...document.querySelectorAll('.wx-pane.on .cs-list .cs-row .cs-name')].map((x) => x.textContent));

  // ---- 聊天列表 ----
  assert.equal(await m.locator('.cs-nav:not(.cs-roomnav) button').count(), 5); assert.equal(await m.locator(pane + '#wx-q').getAttribute('placeholder'), '搜尋');
  assert.equal(await m.locator(pane + '.cs-chips').count(), 0); assert.equal(await m.locator(pane + '.cs-pinr').count(), 1);
  await click(m, pane + '[data-cs-tm]'); assert.equal(await m.locator('.cs-tmenu:visible').count(), 1); await click(m, '.cs-tmenu:visible [data-f="unread"]'); assert.deepEqual(await names(), ['甲未讀']);
  await click(m, pane + '[data-cs-tm]'); await m.keyboard?.press?.('Escape'); await click(m, '.cs-tmenu:visible [data-f="all"]'); assert.equal((await names()).length, 2); ok(K + ' 列表：五顆底列、搜尋、置頂圖釘、篩選選單');

  // ---- 聊天室 ----
  await click(m, pane + '.cs-list .cs-row'); await sleep(1300);
  assert.match(await m.evaluate(() => document.querySelector('.cr-div')?.innerText || ''), /(凌晨|上午|中午|下午|晚上)\d{1,2}:\d\d/);
  const rn = m.locator('.cs-roomnav:visible'); assert.equal(await rn.count(), ig ? 0 : 1);
  if (!ig) { await m.locator('.cr-inbar textarea, .cr-inbar input').first().focus(); await until(async () => !(await rn.count()), '打字時收起分頁列'); await m.evaluate(() => document.activeElement.blur()); await until(async () => !!(await rn.count()), '打完字分頁列回來');
    await click(m, '.cr-plus'); await m.locator('.cr-tool:visible', { hasText: '表情包' }).click(); await until(() => m.locator('.stkp:visible').count(), '貼圖面板從「更多」打開'); await m.locator('.stkp .stkc').first().waitFor(); }
  ok(K + ' 聊天室：' + (ig ? '底列收起' : '底列還在，打字時收起'));

  // ---- 首頁（朋友圈） ----
  await r.boot(); m = await r.nav('Main.dc.html', 1500); await click(m, '.cs-nav [data-wx-tab="@Moments"]');
  const mom = () => P.frames().find((f) => /Moments\.dc\.html/.test(f.url())); await until(() => mom() && mom().evaluate(() => !!document.querySelector('.som-top')).catch(() => false), '首頁打開'); let f = mom();
  assert.equal(await f.locator('.som-top [data-som="back"]').count(), 0, '從聊天進來用底列回去，不放返回鍵'); await sleep(900); assert.equal(await P.locator('.wos-win.top .wos-crumb:visible').count(), 0, '系統的「回到聊天」不蓋住左上角');
  await f.evaluate(async () => {
    const v = YWMomWx.vals; let c; YWMomWx.vals = (a, o) => { c = window.__c = a; return v(a, o); }; document.querySelector('#mfeed').dispatchEvent(new Event('scroll')); for (let i = 0; i < 40 && !c; i++) await new Promise((q) => setTimeout(q, 100));
    const k = c.NPCS[0], n = Date.now(), b = (o) => Object.assign({ likes: [], comments: [], imgs: [], hide: [], seen: [], men: [], vis: 0, style: 'glass' }, o), cv = document.createElement('canvas'); cv.width = cv.height = 40; cv.getContext('2d').fillRect(0, 0, 40, 40); const im = { d: cv.toDataURL() };
    c.setData((d) => Object.assign({}, d, { unread: 2, posts: [b({ id: 1, by: k, at: n - 3.5 * 36e5, t: 'img', text: '走到一半就在雲裡', imgs: [im, im, im], comments: [1, 2, 3, 4].map((x) => ({ by: k, text: '留言' + x, at: n })) }), b({ id: 2, by: 'me', at: n - 5 * 36e5, t: 'text', text: '今天什麼都沒做' }), b({ id: 3, by: k, at: n - 36e5, exp: n + 7e7, t: 'story', text: '', imgs: [im] })],
      notes: [{ id: 1, by: k, like: true, text: '', at: n - 6e5, post: 2, rel: true }, { id: 2, by: k, text: '辛苦了', at: n - 7e6, post: 2, rel: true }, { id: 3, by: k, kw: '雲', text: '提到了「雲」', at: n - 8e6, post: 1 }] }));
  }); await sleep(700);
  const txt = (s) => f.evaluate((s) => [...document.querySelectorAll(s)].map((x) => x.innerText).join('\n'), s);
  assert.equal(await f.locator('#mfeed article[data-moment]:visible').count(), 2, '限時動態只在上面那排');
  assert.match(await txt('#mfeed article'), ig ? /3小時/ : /3 小時/); assert.doesNotMatch(await txt('#mfeed article'), /小時前/);
  await f.locator('#mfeed article[data-moment="1"] [aria-label="按讚"]').first().click(); await sleep(300); assert.deepEqual(await f.evaluate(() => __c.post(1).likes), ['me']);
  if (ig) { await f.evaluate(() => { const g = document.querySelector('.grid[data-many]'); g.scrollLeft = g.clientWidth; }); await until(async () => (await f.locator('article[data-pg]').first().getAttribute('data-pg')) === '2/3', '左右滑照片 2/3'); }
  else { const t = f.locator('.som-tabs:not(.n) button'), n = await t.count(); assert.ok(n > 2); await t.nth(1).click(); await sleep(400); assert.equal(await f.evaluate(() => __c.state.grp !== 'all'), true); await t.nth(0).click(); await sleep(400); assert.equal(await f.evaluate(() => __c.state.grp), 'all'); }
  await f.locator('#mfeed article[data-moment="1"] ' + (ig ? '.soc' : '.tx')).first().dispatchEvent('click'); await sleep(600); assert.equal(await f.locator('.sheet[aria-label="動態"]').count(), 1); assert.match(await txt('.wxm-soc'), /留言1[^]*留言4/);
  await click(f, '.wxm-say button'); assert.equal(await f.evaluate(() => __c.state.reply && __c.state.reply.id), 1); await f.evaluate(() => __c.setState((q) => ({ reply: null, sheet: '', kb: Object.assign({}, q.kb, { on: false }) }))); await sleep(300);
  await f.locator('#mfeed article .som-rp:visible').first().click(); await sleep(400); assert.ok(await f.evaluate(() => !!__c.state.comp), '轉發打開發布'); await f.evaluate(() => __c.setState((q) => ({ comp: false, kb: Object.assign({}, q.kb, { on: false }) }))); await sleep(400);
  await click(f, '.som-chrome [data-som="menu"]'); assert.match(await txt('.wxm-as'), /好友分組[^]*相冊瀏覽[^]*角色動態設定/); await click(f, '.wxm-as > button'); ok(K + ' 首頁：按讚、' + (ig ? '滑照片' : '分組分頁') + '、整則貼文、回覆、轉發、更多功能');

  // ---- 通知 ----
  await until(() => m.evaluate(() => localStorage.getItem('warmth.mom.un') === '2'), '沒看的數字');
  await click(f, ig ? '[data-som="notes"]' : '.som-nav [data-wx-tab="@Moments#notes"]'); assert.equal(await f.locator('.som-n').count(), 3); assert.equal(await f.locator('.som-n.new').count(), 2); assert.equal(await f.evaluate(() => __c.state.data.unread), 0);
  await click(f, '[data-som="nt"][data-i="key"]'); assert.equal(await f.locator('.som-n').count(), 1); await click(f, '[data-som="nt"][data-i="rel"]'); assert.equal(await f.locator('.som-n').count(), 2);
  await f.locator('.som-n').nth(1).click(); await sleep(500); assert.equal(await f.evaluate(() => __c.state.sheet === 'post' && __c.state.arg), 2); await f.evaluate(() => __c.setState({ sheet: '' })); await sleep(300); ok(K + ' 通知：未讀底色、三種分類、點了到那一則');

  // ---- 底列：回聊天、從聊天直接進通知 ----
  await click(f, '.som-nav [data-wx-tab="discover"]'); await until(() => m.evaluate(() => document.querySelector('.cs-nav [data-wx-tab="discover"]')?.classList.contains('on')), '回到探索'); await sleep(700);
  if (!ig) { await click(m, '.cs-nav:not(.cs-roomnav) [data-wx-tab="@Moments#notes"]'); await until(() => mom() && mom().evaluate(() => !!document.querySelector('.som-notes')).catch(() => false), '直接進通知'); f = mom(); }
  else { await click(m, '.cs-nav [data-wx-tab="@Moments"]'); await until(() => mom() && mom().evaluate(() => !!document.querySelector('.som-top')).catch(() => false), '再進首頁'); f = mom(); }
  ok(K + ' 底列：跨頁切換');

  // ---- 換回別款 ----
  await r.boot(); await P.evaluate(() => localStorage.setItem('warmth.chat.look.style', 'warmth')); f = await r.nav('Moments.dc.html', 1800);
  assert.equal(await f.locator('.som-chrome').count(), 0); assert.equal(await f.locator('#mfeed .hdr:visible, .hdr:visible').count() > 0, true); assert.equal(await f.evaluate(() => document.querySelector('#mroot').classList.contains('som')), false); ok(K + ' 換回餘溫：朋友圈照原本的樣子');
  assert.deepEqual([...new Set(r.errs)], []); await r.close();
}
const res = await Promise.allSettled((only ? [only] : ['dusk', 'ink']).map(run)); res.filter((x) => x.status === 'rejected').forEach((x) => console.error(x.reason)); process.exit(res.some((x) => x.status === 'rejected') ? 1 : 0);

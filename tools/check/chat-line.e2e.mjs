#!/usr/bin/env node
/* LINE 排版：主頁、篩選選單、明日天氣、貼文串、聊天室搜尋都接在真的功能上。
   PLAYWRIGHT_MODULE=… node tools/check/chat-line.e2e.mjs */
import assert from 'node:assert/strict';
import { start, sleep } from '../look-test/rig.mjs';
const r = await start({ width: 390, height: 844, chat: false }); await r.provider(); const P = r.page; await r.nav('Main.dc.html', 2000);
const ids = await P.evaluate(async () => {
  const db = YWVecMemApp.db, d = new Date(), md = String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'), out = [];
  for (const [name, birthday] of [['甲壽星', md], ['乙普通', '01-01']]) out.push(((x) => (x.character || x).id)(await (await fetch('/api/characters', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name, kind: 'custom', data: { age: '26', persona: '溫和', birthday } }) })).json()));
  const conv = (id) => db.get("SELECT id FROM conversations WHERE members=? AND type='direct'", JSON.stringify([id])).id, c = out.map(conv), now = Date.now();
  c.forEach((id, i) => { db.run('DELETE FROM messages WHERE conversation_id=?', id); db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)', 'ln' + i, id, out[i], 'text', '在嗎', '{}', now - (i + 1) * 6e4); db.run('UPDATE conversations SET last_message_at=?, last_read_at=?, pinned=? WHERE id=?', now, i ? now + 1 : 0, i ? 0 : 1, id); });
  localStorage.setItem('warmth.chat.look.style', 'lime'); const day = Math.floor(now / 864e5) * 864e5;
  localStorage.setItem('warmth.bottle.v1', JSON.stringify({ v: 1, city: { name: '台北市', admin: '', country: '台灣', lat: 25.03, lon: 121.57 }, src: 'real' }));
  localStorage.setItem('warmth.bottle.wx', JSON.stringify({ '25.03,121.57': { at: now, seen: now, tried: now, fails: 0, err: '', data: { off: 0, tz: 'GMT', cur: { t: now, temp: 21, code: 3 }, hourly: [], daily: [0, 1, 2].map((k) => ({ t: day + k * 864e5, hi: 27 + k, lo: 21 + k, code: 80, pop: 56 })) } } }));
  return out;
}); assert.equal(ids.length, 2);
await r.boot(); const m = await r.nav('Main.dc.html', 2000), ok = (t) => console.log('✓ ' + t);
const text = (s) => m.evaluate((s) => document.querySelector(s)?.innerText || '', s), click = async (s) => { await m.locator(s).first().click(); await sleep(450); }, pane = '.wx-pane.on ';
const until = async (fn, what) => { for (let i = 0; i < 60; i++) { if (await fn()) return; await sleep(120); } throw new Error('等不到：' + what); };

await until(async () => (await text(pane + '.cs-wxb')).includes('22°c - 28°c'), '明日天氣'); assert.match(await text(pane + '.cs-wxb'), /台北市 明日天氣[^]*56 %/);
await click('[data-cs-wxoff]'); assert.equal(await m.locator('.cs-wx').count(), 0); ok('明日天氣是天氣瓶那份預報，按叉叉今天不再出現');
assert.equal(await m.locator(pane + '.cs-list .cs-pin').count(), 1); assert.match(await text(pane + '.cs-time'), /^\d{1,2}:\d\d$/); ok('置頂的有圖釘，時間寫 9:36');
await click('[data-cs-tm]'); assert.equal(await m.locator('.cs-tmenu').isVisible(), true); await click('.cs-tmenu [data-f="unread"]'); assert.equal(await m.locator('.cs-tmenu').isVisible(), false);
assert.equal(await text('.cs-tb'), '未讀'); assert.equal(await m.locator(pane + '.cs-list .cs-row').count(), 1);
await click('[data-cs-tm]'); await m.locator('.cs-tmenu button').first().press('Escape'); assert.equal(await m.locator('.cs-tmenu').isVisible(), false); await click('[data-cs-tm]'); await click('.cs-tmenu [data-f="all"]'); ok('標題的選單：篩選、Esc 關掉');

await click('.cs-nav [data-wx-tab="contacts"]'); assert.match(await text('[data-cs-fold="bday"]'), /1/); assert.match(await text('[data-cs-fold="fav"]'), /1/);
await click('[data-cs-fold="bday"]'); assert.ok((await text('.cs-folds .cs-group')).includes('甲壽星')); assert.ok(!(await text('.cs-folds .cs-group')).includes('乙普通')); await click('[data-cs-fold="bday"]'); assert.equal(await m.locator('.cs-folds .cs-group').count(), 0); ok('今日壽星、我的最愛照真的生日和置頂，可以展開收起');
await click(pane + '[data-wx="st-edit"]'); await m.locator(pane + '#wx-st').fill('在看海'); await click(pane + '[data-wx="st-save"]'); assert.equal(await text(pane + '.cs-stat'), '在看海'); ok('主頁直接改狀態');
await click('.cs-fsearch'); assert.equal(await m.evaluate(() => document.activeElement.id), 'wx-q'); await click('.cs-nav [data-wx-tab="contacts"]');
await click('[data-cs-bell]'); assert.equal(await text('.cs-tb'), '未讀'); await click('[data-cs-tm]'); await click('.cs-tmenu [data-f="all"]'); ok('搜尋、鈴鐺都帶到聊天');

await click(pane + '.cs-list .cs-row'); await sleep(1400); assert.match(await text('.cr-list .cr-meta, .cr-list'), /\d{1,2}:\d\d [AP]M/); assert.ok((await text('.cr-div')).includes('今天'));
assert.equal(await m.locator('.cr-top .cr-video').getAttribute('aria-label'), '搜尋這段聊天'); await click('.cr-top .cr-video'); await sleep(500); assert.ok(await m.evaluate(() => /^(INPUT)$/.test(document.activeElement.tagName) || !!document.querySelector('[class*="find"] input')), '搜尋打開了'); ok('聊天室：時間、今天、搜尋這段聊天');
await r.boot(); const m2 = await r.nav('Main.dc.html', 1500); await m2.locator('.cs-nav [data-wx-tab="@Moments"]').click(); await until(() => P.frames().some((f) => /Moments\.dc\.html/.test(f.url())), '朋友圈打開'); ok('貼文串打開朋友圈');
assert.deepEqual([...new Set(r.errs)], []); await r.close(); process.exit(0);

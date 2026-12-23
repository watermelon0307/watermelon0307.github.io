#!/usr/bin/env node
/* 氣泡造型庫的瀏覽器測試：沒用到不下載、每種造型在真的聊天室畫得出來（兩邊、不撐破）、選擇器（分組、鍵盤、打勾）、
   只給一位、重開還在、實驗室做的換造型不動配色、掌機排版退回、美化碼往返。
   PLAYWRIGHT_MODULE=… node tools/look-test/bubble-shapes.e2e.mjs */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { start, sleep } from './rig.mjs';
const r = await start({ width: 390, height: 844 }), ok = (t) => console.log('✓ ' + t), hits = [];
r.page.on('request', (q) => { if (/bubble-shapes\./.test(q.url())) hits.push(q.url()); });
const J = (f, k) => f.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), k), cls = (m) => m.evaluate(() => document.querySelector('.cr-room').className);
try {
  const [A, B] = r.ids;
  let m = await r.chatWith(1); const other = await cls(m);
  m = await r.chatWith(0); await sleep(600);
  assert.deepEqual(hits, [], '沒用造型就不下載'); assert.ok(!/ob-s/.test(await cls(m)));
  ok('沒選造型：不多下載、畫面照舊');

  /* ---- 每種造型都真的畫出來 ---- */
  await m.evaluate(() => WOS.loadScript('look-kit.js'));
  const ids = await m.evaluate(() => Object.keys(YWChatLook.shapes)), seen = new Map();
  await m.evaluate((key) => { const I = WOS.instance(); window.__th = [['npc', '今天在路上看到一家新開的甜品店，下次可以一起去看看。'], ['npc', '嗯'], ['me', '好'], ['me', 'https://example.invalid/' + 'x'.repeat(90)]].map((t, i) => ({ id: 9000 + i, from: t[0], text: t[1], time: '21:0' + i })); I.setState((s) => ({ threads: Object.assign({}, s.threads, { [key]: window.__th }) })); }, A.key);
  const put = (shape, extra) => m.evaluate(([key, shape, extra]) => { const K = YWLook, b = K.cleanBubble(Object.assign({ th: '#FFF3DF', thInk: '#5B3320', mi: '#7CCFC4', mi2: '#7CCFC4', miInk: '#0C332F', r: 18, pad: 10, shadow: 14, tail: 'none', fill: 'solid', shape }, extra)).b; WOS.instance().setState((s) => ({ look: Object.assign({}, s.look, { bub: { [key]: { b, s: K.chatBub(b).s, n: 't' } } }), threads: Object.assign({}, s.threads, { [key]: window.__th }) })); }, [A.key, shape, extra || {}]);
  await put(''); await sleep(900);
  await r.page.addStyleTag({ content: '*{transition:none!important}' }).catch(() => {});
  const area = async () => { const f = await m.locator('.cr-list').boundingBox(), l = await m.locator('.cr-row.cr-their').first().boundingBox(); return { x: f.x, y: Math.max(f.y, l.y - 14), width: f.width, height: 330 }; };
  const snap = async () => createHash('sha1').update(await r.page.screenshot({ clip: await area(), animations: 'disabled' })).digest('hex');
  seen.set(await snap(), '一般圓角');
  for (const id of ids) {
    await put(id); await m.waitForFunction((id) => document.querySelector('.cr-room').classList.contains('ob-s-' + id), id, { timeout: 8000 }); await sleep(160);
    const e = await m.evaluate(() => { const out = [], rgb = (c) => (c.match(/[\d.]+/g) || []).slice(0, 3).map(Number), W = innerWidth;
      for (const b of document.querySelectorAll('.cr-list .xp-bub')) { const q = b.getBoundingClientRect(), t = b.closest('.cr-row').classList.contains('cr-mine') ? [12, 51, 47] : [91, 51, 32]; if (q.left < 0 || q.right > W || b.scrollWidth > b.clientWidth + 14) out.push('撐破'); if (String(rgb(getComputedStyle(b).color)) !== String(t)) out.push('字色'); } return out; });
    assert.deepEqual(e, [], id); const h = await snap(); assert.ok(!seen.has(h), id + ' 和 ' + seen.get(h) + ' 畫得一模一樣'); seen.set(h, id);
  }
  ok(ids.length + ' 種造型在聊天室都畫得出來，長字不撐破');

  await put('stamp'); await sleep(200); await m.evaluate(() => WCS.set('pocket')); await sleep(900);
  const pk = await m.evaluate(() => [...document.querySelectorAll('.cr-list .xp-bub')].map((b) => [getComputedStyle(b.querySelector('.cr-tail')).webkitMaskImage, getComputedStyle(b).backgroundColor !== 'rgba(0, 0, 0, 0)'])); assert.ok(pk.length && pk.every((x) => x[0] === 'none' && x[1]), '掌機排版：不套輪廓、底色還在 ' + JSON.stringify(pk));
  await m.evaluate(() => WCS.set('warmth')); await sleep(500); ok('掌機排版乾淨地退回滿版框');

  /* ---- 選擇器 ---- */
  await m.evaluate(() => { WOS.instance().lookSet((o) => { delete o.bub; return o; }, { one: true }); WOS.instance().lkOpen(); }); await m.waitForSelector('.bshp-c'); await sleep(500);
  assert.equal(await m.locator('#lk-shapes [aria-checked=true]').getAttribute('aria-label'), '氣泡形狀：圓潤', '原本的形狀留在「基本」'); assert.equal(await m.locator('#lk-shapes [role=radio]').count(), 11 + 3);
  await m.locator('[aria-label="氣泡套用範圍"] button').first().click();
  await m.locator('#lk-shapes [role=tab]', { hasText: '手作' }).click(); await m.locator('[aria-label="氣泡形狀：郵票"]').click(); await sleep(500);
  let look = await J(m, 'warmth.chat.look'); assert.equal(look.bub[A.key].q.shape, 's_stamp'); assert.ok(!look.bub[B.key] && (look.shape || 'soft') === 'soft');
  assert.equal(await m.locator('#lk-shapes [aria-checked=true]').count(), 1); assert.match(await cls(m), /ob-s-stamp/);
  await m.locator('[aria-label="氣泡形狀：郵票"]').focus(); await r.page.keyboard.press('ArrowRight'); await sleep(400);
  assert.equal(await m.evaluate(() => document.activeElement.getAttribute('aria-label')), '氣泡形狀：撕紙', '方向鍵換到下一個，焦點跟著走'); assert.equal((await J(m, 'warmth.chat.look')).bub[A.key].q.shape, 's_torn');
  const small = await m.evaluate(() => [...document.querySelectorAll('#lk-shapes button')].filter((b) => { const q = b.getBoundingClientRect(); return q.width < 40 || q.height < 40; }).length); assert.equal(small, 0, '點得到');
  await m.evaluate(() => WOS.instance().lkClose()); m = await r.chatWith(1); assert.equal(await cls(m), other, '別人的沒變');
  await r.boot(); await r.nav('Main.dc.html', 2000); m = await r.chatWith(0); assert.match(await cls(m), /ob-s-torn/, '重開還在');
  ok('選擇器：分組、打勾、鍵盤；只給一位、重開還在');

  // 實驗室做的那一套換造型：配色留著
  await m.evaluate(() => WOS.loadScript('look-kit.js')); await m.evaluate((key) => { const K = YWLook, b = K.cleanBubble({ th: '#FFF3DF', thInk: '#5B3320', mi: '#7CCFC4', mi2: '#7CCFC4', miInk: '#0C332F', fill: 'solid', r: 18, pad: 10 }).b; WOS.instance().lookSet((o) => { o.bub = { [key]: { b, s: K.chatBub(b).s, n: '湖水' } }; return o; }, { one: true }); WOS.instance().shapeSet('cloud'); }, A.key); await sleep(500);
  look = (await J(m, 'warmth.chat.look')).bub[A.key]; assert.equal(look.b.shape, 'cloud'); assert.equal(look.s.l.shape, 'cloud'); assert.equal(look.b.mi, '#7CCFC4'); assert.match(await cls(m), /ob-s-cloud/);
  ok('實驗室的配色可以直接換造型');

  /* ---- 美化碼 ---- */
  for (const f of ['market-kit.js', 'look-slots.js', 'surface.js']) await m.evaluate((f) => WOS.loadScript(f), f);
  const code = await m.evaluate((key) => { const I = WOS.instance(), rec = I.state.look.bub[key]; I.lookSet((o) => { o.shape = 's_pixel'; o.bub = { all: rec }; return o; }, { one: true }); const c = YWLookSlots.encode(); const d = c.ok ? YWLookSlots.decode(c.code) : c; return { ok: d.ok, msg: d.msg || c.msg, bub: d.bub, quick: d.quick }; }, A.key);
  assert.ok(code.ok, code.msg); assert.equal(code.bub.b.shape, 'cloud'); assert.equal(code.bub.s.l.shape, 'cloud'); if (code.quick) assert.equal(code.quick.shape, 's_pixel');
  ok('美化碼帶得走造型');
  assert.deepEqual(r.errs, []); ok('沒有頁面錯誤');
} finally { await r.close(); }
process.exit(0);

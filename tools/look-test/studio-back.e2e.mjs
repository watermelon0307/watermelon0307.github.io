#!/usr/bin/env node
/* 介面工作室「改壞了想回到原本」：沒動過就照實說、套用後一下換回上一個、整個回到一開始、
   只改一位 TA、自己的照片桌布不會被順手換掉、分享時代號別人認得。
   PLAYWRIGHT_MODULE=… node tools/look-test/studio-back.e2e.mjs */
import assert from 'node:assert/strict';
import { start, sleep } from './rig.mjs';
const r = await start({ seed: { 'warmth.tutorial': '{"v":0,"steps":{},"hints":false}', 'warmth.studio.hint.v1': '1' } }), ok = (t) => console.log('✓ ' + t);
const KS = ['warmth.theme', 'warmth.tokens', 'warmth.player', 'warmth.bubbles', 'warmth.os.skin', 'warmth.wallpaper', 'warmth.chat.look', 'warmth.ui.parts', 'warmth.ui.tone'];
const all = (s) => s.evaluate((ks) => Object.fromEntries(ks.map((k) => [k, localStorage.getItem(k)])), KS), bar = (s) => s.evaluate(() => document.querySelector('.st-st').textContent.trim());
const tap = async (s, sel, ms = 450) => { await s.locator(sel).first().click(); await sleep(ms); }, APPLY = 'role=button[name=/^套用$/]';
try {
  let s = await r.nav('Studio.dc.html', 2500); await s.waitForSelector('#sdmini .yv-page');
  const zero = await all(s);
  assert.equal(await bar(s), '現在是原本的樣子'); assert.equal(await s.locator('.st-back').count(), 0); assert.equal(zero['warmth.tokens'], null);
  ok('沒換過主題：說的是「原本的樣子」，不是別的主題名');

  /* 夜：桌布是系統自己放的夜景，不能說成「改過」，預覽畫的就是那一張；換了主題再換回來，夜景還在 */
  await s.evaluate(() => WOS.instance().pickTone('night')); for (let i = 0; i < 40 && !(await all(s))['warmth.wallpaper']; i++) await sleep(150); await sleep(900);
  const nite = await all(s); assert.match(nite['warmth.wallpaper'], /"dream:/); await s.evaluate(() => WOS.instance().reTok()); await sleep(300);
  assert.equal(await bar(s), '現在是原本的樣子'); assert(await s.evaluate(() => WOS.instance().T().wall.includes('dream-wall/') && !WOS.instance().T().cwall.includes('dream-wall/')), '主畫面畫夜景，聊天室是系統的底');
  await tap(s, '#sdpanel .card:has-text("草莓信箋")'); await tap(s, APPLY); await tap(s, '.st-back'); assert.equal((await all(s))['warmth.wallpaper'], nite['warmth.wallpaper']);
  await s.evaluate(() => { localStorage.removeItem('warmth.local.studioprev'); WOS.instance().pickTone('mist'); }); for (let i = 0; i < 40 && (await all(s))['warmth.wallpaper']; i++) await sleep(150); await sleep(900); await s.evaluate(() => WOS.instance().reTok()); await sleep(300);
  assert.deepEqual(await all(s), zero); ok('夜裡：系統放的夜景不算改過，預覽和真的主畫面一樣');

  /* 換整套 → 一下換回來 → 再一下又換過去 */
  await tap(s, '#sdpanel .card:has-text("草莓信箋")'); assert.match(await bar(s), /草莓信箋/); await tap(s, APPLY);
  const berry = await all(s); assert.equal(berry['warmth.theme'], 'strawberry-letter'); assert(berry['warmth.wallpaper']);
  await tap(s, '.st-back'); assert.deepEqual(await all(s), zero, '全部的鍵都和換之前一樣'); assert.equal(await bar(s), '現在是原本的樣子');
  await tap(s, '.st-back'); assert.deepEqual(await all(s), berry, '再按一次又換過去');
  await s.evaluate(() => location.reload()); await sleep(1500); s = await r.nav('Studio.dc.html', 2500); await s.waitForSelector('.st-back');
  await tap(s, '#sdpanel .card:has-text("原本的樣子")'); await tap(s, APPLY); assert.deepEqual(await all(s), zero, '選「原本的樣子」套用＝把主題拿掉');
  ok('套用之後一下換回上一個；關掉再開也還在；選「原本的樣子」就回到一開始');

  /* 原本的樣子上只換氣泡：桌布、聊天室的底不動 */
  await s.evaluate(() => WOS.instance().go('bubble')); await sleep(400); await tap(s, '#sdpanel button:has-text("奶霜")'); await tap(s, APPLY);
  let a = await all(s); assert.equal(a['warmth.wallpaper'], null); assert.equal(JSON.parse(a['warmth.os.skin']).chat.active, false); assert(JSON.parse(a['warmth.chat.look']).bub.all.s);
  assert.equal(await bar(s), '已套用 · 原本的樣子改過'); await tap(s, '.st-back'); assert.deepEqual(await all(s), zero);
  ok('只換氣泡：桌布和聊天室的底照舊');

  /* 只改某一位，而且自己放的照片桌布要留著 */
  const mine = JSON.stringify({ id: 'mine', bg: 'url(data:image/gif;base64,R0lGODlhAQABAAAAACw=)', dark: false }); await s.evaluate((v) => { localStorage.setItem('warmth.wallpaper', v); dispatchEvent(new StorageEvent('storage', { key: 'warmth.wallpaper' })); WOS.instance().reTok(); }, mine);
  await s.evaluate(() => WOS.instance().go('cstyle')); await sleep(2500); await tap(s, '.sh-go'); assert.equal(await s.locator('.ppl .chip').count(), r.ids.length); await tap(s, '.ppl .chip:has-text("小雪")');
  assert.equal(await s.evaluate(() => WOS.instance().state.pane), 'bubble'); await tap(s, '#sdpanel button:has-text("青檸")'); await tap(s, APPLY);
  a = await all(s); const who = JSON.parse(a['warmth.os.skin']).who; assert.equal(Object.keys(who).length, 1); assert(Object.values(who)[0].hasBub && !Object.values(who)[0].hasWall); assert.equal(a['warmth.wallpaper'], mine, '自己的照片還在');
  ok('只改某一位：五下做完，別人和桌布都不動');

  /* 全部回到一開始：專屬設定留著，可以反悔 */
  await s.evaluate(() => WOS.instance().go('theme')); await sleep(300); await tap(s, '#sdpanel .card:has-text("午夜夢境")'); await tap(s, APPLY);
  await s.evaluate(() => { YWParts.set({ btn: 'pill' }); WOS.instance().reTok(); WOS.instance().go('more'); }); await sleep(400); const before = await all(s);
  await tap(s, '.reset .gbtn'); assert.deepEqual(await all(s), before, '先問一次'); assert(await s.evaluate(() => document.querySelector('.reset .pbtn').getBoundingClientRect().bottom <= document.getElementById('sdnav').getBoundingClientRect().top), '確定的按鈕看得到，不用自己捲'); await tap(s, '.reset .pbtn', 800);
  a = await all(s); for (const k of ['warmth.theme', 'warmth.wallpaper', 'warmth.player', 'warmth.ui.parts']) assert.equal(a[k], null, k); assert(JSON.parse(a['warmth.os.skin']).who && !JSON.parse(a['warmth.os.skin']).chat);
  await tap(s, '.st-back', 800); a = await all(s); for (const k of ['warmth.theme', 'warmth.tokens', 'warmth.wallpaper', 'warmth.ui.parts']) assert.equal(a[k], before[k], k);
  ok('全部回到一開始：先問、各位 TA 的留著、可以反悔');

  /* 分享出去：代號是大家認得的，顏色照寫 */
  const sh = await s.evaluate(() => { const L = YWLook, t = L.fromTpl('warmth'), o = L.shareTok(t); return [o.tpl, o.bg === t.bg, L.TPL.some((x) => x.id === o.tpl), L.sanitize(t).tok.tpl]; }); assert.deepEqual(sh, ['clear-sky', true, true, 'warmth']);
  const code = await s.evaluate(async () => { await new Promise((R) => { WOS.instance().go('scheme'); const t = setInterval(() => { if (window.YWLookSlots) { clearInterval(t); R(); } }, 80); }); const keep = ['warmth.theme', 'warmth.tokens'].map((k) => [k, localStorage.getItem(k)]); localStorage.removeItem('warmth.theme'); localStorage.setItem('warmth.tokens', JSON.stringify(Object.assign(YWLook.fromTpl('warmth'), { binds: {} }))); const d = YWLookSlots.decode(YWLookSlots.encode().code); localStorage.removeItem('warmth.tokens'); const m = YWMarket.currentTheme().tokens.bg; keep.forEach(([k, v]) => { if (v == null) localStorage.removeItem(k); else localStorage.setItem(k, v); }); return [d.ok, d.none, m]; });
  assert.deepEqual(code, [true, true, '#EDF2F7'], '沒換過主題的手機：美化碼讓對方也是原本的樣子，不會變成星夜玻璃');
  await s.evaluate(() => { const i = WOS.instance(); i.go('theme'); i.pickTpl('warmth'); }); await sleep(300); await tap(s, APPLY);
  const st = await r.nav('Settings.dc.html', 1500); assert.equal(await st.evaluate(() => WOS.instance().labels(WOS.instance().state).inUse), '使用中：原本的樣子');
  assert.deepEqual(r.errs, []); ok('分享的代號別人認得；設定裡也照實寫');
  console.log('改壞了回得去：全部通過');
} finally { await r.close(); }

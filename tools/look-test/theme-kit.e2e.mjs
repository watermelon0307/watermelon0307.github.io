#!/usr/bin/env node
/* 整套主題的搭配：選一套會列出要換什麼、可以一項一項關掉；套用後真的寫進手機、一下換回上一個；
   自己挑過的排版和氣泡先留著；以前就套用某套的人打開 App 不會被改掉；桌布跟著日夜和橫直換圖；桌布庫也選得到。
   PLAYWRIGHT_MODULE=… node tools/look-test/theme-kit.e2e.mjs */
import assert from 'node:assert/strict';
import { start, sleep } from './rig.mjs';
const r = await start({ seed: { 'warmth.tutorial': '{"v":0,"steps":{},"hints":false}', 'warmth.studio.hint.v1': '1' } }), ok = (t) => console.log('✓ ' + t);
const KS = ['warmth.theme', 'warmth.tokens', 'warmth.os.skin', 'warmth.wallpaper', 'warmth.chat.look', 'warmth.chat.look.style', 'warmth.ui.parts', 'warmth.ui.tone', 'warmth.home.clockfont', 'warmth.icons'];
const all = (s) => s.evaluate((ks) => Object.fromEntries(ks.map((k) => [k, localStorage.getItem(k)])), KS), st = (s) => s.evaluate(() => Object.fromEntries(WOS.instance().kitVM(WOS.instance().state.tok).rows.map((x) => [x.k, x.on === true || x.on === 'true'])));
const tap = async (s, sel, ms = 500) => { await s.locator(sel).first().click(); await sleep(ms); }, APPLY = 'role=button[name=/^套用$/]';
const bubOf = (a) => { const l = JSON.parse(a['warmth.chat.look'] || '{}'); return l.bub && l.bub.all && l.bub.all.b; };
try {
  let s = await r.nav('Studio.dc.html', 2500); await s.waitForSelector('#sdpanel .card');
  const zero = await all(s);

  /* 卡片：每一張都有自己的桌布小圖 */
  const n = await s.evaluate(async () => { const c = [...document.querySelectorAll('#sdpanel .card[aria-label], #sdpanel .card')].filter((x) => x.querySelector('.th-pv')); for (const x of c) { x.scrollIntoView(); await new Promise((r) => setTimeout(r, 60)); } return new Set(c.map((x) => (x.innerHTML.match(/art\/themes\/([a-z]+)-/) || [])[1]).filter(Boolean)).size; });
  assert.equal(n, 16, '十六張卡片各自的桌布'); ok('主題卡片：十六套各自的桌布小圖');

  /* 選一套：八項都列出來，關掉氣泡和時鐘 */
  await tap(s, '#sdpanel .card:has-text("午夜夢境")', 900);
  let on = await st(s); assert.deepEqual(Object.keys(on).sort(), ['bubble', 'clock', 'cs', 'deco', 'icons', 'parts', 'tone', 'wall']); assert(Object.values(on).every(Boolean), '沒挑過的都一起換 ' + JSON.stringify(on));
  assert.deepEqual(await all(s), zero, '還沒套用：手機沒有變');
  await tap(s, '.kit-r[data-kit="bubble"]'); await tap(s, '.kit-r[data-kit="clock"]'); on = await st(s); assert(!on.bubble && !on.clock && on.cs, '關掉的兩項 ' + JSON.stringify(on));
  assert(await s.evaluate(() => [...document.querySelectorAll('.kit-r')].every((x) => x.getBoundingClientRect().height >= 44)), '每一列都好按');
  await tap(s, APPLY, 900); let a = await all(s);
  assert.equal(a['warmth.chat.look.style'], 'capsule'); assert.match(a['warmth.wallpaper'], /art\/themes\/dream-/); assert(a['warmth.ui.parts']); assert.match(a['warmth.icons'] || '', /"style"/); assert.equal(a['warmth.ui.tone'], 'deep');
  assert(!a['warmth.home.clockfont'], '時鐘關掉就不換'); assert(!(bubOf(a) || {}).shape, '氣泡關掉就不換');
  ok('選一套先列出會換什麼；關掉的不換，其他真的寫進手機');

  /* 一下換回來 */
  await tap(s, '.st-back', 900); assert.deepEqual(await all(s), zero, '全部的鍵都和換之前一樣'); ok('一下換回上一個，圖示、時鐘、排版都回來');

  /* 自己挑過的：先留著，要換再打開 */
  await s.evaluate(() => { localStorage.setItem('warmth.chat.look.style', 'riso'); localStorage.setItem('warmth.home.clockfont', 'sans'); }); await s.evaluate(() => WOS.instance().reTok()); await sleep(400);
  await tap(s, '#sdpanel .card:has-text("黑緞緞帶")', 900); on = await st(s); assert(!on.cs && !on.clock && on.wall && on.bubble, '自己挑的先留著 ' + JSON.stringify(on));
  await tap(s, APPLY, 900); a = await all(s); assert.equal(a['warmth.chat.look.style'], 'riso'); assert.equal(a['warmth.home.clockfont'], 'sans'); assert.equal(JSON.parse(a['warmth.tokens']).bubble.shape, 'lace', '氣泡換成這套的造型'); assert(JSON.parse(a['warmth.os.skin']).chat.active, '排版留著自己的，氣泡走主題那一格');
  /* 再換另一套：上一套主題帶來的可以換，自己挑的還是留著 */
  await tap(s, '#sdpanel .card:has-text("青瓷")', 900); on = await st(s); assert(!on.cs && !on.clock && on.bubble && on.icons && on.parts, '主題帶來的會跟著換 ' + JSON.stringify(on));
  ok('自己挑過的聊天排版和時鐘字先留著；上一套主題帶來的跟著換');

  /* 以前套用過某套的人：打開 App 什麼都不變 */
  await s.evaluate(() => { for (const k of Object.keys(localStorage)) if (/^warmth\.(theme|tokens|os\.skin|wallpaper|chat\.look|ui\.|home\.clockfont|icons|local\.studioprev|studio\.draft)/.test(k)) localStorage.removeItem(k); });
  const old = await s.evaluate(() => { const L = YWLook, t = L.fromTpl('strawberry-letter'); t.wp = L.TPL.find((x) => x.id === 'strawberry-letter').wp0; delete t.kit; delete t.parts; localStorage.setItem('warmth.theme', 'strawberry-letter'); localStorage.setItem('warmth.tokens', JSON.stringify(L.sanitize(t).tok)); return t.wp; });
  const was = await all(s); await r.boot(); s = await r.nav('Studio.dc.html', 2500); await s.waitForSelector('.kitc');
  a = await all(s); for (const k of ['warmth.theme', 'warmth.tokens', 'warmth.chat.look.style', 'warmth.chat.look', 'warmth.ui.parts', 'warmth.home.clockfont']) assert.equal(a[k], was[k], k);
  assert.equal(await s.evaluate(() => WOS.instance().state.tok.wp), old); assert(!/art\/themes/.test(await s.evaluate(() => WOS.instance().T().wall)), '桌布還是以前那張');
  ok('以前就套用這套的人：桌布、排版、氣泡都照舊');

  /* 主畫面：桌布庫選得到；日夜、橫直換圖 */
  let h = await r.nav('Home.dc.html', 1500); await h.evaluate(() => { const i = WOS.instance(); i.wallSet({ id: 'th:celadon', bg: 'url("art/themes/celadon-day-p.webp") center / cover no-repeat, #D9E6DF' }); }); await sleep(900);
  const bg = () => h.evaluate(() => { const e = [...document.querySelectorAll('.hroot div')].find((x) => /art\/themes/.test(x.style.background)); return e ? e.style.background.match(/themes\/([\w-]+)/)[1] : ''; });
  assert.equal(await bg(), 'celadon-day-p');
  await r.page.setViewportSize({ width: 1024, height: 768 }); await sleep(1500); assert.equal(await bg(), 'celadon-day-w', '橫的換成橫的圖'); await r.page.setViewportSize({ width: 390, height: 844 }); await sleep(1000);
  await h.evaluate(() => { localStorage.setItem('warmth.ui.tone', 'night'); }); await r.boot(); h = await r.nav('Home.dc.html', 2000); for (let i = 0; i < 20 && await bg() !== 'celadon-night-p'; i++) await sleep(200); assert.equal(await bg(), 'celadon-night-p', '夜裡換成夜的圖');
  ok('主畫面桌布庫選得到，日夜、橫直自己換圖');

  /* 平板、小螢幕：畫面置中時兩邊要落在整數像素，不然邊緣混進底色，會多一條深色細線 */
  for (const [w, hh] of [[375, 667], [820, 1180], [1180, 820], [1366, 1024], [834, 1194]]) {
    await r.page.setViewportSize({ width: w, height: hh }); await h.waitForFunction((w) => innerWidth === w, w); await sleep(250);
    const b = await h.evaluate(() => { const q = document.querySelector('.hroot').getBoundingClientRect(); return [q.left, q.right, q.height]; });
    assert(b[0] > 0 && b.slice(0, 2).every((v) => Math.abs(v - Math.round(v)) < .02) && Math.abs(b[2] - hh) < 1, w + '×' + hh + ' 兩側沒有對齊像素 ' + b);
  }
  ok('平板和小螢幕置中時兩側對齊像素，沒有深色細線');
  assert.deepEqual(r.errs, []); console.log('整套主題的搭配都沒問題');
} finally { await r.close(); }

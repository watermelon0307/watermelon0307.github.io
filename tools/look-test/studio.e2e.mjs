#!/usr/bin/env node
/* 介面工作室的操作：五格不用捲、點預覽裡的東西直接跳到能改它的地方、舊連結真的打開、
   聊天主題和頭像框跟聊天 App 是同一個設定、主題連元件一起換、舊草稿接得回來、每顆按鈕都按得到。
   PLAYWRIGHT_MODULE=… node tools/look-test/studio.e2e.mjs */
import assert from 'node:assert/strict';
import { start, sleep } from './rig.mjs';
const r = await start({ seed: { 'warmth.tutorial': '{"v":0,"steps":{},"hints":false}' } }), ok = (t) => console.log('✓ ' + t);
const pane = (s) => s.evaluate(() => WOS.instance().state.pane), ls = (s, k) => s.evaluate((k) => localStorage.getItem(k), k);
try {
  let s = await r.nav('Studio.dc.html', 2500); await s.waitForSelector('#sdmini .yv-page');
  const nav = await s.evaluate(() => { const n = document.getElementById('sdnav'); return { t: [...n.children].map((b) => b.textContent.trim()), fit: n.scrollWidth <= n.clientWidth }; });
  assert.deepEqual(nav, { t: ['主題', '聊天', '主畫面', '元件', '更多'], fit: true });
  assert(await s.locator('.hintnote').isVisible(), '第一次進來有提示');

  /* ---- 點預覽 ---- */
  for (const [slide, sel, to] of [[1, 'desk', 'desk'], [1, 'wall', 'wall'], [0, 'bubble', 'bubble'], [0, 'cstyle', 'cstyle'], [0, 'frame', 'frame'], [2, 'player', 'player'], [3, 'parts:sw', 'parts'], [1, 'icon', 'icon']]) {
    await s.evaluate((i) => WOS.instance().goSlide(i), slide); await sleep(700);
    const b = await s.locator(`#sdpv > div:nth-child(${slide + 1}) [data-go="${sel}"]`).first().boundingBox(); await r.page.mouse.click(b.x + b.width / 2, b.y + Math.min(b.height / 2, 8)); await sleep(350);
    assert.equal(await pane(s), to, '點預覽的 ' + sel); if (to === 'parts') assert.equal(await s.evaluate(() => document.querySelector('.yv-part.op').dataset.part), 'sw', '直接打開那一種零件');
  }
  assert.equal(await s.locator('.hintnote').count(), 0, '點過就不再提示'); assert.equal(await ls(s, 'warmth.studio.hint.v1'), '1');
  ok('五格一排放得下；點預覽的氣泡、頂欄、頭像、時鐘、桌布、圖示、播放器、開關都跳對地方');

  /* ---- 舊連結與別頁的入口 ---- */
  for (const [hash, to] of [['#keyboard', 'kbd'], ['#material', 'color'], ['#chat', 'cstyle'], ['#comp', 'parts'], ['#scheme', 'scheme']]) { await s.evaluate((h) => { location.hash = h; }, hash); await sleep(300); assert.equal(await pane(s), to, hash); }
  await s.evaluate(() => { localStorage.setItem('warmth.studio.open', 'creator:player'); dispatchEvent(new StorageEvent('storage', { key: 'warmth.studio.open' })); }); await sleep(200); assert.equal(await pane(s), 'player'); assert.equal(await ls(s, 'warmth.studio.open'), null);
  ok('舊連結和別頁的入口都到得了');

  /* ---- 每一頁：按鈕夠大、不橫向捲、沒有露餡的樣板 ---- */
  for (const p of ['theme', 'cstyle', 'bubble', 'frame', 'cbg', 'wall', 'desk', 'parts', 'more', 'color', 'font', 'player', 'asset', 'scheme']) {
    await s.evaluate((p) => WOS.instance().go(p), p); await sleep(p === 'cstyle' ? 2500 : 500);
    const bad = await s.evaluate(() => { const out = [], P = document.getElementById('sdpanel'); if (P.scrollWidth > P.clientWidth + 1) out.push('橫向捲 ' + P.scrollWidth); if (/\{\{|undefined|NaN/.test(P.textContent)) out.push('樣板'); for (const b of document.querySelectorAll('#sdsheet button, #sdsheet a[href], .st-bar button')) { if (!b.offsetWidth || b.closest('.pvf, #sdsheet > button')) continue; const a = getComputedStyle(b, '::after'), g = a.position === 'absolute' && a.content !== 'none' ? Math.max(0, -parseFloat(a.top) || 0) : 0, h = b.offsetHeight + g * 2; if (h < 40 && b !== document.querySelector('#sdsheet > button')) out.push((b.textContent.trim() || b.getAttribute('aria-label')) + ' ' + b.offsetWidth + 'x' + h); } return out; });
    assert.deepEqual(bad, [], p);
    // 子頁的選中膠囊要蓋在選中的字後面（四格換三格時跑掉過）
    if (['cstyle', 'frame', 'wall', 'desk'].includes(p)) { await sleep(700); const off = await s.evaluate(() => { const c = document.querySelector('#sdsub > .wk-cap'), b = document.querySelector('#sdsub [aria-selected="true"]'); if (!c) return 0; const x = c.getBoundingClientRect(), y = b.getBoundingClientRect(); return Math.max(Math.abs(x.left - y.left), Math.abs(x.top - y.top)); }); assert(off < 3, p + '：膠囊偏了 ' + off); }
  }
  // 圖示、鍵盤是嵌進來的頁：明暗標記要和工作室一致，不然瀏覽器會墊一塊黑底
  await s.evaluate(() => WOS.instance().go('icon')); await sleep(1500); assert.deepEqual(await s.evaluate(() => [...document.querySelectorAll('#sdtools iframe')].filter((f) => getComputedStyle(f).colorScheme !== getComputedStyle(document.documentElement).colorScheme).map((f) => f.id)), []);
  ok('十四頁都沒有橫向捲動，按鈕高度都有 40');

  /* ---- 聊天主題：同一個設定、點了就換、工作室自己不變裝 ---- */
  await s.evaluate(() => WOS.instance().go('cstyle')); await s.waitForSelector('.cs[data-cs="custard"]');
  assert.equal(await s.locator('.csg .cs').count(), await s.evaluate(() => WCS.list.length), '全部排版都在');
  for (const [k, id] of [['可愛', 'custard'], ['復古', 'chapel'], ['照片', 'snow'], ['通訊軟體風', 'green'], ['安靜', 'mono']]) { await s.locator('.chips.one .chip', { hasText: k }).click(); await sleep(120); assert(await s.locator(`.cs[data-cs="${id}"]`).count(), k + ' 裡有 ' + id); assert(await s.locator('.csg .cs').count() < await s.evaluate(() => WCS.list.length)); }
  const ink = await s.evaluate(() => getComputedStyle(document.querySelector('.st-st')).color);
  await s.evaluate(() => WOS.instance().pickCs('custard')); await sleep(400);
  assert.equal(await ls(s, 'warmth.chat.look.style'), 'custard'); assert.equal(await s.evaluate(() => document.documentElement.getAttribute('data-chat-style')), null); assert.equal(await s.evaluate(() => getComputedStyle(document.querySelector('.st-st')).color), ink);
  assert.equal(await s.evaluate(() => document.querySelector('#sdpv .cs-big').dataset.csPv), 'custard', '大預覽換成那一套');
  await s.locator('.csb', { hasText: '換回剛剛的' }).click(); await sleep(200); assert.equal(await s.evaluate(() => WCS.get()), 'warmth'); await s.evaluate(() => WOS.instance().pickCs('custard')); await sleep(200);
  let m = await r.nav('Main.dc.html', 900); assert.equal(await m.evaluate(() => document.documentElement.getAttribute('data-chat-style')), 'custard', '聊天 App 馬上換');
  s = await r.nav('Studio.dc.html', 1200); await s.evaluate(() => WOS.instance().go('cstyle')); await s.waitForSelector('.cs[data-cs="warmth"]'); await s.evaluate(() => document.querySelector('.cs[data-cs="warmth"]').click()); await sleep(200); assert.equal(await s.evaluate(() => WCS.get()), 'warmth');
  ok('聊天主題：全部都有、五種篩選、和聊天 App 同一個設定，可以換回剛剛的');

  /* ---- 頭像框：聊天室同一份 ---- */
  await s.evaluate(() => { WOS.instance().go('frame'); }); await s.waitForSelector('#sd-frames [data-f="lace"]'); await s.evaluate(() => document.querySelector('#sd-frames [data-f="lace"]').click()); await sleep(200);
  assert.equal(JSON.parse(await ls(s, 'warmth.chat.look')).deco.me.f, 'lace'); assert.equal(await s.evaluate(() => document.querySelector('#sd-frames [aria-checked="true"]').dataset.f), 'lace');
  m = await r.chatWith(0); await sleep(300); assert.equal(await m.evaluate(() => { const d = WOS.instance().state.look || JSON.parse(localStorage.getItem('warmth.chat.look')); return d.deco.me.f; }), 'lace');
  ok('頭像框：點了就換，和聊天室「外觀」同一份');

  /* ---- 主題連元件一起換；套用說清楚換到哪 ---- */
  s = await r.nav('Studio.dc.html', 600); await s.evaluate(() => WOS.instance().go('theme')); await sleep(200); await s.evaluate(() => [...document.querySelectorAll('.cb')].find((b) => /草莓糖罐/.test(b.textContent)).click()); await sleep(300);
  assert.match(await s.evaluate(() => document.querySelector('.st-bar').textContent), /草莓信箋.*還沒套用/);
  await s.evaluate(() => document.querySelector('.st-apply').click()); await sleep(300);
  assert.equal(JSON.parse(await ls(s, 'warmth.tokens')).tpl, 'strawberry-letter'); assert.equal(JSON.parse(await ls(s, 'warmth.ui.parts')).btn, 'candy'); assert(!JSON.parse(await ls(s, 'warmth.tokens')).parts, '元件只存在自己的鍵');
  assert.match(await s.evaluate(() => WOS.instance().state.toast.text), /主畫面桌布.*按鈕/);

  /* ---- 舊草稿（還沒有元件的那種）：接回來，現在的元件不會不見 ---- */
  await r.boot(); await r.page.evaluate(() => { const t = JSON.parse(localStorage.getItem('warmth.tokens')); t.accent = '#6FB4FF'; localStorage.setItem('warmth.studio.draft', JSON.stringify({ v: 1, at: Date.now(), tok: t })); });
  s = await r.nav('Studio.dc.html#material', 1500); assert.equal(await pane(s), 'color', '剛打開時網址帶的 #分頁'); const st = await s.evaluate(() => { const t = WOS.instance().state.tok; return [t.accent, t.parts.btn, document.querySelector('.st-bar').dataset.s]; }); assert.deepEqual(st, ['#6FB4FF', 'candy', 'pend']);
  await s.evaluate(() => WOS.instance().dropDraft()); await sleep(200); assert.equal(await s.evaluate(() => document.querySelector('.st-bar').dataset.s), 'ok');
  ok('主題連元件一起換、套用說清楚換到哪；舊草稿接得回來');
  assert.deepEqual(r.errs, []);
  console.log('介面工作室：全部通過');
} finally { await r.close(); }

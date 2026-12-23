#!/usr/bin/env node
/* 外觀的安全網：空的聊天室只在紀錄真的讀完時才說「第一句話」、快速美化給大家的樣子會進美化碼、存到一半失敗整份退回、
   照片存不進 IndexedDB 時換方案不會弄丟、市場的復原不動各位 TA 的專屬、流暢優先維持實色、實驗室關掉後配好的還在。
   PLAYWRIGHT_MODULE=… node tools/look-test/look-safe.e2e.mjs */
import assert from 'node:assert/strict';
import { isDeepStrictEqual } from 'node:util';
import { start, sleep, LLM } from './rig.mjs';
const r = await start({ seed: { 'warmth.chat.look': JSON.stringify({ tv: 2, theme: 'night', shape: 'candy', mine: 'peach', theirs: 'tea', wall: { all: { k: 'galaxy', blur: 0, dim: 10 } } }) } }), ok = (t) => console.log('✓ ' + t);
const J = (f, k) => f.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), k);
/* 別的頁、別的框要過一會兒才跟上：等到對了就往下走，等 8 秒還不對就照樣判失敗 */
const until = async (get, want, why) => { let got; for (let i = 0; i < 80; i++) { got = await get(); if (isDeepStrictEqual(got, want)) return; await sleep(100); } assert.deepEqual(got, want, why); };
try {
  const [A, B] = r.ids; let m = await r.chatWith(0);

  /* ---- 還沒說過話那句：讀取中、讀取失敗都不出現 ---- */
  const c = (await r.api('/api/characters', { name: '新朋友', kind: 'custom', data: { age: '24', persona: '安靜。' } })).body, id = (c.character || c).id, key = 'c' + String(id).replace(/[^\w]/g, '').slice(-12);
  await r.api('/api/conversations', { characterId: id }); await r.boot(); await r.nav('Main.dc.html', 2000); m = await r.chatWith(0);
  await m.waitForFunction((k) => !!(WOS.instance().__live.convOf || {})[k], key, { timeout: 30000 });   // 新朋友的對話從伺服器載入之後才拿得到
  const hello = () => m.evaluate(() => document.querySelector('.cr-hello')?.textContent || '');
  await m.evaluate((k) => { const I = WOS.instance(); window.__api = WOS.api; WOS.api = (p, o) => (/\/messages\?/.test(p) && window.__hold ? window.__hold : window.__api.call(WOS, p, o)); window.__hold = new Promise((s, f) => { window.__fail = f; }); I.__openConv(I.__live.convOf[k].id); I.__loadThread(k).catch(() => {}); }, key);
  await sleep(500); assert.equal(await hello(), '', '讀取中不說「第一句話」');
  await m.evaluate(() => window.__fail(new Error('斷線'))); await sleep(500); assert.equal(await hello(), '', '讀不到紀錄時不說「第一句話」');
  await m.evaluate((k) => { window.__hold = null; return WOS.instance().__loadThread(k); }, key); await sleep(400); assert.match(await hello(), /新朋友/);
  ok('還沒說過話的提示：只在紀錄真的讀完、是空的時候出現');

  /* ---- 快速美化給大家的樣子進美化碼，換方案時開著的聊天室馬上換 ---- */
  m = await r.chatWith(0);
  await m.evaluate(() => { const I = WOS.instance(); I.setState({ bkScope: 'one' }); }); await sleep(100); await m.evaluate(() => WOS.instance().bubSet('mine', 'mint')); await sleep(200);
  const own = JSON.stringify((await J(m, 'warmth.chat.look')).bub[A.key]);
  const s = await r.nav('Studio.dc.html#scheme', 1500); await s.waitForSelector('.ls-add');
  const code = await s.evaluate(() => YWLookSlots.encode().code), d = await s.evaluate((c) => { const d = YWLookSlots.decode(c); return { q: d.quick, none: d.none, list: 1 }; }, code);
  assert.deepEqual([d.q.shape, d.q.mine, d.q.theirs, d.q.theme, d.q.wall.k], ['candy', 'peach', 'tea', 'night', 'galaxy']);
  await s.evaluate(() => YWLookSlots.add('夜空')); const st0 = await J(s, 'warmth.look.slots');
  await m.evaluate(() => { const I = WOS.instance(); I.setState({ theme: 'cream' }); I.lookSet((o) => { o.theme = 'cream'; o.shape = 'pill'; o.mine = 'sea'; o.wall.all = { k: 'theme', blur: 0, dim: 0 }; return o; }); }); await sleep(300);
  assert.equal((await s.evaluate((c) => YWLookSlots.applyCode(YWLookSlots.decode(c)), code)).ok, true); await sleep(400);
  let L = await J(s, 'warmth.chat.look'); assert.deepEqual([L.shape, L.mine, L.theirs, L.theme, L.wall.all.k], ['candy', 'peach', 'tea', 'night', 'galaxy']); assert.equal(JSON.stringify(L.bub[A.key]), own);
  assert.equal(await m.evaluate(() => WOS.instance().state.theme), 'night', '開著的聊天室底色也換了');
  assert.equal(await s.evaluate(() => localStorage.getItem('warmth.market.undo')), null, '美化碼不佔用市場的「復原」');
  ok('美化碼：快速美化給大家的形狀、顏色、背景都帶得過去，開著的聊天室馬上換，專屬的不動');

  /* ---- 存到一半失敗：整份退回 ---- */
  await s.evaluate(() => YWLookSlots.back()); await sleep(300);
  const all = (f) => f.evaluate(() => JSON.stringify(YWMarket.SNAP_KEYS.concat(['warmth.chat.wallimg.all']).map((k) => [k, localStorage.getItem(k)])));
  for (const bad of ['warmth.ui.surface', 'warmth.chat.look', 'warmth.ui.tone', 'warmth.wxtheme']) {
    const was = await all(s), res = await s.evaluate(async ([bad, code]) => {
      const d = YWLookSlots.decode(code); d.surface = YWSurface.clean({ op: 70 }); d.tone = 'night'; const o = Storage.prototype.setItem; let n = 0; Storage.prototype.setItem = function (k, v) { if (k === bad && !n++) throw new DOMException('滿了', 'QuotaExceededError'); return o.call(this, k, v); };
      try { return Object.assign(await YWLookSlots.applyCode(d), { hit: n }); } finally { Storage.prototype.setItem = o; }
    }, [bad, code]);
    assert.ok(res.hit, bad + ' 有寫到'); { assert.equal(res.ok, false, bad); assert.equal(await all(s), was, bad + ' 存不進去：全部退回'); }
  }
  ok('美化碼：有一項存不進去就整份退回');

  /* ---- 照片存不進 IndexedDB：換方案也不能弄丟 ---- */
  const photo = 'data:image/jpeg;base64,' + 'QUJD'.repeat(400);
  const back = await s.evaluate(async ([photo, id]) => {
    localStorage.setItem('warmth.wallpaper', JSON.stringify({ v: 2, id: 'upload', bg: 'url("' + photo + '") center / cover no-repeat' }));
    const o = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function () { throw new Error('不能存'); };
    try { const a = await YWLookSlots.restore(YWLookSlots.load().list.find((x) => x.id === id)), mid = localStorage.getItem('warmth.wallpaper') || '', b = await YWLookSlots.back(); return [a.ok, mid.includes(photo), b.ok, (localStorage.getItem('warmth.wallpaper') || '').includes(photo)]; } finally { IDBObjectStore.prototype.put = o; }
  }, [photo, st0.list[0].id]);
  assert.deepEqual(back, [true, false, true, true]); ok('照片存不進裝置資料庫時，換方案再換回來，照片還在');

  /* ---- 市場復原：換了之後替 TA 選的專屬不能被帶走 ---- */
  await s.evaluate(() => YWMarket.apply('theme', { schema: 'warmth.theme', schemaVersion: 1, name: '測試', base: 'strawberry-letter', tokens: { tpl: 'strawberry-letter' } }, { title: '測試' })); await sleep(300);
  m = await r.chatWith(1); await m.evaluate(() => WOS.instance().setState({ bkScope: 'one' })); await sleep(100); await m.evaluate(() => WOS.instance().bubSet('mine', 'coral')); await sleep(300);
  assert.equal(await s.evaluate(() => YWMarket.undo()), true); L = await J(s, 'warmth.chat.look'); assert.equal(L.bub[B.key].q.mine, 'coral'); assert.equal(JSON.stringify(L.bub[A.key]), own); assert.notEqual(await s.evaluate(() => localStorage.getItem('warmth.theme')), 'strawberry-letter');
  ok('市場復原：共用的回去，各位 TA 的專屬留著');

  /* ---- 流暢優先：維持實色 ---- */
  await s.evaluate(() => YWSurface.set({ op: 60, blur: 8 }));
  const v = (f) => f.evaluate(() => { const c = getComputedStyle(document.documentElement); return [c.getPropertyValue('--wk-glass-blur').trim(), c.getPropertyValue('--wk-surface').trim() === c.getPropertyValue('--wk-surface-solid').trim()]; });
  await until(async () => (await v(m))[0].slice(0, 8), 'blur(8px', '聊天頁跟上新的模糊'); await s.evaluate(() => localStorage.setItem('warmth.lowpower', '1'));
  for (const f of [r.page, m]) await until(() => v(f), ['none', true], '流暢優先：外殼和聊天頁都是實色'); assert.equal(await s.evaluate(() => YWSurface.solid()), true);
  await s.evaluate(() => { localStorage.removeItem('warmth.lowpower'); YWSurface.set({ op: null, blur: null }); }); ok('流暢優先：面板維持實色、不模糊');

  /* ---- 實驗室：等 AI 時關掉，配好的留在紀錄 ---- */
  await r.nav('Main.dc.html', 600); m = await r.chatWith(0); LLM.reply = async () => { await sleep(900); return '{"name":"慢慢來","bubble":{"mi":"#88AACC"}}'; };
  await m.evaluate(() => WOS.instance().labOpen()); await m.waitForSelector('.bl-go'); await sleep(500); await m.fill('.bl-ask textarea', '安靜的藍'); await m.click('.bl-go'); await sleep(200); await m.click('.bl-x');
  for (let i = 0; i < 40 && !((await J(m, 'warmth.bubble.lab')) || { list: [] }).list.length; i++) await sleep(150);
  assert.equal((await J(m, 'warmth.bubble.lab')).list[0].n, '慢慢來'); assert.equal(JSON.stringify((await J(m, 'warmth.chat.look')).bub[A.key]), own, '沒按套用就不換');
  LLM.reply = () => '嗯，我在。'; ok('實驗室：關掉之後才回來的配色留在「試過的」，不會自己套用');

  /* ---- 專屬氣泡存不進去：畫面和設定都回到原本 ---- */
  const res = await m.evaluate(async () => { const o = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (k === 'warmth.chat.look') throw new DOMException('滿了', 'QuotaExceededError'); return o.call(this, k, v); }; try { const x = WOS.instance().labApply({ b: { mi: '#000000' }, s: {}, n: 'x' }, true); await new Promise((r) => setTimeout(r, 200)); return [x, JSON.stringify(WOS.instance().state.look.bub[WOS.instance().state.who])]; } finally { Storage.prototype.setItem = o; } });
  assert.deepEqual(res, [false, own]); ok('氣泡存不進去時照實說，畫面不會假裝換好');
  /* ---- 角色卡帶來的外觀夾了外部圖片：不能載入 ---- */
  const hits = []; r.page.on('request', (q) => { if (/evil\.example/.test(q.url())) hits.push(q.url()); });
  for (const where of ['one', 'all']) {
    await m.evaluate(([where, k]) => { const I = WOS.instance(), bad = ['image-set("https://evil.example/a.png" 1x)', '#111111'], q = { shape: 'soft', mine: 'pk', theirs: 'pk', pkM: bad, pkT: ['url(https://evil.example/b.png)', '#111111'] }; I.lookSet((o) => { delete (o.bub || {})[k]; if (where === 'one') (o.bub = o.bub || {})[k] = { q }; else Object.assign(o, q); return o; }); I.setState({ look: I.lookLoad() }); }, [where, A.key]); await sleep(500);
    assert.equal(await m.evaluate(() => [...document.querySelectorAll('.cr-room, .cr-room *')].some((e) => /evil\.example/.test(getComputedStyle(e).backgroundImage))), false, where + '：畫面沒有外部圖片');
  }
  assert.deepEqual(hits, []); ok('外觀資料裡夾了外部網址：不會載入');
  assert.deepEqual(r.errs, []); console.log('外觀安全網：全部通過');
} finally { await r.close(); }

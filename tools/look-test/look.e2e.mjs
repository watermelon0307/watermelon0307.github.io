#!/usr/bin/env node
/* 外觀的瀏覽器測試：只給某一位的氣泡與照片背景（重開還在、不動別人、改回、刪角色一起清）、固定主題＋自選背景、
   氣泡實驗室（模型是假的）、整套方案與美化碼、面板透明度與強調色、跟著明暗換的句子。
   PLAYWRIGHT_MODULE=… node tools/look-test/look.e2e.mjs */
import assert from 'node:assert/strict';
import { start, sleep, LLM } from './rig.mjs';
const r = await start(), ok = (t) => console.log('✓ ' + t);
const J = (f, k) => f.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), k);
const room = (m) => m.evaluate(() => { const q = document.querySelector('.cr-room'), b = document.querySelector('.cr-their .xp-bub, .xp-bub'); return { cls: q.className, bub: b && getComputedStyle(b).borderRadius + getComputedStyle(b).backgroundColor + getComputedStyle(b).backgroundImage }; });
try {
  const [A, B] = r.ids;
  let m = await r.chatWith(1); const other = await room(m);
  m = await r.chatWith(0); const before = await room(m), lk0 = (await J(m, 'warmth.chat.look')) || {};

  /* ---- 只給這一位：氣泡＋照片背景 ---- */
  await m.evaluate(() => WOS.instance().lkOpen()); await sleep(700);
  await m.locator('[aria-label="氣泡套用範圍"] button').first().click();
  await m.locator('[aria-label="氣泡形狀：糖果"]').click(); await m.locator('[aria-label="我的氣泡顏色：蜜桃"]').click(); await sleep(300);
  let look = await J(m, 'warmth.chat.look');
  assert.ok(look.bub[A.key] && !look.bub.all && !look.bub[B.key]); for (const k of ['shape', 'mine', 'theirs']) assert.equal(look[k], lk0[k] ?? look[k], '大家的' + k + '沒被動到');
  const photo = await m.evaluate(async () => {
    const c = document.createElement('canvas'); c.width = 300; c.height = 600; const g = c.getContext('2d'); g.fillStyle = '#884422'; g.fillRect(0, 0, 300, 600); g.fillStyle = '#EEDDAA'; g.fillRect(0, 0, 300, 300);
    const f = new File([await new Promise((res) => c.toBlob(res, 'image/jpeg', .8))], 'a.jpg', { type: 'image/jpeg' });
    WOS.instance().setState({ lkScope: 'one' }); await new Promise((res) => setTimeout(res, 50)); WOS.instance().wallUp({ target: { files: [f] } });
    for (let i = 0; i < 50; i++) { await new Promise((res) => setTimeout(res, 100)); const v = localStorage.getItem('warmth.chat.wallimg.' + WOS.instance().state.who); if (v) return v.length; } return 0;
  });
  assert.ok(photo > 500, '照片存進這一位的格子');
  await m.evaluate(() => WOS.instance().lkClose());
  m = await r.chatWith(1); assert.deepEqual(await room(m), other, '別人的聊天室一點都沒變');
  ok('只給一位：氣泡與照片背景只影響那位');

  await r.boot(); await r.nav('Main.dc.html', 2000); m = await r.chatWith(0);
  look = await J(m, 'warmth.chat.look'); assert.equal(look.wall[A.key].k, 'custom'); assert.ok(look.bub[A.key]);
  assert.ok(await m.evaluate(() => [...document.querySelectorAll('.cr-room, .cr-room *')].some((e) => getComputedStyle(e).backgroundImage.includes('data:image/'))), '重開之後照片還在畫面上');
  const mineNow = await room(m); assert.notEqual(mineNow.bub, before.bub); ok('重開 App：專屬照片與氣泡都還在');

  /* ---- 角色固定主題可以和自選背景一起用 ---- */
  await m.evaluate(() => WOS.instance().lkOpen()); await sleep(500); await m.evaluate(() => window.YWCharacterTheme.choose());
  await m.waitForSelector('#ct-picker'); await m.locator('#ct-picker button').nth(1).click(); await sleep(600);
  assert.match((await room(m)).cls, /ct-active.*ct-wall/); assert.equal((await J(m, 'warmth.chat.look')).bub[A.key].off, true, '專屬氣泡先收著');
  await m.evaluate(() => { const d = document.getElementById('ct-picker'); if (d) d.close ? d.close() : d.remove(); window.YWCharacterTheme.choose(); }); await sleep(300);
  await m.locator('#ct-picker button', { hasText: '沿用原有主題' }).click(); await sleep(500);
  assert.equal((await room(m)).bub, mineNow.bub, '改回原有主題，專屬氣泡回來'); ok('固定主題＋自選背景並用，改回來不丟專屬氣泡');
  await m.evaluate(() => { const d = document.getElementById('ct-picker'); if (d) d.close ? d.close() : d.remove(); WOS.instance().lkClose(); });

  /* ---- 氣泡實驗室 ---- */
  await m.evaluate(() => WOS.instance().labOpen()); await m.waitForSelector('.bl-go');
  LLM.reply = () => '```json\n{"name":"櫻霧","bubble":{"th":"#FFFFFF","thInk":"#FEFEFE","mi":"#FF9FC4","mi2":"#FFC3DA","miInk":"#FFFFFF","fill":"glass","r":99,"css":"position:fixed","bg":"url(http://x)"}}\n```';
  const n0 = LLM.calls.length; await m.click('.bl-ex button >> nth=0'); await m.click('.bl-go'); await m.waitForSelector('.bl-ok:not([disabled])'); await sleep(700);
  assert.ok(LLM.calls.length > n0, '真的問了模型'); await m.click('.bl-ok'); await sleep(600);
  look = await J(m, 'warmth.chat.look'); const rec = JSON.stringify(look.bub); assert.ok(!/url|fixed|http/.test(rec), '不收樣式碼與網址');
  const lab = await J(m, 'warmth.bubble.lab'); assert.ok(lab.list.length >= 1 && lab.list.length <= 50);
  LLM.reply = () => null; await m.evaluate(() => WOS.instance().labOpen()); await sleep(500); await m.click('.bl-ex button >> nth=1'); await m.click('.bl-go'); await m.waitForSelector('.bl-msg button', { timeout: 15000 });
  assert.ok((await m.textContent('.bl-msg')).length > 6); await m.click('.bl-msg button'); await sleep(400); await m.evaluate(() => window.YWBubbleLab.close()); LLM.reply = () => '嗯，我在。';
  ok('氣泡實驗室：AI 回覆夾回範圍、失敗照實說並可改用關鍵字');

  /* ---- 整套方案、美化碼、面板 ---- */
  const own = JSON.stringify((await J(m, 'warmth.chat.look')).bub[A.key]);
  const s = await r.nav('Studio.dc.html#scheme', 1500); await s.waitForSelector('.ls-add');
  await s.evaluate(() => { [...document.querySelectorAll('button')].find((x) => x.textContent === '知道了')?.click(); WOS.instance().toggleSheet(); }); await sleep(600);
  const save = async (n) => { await s.click('.ls-add'); await s.fill('.ls input', n); await s.click('.ls .p'); await s.waitForSelector(`[aria-label="換上「${n}」"]`); };
  await save('原本');
  await s.evaluate(() => WOS.instance().pickTpl('strawberry-letter')); await sleep(200); await s.evaluate(() => WOS.instance().apply()); await sleep(600); await save('草莓信');
  const code = await s.evaluate(async () => { const o = await window.YWLookSlots.encode(); return typeof o === 'string' ? o : o.code; }); assert.match(code, /^WL1:/); assert.ok(!/data:image|小雪|阿樹|look-dummy/.test(Buffer.from(code.split(':')[2], 'base64url').toString()));
  await s.click('[aria-label="換上「原本」"]'); await sleep(900); assert.notEqual(await s.evaluate(() => localStorage.getItem('warmth.theme')), 'strawberry-letter');
  assert.equal(JSON.stringify((await J(s, 'warmth.chat.look')).bub[A.key]), own, '換方案不動 TA 的專屬');
  await s.click('.ls-prev button'); await sleep(900); assert.equal(await s.evaluate(() => localStorage.getItem('warmth.theme')), 'strawberry-letter'); ok('方案：存、換、一鍵回剛才的樣子，專屬設定留著');
  await s.click('[aria-label="換上「原本」"]'); await sleep(900); await s.click('text=貼上美化碼'); await s.fill('.ls textarea', code.slice(0, -4)); await sleep(200); assert.match(await s.textContent('.ls-msg'), /不完整/);
  await s.fill('.ls textarea', code); await sleep(500); await s.click('.ls .p'); await sleep(1000); assert.equal(await s.evaluate(() => localStorage.getItem('warmth.theme')), 'strawberry-letter'); ok('美化碼：少字擋下來，貼好先預覽再換');

  await s.evaluate(() => WOS.instance().go('color')); await s.waitForSelector('#sdsf-h'); await sleep(500);
  const applied = (view, blur, accent = null) => view.waitForFunction(([blur, accent]) => {
    const c = getComputedStyle(document.documentElement);
    return /8px/.test(c.getPropertyValue('--wk-glass-blur')) === blur &&
      (!accent || c.getPropertyValue('--wk-btn').trim() === accent);
  }, [blur, accent], { polling: 40, timeout: 3000 });
  await s.evaluate(() => WOS.instance().surfSet({ op: 60, blur: 8 })); await sleep(300); await s.fill('input[maxlength="9"]', '#E0574F'); await sleep(200); await s.click('[aria-label="強調色用到全部畫面"]');
  await Promise.all([applied(r.page, true), applied(m, true, '#E0574F')]);
  const vars = (f) => f.evaluate(() => { const c = getComputedStyle(document.documentElement); return ['--wk-glass-blur', '--wk-btn', '--wk-surface', '--wk-blur'].map((k) => c.getPropertyValue(k).trim()); });
  const shell = await vars(r.page), inPage = await vars(m); assert.match(shell[0], /8px/); assert.match(inPage[0], /8px/); assert.equal(inPage[1], '#E0574F'); assert.match(inPage[2], /60%|0?\.6/);
  await r.page.evaluate(() => { localStorage.setItem('yw_fx', 'lite'); document.documentElement.classList.add('wk-lite'); dispatchEvent(new StorageEvent('storage', { key: 'yw_fx', newValue: 'lite' })); }); await applied(r.page, false);
  assert.ok(!/8px/.test((await vars(r.page))[0]), '簡化特效維持實色');
  await r.page.evaluate(() => { localStorage.removeItem('yw_fx'); document.documentElement.classList.remove('wk-lite'); dispatchEvent(new StorageEvent('storage', { key: 'yw_fx' })); });
  await Promise.all([applied(r.page, true), applied(m, true)]);
  await s.evaluate(() => WOS.instance().surfSet({ op: null, blur: null, acc: null })); await applied(m, false); assert.ok(!/8px/.test((await vars(m))[0])); ok('面板與強調色：外殼與各頁一起換，簡化特效維持實色，可以回到原本');

  /* ---- 跟著明暗換的句子 ---- */
  const h = await r.frame('Home.dc.html');
  async function greeting(tone) {
    await s.evaluate(t => WOS.instance().pickTone(t), tone);
    // The home frame is covered while Studio is open. Wait for both the
    // cross-window storage event and the actual greeting, not an arbitrary
    // delay or the paused animation clock of the underlying frame.
    await h.waitForFunction(t => {
      const root = document.documentElement;
      const line = document.querySelector('.hmood')?.textContent;
      return root.getAttribute('data-wos-tone') === t &&
        root.classList.contains('wk-night') === (t === 'night') &&
        !!line && line === window.WarmthTone?.greet(new Date(WOS.instance().state.now));
    }, tone, { polling: 40, timeout: 3000 });
    return h.locator('.hmood').textContent();
  }
  const day = await greeting('mist'), night = await greeting('night');
  assert.ok(day && night && day !== night); ok('明暗一換，主畫面那句跟著換：' + day + ' → ' + night);

  /* ---- 改回跟大家一樣、刪角色 ---- */
  await r.nav('Main.dc.html', 800); m = await r.chatWith(0); await m.evaluate(() => WOS.instance().oneReset('wall')); await sleep(300);
  assert.equal(await m.evaluate((k) => localStorage.getItem('warmth.chat.wallimg.' + k), A.key), null); assert.ok(!(await J(m, 'warmth.chat.look')).wall[A.key]); assert.ok((await J(m, 'warmth.chat.look')).bub[A.key]);
  await m.evaluate((k) => { const o = JSON.parse(localStorage.getItem('warmth.os.skin') || '{"v":1}'); o.who = { [k]: { b: {} }, keep: { b: {} } }; localStorage.setItem('warmth.os.skin', JSON.stringify(o)); }, A.key);
await r.page.evaluate(({ id, name }) => window.YWCharGone(id, name), A); await sleep(300);
  await m.evaluate(() => WOS.instance().lookSet((o) => { o.shape = 'soft'; return o; })); await sleep(200);   // 之後再改別的，清掉的不能又寫回來
  look = await J(m, 'warmth.chat.look'); assert.ok(!(look.bub || {})[A.key]); assert.deepEqual(Object.keys((await J(m, 'warmth.os.skin')).who), ['keep']); ok('改回跟大家一樣；刪掉角色，專屬設定一起清');
  assert.deepEqual(r.errs, []);
  console.log('外觀：全部通過');
} finally { await r.close(); }

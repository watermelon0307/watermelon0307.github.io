#!/usr/bin/env node
/* 快捷中心實際點一遍（docs/quick.md）。PLAYWRIGHT_MODULE=… node tools/quick-test/quick.e2e.mjs */
import assert from 'node:assert/strict';
import { start, sleep, LLM } from '../look-test/rig.mjs';
const r = await start(), ok = (t) => console.log('✓ ' + t), { page } = r;
const J = (f, k) => f.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), k);
const tap = async (f, s) => { await f.locator(s).first().click({ timeout: 6000 }); await sleep(260); };
const shut = async (f) => { await f.evaluate(() => YWQuick.sheets().forEach((s) => s.close())); await sleep(320); };
const until = async (fn, what, n = 50) => { for (let i = 0; i < n; i++) { const v = await fn(); if (v) return v; await sleep(120); } assert.fail(what); };
try {
  await page.addStyleTag({ content: '#wos-island{display:none!important}' });   // 新訊息的靈動島會蓋住頂端，這裡測的不是它
  const [A, B] = r.ids; let m = await r.chatWith(0);
  await m.waitForFunction(() => window.YWQuickChat && window.YWQL && window.WXM?.kit);
  await m.evaluate(() => { const x = document.querySelector('.xm-banner [data-ban="x"]'); if (x) x.click(); });
  const persona = async () => JSON.stringify((await r.api('/api/characters/' + A.id)).body?.data || (await r.api('/api/characters/' + A.id)).body?.character?.data);
  const before = await persona(), txt = (s) => m.evaluate((s) => document.querySelector(s)?.textContent.trim() || '', s);

  /* ---- 簽名：點頂端就改 ---- */
  await tap(m, '.cr-who-s'); await m.fill('[data-f="sigt"]', '今天的咖啡有點苦。'); await tap(m, '[data-q="sigd"][data-v="🌙"]'); await tap(m, '[data-q="sig1"]');
  assert.match(await txt('.cr-who-s'), /🌙 今天的咖啡有點苦。$/); assert.equal(await m.locator('.yq-s.in').count(), 0, '存好就收起來');
  await tap(m, '.cr-who-s'); await m.fill('[data-f="sigt"]', '長'.repeat(201)); await tap(m, '[data-q="sig1"]'); assert.match(await txt('.cr-who-s'), /🌙 今天的咖啡有點苦。$/, '超過 200 字不存');
  assert.match(await txt('[data-cnt]'), /201 \/ 200/);
  /* AI 生成：先說會花錢，寫好只放進編輯框 */
  LLM.reply = () => '「窗外的雨停了。」'; await tap(m, '[data-q="sigai"]'); assert.match(await txt('[data-q="sigai"]'), /再按一次/); await tap(m, '[data-q="sigai"]');
  await until(() => m.evaluate(() => document.querySelector('[data-f="sigt"]').value === '窗外的雨停了。'), 'AI 簽名'); assert.match(await txt('.cr-who-s'), /🌙 今天的咖啡有點苦。$/, '還沒按儲存就不換');
  assert.match(await txt('.yq-sigpv'), /虛構/ ); await shut(m); LLM.reply = () => '嗯，我在。';
  ok('簽名：點頂端直接改、200 字上限、AI 寫的要確認才換上');

  /* ---- 角色快捷：備註、狀態、標籤、置頂、免打擾 ---- */
  await m.evaluate(() => YWQuickChat.panel()); await sleep(300);
  await tap(m, '[data-k="name"]'); await m.fill('[data-f="rk"]', '雪雪'); await tap(m, '[data-q="rk1"]'); assert.equal(await txt('.cr-who-n'), '雪雪');
  await tap(m, '[data-k="st"]'); await tap(m, '[data-q="st"]'); await tap(m, '[data-q="st1"]'); assert.match(await txt('.cr-who-s'), /^🎧 戴著耳機 · /);
  await tap(m, '[data-k="tag"]'); await tap(m, '[data-q="tag"][data-v="貓系"]'); assert.deepEqual((await J(m, 'warmth.quick.chars'))[A.id].tags[0][0], '貓系');
  await tap(m, '[data-k="pin"]'); await tap(m, '[data-q="pin"]'); await until(async () => m.evaluate((k) => WOS.instance().__live.convOf[k].pinned, A.key), '置頂');
  await tap(m, '[data-k="mute"]'); await tap(m, '[data-q="mu"][data-v="3600000"]'); await until(async () => m.evaluate((id) => YWQuick.muteLeft(id) > 3.5e6, A.id), '免打擾一小時');
  await shut(m); await m.evaluate((id) => YWQuick.setChar(id, { mu: Date.now() - 1 }), A.id); await until(() => m.evaluate((k) => !WOS.instance().__live.charOf[k].data.rel?.mute, A.key), '到期自動恢復');
  assert.equal(await persona(), before, '角色人設一個字都沒動');
  ok('角色快捷：備註、狀態、標籤、置頂、定時免打擾；人設不變');

  /* ---- 主題：預覽可以反悔、套用不清聊天、能撤銷 ---- */
  const look0 = JSON.stringify(await J(m, 'warmth.chat.look')), n0 = await m.locator('#msglist .xp-bub').count(), wall = () => m.evaluate(() => JSON.stringify(WOS.instance().state.look.wall));
  const w0 = await wall(); await tap(m, '.cr-look'); await tap(m, '.qp-t[data-v="theme"]'); await tap(m, '[data-q="cat"][data-v="core"]'); await tap(m, '[data-q="th"][data-v="wxt_vapor"]'); assert.notEqual(await wall(), w0, '馬上看到預覽'); assert.equal(JSON.stringify(await J(m, 'warmth.chat.look')), look0, '預覽不存');
  await m.keyboard?.press?.('Escape'); await shut(m); assert.equal(await wall(), w0, '關掉就回原樣');
  await tap(m, '.cr-look'); await tap(m, '.qp-t[data-v="theme"]'); await tap(m, '[data-q="fav"]'); await tap(m, '[data-q="cat"][data-v="jp"]'); await tap(m, '[data-q="th"][data-v="wxt_sakura"]'); await tap(m, '[data-q="part"][data-v="font"]'); await tap(m, '[data-q="pt"][data-v="serif"]'); await tap(m, '[data-q="ok"]');
  assert.equal(await m.evaluate(() => document.documentElement.getAttribute('data-yq-font')), 'serif'); assert.ok((await J(m, 'warmth.chat.look')).wall[A.key], '只換這一段'); assert.equal(await m.locator('#msglist .xp-bub').count(), n0, '聊天都在');
  m = await r.chatWith(1); await sleep(500); assert.equal(await m.evaluate(() => document.documentElement.getAttribute('data-yq-font')), null, '別的聊天不受影響'); m = await r.chatWith(0); await sleep(500);
  await m.evaluate(() => { const o = YWQuick.ops().find((x) => /^換成/.test(x.t)); YWQuick.undo(o.i); }); await sleep(300); assert.equal(await wall(), w0, '最近操作可以撤銷');
  ok('主題長條：即時預覽、關掉還原、只換一段、不重新載入、可以撤銷');

  /* ---- 斜線指令、存檔、不記憶、長文 ---- */
  const say = async (t) => { await m.evaluate((t) => { WOS.instance().setState({ draft: t }); }, t); await sleep(120); await m.evaluate(() => WOS.instance().send()); await sleep(420); };
  const cnt = () => m.evaluate((k) => WOS.instance().state.threads[k].length, A.key), c0 = await cnt();
  await say('/備註 小雪花'); assert.equal(await txt('.cr-who-n'), '小雪花'); await say('/sign 下雪了'); assert.match(await txt('.cr-who-s'), /下雪了/); await say('/theme'); assert.equal(await m.locator('.yq-strip').count(), 1); await shut(m); await say('/mute 8'); await until(() => m.evaluate((id) => YWQuick.muteLeft(id) > 2.8e7, A.id), '/mute 8');
  await say('/tools'); await until(() => page.evaluate(() => YWQuick.sheets().length), '快捷中心'); await shut(page); assert.equal(await cnt(), c0, '指令不會變成訊息');
  await say('/save 初雪'); await until(async () => m.evaluate(() => Object.values(WOS.instance().__live.convOf).some((c) => c.title === '初雪' && c.settings?.branchOf)), '存檔'); assert.equal(await m.evaluate(() => WOS.instance().state.who), A.key, '人還在原本的對話');
  await m.evaluate(() => YWQuickChat.run('ghost')); await sleep(300); await tap(m, '[data-q="s"][data-v="on"]'); await until(() => m.evaluate((k) => WOS.instance().__live.convOf[k].settings.quiet === true, A.key), '本次不記憶');
  await m.evaluate((k) => { const i = WOS.instance(), t = i.state.threads; i.setState({ threads: { ...t, [k]: t[k].concat({ id: 'long1', from: 'npc', text: '字'.repeat(1200), ts: Date.now() }) } }); }, A.key);
  // Thread commit and the fold pass run in separate frames.
  await m.locator('[data-xmid="long1"][data-yq-fold]').waitFor({ state: 'attached', timeout: 6000 });
  assert.equal(await m.locator('[data-xmid="long1"][data-yq-fold]').count(), 1); await m.locator('[data-xmid="long1"]').click(); assert.equal(await m.locator('[data-xmid="long1"][data-yq-fold]').count(), 0); await sleep(300);
  ok('斜線指令（中英文）、存檔、本次不記憶、長文摺疊');

  /* ---- 訊息變成待辦 ---- */
  await m.evaluate((k) => { const i = WOS.instance(), t = i.state.threads[k].find((x) => x.text && x.id !== 'long1'); i.__xmExt.find((x) => x.key === 'yqto').run({ who: k, m: t, sid: t.sid, txt: '買牛奶', ch: i.__live.charOf[k], mine: false }); }, A.key); await sleep(300);
  await tap(m, '[data-q="todo"]'); await tap(m, '[data-q="ok"]'); await until(async () => JSON.stringify((await r.api('/api/todos')).body).includes('買牛奶'), '待辦');
  ok('長按訊息「變成…」：待辦存進去了');

  /* ---- 列表手勢 ---- */
  await m.evaluate(() => WOS.instance().setState({ view: 'inbox' })); await sleep(700);
  const row = `[data-wx="open"][data-k="${A.key}"]`; assert.match(await txt(row), /小雪花/, '列表用備註');
  const box = await m.locator(row).first().boundingBox(), y = box.y + box.height / 2;
  const drag = async (x0, x1) => { await page.mouse.move(x0, y); await page.mouse.down(); for (let i = 1; i <= 8; i++) await page.mouse.move(x0 + (x1 - x0) * i / 8, y); await page.mouse.up(); await sleep(420); };
  await drag(300, 60); assert.deepEqual(await m.evaluate(() => [...document.querySelectorAll('.wxm-acts button')].map((b) => b.textContent)), ['取消置頂', '收通知', '封存']); await page.mouse.click(200, 700); await sleep(400);
  const un = () => m.evaluate((k) => WXM.kit.find(k).unread, A.key), u0 = await un(); await drag(120, 260); assert.equal(!!(await un()), !u0, '右滑切換已讀未讀');
  const avt = m.locator(row + ' .av').first(), card = m.locator('.yq-pc');
  await avt.dblclick();
  await card.waitFor();
  assert.equal(await card.count(), 1, '雙擊頭像看名片');
  assert.equal(await m.evaluate(() => WOS.instance().state.view), 'inbox');
  await shut(m);
  await card.waitFor({ state: 'detached' });
  await avt.click();
  await until(() => m.evaluate(() => WOS.instance().state.view === 'chat'), '單擊頭像照常進聊天');
  assert.equal(await m.evaluate(() => WOS.instance().state.who), A.key, '開啟點選的角色');
  await m.evaluate(() => WOS.instance().setState({ view: 'inbox' }));
  await m.locator('#wx-q').waitFor();
  await m.fill('#wx-q', '貓系'); await sleep(500); assert.match(await txt('.wx-sres'), /小雪花/, '標籤搜得到'); await m.fill('#wx-q', ''); await sleep(400);
  await m.evaluate(() => YWQL.batch()); await sleep(300); await tap(m, '[data-q="s"]'); await tap(m, '[data-q="grp"]'); await tap(m, '[data-q="g"][data-v="OC"]'); await sleep(300); await tap(m, '[data-wx="filter"][data-g]'); { const rows = await m.evaluate(() => [...document.querySelectorAll('[data-wx="open"]')].map((x) => x.textContent)); assert.ok(rows.length && rows.every((t) => t.includes('小雪花')), '分組只留這位角色（存檔分支也算）：' + rows); }
  await tap(m, '[data-wx="filter"][data-f="all"]');
  ok('列表：左滑、右滑、雙擊頭像、標籤搜尋、批量分組');

  /* ---- 外殼：搜尋、快捷鍵、工作流 ---- */
  await page.keyboard.press('Control+k'); await sleep(350); await page.keyboard.type('記事本'); await sleep(200); await page.keyboard.press('Enter'); await sleep(300); assert.equal(await page.locator('.yq-pad').count(), 1); await page.fill('.yq-pad textarea', '下雪的時候'); await page.locator('.yq-pad [data-p="save"]').click(); assert.match(JSON.stringify(await J(page, 'warmth.notes')), /下雪的時候/);
  await page.evaluate(() => YWQuickHub.open('keys')); await sleep(300); await tap(page, '[data-q="k"][data-v="save"]'); await page.keyboard.press('Control+k'); await sleep(200); assert.match(await page.locator('.yq-err').textContent(), /已經用了/); await page.keyboard.press('Alt+s'); await sleep(200); assert.equal((await J(page, 'warmth.quick.cfg')).keys.save, 'Alt+S'); await shut(page);
  await page.evaluate(() => YWQuickHub.flow('night')); await sleep(400); assert.equal(await page.evaluate(() => localStorage.getItem('warmth.ui.tone')), 'night'); await tap(page, '[data-q="back"]'); assert.equal(await page.evaluate(() => localStorage.getItem('warmth.ui.tone')), null, '還原');
  ok('外殼：全域搜尋、記事本、快捷鍵衝突、工作流還原');

  /* ---- Rainbow Float ---- */
  await page.evaluate(() => YWQuick.setCfg({ float: { on: true } })); await sleep(300); const F = page.locator('button.yq-float'); assert.match(await F.textContent(), /未登入/, '沒登入不編數字');
  await page.evaluate(() => { const real = YWOfficial, f = Object.create(real, { signedIn: { get: () => true }, base: { get: () => 'x' }, wallet: { value: async () => ({ coins: window.__c, tx: [] }) }, usageInfo: { value: async () => ({ rcToday: 320 }) } }); window.__c = 28650; Object.defineProperty(window, 'YWOfficial', { value: f, configurable: true }); return YWQuickHub.__sync(true); }); assert.match(await F.textContent(), /28,650/);
  // A receipt must settle immediately and paint on the next frame. Reading
  // the DOM and the short-lived note in two later tasks can miss either
  // one on a busy WebKit runner. The fixture wallet also reflects the debit.
  const receipt=await page.evaluate(async()=>{
    window.__c=28500;
    dispatchEvent(new CustomEvent('yw-len-paid',{detail:{rc:150,coins:window.__c}}));
    const current=YWQuickHub.__w.coins;
    return new Promise(resolve=>requestAnimationFrame(()=>resolve({
      current,balance:document.querySelector('button.yq-float')?.textContent,
      notices:Array.from(document.querySelectorAll('.yq-bump'),el=>el.textContent)
    })));
  });
  assert.equal(receipt.current,28500);
  assert.match(receipt.balance,/28,500/);
  assert.deepEqual(receipt.notices,['−150']);
  let b = await F.boundingBox(); await page.mouse.click(b.x + 20, b.y + 20); await sleep(450); assert.match(await F.getAttribute('class'), /mini/); assert.match(await F.textContent(), /28.5K/);
  const floatTop = () => F.evaluate(el => {
    const box = el.getBoundingClientRect();
    if (!box.width || el.getAnimations().some(a => a.transitionProperty === 'transform' && a.playState === 'running')) return null;
    return box.top;
  });
  const go = async (x, y) => {
    // The compact button can still be snapping after a slow frame. Start
    // the drag from its actual position, not the previous frame's centre.
    await until(async () => (await floatTop())!==null, '浮球就定位');
    b = await F.boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); for (let i = 1; i <= 6; i++) await page.mouse.move(b.x + (x - b.x) * i / 6, b.y + (y - b.y) * i / 6); await page.mouse.up(); await sleep(500); };
  await go(3, 400); assert.match(await F.getAttribute('class'), /dock.*s-l/); assert.ok((await F.boundingBox()).x < 2); b = await F.boundingBox(); await page.mouse.click(b.x + 5, b.y + 30); await sleep(450); assert.match(await F.getAttribute('class'), /full/);
  await go(330, 500); b = await F.boundingBox(); assert.ok(b.x + b.width > 370, '放手貼到右邊'); await page.mouse.dblclick(b.x + 20, b.y + 20); await sleep(400); assert.equal(await page.locator('.yq-bal').count(), 1, '雙擊開小錢包'); await shut(page);
  m = await r.chatWith(0); await sleep(500); await tap(m, '.cr-look'); await sleep(500); assert.equal(await F.isVisible(), false, '聊天裡開面板時浮球退開'); await shut(m); await until(() => F.isVisible(), '面板關掉浮球回來');
  // 先放在輸入區，確認浮球真的上移。失焦後等它停回原位，再取拖曳起點。
  const rest = await until(async () => { const y = await floatTop(); return y > 300 && y; }, '浮球停在畫面下半部');
  await m.focus('#draft');
  await until(async () => { const y = await floatTop(); return y !== null && y < 300; }, '打字時讓開');
  await m.evaluate(() => document.activeElement.blur());
  await until(async () => { const y = await floatTop(); return y !== null && Math.abs(y - rest) < 1; }, '失焦後浮球回到原位');
  await go(200, 835);
  assert.equal(await F.count(), 0, '拖到底部收起來');
  assert.equal(await page.evaluate(() => YWQuick.cfg().float.on), false);
  ok('Rainbow Float：餘額同步、三種狀態、貼邊、雙擊錢包、打字避讓、拖到底關掉');

  /* ---- 重開之後都還在；分頁互不影響 ---- */
  await r.boot(); await r.nav('Main.dc.html', 2000); m = await r.chatWith(0); await m.waitForFunction(() => window.YWQuickChat);
  await until(async () => (await txt('.cr-who-n'))==='小雪花' && /下雪了/.test(await txt('.cr-who-s')), '重開後完成備註和簽名渲染');
  assert.equal(await txt('.cr-who-n'), '小雪花'); assert.match(await txt('.cr-who-s'), /下雪了/);
  ok('重新打開 App：備註和簽名都還在');
  assert.deepEqual(r.errs, []); console.log('快捷中心：全部通過');
} catch (e) { await page.screenshot({ path: process.env.SHOT || '/tmp/quick-fail.png' }).catch(() => {}); throw e; } finally { await r.close(); }

// 效能監控中心接在真的 App 上：開窗、模型請求、排程、錯誤分類都有進到收集器，
// 設定裡找得到入口，頁面能切換期間、暫停、清除，而且不改變原本的回覆與錯誤。
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser, page, base, srv} = await localBrowser();
try {
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
    Object.defineProperty(navigator, 'deviceMemory', {value: 8});
    Object.defineProperty(navigator, 'connection', {value: null});
    sessionStorage.setItem('warmth.intro.session', '1');
    for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
      'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})})) localStorage.setItem(key, value);
  });
  await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible, null, {timeout: 60000});
  page.setDefaultTimeout(20000);
  assert.equal(await page.evaluate(() => WarmthMonitor.enabled), true);
  const snap = (period = 'session') => page.evaluate(p => WarmthMonitor.snapshot(p), period);
  const opened = async name => {
    await page.locator('.wos-win.top.ready[data-page="' + name + '"]').waitFor();
    await page.waitForFunction(n => WarmthMonitor.snapshot('session').spans.some(s => s.name === 'window.open' && s.attrs.page === n), name);
  };

  // 開窗：第一次新建文件，回桌面再開一次。兩次都要有「頁面切換」樣本與追蹤片段。
  const before = (await snap()).hist.open?.n || 0;
  await page.evaluate(() => WarmthOS.nav('Notes.dc.html'));
  await opened('Notes');
  await page.evaluate(() => WarmthOS.home());
  await page.locator('.wos-win.top[data-page="Home"]').waitFor();
  await page.waitForTimeout(600);
  await page.evaluate(() => WarmthOS.nav('Notes.dc.html'));
  await page.waitForFunction(n => (WarmthMonitor.snapshot('session').hist.open?.n || 0) >= n + 2, before);
  let s = await snap();
  assert.equal(s.hist.open.n, before + 2);
  assert.equal((s.hist['open-new']?.n || 0) + (s.hist['open-warm']?.n || 0), s.hist.open.n);
  assert.ok(s.hist['open-new'].n >= 1);
  assert.ok(s.hist.open.max > 0 && s.hist.open.max < 8000, 'open time is a real duration: ' + s.hist.open.max);
  const spans = s.spans.filter(x => x.name === 'window.open' && x.attrs.page === 'Notes');
  assert.equal(spans.length, 2);
  assert.deepEqual(spans.map(x => typeof x.attrs.reused), ['boolean', 'boolean']);
  // 轉場結束的時間仍由 WarmthFluid 轉交，會比「可操作」晚到。
  await page.waitForFunction(() => (WarmthMonitor.snapshot('session').hist.navigation?.n || 0) >= 2);
  assert.equal((await snap()).goals.find(g => g.id === 'open').n, s.hist.open.n);
  await page.evaluate(() => WarmthOS.home());
  console.log('✓ 新開與再次打開的畫面都記下切換時間與追蹤片段');

  // 模型請求：成功、服務失敗、取消與自訂服務斷線分開計，包裝層不改回覆內容與丟出的錯誤。
  const model = await page.evaluate(async () => {
    const llm = YWVecMemApp.llm, input = () => ({purpose: 'chat', system: '', messages: []}), out = {};
    const good = llm.metered({name: 't', model: 'm', stream: async (i, part) => { await new Promise(r => setTimeout(r, 30)); part('嗨'); return '嗨，回來了'; }});
    good.ywSrc = {official: true};
    const parts = [];
    out.text = await good.stream(input(), p => parts.push(p));
    out.parts = parts;
    const down = Object.assign(new Error('API 錯誤 503: upstream（upstream_server）'), {status: 503});
    const bad = llm.metered({name: 't', model: 'm', stream: async () => { throw down; }});
    bad.ywSrc = {official: true};
    out.same = await bad.stream(input(), () => {}).then(() => false, e => e === down);
    const stop = llm.metered({name: 't', model: 'm', stream: async () => { throw new DOMException('Aborted', 'AbortError'); }});
    stop.ywSrc = {official: true};
    out.abort = await stop.stream(input(), () => {}).then(() => '', e => e.name);
    const own = llm.metered({name: 't', model: 'm', stream: async () => { throw new TypeError('Failed to fetch'); }});
    own.ywSrc = {official: false};
    await own.stream({purpose: 'task', system: '', messages: []}).catch(() => {});
    const key = llm.metered({name: 't', model: 'm', stream: async () => { throw Object.assign(new Error('API 錯誤 401: invalid api key'), {status: 401}); }});
    key.ywSrc = {official: false};
    await key.stream(input(), () => {}).catch(() => {});
    return out;
  });
  assert.deepEqual(model, {text: '嗨，回來了', parts: ['嗨'], same: true, abort: 'AbortError'});
  s = await snap();
  assert.deepEqual([s.official.ok, s.official.fail, s.official.client, s.official.cancel], [1, 1, 0, 1]);
  assert.deepEqual([s.model.ok, s.model.fail, s.model.client, s.model.cancel], [1, 2, 1, 1]);
  assert.equal(s.official.rate, 50);
  assert.equal(s.model.k.auth, 1);
  assert.equal(s.hist.reply.n, 1);
  assert.ok(s.hist.reply.max >= 25, 'reply time covers the stream');
  assert.equal(s.hist.ttft.n, 1);
  const request = s.spans.find(x => x.name === 'model.request' && x.attrs.outcome === 'ok');
  assert.ok(request.attrs.ttft_ms >= 25 && request.attrs.official === true && request.attrs.purpose === 'chat');
  console.log('✓ 模型請求依結果分類，包裝層不改回覆與錯誤');

  // 錯誤分類與排程工作。
  await page.evaluate(() => {
    YWDiag.push({m: 'TypeError: 私人內容不應該出現', s: '', p: ''});
    const {db, now} = YWVecMemApp;
    db.run("INSERT INTO jobs(id, type, character_id, run_at, payload, created_at) VALUES('j_monitor_test','home_note',NULL,?,'{}',?)", now().getTime() - 1000, now().getTime());
  });
  await page.waitForFunction(() => WarmthMonitor.snapshot('session').spans.some(x => x.name === 'job.run' && x.attrs.type === 'home_note'), null, {timeout: 15000});
  s = await snap();
  assert.ok(s.errors.TypeError >= 1);
  assert.ok(s.jobs.ok >= 1);
  assert.equal(await page.evaluate(() => YWVecMemApp.db.get("SELECT status FROM jobs WHERE id='j_monitor_test'").status), 'done');
  // 存進 localStorage 的只有數字與固定分類。
  await page.evaluate(() => WarmthMonitor.flush());
  const stored = await page.evaluate(() => Object.keys(localStorage).filter(k => k.endsWith('warmth.diag.monitor.v1')).map(k => localStorage.getItem(k)).join(''));
  assert.ok(stored.includes('"open"') && stored.includes('"TypeError"'));
  assert.ok(!/私人|嗨|upstream|invalid api key|Failed to fetch|j_monitor_test|Notes/.test(stored), 'no text, ids or page names in the daily roll-up');
  const today = await snap('today');
  assert.equal(today.hist.open.n, s.hist.open.n);
  assert.equal(today.days.length, 1);
  console.log('✓ 錯誤只留分類，排程工作有計數，存檔不含文字');

  // 設定 → 動態 → 效能監控中心。
  await page.evaluate(() => WarmthOS.nav('Settings.dc.html#look'));
  await page.frameLocator('iframe[src*="Settings.dc"]').locator('[data-wos=monitor]').click();
  await page.locator('.wos-win.top.ready[data-page="Monitor"]').waitFor();
  const frame = page.frameLocator('iframe[src*="Monitor.html"]');
  await frame.locator('.mn-goal').first().waitFor();
  assert.equal(await frame.locator('.mn-goal').count(), 4);
  assert.deepEqual(await frame.locator('.mn-goal').evaluateAll(list => list.map(el => el.dataset.goal)), ['fps', 'open', 'send', 'availability']);
  assert.deepEqual(await frame.locator('body').evaluate(() => MonitorPage.missing()), []);
  assert.equal(await frame.locator('[data-goal=open]').getAttribute('data-state'), 'early');
  assert.match(await frame.locator('[data-goal=open] .mn-chip').innerText(), /累積中/);
  assert.match(await frame.locator('#mn-model').innerText(), /服務失敗\s*2/);
  assert.match(await frame.locator('#mn-errors').innerText(), /TypeError/);
  assert.equal(await frame.locator('#mn-scroll').evaluate(el => el.scrollWidth - el.clientWidth), 0);
  // 觸控目標至少 44。
  for (const selector of ['#mn-back', '#mn-period button', '[data-act=copy]', '[data-act=clear]', '[data-act=record]', '[data-act=report]', '[data-act=otlp]']) {
    const size = await frame.locator(selector).first().evaluate(el => {
      const r = el.getBoundingClientRect(), pad = el.matches('.wk-round, .wk-switch') ? parseFloat(getComputedStyle(el, '::before').top || '0') * -2 : 0;
      return {w: r.width + pad, h: r.height + pad};
    });
    assert.ok(size.h >= 44 && size.w >= 44, selector + ' ' + JSON.stringify(size));
  }
  // 期間：點選與左右鍵。
  await frame.locator('[data-period=week]').click();
  assert.equal(await frame.locator('[data-period=week]').getAttribute('aria-selected'), 'true');
  await frame.locator('#mn-days table').waitFor();
  assert.equal(await frame.locator('#mn-days tbody tr').count(), 1);
  await frame.locator('[data-period=week]').press('ArrowLeft');
  assert.equal(await frame.locator('[data-period=today]').getAttribute('aria-selected'), 'true');
  // 暫停後不再累積，重新開啟後恢復。
  await frame.locator('[data-act=record]').click();
  assert.equal(await page.evaluate(() => WarmthMonitor.enabled), false);
  assert.equal(await frame.locator('[data-act=record]').getAttribute('aria-checked'), 'false');
  await frame.locator('#mn-alert').waitFor();
  const frozen = (await snap()).errors.TypeError;
  await page.evaluate(() => YWDiag.push({m: 'TypeError: again', s: '', p: ''}));
  assert.equal((await snap()).errors.TypeError, frozen);
  await frame.locator('[data-act=record]').click();
  assert.equal(await page.evaluate(() => WarmthMonitor.enabled), true);
  // 清除要按兩次。
  await frame.locator('[data-act=clear]').click();
  assert.match(await frame.locator('[data-act=clear]').innerText(), /再按一次/);
  assert.ok((await snap()).hist.open, 'the first press clears nothing');
  await frame.locator('[data-act=clear]').click();
  await page.waitForFunction(() => !WarmthMonitor.snapshot('month').hist.open);
  assert.equal(await page.evaluate(() => Object.keys(localStorage).some(k => k.endsWith('warmth.diag.monitor.v1'))), false);
  await frame.locator('[data-goal=open][data-state=nodata]').waitFor();
  // 報告：複製成功，或給出可手動選取的文字。
  await frame.locator('[data-act=copy]').click();
  const manual = frame.locator('#mn-manual');
  const text = await manual.isVisible().catch(() => false) ? await manual.inputValue() : await page.evaluate(() => JSON.stringify(WarmthMonitor.report()));
  assert.ok(JSON.parse(text).targets.open.p95 === 150);
  // 英文介面。
  await page.evaluate(() => localStorage.setItem('warmth.lang', 'en'));
  await frame.locator('#mn-title').evaluate(() => document.dispatchEvent(new CustomEvent('warmth:lang')));
  await frame.locator('#mn-title', {hasText: 'Performance monitor'}).waitFor();
  assert.match(await frame.locator('#mn-h-goals').innerText(), /Targets/);
  // 返回設定。
  await frame.locator('#mn-back').click();
  await page.locator('.wos-win.top[data-page="Settings"]').waitFor();
  assert.deepEqual(errors, []);
  console.log('✓ 設定入口、期間切換、暫停、清除、報告與英文介面');
} finally {
  await browser.close();
  srv.close();
}

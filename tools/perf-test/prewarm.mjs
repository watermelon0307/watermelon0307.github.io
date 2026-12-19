// 閒置預載聊天的前後對照。同一份程式、兩種設定交替量：
//   off：性能設定關掉預載，就是沒有這項功能時的行為；on：預載開著。
// 每一輪都是全新的瀏覽器環境：開機 → 主畫面停留 → 開聊天，量到「可操作」為止
// （視窗已就緒、中央點可以點到、不透明度高於 0.5，跟 compare-reopens.mjs 同一個定義）。
// 開機後先放兩個角色和對話：預載只建畫面、不讀資料，所以另外量「名單出現」（兩個角色的名字都畫出來）要多久，
// 不然只量得到空殼。也記下停留期間的長任務與停留結束時的記憶體，看預載在背景花了多少。
// 用法：PREWARM_ROUNDS=8 PERF_CPU=4 PREWARM_IDLE=6000 node tools/perf-test/prewarm.mjs [輸出.json]
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const rounds = Math.max(1, Number(process.env.PREWARM_ROUNDS) || 8);
const cpu = Math.max(1, Number(process.env.PERF_CPU) || 1);
const idle = Math.max(3000, Number(process.env.PREWARM_IDLE) || 6000);
const NAMES = ['預載甲', '預載乙'];

async function once(preload) {
  const {browser, context, page, base, srv} = await localBrowser({width: 390, height: 844}, ['--enable-precise-memory-info']);
  try {
    await page.addInitScript(preload => {
      if (window !== top) return;
      Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
      Object.defineProperty(navigator, 'deviceMemory', {value: 8});
      Object.defineProperty(navigator, 'connection', {value: null});
      sessionStorage.setItem('warmth.intro.session', '1');
      localStorage.setItem('warmth.fluid.v1', JSON.stringify({mode: 'fast', preload}));
      for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
        'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})})) localStorage.setItem(key, value);
    }, preload);
    const cdp = await context.newCDPSession(page);
    await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
    await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible, null, {timeout: 60000});
    assert.equal(await page.evaluate(() => WarmthFluid.policy.preload), preload);
    await page.evaluate(async names => {
      const a = YWVecMemApp, {db} = a, now = a.now().getTime();
      db.tx(() => names.forEach((name, i) => {
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)", 'pw_' + i, name, JSON.stringify({proactiveOff: true}), now, now);
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)", 'pwc_' + i, JSON.stringify(['pw_' + i]), now - i, now, now - 864e5);
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text','嗨',?)", 'pwm_' + i, 'pwc_' + i, 'pw_' + i, now - 6e4 - i);
      }));
      await __yuwenLocal.flush();
    }, NAMES);
    await cdp.send('Emulation.setCPUThrottlingRate', {rate: cpu});
    const tasksBefore = await page.evaluate(() => WarmthMonitor.snapshot('session').hist.longtask?.n || 0);
    await page.waitForTimeout(idle);
    const quiet = await page.evaluate(before => {
      const long = WarmthMonitor.snapshot('session').hist.longtask;
      return {prewarmed: WarmthOS.prewarmed, frames: document.querySelectorAll('iframe.wos-frame').length,
        longTasks: (long?.n || 0) - before, longMax: long?.max || 0, heap: Math.round(performance.memory.usedJSHeapSize / 1048576 * 10) / 10};
    }, tasksBefore);
    const {open, roster} = await page.evaluate(names => new Promise(resolve => {
      const start = performance.now();
      let open = 0;
      WarmthOS.nav('Main.dc.html');
      const tick = () => {
        const el = document.querySelector('.wos-win.top[data-page="Main"]');
        if (!open && el && el.classList.contains('ready') && Number(getComputedStyle(el).opacity) > .5) {
          const box = el.getBoundingClientRect(), hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
          if (hit && el.contains(hit)) open = performance.now() - start;
        }
        if (open) {
          let text = '';
          try { text = el.querySelector('iframe').contentDocument.body.textContent; } catch { text = ''; }
          if (names.every(name => text.includes(name))) { resolve({open, roster: performance.now() - start}); return; }
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    }), NAMES);
    // 聊天清單真的在：預載的文件不是空殼。
    const frame = page.frames().find(f => f.url().includes('/Main.dc.html'));
    await frame.waitForFunction(() => !!window.WOS?.instance?.(), null, {timeout: 20000});
    const recorded = await page.evaluate(() => { const h = WarmthMonitor.snapshot('session').hist; return {warm: h['open-warm']?.n || 0, fresh: h['open-new']?.n || 0}; });
    return {open, roster, ...quiet, ...recorded};
  } finally { await browser.close(); srv.close(); }
}
const spread = values => {
  const a = values.slice().sort((x, y) => x - y), at = q => a[Math.max(0, Math.ceil(a.length * q) - 1)];
  const r = v => Math.round(v * 10) / 10;
  return {n: a.length, p50: r(at(.5)), p95: r(at(.95)), max: r(a[a.length - 1]), mean: r(a.reduce((s, v) => s + v, 0) / a.length)};
};
const runs = {off: [], on: []};
for (let i = 0; i < rounds; i++) {
  // 交替執行，兩邊受到的主機負載變化接近。
  for (const mode of i % 2 ? ['on', 'off'] : ['off', 'on']) runs[mode].push(await once(mode === 'on'));
}
const report = {cpu, idle, rounds, at: new Date().toISOString()};
for (const mode of ['off', 'on']) {
  const list = runs[mode];
  report[mode] = {open: spread(list.map(x => x.open)), roster: spread(list.map(x => x.roster)), over150: list.filter(x => x.roster > 150).length,
    reused: list.filter(x => x.warm > 0).length, prewarmed: list.filter(x => x.prewarmed > 0).length,
    frames: spread(list.map(x => x.frames)).max, longTasks: spread(list.map(x => x.longTasks)), longMax: spread(list.map(x => x.longMax)).max,
    heap: spread(list.map(x => x.heap))};
}
// 關掉預載時不應該有任何預先建好的文件；開著時每一輪都要重用。
assert.equal(report.off.prewarmed, 0);
assert.equal(report.off.reused, 0);
assert.equal(report.on.prewarmed, rounds);
assert.equal(report.on.reused, rounds);
console.log(JSON.stringify(report, null, 2));
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({...report, runs}, null, 2));

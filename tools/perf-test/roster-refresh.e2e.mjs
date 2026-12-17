// 聊天視窗已經存在（先開過再回主畫面、或閒置時預載好）之後才建立的角色，要馬上出現在聊天列表。
// 以前聊天視窗不理會「新角色建好了」的通知：預載上線後，連第一次打開聊天都看不到剛建立的角色。
// 開過再收到背景的：收到通知就補讀。閒置預載、還沒打開過的：預載時不讀資料（見 prewarm.e2e.mjs 第 6 項），打開時讀到的就是最新名單。
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const hasRole = name => [...document.querySelectorAll('iframe')].some(f => f.src.includes('Main.dc.html') &&
  Object.values(f.contentWindow?.WOS?.instance()?.__live?.charOf || {}).some(ch => ch.name === name));
const mainFrames = page => page.evaluate(() => [...document.querySelectorAll('iframe')].filter(f => f.src.includes('Main.dc.html')).length);

for (const mode of ['開過聊天再回主畫面', '閒置時預載']) {
  const made = await localBrowser({width: 390, height: 844});
  const {page, base} = made;
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  try {
    await page.addInitScript(() => {
      if (window !== top) return;
      Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
      Object.defineProperty(navigator, 'connection', {value: null});
      sessionStorage.setItem('warmth.intro.session', '1');
      for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
        'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})})) localStorage.setItem(key, value);
    });
    await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
    await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && globalThis.YWVecMemApp?.db, null, {timeout: 60000});
    if (mode === '閒置時預載') {
      // 停在主畫面不動，等外殼把聊天預載好、收進背景。
      await page.waitForFunction(() => [...document.querySelectorAll('iframe')].some(f => f.src.includes('Main.dc.html') && f.contentWindow?.WOS?.instance()?.__live), null, {timeout: 30000});
    } else {
      await page.evaluate(() => WarmthOS.nav('Main.dc.html', {}));
      await page.waitForFunction(() => [...document.querySelectorAll('iframe')].some(f => f.src.includes('Main.dc.html') && f.contentWindow?.WOS?.instance()?.__live), null, {timeout: 30000});
      await page.waitForTimeout(600);
      await page.evaluate(() => WarmthOS.home());
      await page.waitForFunction(() => window.WarmthOS.top?.() === 'Home' || !document.querySelector('.wos-win.top iframe[src*="Main.dc.html"]'), null, {timeout: 10000});
    }
    await page.waitForTimeout(400);
    assert.equal(await mainFrames(page), 1, mode + '：建立角色之前聊天視窗已經在了');
    assert.equal(await page.evaluate(hasRole, '晨雨'), false);
    await page.evaluate(async () => {
      const res = await fetch('/api/characters', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({name: '晨雨', data: {age: 26, relation: '朋友'}})});
      if (!res.ok) throw Error('角色建立失敗');
    });
    // 開過的聊天視窗：還沒切回去，名單就已經補上。
    if (mode !== '閒置時預載') await page.waitForFunction(hasRole, '晨雨', {timeout: 8000});
    await page.evaluate(() => WarmthOS.nav('Main.dc.html', {}));
    await page.waitForFunction(hasRole, '晨雨', {timeout: 8000});
    assert.equal(await mainFrames(page), 1, mode + '：打開的是原本那個視窗，沒有另外建一份');
    assert.deepEqual(errors, []);
    console.log('✓ ' + mode + '：之後才建立的角色馬上出現在聊天列表');
  } finally {
    await made.browser.close();
    made.srv.close();
  }
}
process.exit(0);

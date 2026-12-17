// 感知採集端在真的瀏覽器裡（真的 yw-lock.js、yw-device.js、定位 API）：
// 1. 第二個分頁（停在「已經在另一個分頁開著」那張卡）不回報，它記著的舊資料也不會蓋掉正在用的分頁剛改的設定。
// 2. 「這台手機」全部暫停：定位監看馬上取消、不再拿座標問天氣、不再回報；解除後接回來。
// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tools/percept-test/percept-collect.e2e.mjs
// 問天氣的網址（open-meteo）被測試環境擋在本機，不會真的連出去；這裡只數「有沒有要去問」。
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const made = await localBrowser({width: 390, height: 844});
const {context, page: A, base} = made;
let n = 0;
const ok = name => { n++; console.log('✓', name); };
try {
  await context.grantPermissions(['geolocation'], {origin: base});
  await context.setGeolocation({latitude: 25.033, longitude: 121.565});
  await context.addInitScript(() => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
    Object.defineProperty(navigator, 'connection', {value: null});
    sessionStorage.setItem('warmth.intro.session', '1');
    for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
      'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})})) if (localStorage.getItem(key) == null) localStorage.setItem(key, value);
    // 數一數：開了幾次定位監看、取消幾次、要去問幾次天氣
    window.__geo = {watch: 0, clear: 0, wx: 0};
    const g = navigator.geolocation, watch = g.watchPosition.bind(g), clear = g.clearWatch.bind(g), f = window.fetch.bind(window);
    g.watchPosition = (...a) => { window.__geo.watch++; return watch(...a); };
    g.clearWatch = (...a) => { window.__geo.clear++; return clear(...a); };
    window.fetch = (url, ...rest) => { if (String(url).includes('open-meteo')) window.__geo.wx++; return f(url, ...rest); };
  });
  const errors = [];
  const boot = async (page, who) => {
    page.on('pageerror', e => errors.push(who + ' ' + e));
    await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  };
  const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('yw.percept.v1') || '{}'));
  const play = (page, name) => page.evaluate(name => { document.dispatchEvent(new CustomEvent('yw-music-play', {detail: {name, artist: '某某'}})); }, name);
  const geo = () => A.evaluate(() => ({...window.__geo}));

  await boot(A, 'A');
  await A.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady, null, {timeout: 60000});
  await A.evaluate(() => {
    YWPercept.configure({on: true, src: {music: {on: true}, place: {on: true}, weather: {on: true}, battery: {on: true}}});
    YWPercept.report({source: 'place', value: {label: '家', state: 'arrive'}});
  });
  await A.waitForFunction(() => window.__geo.watch === 1 && window.__geo.wx >= 1, null, {timeout: 15000});
  ok('正在用的分頁：開了位置和天氣就有一個定位監看');

  /* ---------- 第二個分頁 ---------- */
  const B = await context.newPage();
  await boot(B, 'B');
  await B.waitForFunction(() => window.ywLock && ywLock.writable() === false && document.querySelector('#ywlock'), null, {timeout: 30000});
  assert.equal(await B.evaluate(() => YWPercept.enabled('place')), true);            // B 這時把整份資料讀進記憶體
  await A.evaluate(() => { YWPercept.configure({src: {place: {on: false}}}); });      // 她在正在用的分頁關掉「到了常去的地方」
  await B.waitForFunction(() => YWPercept.enabled('place') === false, null, {timeout: 5000})
    .catch(() => assert.fail('另一個分頁改了設定，這個分頁還拿著舊的那一份'));
  await B.evaluate(() => { YWPercept.report({source: 'battery', value: {level: 41}}); });   // B 這邊隨便存一次
  let s = await stored(A);
  assert.equal(s.set.src.place.on, false, '她關掉的項目被第二個分頁打開回來了');
  assert.ok(!s.cur.place && !s.hist.place, '關掉時刪掉的資料被第二個分頁存回來了');
  ok('第二個分頁記著的舊資料不會蓋掉剛改的設定');

  await play(B, '第二個分頁的歌');
  assert.equal((await stored(A)).cur.music, undefined, '沒拿到寫入鎖的分頁不該回報');
  await play(A, '晴天');
  assert.equal((await stored(A)).cur.music.v.title, '晴天');
  ok('第二個分頁不回報；正在用的分頁照常');
  await B.close();

  /* ---------- 全部暫停 ---------- */
  const before = await geo();
  await A.evaluate(() => { YWDevice.privacy.pauseAll(true); });
  assert.equal((await geo()).clear, before.clear + 1, '按下全部暫停，定位監看要馬上取消');
  await context.setGeolocation({latitude: 22.627, longitude: 120.301});               // 人到了 300 公里外
  await play(A, '暫停中的歌');
  await A.waitForTimeout(1500);
  assert.equal((await geo()).wx, before.wx, '暫停中不能再拿座標去問天氣');
  s = await stored(A);
  assert.equal(s.cur.music.v.title, '晴天', '暫停中不能再回報');
  ok('全部暫停：定位監看取消、不問天氣、不回報');

  await A.evaluate(() => { YWDevice.privacy.pauseAll(false); });
  assert.equal((await geo()).watch, before.watch + 1, '解除暫停，定位監看要馬上接回來');
  await play(A, '恢復後的歌');
  assert.equal((await stored(A)).cur.music.v.title, '恢復後的歌');
  ok('解除暫停：馬上接回來');

  assert.deepEqual(errors, [], '頁面不該有沒接住的錯誤');
} finally {
  await made.browser.close();
  made.srv.close();
}
console.log(`\n${n} 項全部通過`);
process.exit(0);

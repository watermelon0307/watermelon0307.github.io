/* YWDevice（餘溫「這台手機」共用介面）的 Node 測試執行器——不用瀏覽器、不碰網路
 *
 *   node tools/device-test/run.js           跑這個資料夾裡全部的 *.test.js
 *   node tools/device-test/run.js core      只跑檔名含 core 的
 *   node tools/device-test/run.js -v        每一段都列出來
 *
 * 一個測試檔：module.exports = async function (t) { … }
 *   t.env(opts)          做一個假的 window（userAgent、standalone、Capacitor、localStorage…）
 *   t.boot(env, files)   在這個假 window 裡載入 yw-device.js 與轉接檔（files 是倉庫相對路徑），回傳 window.YWDevice
 *   t.section / t.ok / t.eq
 * 各建置者把自己的測試放成 web.test.js、iphone.test.js、android.test.js、ios.test.js（檔案各自擁有）。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '../..');
const args = process.argv.slice(2);
const verbose = args.includes('-v');
const filters = args.filter((a) => a[0] !== '-');
const files = fs.readdirSync(__dirname).filter((f) => /\.test\.js$/.test(f)).sort()
  .filter((f) => !filters.length || filters.some((k) => f.includes(k)));

const UA = {
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1',
  iphoneOld: 'Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Mobile/15E148 Safari/604.1',
  iphoneWeChat: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x1800322d) NetType/WIFI Language/zh_TW',
  ipadDesktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15',
  ipadChrome: 'Mozilla/5.0 (iPad; CPU OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/137.0.7151.79 Mobile/15E148 Safari/604.1',
  androidXiaomi: 'Mozilla/5.0 (Linux; Android 14; 23127PN0CC Build/UKQ1.230804.001; Xiaomi) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36',
  huaweiHarmony4: 'Mozilla/5.0 (Linux; Android 12; HarmonyOS; ALN-AL00; HMSCore 6.13.0.302) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.4.312 Mobile Safari/537.36',
  harmonyNext: 'Mozilla/5.0 (Phone; OpenHarmony 5.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.0.0 Safari/537.36 ArkWeb/4.1.6.1 Mobile HuaweiBrowser/5.0.4.300',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36',
};

function makeEnv(o = {}) {
  const store = new Map();
  const env = {
    navigator: { userAgent: UA[o.ua] || o.ua || UA.desktop, maxTouchPoints: o.touch == null ? (o.ua === 'ipadDesktop' ? 5 : 0) : o.touch, standalone: o.standalone === 'legacy' ? true : undefined },
    matchMedia: (q) => ({ matches: !!o.standalone && /standalone/.test(q) }),
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    location: { search: o.search || '', href: '' },
    __store: store,
  };
  if (o.native) {
    const calls = [];
    const listeners = {};
    const plugin = o.plugin || {};
    env.Capacitor = {
      isNativePlatform: () => true,
      getPlatform: () => o.native,
      Plugins: { WarmthDevice: new Proxy(plugin, { get: (tgt, k) => (k in tgt ? tgt[k] : k === 'addListener' ? (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); return { remove() {} }; } : undefined) }) },
    };
    env.__native = { calls, listeners, fire: (ev, d) => (listeners[ev] || []).forEach((fn) => fn(d)) };
  }
  if (o.now) env.__now = o.now;
  return env;
}

function boot(env, extra = []) {
  const ctx = vm.createContext(Object.assign(env, { window: env, globalThis: env, console, Promise, JSON, Object, Array, String, Number, Math, Date, RegExp, Error, Map, Set, Proxy, encodeURIComponent }));
  env.window = env;
  for (const rel of ['yw-device.js'].concat(extra)) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), ctx, { filename: rel });
  }
  return env.YWDevice;
}

function makeT() {
  const st = { pass: 0, fail: 0, failures: [], section: '' };
  const where = () => (st.section ? '〔' + st.section + '〕' : '');
  return {
    st, UA, root: ROOT,
    env: makeEnv, boot,
    lib: () => require(path.join(ROOT, 'yw-device.js')),
    section(n) { st.section = String(n); if (verbose) console.log('  · ' + n); },
    ok(c, msg) { if (c) st.pass++; else { st.fail++; st.failures.push(where() + ' ' + msg); } },
    eq(a, b, msg) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) st.pass++; else { st.fail++; st.failures.push(where() + ' ' + msg + '\n      實際：' + x + '\n      應該：' + y); } },
  };
}

(async () => {
  let fail = 0, pass = 0;
  for (const f of files) {
    const t = makeT();
    try { await require(path.join(__dirname, f))(t); } catch (e) { t.st.fail++; t.st.failures.push('測試檔丟錯：' + (e && e.stack || e)); }
    pass += t.st.pass; fail += t.st.fail;
    console.log((t.st.fail ? '✗ ' : '✓ ') + f + '  ' + t.st.pass + ' 過' + (t.st.fail ? '、' + t.st.fail + ' 失敗' : ''));
    t.st.failures.forEach((x) => console.log('    ' + x));
  }
  console.log('\n共 ' + pass + ' 過、' + fail + ' 失敗');
  process.exit(fail ? 1 : 0);
})();

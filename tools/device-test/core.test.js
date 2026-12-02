/* YWDevice 核心：平台偵測、能力表底稿、隱私開關、分派、假實作、原生外掛對接 */
'use strict';
const ADAPTERS = ['yw-device-web.js', 'yw-device-iphone.js', 'yw-device-android.js', 'yw-device-ios.js'];

module.exports = async function (t) {
  const L = t.lib();

  t.section('平台偵測');
  const det = (o) => L.detect(t.env(o));
  let i = det({ ua: 'iphone' });
  t.eq([i.platform, i.device, i.osVersion, i.standalone, i.browser], ['ios-web', 'phone', 18.5, false, 'safari'], 'iPhone Safari');
  i = det({ ua: 'iphone', standalone: true });
  t.ok(i.standalone, 'iPhone 主畫面 App 要認得 standalone');
  i = det({ ua: 'iphone', standalone: 'legacy' });
  t.ok(i.standalone, 'navigator.standalone 也算');
  i = det({ ua: 'ipadDesktop' });
  t.eq([i.platform, i.device, i.osVersion], ['ios-web', 'tablet', 18.5], 'iPad 桌面版字串（Macintosh＋觸控）要認成 iPad，版本看 Version/');
  i = det({ ua: 'ipadDesktop', touch: 0 });
  t.eq(i.platform, 'desktop-web', '真的 Mac 不能認成 iPad');
  i = det({ ua: 'ipadChrome' });
  t.eq([i.platform, i.device, i.browser], ['ios-web', 'tablet', 'chrome'], 'iPad 上的 Chrome');
  i = det({ ua: 'iphoneWeChat' });
  t.ok(i.inApp, '微信裡開的網頁要認成 inApp');
  i = det({ ua: 'androidXiaomi' });
  t.eq([i.platform, i.osVersion, i.brand], ['android-web', 14, 'xiaomi'], '小米 Android 14');
  i = det({ ua: 'huaweiHarmony4' });
  t.eq([i.platform, i.harmonyNext, i.brand, i.browser], ['android-web', false, 'huawei', 'huawei'], '鴻蒙 4（還是 Android 底）');
  i = det({ ua: 'harmonyNext' });
  t.eq([i.platform, i.harmonyNext], ['harmony-web', true], '純鴻蒙 NEXT');
  i = det({ ua: 'androidXiaomi', native: 'android' });
  t.eq([i.platform, i.native, i.standalone], ['android-native', true, true], 'Capacitor Android');
  i = det({ ua: 'iphone', native: 'ios' });
  t.eq(i.platform, 'ios-native', 'Capacitor iOS');

  t.section('能力表底稿：每個平台每一項都有、等級合法、做不到的有原因');
  const combos = [['iphone', {}], ['iphone', { standalone: true }], ['iphoneOld', {}], ['ipadDesktop', {}], ['androidXiaomi', {}], ['androidXiaomi', { standalone: true }], ['huaweiHarmony4', {}], ['harmonyNext', {}], ['desktop', {}], ['androidXiaomi', { native: 'android' }], ['iphone', { native: 'ios' }]];
  combos.forEach(([ua, o]) => {
    const inf = L.detect(t.env(Object.assign({ ua }, o)));
    const caps = L.baseCaps(inf);
    L.FEATURES.forEach((f) => {
      const c = caps[f.id];
      t.ok(c && L.LEVELS.includes(c.level), inf.platform + (inf.standalone ? '(主畫面)' : '') + ' 缺「' + f.name + '」或等級不合法');
      if (c && c.level === 'no') t.ok(c.note && c.note.length > 4, inf.platform + '「' + f.name + '」做不到卻沒寫原因');
      if (c && (c.level === 'setup')) t.ok(Array.isArray(c.needs) && c.needs.length > 0 || f.id === 'widget', inf.platform + '「' + f.name + '」要設定卻沒寫要什麼');
    });
  });
  const cap = (ua, o, id) => L.baseCaps(L.detect(t.env(Object.assign({ ua }, o))))[id];
  t.eq(cap('iphone', {}, 'push').needs, ['install', 'notifications'], 'iPhone 沒加主畫面：推播要先加主畫面');
  t.eq(cap('iphoneOld', {}, 'push').level, 'no', 'iOS 16.3 網頁收不到推播');
  t.eq(cap('iphone', { native: 'ios' }, 'notifications.read').level, 'no', 'iPhone App 也讀不到別的 App 的通知');
  t.eq(cap('iphone', { native: 'ios' }, 'overlay').level, 'no', 'iPhone 不能浮在別的 App 上');
  t.eq(cap('androidXiaomi', { native: 'android' }, 'notifications.read').needs, ['restrictedSettings', 'notificationAccess'], 'Android App 讀通知要先「允許受限制的設定」');
  t.eq(cap('harmonyNext', {}, 'install').level, 'partial', '純鴻蒙只能用網頁版');
  t.eq(cap('androidXiaomi', {}, 'usage').level, 'no', 'Android 網頁讀不到使用時間');

  t.section('載入順序：轉接檔比核心早到也要登記');
  {
    const env = t.env({ ua: 'iphone' });
    env.__ywDeviceQ = [{ id: 'early', priority: 5, methods: { 'apps.list': () => ({ ok: true, apps: [] }) } }];
    const D = t.boot(env, ADAPTERS);
    t.ok(D.adapters.includes('early'), '排在 __ywDeviceQ 的轉接檔要被登記');
    t.eq(D.adapters.filter((x) => x !== 'early'), ['iphone', 'web'], 'iPhone 網頁版：iphone（20）在 web（10）前面，沒有原生轉接檔');
  }
  {
    const D = t.boot(t.env({ ua: 'androidXiaomi', native: 'android' }), ADAPTERS);
    t.eq(D.adapters, ['android', 'iphone'], 'Android App：android 最優先、收件匣（iphone）留著、web 不啟用');
  }

  t.section('隱私開關：預設關、關了不做、全部暫停');
  {
    const D = t.boot(t.env({ ua: 'iphone' }), ADAPTERS);
    let r = await D.apps.open('douyin');
    t.eq([r.ok, r.code], [false, 'off'], '還沒打開「幫妳打開別的 App」就不做');
    t.ok(/這台手機/.test(r.text), '關著時要告訴她去哪裡打開');
    D.privacy.set('apps.open', true);
    r = await D.apps.open('douyin');
    t.ok(r.ok && /抖音/.test(r.text) && r.unverified, '打開後走核心的 URL scheme（標明沒驗證）');
    D.privacy.pauseAll(true);
    r = await D.apps.open('douyin');
    t.eq(r.code, 'off', '全部暫停後不做');
    t.ok(D.privacy.chosen('apps.open'), '暫停不改她選的開關');
    D.privacy.pauseAll(false);
    t.ok(D.privacy.enabled('apps.open'), '恢復後照舊');
    t.ok(!D.privacy.set('install', true), '不是隱私開關的項目不能設');
  }

  t.section('做不到就照實說');
  {
    const D = t.boot(t.env({ ua: 'iphone' }), ADAPTERS);
    D.privacy.set('notifications.read', true);
    await D.capabilities();
    const r = await D.notifications.recent({});
    t.eq([r.ok, r.code], [false, 'unsupported'], 'iPhone 網頁讀通知要回 unsupported');
    t.ok(/iPhone 不讓/.test(r.text), '原因要用能力表的說明');
    D.privacy.set('usage', true);
    const u = await D.usage.today();
    t.eq(u.code, 'unsupported', 'iPhone 讀不到使用時間');
    t.eq(D.privacy.entries().length, 0, '沒讀到東西就不記紀錄');
  }

  t.section('假實作：?ywdevice=fake，全部能用、讀的東西有紀錄');
  {
    const D = t.boot(t.env({ ua: 'desktop', search: '?ywdevice=fake' }), ADAPTERS);
    t.eq(D.adapters, ['fake'], '假模式只用假實作');
    const caps = await D.capabilities();
    t.ok(Object.values(caps).every((c) => c.level === 'yes' && c.by === 'fake'), '假模式能力全開');
    D.privacy.set('notifications.read', true);
    const r = await D.notifications.recent({ by: 'official_shenyan', byName: '沈硯' });
    t.ok(r.ok && r.items.length === 1 && /測試/.test(r.items[0].text), '假通知要標明是測試資料');
    const log = D.privacy.entries();
    t.eq([log.length, log[0].byName, log[0].feature], [1, '沈硯', 'notifications.read'], '讀通知要記進「TA 讀過什麼」');
    t.ok(/測試/.test(log[0].preview), '紀錄有內容摘要');
    D.privacy.set('notifications.reply', true);
    const rp = await D.notifications.reply({ key: 'fake-1', text: '好' });
    t.eq(rp.code, 'need-confirm', '回覆沒有她確認就不送');
    D.privacy.set('screen.watch', true); D.privacy.set('push', true);
    await D.screen.watch.start({ intervalSec: 20 });
    t.ok(D.__test.fakeState.watch, '一起看開始');
    await D.notify.sync([{ id: 'm1', at: 1, title: '沈硯傳了一則訊息' }]);
    t.eq(D.__test.fakeState.sched.length, 1, '預排一則');
    D.privacy.set('screen.watch', false);
    await new Promise((r2) => setTimeout(r2, 5));
    t.ok(!D.__test.fakeState.watch, '關掉「一起看」時正在進行的要停');
    D.privacy.pauseAll(true);
    await new Promise((r2) => setTimeout(r2, 5));
    t.eq(D.__test.fakeState.sched.length, 0, '全部暫停時把預排的通知清掉');
    D.privacy.clear();
    t.eq(D.privacy.entries().length, 0, '清除紀錄');
  }

  t.section('分派：優先序、pass、丟錯、能力覆寫、App 清單覆寫');
  {
    const D = t.boot(t.env({ ua: 'androidXiaomi' }), []);
    D.privacy.set('usage', true);
    D.register({ id: 'low', priority: 1, methods: { 'usage.today': () => ({ ok: true, items: [{ app: 'x', minutes: 1 }], logPreview: 'x 1 分' }) }, caps: () => ({ usage: { level: 'partial', how: 'low' } }) });
    D.register({ id: 'mid', priority: 5, methods: { 'usage.today': () => ({ ok: false, code: 'pass' }) }, caps: () => ({ usage: { level: 'setup', how: 'mid', needs: ['usageAccess'] } }) });
    let r = await D.usage.today();
    t.eq([r.ok, r.by], [true, 'low'], 'pass 要交給下一個');
    const caps = await D.capabilities({ fresh: true });
    t.eq([caps.usage.level, caps.usage.how, caps.usage.by], ['setup', 'mid', 'mid'], '優先序高的能力最後蓋上去');
    D.register({ id: 'boom', priority: 9, methods: { 'usage.today': () => { throw new Error('壞了'); } } });
    r = await D.usage.today();
    t.eq([r.ok, r.code, r.by], [false, 'error', 'boom'], '轉接檔丟錯要變成 error 結果，不能往外丟');
    D.register({ id: 'apps', priority: 2, apps: { douyin: { android: { pkg: 'com.example.douyin', verified: true } } } });
    const dy = D.apps.find('douyin');
    t.eq([dy.android.pkg, dy.android.scheme, dy.android.verified], ['com.example.douyin', 'snssdk1128', true], 'apps 覆寫要合併，不能整個蓋掉');
  }

  t.section('原生外掛對接（Android 轉接檔＋假 Capacitor）');
  {
    const seen = [];
    const plugin = {
      capabilities: async () => ({ caps: { usage: { level: 'yes', how: '已授權' } } }),
      usageToday: async (a) => { seen.push(['usageToday', a]); return { items: [{ app: 'douyin', name: '抖音', minutes: 12 }] }; },
      appsOpen: async (a) => { seen.push(['appsOpen', a]); return { ok: true, text: '已打開「抖音」' }; },
      overlayShow: async () => { const e = new Error('還沒開「顯示在其他應用程式上層」'); e.code = 'NEED_SETUP'; throw e; },
    };
    const env = t.env({ ua: 'androidXiaomi', native: 'android', plugin });
    const D = t.boot(env, ADAPTERS);
    const caps = await D.capabilities();
    t.eq([caps.usage.level, caps.usage.by], ['yes', 'android'], '原生回報的能力要蓋過底稿');
    D.privacy.set('usage', true); D.privacy.set('apps.open', true); D.privacy.set('overlay', true);
    const u = await D.usage.today({ by: 'c1', byName: '沈硯' });
    t.ok(u.ok && u.items[0].minutes === 12, '使用時間從原生拿');
    t.eq(D.privacy.entries()[0].what, '看了使用時間', '讀使用時間要記紀錄');
    const o = await D.apps.open('douyin');
    t.ok(o.ok, '開 App 成功');
    t.eq(seen.find((x) => x[0] === 'appsOpen')[1].pkg, 'com.ss.android.ugc.aweme', '套件名由轉接檔帶給原生');
    const ov = await D.overlay.show({ text: '嗨' });
    t.eq([ov.ok, ov.code], [false, 'need-setup'], '原生錯誤碼 NEED_SETUP → need-setup');
    t.ok(/顯示在其他應用程式上層/.test(ov.text), '原生的中文說明要傳給她');
    const nr = await D.notifications.recent({});
    t.eq(nr.code, 'off', '沒開的功能連原生都不叫');
    D.privacy.set('notifications.read', true);
    const nr2 = await D.notifications.recent({});
    t.eq([nr2.ok, nr2.code], [false, 'unsupported'], '外掛還沒有的方法回 unsupported（請更新 App）');
    let got = null;
    D.on('share', (d) => { got = d; });
    env.__native.fire('share', { kind: 'url', url: 'https://v.douyin.com/abc/' });
    t.eq(got && got.kind, 'url', '原生事件 share 要轉成 YWDevice 事件');
  }

  t.section('iPhone 原生轉接檔：做不到的不接');
  {
    const D = t.boot(t.env({ ua: 'iphone', native: 'ios', plugin: {} }), ADAPTERS);
    t.eq(D.adapters, ['ios', 'iphone'], 'iPhone App：ios＋收件匣');
    D.privacy.set('overlay', true);
    const r = await D.overlay.show({ text: '嗨' });
    t.eq(r.code, 'unsupported', 'iPhone 懸浮要回 unsupported');
  }
};

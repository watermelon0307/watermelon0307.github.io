/* iPhone 原生轉接檔（yw-device-ios.js）：對外掛的對應、參數整理、錯誤碼、隱私開關、事件、本機通知、
   截圖與一起看交給螢幕感知（假的 YWNative＋YWScreen）
   用假的 Capacitor（t.env({native:'ios', plugin})）跑，不需要 iPhone。原生那一邊的 Swift 另有單元測試（native/ios/Tests/CoreTests）。 */
'use strict';

const FILES = ['yw-device-ios.js'];

function nerr(msg, code) { const e = new Error(msg); e.code = code; return e; }

/** 假的原生外掛：記下每次呼叫，回傳可以換 */
function fakePlugin(over = {}) {
  const calls = [];
  const rec = (name, ret) => async (a) => { calls.push([name, a]); return typeof ret === 'function' ? ret(a) : ret; };
  const p = {
    capabilities: rec('capabilities', { caps: { 'share.in': { level: 'yes', how: '分享 → 餘溫', needs: [], note: '' }, widget: { level: 'no', how: '', needs: [], note: '這次安裝沒有帶這個擴充' } }, ios: { system: '18.5', device: 'phone', group: true, extensions: ['WarmthShare', 'WarmthBroadcast'], notifications: 'prompt' } }),
    permissionStatus: rec('permissionStatus', (a) => ({ state: a.id === 'shortcuts' ? 'granted' : 'prompt' })),
    permissionRequest: rec('permissionRequest', { state: 'granted' }),
    openSettings: rec('openSettings', { opened: true }),
    appsList: rec('appsList', (a) => ({ apps: a.apps.map((x) => ({ id: x.id, name: x.name, installed: x.id === 'douyin' || x.id === 'xhs' })) })),
    appsOpen: rec('appsOpen', (a) => { if (a.id === 'netflix') throw nerr('這支手機好像沒有裝「Netflix」', 'NEED_SETUP'); return { text: '已打開「' + a.name + '」', via: 'native' }; }),
    sharePending: rec('sharePending', { items: [{ id: 'in-1', kind: 'url', url: 'https://v.douyin.com/abc/', text: '好好笑 https://v.douyin.com/abc/', from: 'share-extension', at: 1, characterId: 'official_shenyan', app: 'douyin' }] }),
    linksPending: rec('linksPending', { links: ['io.github.watermelon0307.warmth://watch'] }),
    nudgeSet: rec('nudgeSet', (a) => ({ rules: a.rules.length })),
    nudgeClear: rec('nudgeClear', { cancelled: 0 }),
    nudgeStatus: rec('nudgeStatus', { rules: [], pending: [] }),
    widgetUpdate: rec('widgetUpdate', { ok: true }),
    widgetClear: rec('widgetClear', { ok: true }),
    agendaPick: rec('agendaPick',{ok:true,items:[]}),
    walletCard: rec('walletCard', { ok: true }),
    charactersSet: rec('charactersSet', (a) => ({ count: a.characters.length })),
  };
  Object.assign(p, over);
  return { p, calls, last: (n) => { for (let i = calls.length - 1; i >= 0; i--) if (calls[i][0] === n) return calls[i][1]; return undefined; }, count: (n) => calls.filter((c) => c[0] === n).length };
}

/** 假的 LocalNotifications（Capacitor 的本機通知外掛） */
function fakeLN() {
  const st = { pending: [], cancelled: [], perm: 'prompt', listeners: {}, shown: [] };
  return {
    st,
    requestPermissions: async () => { st.perm = 'granted'; return { display: 'granted' }; },
    checkPermissions: async () => ({ display: st.perm }),
    schedule: async (o) => { o.notifications.forEach((n) => { if (!n.schedule) { st.shown.push(n); return; } st.pending = st.pending.filter((x) => x.id !== n.id); st.pending.push(n); }); return { notifications: o.notifications.map((n) => ({ id: n.id })) }; },
    getPending: async () => ({ notifications: st.pending.map((n) => ({ id: n.id, title: n.title, body: n.body, schedule: n.schedule, extra: n.extra })) }),
    cancel: async (o) => { const ids = o.notifications.map((n) => n.id); st.cancelled.push(...ids); st.pending = st.pending.filter((n) => !ids.includes(n.id)); },
    addListener: (ev, fn) => { (st.listeners[ev] = st.listeners[ev] || []).push(fn); return { remove() {} }; },
  };
}

/** 假的螢幕感知：YWNative（main 的 yw-native-runtime.js）＋YWScreen（yw-screen.js）。記下 start／stop／openShare／snapshot */
function fakeScreen(env, opt = {}) {
  const st = { mode: 'idle', since: 0, calls: [], listeners: [] };
  const set = (m) => { st.mode = m; st.since = m === 'live' ? 5 : 0; st.listeners.forEach((fn) => fn({ mode: m, since: st.since })); };
  const S = {
    get status() { return { mode: st.mode, since: st.since }; },
    start: async () => { st.calls.push(['start']); if (opt.decline) throw Object.assign(new Error('這次沒有開始：系統視窗沒有按同意'), { code: 'declined' }); set('live'); return { mode: 'live', since: 5 }; },
    stop: async (why) => { st.calls.push(['stop', why]); set('idle'); },
    openShare: (ctx) => { st.calls.push(['openShare', ctx]); },
    snapshot: async (o) => { st.calls.push(['snapshot', o]); return opt.shot || { blob: { fake: 1 }, at: 9, width: 10, height: 20 }; },
    release: () => {},
    on: (type, fn) => { if (type === 'state') st.listeners.push(fn); return () => {}; },
  };
  env.YWScreen = S;
  env.YWNative = { native: true, hasPlugin: (n) => n === 'WarmthScreen' || !!(env.Capacitor && env.Capacitor.Plugins[n]), plugin: (n) => (env.Capacitor && env.Capacitor.Plugins[n]) || null, screen: async () => S };
  env.FileReader = class { readAsDataURL() { this.result = 'data:image/jpeg;base64,QUJD'; setTimeout(() => this.onload && this.onload(), 0); } };
  st.set = set;
  return st;
}

/** 假的頁內後端（頁面裡的 fetch('/api/…') 會被它接走） */
function fakeFetch(routes, log) {
  return async (url, init) => {
    log.push([String(url), init && init.body ? JSON.parse(init.body) : null]);
    const key = Object.keys(routes).find((k) => String(url) === k || String(url).startsWith(k + '?'));
    const body = key ? (typeof routes[key] === 'function' ? routes[key](init) : routes[key]) : { error: 'not found' };
    const status = key ? (body && body.__status) || 200 : 404;
    return { ok: status < 400, status, json: async () => body };
  };
}

function boot(t, opt = {}) {
  const fp = fakePlugin(opt.over);
  const env = t.env({ ua: opt.ua || 'iphone', native: opt.native === undefined ? 'ios' : opt.native, plugin: opt.bare ? {} : fp.p });
  let LN = null;
  if (env.Capacitor && opt.ln !== false) { LN = fakeLN(); env.Capacitor.Plugins.LocalNotifications = LN; }
  const timers = [];
  env.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
  env.clearTimeout = () => {};
  env.URL = URL;
  const fetchLog = [];
  env.fetch = fakeFetch(opt.routes || {}, fetchLog);
  const scr = opt.screen === false ? null : fakeScreen(env, opt.screen || {});
  const D = t.boot(env, FILES);
  const run = async (rounds = 6) => { for (let r = 0; r < rounds; r++) { const a = timers.splice(0); for (const x of a) x.fn(); await tick(); } };
  return { D, fp, env, LN, timers, run, fetchLog, scr };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

module.exports = async function (t) {
  t.section('只在 iPhone App 版啟用');
  {
    let { D } = boot(t);
    t.eq(D.adapters, ['ios'], 'iPhone App：ios 轉接檔啟用');
    t.eq(D.platform, 'ios-native', '平台是 ios-native');
    ({ D } = boot(t, { native: null }));
    t.eq(D.adapters, [], 'iPhone 網頁版不啟用');
    ({ D } = boot(t, { ua: 'androidXiaomi', native: 'android' }));
    t.eq(D.adapters, [], 'Android App 不啟用');
    ({ D } = boot(t, { ua: 'ipadDesktop', native: 'ios' }));
    t.eq([D.adapters[0], D.info.device], ['ios', 'tablet'], 'iPad App 也用 ios 轉接檔');
  }

  t.section('能力表：原生回報的蓋過底稿；外掛不在就照實說要更新');
  {
    const { D, run } = boot(t);
    await run();
    const c = await D.capabilities({ fresh: true });
    t.eq([c['share.in'].level, c['share.in'].by], ['yes', 'ios'], '分享擴充在：能用');
    t.eq([c['screen.watch'].needs, c['screen.watch'].by], [['broadcast'], 'ios'], '一起看：螢幕感知的螢幕廣播');
    t.ok(/不能定時看/.test(c['screen.watch'].note), '一起看：照實說 iPhone 在背景會暫停餘溫');
    t.eq([c.widget.level, c.widget.note], ['no', '這次安裝沒有帶這個擴充'], '小工具沒帶：做不到＋原因');
    t.eq([c['notifications.read'].level, c.usage.level, c.overlay.level], ['no', 'no', 'no'], 'iPhone 做不到的照實寫');
    t.ok(/iPhone 不讓/.test(c['notifications.read'].note), '讀通知：寫出原因');
    D.privacy.set('notifications.read', true); D.privacy.set('usage', true); D.privacy.set('overlay', true); D.privacy.set('screen.capture', true);
    for (const [m, re] of [['notifications.recent', /iPhone 不讓任何 App 讀別的 App 的通知/], ['usage.today', /螢幕使用時間/], ['overlay.show', /iPhone 不讓 App 浮在別的 App 上/]]) {
      const r = await D.call(m, {});
      t.eq([r.ok, r.code], [false, 'unsupported'], m + '：iPhone App 照實回做不到');
      t.ok(re.test(r.text), m + '：附上原因與替代做法（' + r.text + '）');
    }
    const info = await D.call('ios.info');
    t.eq([info.ok, info.info.group, info.info.extensions], [true, true, ['WarmthShare', 'WarmthBroadcast']], 'ios.info 帶回這次安裝的擴充');
    const old = boot(t, { bare: true, screen: false });
    const c2 = await old.D.capabilities({ fresh: true });
    t.eq(c2['screen.watch'].level, 'no', '舊版 App（沒有螢幕感知）：一起看做不到');
    t.ok(/更新 App/.test(c2['screen.watch'].note), '舊版 App：一起看寫請她更新');
    const r = await old.D.screen.watch.status();
    t.eq([r.ok, r.code], [false, 'unsupported'], '舊版 App：方法回 unsupported');
    t.ok(/更新 App/.test(r.text), '舊版 App：請她更新');
  }

  t.section('權限');
  {
    const { D, fp } = boot(t);
    let r = await D.permission.status('notifications');
    t.eq([r.ok, r.state, r.by], [true, 'prompt', 'ios'], '通知權限問原生');
    r = await D.permission.request('notifications');
    t.eq(r.state, 'granted', '要通知權限');
    r = await D.permission.status('login');
    t.eq([r.ok, r.state, fp.count('permissionStatus')], [true, 'unsupported', 1], 'login 這類交給下一個轉接檔（這裡沒有就核心回 unsupported），不打原生');
    r = await D.permission.openSettings('notifications');
    t.eq([r.ok, fp.last('openSettings')], [true, { id: 'notifications' }], '打開系統的通知設定');
  }

  t.section('開 App：她點一下、沒裝就開網頁版、iPhone 沒有的交給核心');
  {
    const { D, fp, env } = boot(t);
    let r = await D.apps.open('douyin');
    t.eq([r.ok, r.code], [false, 'off'], '「幫妳打開別的 App」沒打開：不開');
    D.privacy.set('apps.open', true);
    r = await D.apps.open('douyin', { by: 'official_shenyan' });
    t.eq([r.ok, r.via, r.unverified], [true, 'native', true], '用原生打開；scheme 還沒在真機驗證過要標出來');
    t.eq(fp.last('appsOpen'), { id: 'douyin', name: '抖音', url: 'snssdk1128://', fallback: 'https://www.douyin.com/', by: 'official_shenyan' }, '交給原生的是 scheme 和網頁版網址');
    r = await D.apps.open('netflix');
    t.eq([r.ok, r.code], [false, 'need-setup'], '沒裝：need-setup');
    r = await D.apps.open('nope');
    t.eq([r.ok, r.code], [false, 'unsupported'], '不認得的 App');
    const list = await D.apps.list();
    t.ok(list.ok && list.apps.every((a) => a.id !== 'shortcuts' || a.installed === false), 'apps.list 回傳');
    t.eq(list.apps.filter((a) => a.installed).map((a) => a.id), ['douyin', 'xhs'], '原生 canOpenURL 的結果');
    t.ok(fp.last('appsList').apps.every((a) => /:\/\/$/.test(a.url)), '只列有 iPhone 網址的 App');
    const old = boot(t, { bare: true });
    old.D.privacy.set('apps.open', true);
    r = await old.D.apps.open('xhs');
    t.eq([r.ok, r.via, old.env.location.href], [true, 'link', 'xhsdiscover://'], '舊版 App：交給核心用連結開');
  }

  t.section('關著也收得到：本機通知（整批取代、清空、取消）');
  {
    const { D, LN } = boot(t);
    let r = await D.notify.enable();
    t.eq([r.ok, r.channel], [true, 'local'], '允許通知');
    const now = Date.now();
    const items = [
      { id: 'p1', at: now + 5 * 60000, kind: 'message', characterId: 'official_shenyan', title: '餘溫', body: '沈硯傳了一則訊息', url: '/chat/c_1', tag: 'msg-official_shenyan' },
      { id: 'p2', at: now + 3600000, kind: 'call', title: '餘溫', body: '沈硯想打電話給妳', url: '/chat/c_1' },
      { id: 'tooSoon', at: now + 1000, title: '餘溫', body: 'x' },
      { id: 'tooLate', at: now + 49 * 3600000, title: '餘溫', body: 'x' },
    ];
    r = await D.notify.sync(items);
    t.eq([r.ok, r.code], [false, 'off'], '「關著也收得到」沒打開：不排');
    D.privacy.set('push', true);
    r = await D.notify.sync(items);
    t.eq([r.ok, r.scheduled], [true, 2], '只排 1 分鐘後～48 小時內的');
    t.ok(LN.st.pending.every((n) => n.extra.src === 'yw' && n.schedule.at instanceof Date && n.threadIdentifier === 'warmth'), '排的通知帶來源、時間、同一串');
    t.eq(LN.st.pending.map((n) => n.extra.itemId), ['p1', 'p2'], '記得頁面給的 id');
    r = await D.notify.sync([items[1]]);
    t.eq([r.scheduled, LN.st.pending.length], [1, 1], '整批取代：舊的先清掉');
    r = await D.notify.cancel({ id: 'p2' });
    t.eq([r.ok, r.cancelled, LN.st.pending.length], [true, 1, 0], '取消一則');
    await D.notify.sync([items[0]]);
    D.privacy.set('push', false);
    await tick(); await tick();
    t.eq(LN.st.pending.length, 0, '關掉「關著也收得到」：排好的全部清空');
    r = await D.notify.sync([]);
    t.eq([r.ok, r.scheduled], [true, 0], 'notify.sync([]) 關著也能清空');
    r = await D.notify.show({ title: '測試', body: '一則', tag: 't' });
    t.eq([r.ok, LN.st.shown.length], [true, 1], '馬上跳一則');
    r = await D.notify.status();
    t.eq([r.ok, r.permission, r.channel], [true, 'granted', 'local'], '通知狀態');
    const noLN = boot(t, { ln: false });
    noLN.D.privacy.set('push', true);
    r = await noLN.D.notify.sync([items[0]]);
    t.eq([r.ok, r.code], [false, 'unsupported'], '沒有本機通知外掛：照實說要更新');
    r = await noLN.D.notify.enable();
    t.eq([r.ok, r.channel], [true, 'local'], '沒有本機通知外掛也能用原生要權限');
  }

  t.section('截圖、一起看：交給螢幕感知（同一個面板、同一個開始／停止）');
  {
    const routes = {
      '/api/conversations': [{ id: 'c_1', type: 'direct', members: '["official_shenyan"]', last_message_at: 5 }],
      '/api/characters': [{ id: 'official_shenyan', kind: 'official', name: '沈硯' }],
    };
    const { D, scr, run } = boot(t, { routes });
    await run();
    D.privacy.pauseAll(true);
    let r = await D.screen.watch.start({ characterId: 'official_shenyan', name: '沈硯' });
    t.eq([r.ok, r.code, scr.calls.filter((c) => c[0] !== 'stop').length], [false, 'off', 0], '全部暫停中：一起看不開始（螢幕感知連問都不問）');
    r = await D.screenSense.review({ image: 'data:image/jpeg;base64,QUJD' });
    t.eq([r.ok, r.code, scr.calls.filter((c) => c[0] !== 'stop').length], [false, 'off', 0], '全部暫停中：分享進來的圖也不打開面板');
    D.privacy.pauseAll(false);
    t.ok(D.privacy.enabled('screen.watch') && D.privacy.enabled('screen.capture') && !D.privacy.chosen('screen.watch'), '截圖、一起看由螢幕感知自己問同意：不用「這台手機」的開關');
    r = await D.screen.watch.start({ characterId: 'official_shenyan', name: '沈硯' });
    t.eq([r.ok, r.running, scr.calls.filter((c) => c[0] !== 'stop')[0][0]], [true, true, 'start'], '開始：交給螢幕感知（系統的廣播視窗由它叫出來）');
    t.ok(D.privacy.entries().some((e) => e.feature === 'screen.watch' && /螢幕廣播/.test(e.what)), '記進「TA 讀過什麼」');
    const fr = await D.call('screen.watch.frame', {});
    t.eq([fr.ok, fr.image.slice(0, 10), scr.calls.find((c) => c[0] === 'snapshot')[1].when], [true, 'data:image', 'beforeApp'], '一起看要一張畫面：她回來之前那一張（螢幕感知塗黑過的）');
    D.privacy.set('screen.capture', true);
    r = await D.screen.capture({});
    const os = scr.calls.find((c) => c[0] === 'openShare');
    t.eq([r.ok, r.panel, os && os[1].conversationId, os && os[1].characterId], [true, true, 'c_1', 'official_shenyan'], '截圖給 TA 看：打開螢幕感知的面板（最近聊過的那一位）');
    t.ok(!D.privacy.entries().some((e) => e.feature === 'screen.capture'), '只是打開面板：不記「TA 讀過」（真的傳了才算）');
    r = await D.screenSense.review({ image: 'data:image/jpeg;base64,QUJD', caption: '這件好看嗎', head: '（給你看這張）' });
    const rv = scr.calls.filter((c) => c[0] === 'openShare').pop();
    t.eq([r.ok, r.panel, rv[1].conversationId, rv[1].shot.image.slice(0, 10), rv[1].caption, rv[1].head], [true, true, 'c_1', 'data:image', '這件好看嗎', '（給你看這張）'], '分享進來的圖：打開同一個面板（預覽、塗黑後她按傳送才送）');
    rv[1].onClose({ sent: true });
    t.eq(await r.closed, { sent: true }, '她關掉面板時告訴呼叫的人有沒有傳');
    r = await D.screenSense.review({ image: 'https://example.com/a.jpg' });
    t.eq([r.ok, r.code], [false, 'bad-args'], '不是圖片的 data URL：不開');
    D.privacy.pauseAll(true);
    await tick(); await tick();
    t.ok(scr.calls.some((c) => c[0] === 'stop'), '全部暫停：螢幕感知也停');
    D.privacy.pauseAll(false);
    const declined = boot(t, { screen: { decline: true } });
    declined.D.privacy.set('screen.watch', true);
    r = await declined.D.screen.watch.start({});
    t.eq([r.ok, r.code], [false, 'cancel'], '她在系統視窗沒有同意：cancel（安靜結束）');
    const skip = boot(t, { screen: { shot: { excluded: true } } });
    skip.D.privacy.set('screen.watch', true);
    skip.scr.set('live');
    r = await skip.D.call('screen.watch.frame', {});
    t.eq([r.ok, r.code], [false, 'cancel'], '排除名單裡的 App：這一眼略過');
    const b = await D.call('ios.live.enable', { consent: true, characterId: 'official_shenyan' });
    t.eq([b.ok, b.code], [false, 'unsupported'], 'wt-app 的 B 版（金鑰交給廣播擴充）沒有接：照實回做不到');
  }

  t.section('事件：分享進來、捷徑問 TA、螢幕感知的狀態、連結');
  {
    const { D, env, run, scr } = boot(t);
    await run();
    const got = [];
    D.on('share', (x) => got.push(x));
    D.on('watch', (x) => got.push(['watch', x.type]));
    D.on('deeplink', (x) => got.push(['link', x.url]));
    env.__native.fire('share', { id: 'in-9', kind: 'ask', text: '今天好累', from: 'intent', at: 5, characterId: 'official_shenyan' });
    env.__native.fire('share', { id: 'in-9', kind: 'ask', text: '今天好累', from: 'intent', at: 5 });
    env.__native.fire('share', { id: 'in-10', kind: 'image', image: 'data:image/jpeg;base64,AAAA', w: 720, h: 1600, from: 'share-extension', at: 6 });
    t.eq(got.length, 2, '同一個 id 只發一次');
    t.eq([got[0].kind, got[0].intent, got[0].text, got[0].characterId], ['text', 'ask', '今天好累', 'official_shenyan'], '「問 TA」變成文字＋intent');
    t.eq([got[1].kind, got[1].w, got[1].image.slice(0, 10)], ['image', 720, 'data:image'], '圖片');
    t.ok(D.privacy.entries().some((e) => e.feature === 'share.in' && /問 TA/.test(e.what)), '分享進來的東西記進紀錄');
    const pend = await D.share.pending();
    t.eq(pend.items.map((x) => x.id), ['in-9', 'in-10', 'in-1'], 'share.pending：事件收過的＋原生排著的');
    t.eq((await D.share.pending()).items.length, 0, '拿過就沒有');

    scr.set('live');
    t.eq(got.filter((x) => x[0] === 'watch'), [['watch', 'state']], '螢幕感知開始了：一起看頁收到 state');

    env.__native.fire('deeplink', { url: 'warmth://watch', from: 'intent' });
    t.eq(got.filter((x) => x[0] === 'link').map((x) => x[1]), ['warmth://watch'], '連結事件');
  }

  t.section('打開對的畫面（小工具、捷徑、點通知）');
  {
    const navs = [];
    const routes = {
      '/api/conversations': [{ id: 'c_9', type: 'group', members: ['official_shenyan', 'x'] }, { id: 'c_1', type: 'direct', members: '["official_shenyan"]' }],
      '/api/characters': [{ id: 'official_shenyan', kind: 'official', name: '沈硯', avatar: '' }, { id: 'npc_1', kind: 'npc', name: '路人' }],
    };
    const { env, run, LN, scr } = boot(t, { routes });
    const ss = new Map();
    env.sessionStorage = { getItem: (k) => ss.get(k) || null, setItem: (k, v) => ss.set(k, v), removeItem: (k) => ss.delete(k) };
    env.document = { querySelector: (q) => (q === '.wos-win' ? {} : null), baseURI: 'https://watermelon0307.github.io/' };
    env.WarmthOS = { current: 'Home', nav: (u) => navs.push(u.replace('https://watermelon0307.github.io/', '')), subscribe: () => {} };
    await run();
    env.__native.fire('deeplink', { url: 'warmth://watch' });
    await run();
    t.eq(navs.pop(), 'os/Watch.html', 'warmth://watch → 一起看');
    env.__native.fire('deeplink', { url: 'io.github.watermelon0307.warmth://wallet?view=add&amount=300' });
    await run();
    t.eq(navs.pop(), 'os/Chizu.html#/ledger?new=out', '快速記帳只開草稿，不接受外部金額');
    env.__native.fire('deeplink', { url: 'warmth://wallet?view=__proto__' });
    await run();
    t.eq(navs.pop(), 'os/Chizu.html#/ledger', '未知的錢包入口只打開首頁');
    env.__native.fire('deeplink', { url: 'warmth://chat?character=official_shenyan' });
    await run();
    t.eq([navs.pop(), ss.get('wos.openConv')], ['os/Main.dc.html', 'c_1'], 'warmth://chat?character= → 找到一對一聊天再打開');
    LN.st.listeners.localNotificationActionPerformed[0]({ notification: { extra: { src: 'yw', url: '/chat/c_7', kind: 'message' } } });
    await run();
    t.eq([navs.pop(), ss.get('wos.openConv')], ['os/Main.dc.html', 'c_7'], '點 TA 的訊息通知 → 那個聊天');
    LN.st.listeners.localNotificationActionPerformed[0]({ notification: { extra: { src: 'other', url: 'warmth://watch' } } });
    await run();
    t.eq(navs.length, 0, '別的外掛排的通知不管');
    env.__native.fire('deeplink', { url: 'io.github.watermelon0307.warmth://screen?character=official_shenyan' });
    await run();
    const os = scr.calls.find((c) => c[0] === 'openShare');
    t.eq([os && os[1].characterId, os && os[1].conversationId], ['official_shenyan', 'c_1'], '…://screen → 螢幕感知的「給 TA 看畫面」面板（App 的 scheme）');
    env.__native.fire('deeplink', { url: 'warmth://ask?character=nobody&text=hi' });
    await run();
    t.eq(navs.pop(), 'os/Main.dc.html', '找不到聊天就打開聊天列表');
  }

  t.section('捷徑的角色名單、小工具');
  {
    const routes = { '/api/characters': [{ id: 'official_shenyan', kind: 'official', name: '沈硯', avatar: '' }, { id: 'c2', kind: 'custom', name: '一個名字很長很長很長很長很長很長的角色', avatar: '' }, { id: 'npc_1', kind: 'npc', name: '路人' }] };
    const { D, fp, env, run } = boot(t, { routes });
    let sub = null;
    env.WarmthOS = { subscribe: (fn) => { sub = fn; } };
    await run();
    t.eq(fp.last('charactersSet').characters.map((c) => c.id), ['official_shenyan', 'c2'], '同步角色名單（不含 NPC）');
    t.ok(fp.last('charactersSet').characters[1].name.length <= 20, '名字截短');
    t.ok(typeof sub === 'function', '聽 TA 的新訊息');
    sub({ type: 'message', message: { sender: 'official_shenyan', kind: 'text', content: '[[mood:happy]]今天也辛苦了', createdAt: 99 } });
    sub({ type: 'message', message: { sender: 'user', kind: 'text', content: '嗯' } });
    await run();
    t.eq(fp.last('widgetUpdate'), { characterId: 'official_shenyan', name: '沈硯', line: '', mood: '', at: 99, avatar: undefined }, 'TA 傳訊息：更新小工具；預設不帶 TA 說的話（鎖定畫面看得到）');
    const windowDays = {kind:'task',from:'2026-12-25',to:'2026-12-30',timezone:'Asia/Taipei'};
    const result = await D.call('agenda.pick',{...windowDays, calendarId:'不能替使用者選清單'});
    t.ok(result.ok && Array.isArray(result.items),'帶入提醒事項');
    t.eq(fp.last('agendaPick'),windowDays,'只能選時段，清單一定要在原生視窗選');
    t.ok(!(await D.call('agenda.pick',{...windowDays,kind:'all'})).ok,'不可一次讀整個資料庫');
    D.privacy.pauseAll(true);
    t.ok(!(await D.call('agenda.pick',windowDays)).ok,'裝置暫停期間不可讀取');
    t.eq(fp.count('agendaPick'),1,'不送不合規的裝置請求');
    D.privacy.pauseAll(false);
    const summary = { action:'save', approved:true, currency:'TWD', spending:820, available:1920, progress:0.425, renewal:149 };
    await D.call('widget.wallet', { ...summary, merchant:'不得送出', name:'不得送出', line:'不得送出' });
    t.eq(fp.last('walletCard'),summary,'只送出錢包欄位白名單');
    for (const bad of [{approved:false},{progress:2},{currency:'bad'},{spending:'abc'},{action:'share'}]) {
      const x=await D.call('widget.wallet',{ ...summary, ...bad });
      t.eq(x.ok,false,'拒絕未授權及非數字摘要');
    }
    t.eq(fp.count('walletCard'),1,'拒絕的內容不傳給原生層');
    await D.call('widget.wallet',{action:'clear',spending:900});
    t.eq(fp.last('walletCard'),{action:'clear'},'撤回顯示時不帶數字');
    t.eq((await D.call('widget.prefs', {})).line, false, '「小工具顯示 TA 說的話」預設關');
    await D.call('widget.prefs', { line: true });
    t.eq(fp.last('widgetUpdate').line, '今天也辛苦了', '她打開之後：小工具馬上帶上最後一句（去掉標記）');
    sub({ type: 'message', message: { sender: 'official_shenyan', kind: 'voice', content: '', meta: { transcript: '晚安' } } });
    await run();
    t.eq(fp.last('widgetUpdate').line, '語音訊息：晚安', '打開時：新訊息帶上那句話');
    await D.call('widget.prefs', { line: false });
    t.eq(fp.last('widgetUpdate').line, '', '關掉：小工具馬上改回只寫「傳了一則訊息」');
    const r = await D.call('widget.update', { characterId: 'x', name: 'X', line: '嗨', avatar: '/avatars/x.svg' });
    t.eq([r.ok, fp.last('widgetUpdate').avatar], [true, undefined], '頭像只收 data: 圖');
  }

  t.section('提醒放下手機');
  {
    const { D, fp } = boot(t);
    let r = await D.nudge.set({ rules: [{ app: 'douyin', afterMin: 30, name: '沈硯', lines: ['抖音滑夠了吧'] }] });
    t.eq([r.ok, r.code], [false, 'off'], '「提醒妳放下手機」沒打開');
    D.privacy.set('nudge', true);
    r = await D.nudge.set({ rules: [{ app: 'douyin', afterMin: 0, characterId: 'official_shenyan', name: '沈硯', lines: ['抖音滑夠了吧', '眼睛休息一下'] }, { app: 'any', afterMin: 9999, name: '林見', lines: [] }, { app: 'nope', afterMin: 5 }], preview: false });
    t.eq([r.ok, r.rules], [true, 2], '規則交給原生（認不得的 App 丟掉）');
    t.eq(fp.last('nudgeSet').rules.map((x) => [x.app, x.afterMin]), [['douyin', 45], ['any', 600]], '分鐘數有上下限');
    r = await D.nudge.set({ rules: [{ app: 'nope' }] });
    t.eq([r.ok, r.code], [false, 'unsupported'], '沒有可以提醒的 App');
    D.privacy.set('nudge', false);
    await tick();
    t.ok(fp.count('nudgeClear') >= 1, '關掉提醒：原生清掉規則與排好的提醒');
  }
};

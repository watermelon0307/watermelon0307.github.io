/* iPhone 原生轉接檔（yw-device-ios.js）：對外掛的對應、參數整理、錯誤碼、隱私開關、事件、本機通知、B 版同意流程
   用假的 Capacitor（t.env({native:'ios', plugin})）跑，不需要 iPhone。原生那一邊的 Swift 另有單元測試（native/ios/Tests/CoreTests）。 */
'use strict';

const FILES = ['yw-device-ios.js'];

function nerr(msg, code) { const e = new Error(msg); e.code = code; return e; }

/** 假的原生外掛：記下每次呼叫，回傳可以換 */
function fakePlugin(over = {}) {
  const calls = [];
  const rec = (name, ret) => async (a) => { calls.push([name, a]); return typeof ret === 'function' ? ret(a) : ret; };
  const p = {
    capabilities: rec('capabilities', { caps: { 'share.in': { level: 'yes', how: '分享 → 餘溫', needs: [], note: '' }, 'screen.watch': { level: 'setup', how: '螢幕廣播', needs: ['broadcast'], note: '' }, widget: { level: 'no', how: '', needs: [], note: '這次安裝沒有帶這個擴充' } }, ios: { system: '18.5', device: 'phone', group: true, extensions: ['WarmthShare', 'WarmthBroadcast'], notifications: 'prompt', live: false } }),
    permissionStatus: rec('permissionStatus', (a) => ({ state: a.id === 'shortcuts' ? 'granted' : 'prompt' })),
    permissionRequest: rec('permissionRequest', { state: 'granted' }),
    openSettings: rec('openSettings', { opened: true }),
    appsList: rec('appsList', (a) => ({ apps: a.apps.map((x) => ({ id: x.id, name: x.name, installed: x.id === 'douyin' || x.id === 'xhs' })) })),
    appsOpen: rec('appsOpen', (a) => { if (a.id === 'netflix') throw nerr('這支手機好像沒有裝「Netflix」', 'NEED_SETUP'); return { text: '已打開「' + a.name + '」', via: 'native' }; }),
    sharePending: rec('sharePending', { items: [{ id: 'in-1', kind: 'url', url: 'https://v.douyin.com/abc/', text: '好好笑 https://v.douyin.com/abc/', from: 'share-extension', at: 1, characterId: 'official_shenyan', app: 'douyin' }] }),
    linksPending: rec('linksPending', { links: ['warmth://watch'] }),
    watchStart: rec('watchStart', { running: false, pending: true, text: '按「開始直播」' }),
    watchStop: rec('watchStop', { running: false, requested: true }),
    watchStatus: rec('watchStatus', { running: false, frames: 0 }),
    watchAllow: rec('watchAllow', (a) => ({ allowed: a.allowed })),
    nudgeSet: rec('nudgeSet', (a) => ({ rules: a.rules.length })),
    nudgeClear: rec('nudgeClear', { cancelled: 0 }),
    nudgeStatus: rec('nudgeStatus', { rules: [], pending: [] }),
    widgetUpdate: rec('widgetUpdate', { ok: true }),
    widgetClear: rec('widgetClear', { ok: true }),
    charactersSet: rec('charactersSet', (a) => ({ count: a.characters.length })),
    liveSet: rec('liveSet', (a) => ({ enabled: true, kind: a.pack.kind, model: a.pack.model })),
    liveClear: rec('liveClear', { enabled: false }),
    liveStatus: rec('liveStatus', { enabled: false, today: 0 }),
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
  const D = t.boot(env, FILES);
  const run = async (rounds = 6) => { for (let r = 0; r < rounds; r++) { const a = timers.splice(0); for (const x of a) x.fn(); await tick(); } };
  return { D, fp, env, LN, timers, run, fetchLog };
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
    t.eq(c['screen.watch'].needs, ['broadcast'], '一起看要螢幕廣播');
    t.eq([c.widget.level, c.widget.note], ['no', '這次安裝沒有帶這個擴充'], '小工具沒帶：做不到＋原因');
    t.eq([c['notifications.read'].level, c.usage.level, c.overlay.level], ['no', 'no', 'no'], 'iPhone 做不到的照實寫');
    t.ok(/iPhone 不讓/.test(c['notifications.read'].note), '讀通知：寫出原因');
    D.privacy.set('notifications.read', true); D.privacy.set('usage', true); D.privacy.set('overlay', true); D.privacy.set('screen.capture', true);
    for (const [m, re] of [['notifications.recent', /iPhone 不讓任何 App 讀別的 App 的通知/], ['usage.today', /螢幕使用時間/], ['overlay.show', /iPhone 不讓 App 浮在別的 App 上/], ['screen.capture', /分享 → 餘溫.*把畫面給 TA 看/]]) {
      const r = await D.call(m, {});
      t.eq([r.ok, r.code], [false, 'unsupported'], m + '：iPhone App 照實回做不到');
      t.ok(re.test(r.text), m + '：附上原因與替代做法（' + r.text + '）');
    }
    const info = await D.call('ios.info');
    t.eq([info.ok, info.info.group, info.info.extensions], [true, true, ['WarmthShare', 'WarmthBroadcast']], 'ios.info 帶回這次安裝的擴充');
    const old = boot(t, { bare: true });
    const c2 = await old.D.capabilities({ fresh: true });
    t.eq([c2['screen.watch'].level, c2['screen.watch'].note], ['no', '這一版 App 還沒有一起看，請更新 App'], '舊版 App（沒有外掛）：一起看做不到');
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

  t.section('一起看：開關、開始、隱私同步');
  {
    const { D, fp, run } = boot(t);
    await run();
    t.eq(fp.last('watchAllow'), { allowed: false }, '開機時告訴原生：一起看沒打開');
    let r = await D.screen.watch.start({ intervalSec: 2, characterId: 'official_shenyan', name: '沈硯' });
    t.eq([r.ok, r.code], [false, 'off'], '一起看沒打開：不開始');
    D.privacy.set('screen.watch', true);
    await tick();
    t.eq(fp.last('watchAllow'), { allowed: true }, '打開一起看：原生知道');
    r = await D.screen.watch.start({ intervalSec: 2, characterId: 'official_shenyan', name: '沈硯' });
    t.eq([r.ok, r.pending], [true, true], '開始：跳出系統的廣播視窗');
    t.eq(fp.last('watchStart'), { intervalSec: 8, characterId: 'official_shenyan', name: '沈硯', live: true }, '間隔至少 8 秒');
    t.ok(D.privacy.entries().some((e) => e.feature === 'screen.watch' && /一起看/.test(e.what)), '記進「TA 讀過什麼」');
    D.privacy.pauseAll(true);
    await tick(); await tick();
    t.eq([fp.last('watchAllow'), fp.count('liveClear')], [{ allowed: false }, 0], '全部暫停：叫原生停，但不刪 B 版金鑰');
    D.privacy.pauseAll(false);
    await tick();
    D.privacy.set('screen.watch', false);
    await tick(); await tick();
    t.eq([fp.last('watchAllow'), fp.count('liveClear')], [{ allowed: false }, 1], '關掉一起看：叫原生停，並刪掉 B 版金鑰');
    t.ok(fp.count('watchStop') >= 1, '關掉一起看：正在廣播的也停');
  }

  t.section('事件：分享進來、捷徑問 TA、一起看的畫面、連結');
  {
    const { D, fp, env, run } = boot(t);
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

    env.__native.fire('watch', { type: 'frames', frames: [{ image: 'data:image/jpeg;base64,AA', at: 1 }], characterId: 'official_shenyan', name: '沈硯' });
    t.eq(got.filter((x) => x[0] === 'watch').length, 0, '一起看沒打開：畫面不轉給頁面');
    t.eq(fp.last('watchAllow'), { allowed: false }, '並叫原生停下來、刪掉畫面');
    D.privacy.set('screen.watch', true);
    env.__native.fire('watch', { type: 'state', running: true });
    env.__native.fire('watch', { type: 'frames', frames: [{ image: 'data:image/jpeg;base64,AA', at: 1 }, { image: 'data:image/jpeg;base64,BB', at: 2 }], characterId: 'official_shenyan', name: '沈硯' });
    env.__native.fire('watch', { type: 'line', text: '這隻貓好胖', at: 3, characterId: 'official_shenyan' });
    env.__native.fire('watch', { type: 'frame', image: 'data:image/jpeg;base64,CC', at: 4 });
    t.eq(got.filter((x) => x[0] === 'watch').map((x) => x[1]), ['state', 'frames', 'line', 'frame'], '一起看打開：都轉給頁面');
    const wp = await D.call('screen.watch.pending');
    t.eq(wp.items.map((x) => x.type), ['frames', 'line'], 'screen.watch.pending：看完那一批與說過的話（即時畫面不收著）');
    t.ok(D.privacy.entries().some((e) => /看了 2 張畫面/.test(e.what)), '記下 TA 看了幾張');
    t.ok(D.privacy.entries().some((e) => e.preview === '這隻貓好胖'), '記下 TA 用通知說過的話');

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
    const { env, run, LN } = boot(t, { routes });
    const ss = new Map();
    env.sessionStorage = { getItem: (k) => ss.get(k) || null, setItem: (k, v) => ss.set(k, v), removeItem: (k) => ss.delete(k) };
    env.document = { querySelector: (q) => (q === '.wos-win' ? {} : null), baseURI: 'https://watermelon0307.github.io/' };
    env.WarmthOS = { current: 'Home', nav: (u) => navs.push(u.replace('https://watermelon0307.github.io/', '')), subscribe: () => {} };
    await run();
    env.__native.fire('deeplink', { url: 'warmth://watch' });
    await run();
    t.eq(navs.pop(), 'os/Watch.html', 'warmth://watch → 一起看');
    env.__native.fire('deeplink', { url: 'warmth://chat?character=official_shenyan' });
    await run();
    t.eq([navs.pop(), ss.get('wos.openConv')], ['os/Main.dc.html', 'c_1'], 'warmth://chat?character= → 找到一對一聊天再打開');
    LN.st.listeners.localNotificationActionPerformed[0]({ notification: { extra: { src: 'yw', url: '/chat/c_7', kind: 'message' } } });
    await run();
    t.eq([navs.pop(), ss.get('wos.openConv')], ['os/Main.dc.html', 'c_7'], '點 TA 的訊息通知 → 那個聊天');
    LN.st.listeners.localNotificationActionPerformed[0]({ notification: { extra: { src: 'other', url: 'warmth://watch' } } });
    await run();
    t.eq(navs.length, 0, '別的外掛排的通知不管');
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

  t.section('B 版：一定要她同意；金鑰只經過一次、交給原生就丟');
  {
    const routes = {
      '/api/characters/official_shenyan': { id: 'official_shenyan', name: '沈硯', kind: 'official', data: { persona: '二十八歲的建築師，安靜、細心。', speech: { notes: '話不多，偶爾冷幽默' }, model: { providerId: 'pv_2', model: 'vision-model' } } },
      '/api/native/watch-pack': (init) => { const b = JSON.parse(init.body); return b.consent === true ? { ok: true, provider: { kind: 'openai', baseUrl: 'https://api.example.com/v1', model: 'default-model', apiKey: 'test-key', name: '我的 AI' } } : { __status: 400, ok: false, code: 'need-confirm' }; },
    };
    const { D, fp, fetchLog } = boot(t, { routes });
    let r = await D.call('ios.live.enable', { characterId: 'official_shenyan' });
    t.eq([r.ok, r.code], [false, 'need-confirm'], '沒有同意：不拿金鑰');
    t.ok(/鑰匙圈/.test(r.text) && /不會送到任何伺服器/.test(r.text), '回說明給她看');
    const c = await D.call('ios.live.consent');
    t.eq([c.ok, c.lines.length], [true, 5], '說明文字');
    r = await D.call('ios.live.enable', { consent: true, characterId: 'official_shenyan' });
    t.eq([r.ok, r.code], [false, 'off'], '一起看沒打開：不做');
    t.eq(fetchLog.length, 0, '還沒同意、沒打開時沒有去拿金鑰');
    D.privacy.set('screen.watch', true);
    r = await D.call('ios.live.enable', { consent: true, characterId: 'official_shenyan' });
    t.eq([r.ok, r.model], [true, 'vision-model'], '同意後：交給原生');
    t.eq(fetchLog.find((x) => x[0] === '/api/native/watch-pack')[1], { consent: true, providerId: 'pv_2' }, '照角色自己的 AI 設定拿');
    const req = fp.last('liveSet');
    t.eq([req.consent, req.pack.kind, req.pack.baseUrl, req.pack.characterId, req.pack.minGapSec, req.pack.maxPerDay], [true, 'openai', 'https://api.example.com/v1', 'official_shenyan', 45, 40], '交給原生的設定');
    t.ok(/二十八歲的建築師/.test(req.pack.system) && /冷幽默/.test(req.pack.system), '提示詞帶人設與說話方式');
    t.ok(/不要有任何戀愛、曖昧、調情、親密或性暗示的內容/.test(req.pack.system), '提示詞：一起看一律不說戀愛或親密的話');
    t.ok(/略過/.test(req.pack.system) && /帳號密碼/.test(req.pack.system), '提示詞：私人資訊不複述、沒話說就略過');
    t.eq(req.apiKey, null, '交給原生之後 JS 這邊把金鑰清掉');
    t.ok(!JSON.stringify(D.privacy.entries()).includes('test-key'), '紀錄裡沒有金鑰');
    t.ok(D.privacy.entries().some((e) => /同意讓這支 iPhone 直接用妳的模型金鑰/.test(e.what)), '記下她同意了');
    const bad = boot(t, { routes: { '/api/characters/x': { id: 'x', name: 'X', data: {} }, '/api/native/watch-pack': { ok: false, code: 'need-setup', text: '現在是離線示範模式，還沒連上 AI' } } });
    bad.D.privacy.set('screen.watch', true);
    r = await bad.D.call('ios.live.enable', { consent: true, characterId: 'x' });
    t.eq([r.ok, r.code, r.text], [false, 'need-setup', '現在是離線示範模式，還沒連上 AI'], '示範模式：照實說');
    r = await bad.D.call('ios.live.enable', { consent: true, characterId: 'missing' });
    t.eq([r.ok, r.code], [false, 'error'], '找不到角色：error（不丟錯）');
    r = await D.call('ios.live.clear');
    t.eq([r.ok, r.enabled], [true, false], '一鍵清除');
  }
};

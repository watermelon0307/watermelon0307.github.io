/* 網頁轉接檔（yw-device-web.js）：能力偵測、通知權限、Web Push 訂閱、排推播、打開對的聊天、分享進來
   不用瀏覽器、不連網：假的 window（Notification、PushManager、service worker、fetch、計時器都是假的） */
'use strict';
const FN = 'https://proj.supabase.co/functions/v1/push';
const KEY = 'BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8';

module.exports = async function (t) {
  const flush = () => new Promise((r) => setImmediate(r));
  const settle = async (n = 6) => { for (let i = 0; i < n; i++) await flush(); };

  /** 做一台假裝置。o：ua、standalone、perm（default｜granted｜denied）、permAnswer、login、server（ready｜notready｜down）、push（有沒有 PushManager）、prep（後端回的預排）、search */
  function device(o = {}) {
    const env = t.env({ ua: o.ua || 'iphone', standalone: o.standalone, search: o.search || '' });
    const order = [];
    const calls = [];
    const timers = [];
    const ss = new Map();
    let perm = o.perm || 'default';
    let sub = o.existingSub || null;
    const listeners = {};
    env.__order = order; env.__calls = calls; env.__timers = timers;
    env.setTimeout = (fn, ms) => { timers.push({ fn, ms }); return timers.length; };
    env.clearTimeout = () => {};
    env.setInterval = () => 0;
    env.requestAnimationFrame = (fn) => fn();
    env.sessionStorage = { getItem: (k) => (ss.has(k) ? ss.get(k) : null), setItem: (k, v) => ss.set(k, String(v)), removeItem: (k) => ss.delete(k) };
    env.crypto = globalThis.crypto;
    env.atob = globalThis.atob; env.btoa = globalThis.btoa;
    env.URL = URL; env.URLSearchParams = URLSearchParams; env.AbortController = AbortController;
    env.location.pathname = '/index.html'; env.location.hash = ''; env.location.origin = 'https://watermelon0307.github.io';
    env.history = { state: null, replaceState: (s, _t, u) => { env.__replaced = u; } };
    env.YOWEN_AUTH_CONFIG = { provider: 'supabase', supabaseUrl: 'https://proj.supabase.co', supabasePublishableKey: 'sb_publishable_TEST' };
    if (o.login !== false) env.localStorage.setItem('yowen_supabase_auth_v1', JSON.stringify({ access_token: 'tok-a', refresh_token: 'r' }));
    env.document = {
      readyState: 'complete', visibilityState: o.hidden ? 'hidden' : 'visible', baseURI: 'https://watermelon0307.github.io/',
      addEventListener: (ty, fn) => { (listeners[ty] = listeners[ty] || []).push(fn); },
      querySelector: (s) => (s === '.wos-win' ? {} : null), getElementById: () => null,
      documentElement: { classList: { contains: () => false } },
      createElement: () => ({ setAttribute() {}, addEventListener() {}, classList: { add() {}, remove() {} }, remove() {} }),
      head: { appendChild() {} }, body: { appendChild() {} },
    };
    env.addEventListener = (ty, fn) => { (listeners['w:' + ty] = listeners['w:' + ty] || []).push(fn); };
    env.__fire = (ty) => (listeners[ty] || []).forEach((f) => f());
    if (o.notification !== false) {
      env.Notification = { get permission() { return perm; }, requestPermission: () => { order.push('requestPermission'); if (perm === 'default') perm = o.permAnswer || 'granted'; return Promise.resolve(perm); } };
    }
    if (o.push !== false) {
      env.PushManager = function () {};
      const pm = {
        getSubscription: () => Promise.resolve(sub),
        subscribe: (opt) => { order.push('subscribe'); sub = { endpoint: 'https://web.push.apple.com/abc', options: { applicationServerKey: opt.applicationServerKey.buffer }, toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'P', auth: 'A' } }; }, unsubscribe: () => { sub = null; return Promise.resolve(true); } }; return Promise.resolve(sub); },
      };
      const reg = { active: {}, pushManager: pm, showNotification: () => Promise.resolve() };
      env.navigator.serviceWorker = { getRegistration: () => Promise.resolve(reg), register: () => Promise.resolve(reg), ready: Promise.resolve(reg), addEventListener: (ty, fn) => { env.__swMsg = fn; } };
    }
    env.__prep = o.prep || [];
    env.fetch = (url, init = {}) => {
      url = String(url);
      const method = (init.method || 'GET').toUpperCase();
      let body = null; try { body = init.body ? JSON.parse(init.body) : null; } catch (e) { body = null; }
      calls.push({ url, method, body, headers: init.headers || {}, keepalive: !!init.keepalive });
      order.push('fetch ' + method + ' ' + url.replace(FN, 'FN'));
      const J = (status, b) => Promise.resolve({ ok: status < 300, status, json: () => Promise.resolve(b), text: () => Promise.resolve(JSON.stringify(b)), headers: { get: () => '' } });
      if (url === '/api/push/prepare') return J(200, { ok: true, items: env.__prep, promise: env.__promise || {} });
      if (url === '/api/push/promise') return J(200, { ok: true });
      if (url.startsWith(FN)) {
        const path = url.slice(FN.length);
        if (o.server === 'down') return Promise.reject(new Error('offline'));
        if (path === '' && method === 'GET') return o.server === 'notready' ? J(200, { ok: true, ready: false, vapidPublicKey: '', why: '還沒建資料表：到 SQL Editor 執行 supabase/sql/push.sql' }) : J(200, { ok: true, ready: true, vapidPublicKey: KEY });
        if (!/^Bearer tok-a$/.test((init.headers || {}).Authorization || '')) return J(401, { ok: false, code: 'auth', error: '請先登入餘溫' });
        if (path === '/subscribe') return o.badHost ? J(400, { ok: false, code: 'endpoint_host', error: 'x' }) : J(200, { ok: true });
        if (path === '/schedule') return J(200, { ok: true, scheduled: (body.items || []).length, subscribed: true });
        if (path === '/test') return J(200, { ok: true });
        if (path === '/unsubscribe') return J(200, { ok: true });
      }
      return J(404, {});
    };
    const D = t.boot(env, ['yw-device-web.js']);
    return { env, D };
  }

  t.section('能力表：iPhone 的各種情況');
  {
    let { D } = device({ ua: 'iphone' });
    let c = await D.capability('push');
    t.eq([c.level, c.needs], ['setup', ['install', 'notifications']], 'iPhone Safari（沒加主畫面）：要先加入主畫面');
    t.ok(/加入主畫面/.test(c.how), '寫出要先加入主畫面');
    ({ D } = device({ ua: 'iphone', standalone: true }));
    c = await D.capability('push');
    t.eq([c.level, c.needs], ['setup', ['notifications']], 'iPhone 主畫面版：要打開通知');
    ({ D } = device({ ua: 'iphone', standalone: true, perm: 'granted', existingSub: null }));
    c = await D.capability('push');
    t.eq(c.level, 'setup', '允許了但還沒訂閱：還是要先設定');
    ({ D } = device({ ua: 'iphone', standalone: true, perm: 'denied' }));
    c = await D.capability('push');
    t.ok(c.level === 'setup' && /設定 → 通知 → 餘溫/.test(c.note), '通知被關掉：說去 iPhone 設定打開');
    ({ D } = device({ ua: 'iphone', standalone: true, login: false }));
    c = await D.capability('push');
    t.eq(c.needs, ['login', 'notifications'], '沒登入：要先登入');
    ({ D } = device({ ua: 'iphone', standalone: true, server: 'notready' }));
    let capsEv = 0;
    D.on('caps', () => capsEv++);
    c = await D.capability('push');
    t.ok(!/後端/.test(c.note || ''), '第一次讀能力表不等網路（不卡住別的畫面）');
    await settle();
    c = (await D.capabilities({ fresh: true })).push;
    t.ok(c.unavailable && /通知服務/.test(c.note) && !/SQL|資料表/.test(c.note) && capsEv > 0, '問完後端發 caps 事件，服務未就緒時只顯示可操作的提示');
    ({ D } = device({ ua: 'iphoneOld', standalone: true }));
    c = await D.capability('push');
    t.eq(c.level, 'no', 'iOS 16.3：做不到');
    ({ D } = device({ ua: 'iphoneWeChat' }));
    c = await D.capability('push');
    const inst = await D.capability('install');
    t.ok(/Safari/.test(c.how) && inst.level === 'setup' && /瀏覽器中打開/.test(inst.how), '在微信裡開：說要改用 Safari 打開');
  }

  t.section('能力表：Android、鴻蒙、電腦');
  {
    let { D } = device({ ua: 'androidXiaomi' });
    let c = await D.capability('push');
    t.ok(c.level === 'setup' && /品牌/.test(c.note), 'Android Chrome：可以開，並提醒有些品牌會晚到');
    ({ D } = device({ ua: 'harmonyNext', push: false }));
    c = await D.capability('push');
    t.eq(c.level, 'no', '純鴻蒙沒有 PushManager：做不到');
    ({ D } = device({ ua: 'harmonyNext' }));
    c = await D.capability('push');
    t.eq(c.level, 'unknown', '純鴻蒙有 PushManager：沒驗證過');
    ({ D } = device({ ua: 'huaweiHarmony4' }));
    c = await D.capability('install');
    t.ok(/添加到/.test(c.how), '華為瀏覽器：添加到桌面的步驟');
    ({ D } = device({ ua: 'desktop', notification: false, push: false }));
    c = await D.capability('push');
    t.eq(c.level, 'no', '沒有通知 API 的瀏覽器：做不到');
  }

  t.section('notify.enable：先跳「允許通知」，再連網');
  {
    const { env, D } = device({ ua: 'iphone', standalone: true });
    const r = await D.notify.enable();
    t.eq([r.ok, r.channel], [true, 'webpush'], '開通成功');
    const iAsk = env.__order.indexOf('requestPermission'), iNet = env.__order.findIndex((x) => /^fetch/.test(x));
    t.ok(iAsk >= 0 && iAsk < iNet, '系統詢問在任何網路請求之前（iPhone 只認她點的那一下）：' + env.__order.slice(0, 3).join(' → '));
    const subCall = env.__calls.find((c) => c.url === FN + '/subscribe');
    t.ok(subCall && /^w[a-z0-9]{15}$/.test(subCall.body.deviceId) && subCall.body.subscription.endpoint === 'https://web.push.apple.com/abc', '訂閱帶裝置代號與推播網址');
    t.eq(subCall.headers.Authorization, 'Bearer tok-a', '帶登入憑證');
    const st = await D.notify.status();
    t.eq([st.permission, st.channel], ['granted', 'webpush'], 'status：已訂閱');
    t.eq((await D.capability('push')).level, 'setup', '允許了、訂閱了，但開關還沒打開：還不算「能用」');
    D.privacy.set('push', true);
    t.eq((await D.capabilities({ fresh: true })).push.level, 'yes', '開通（開關打開）後能力表變成「能用」');
    D.privacy.pauseAll(true);
    const cp = (await D.capabilities({ fresh: true })).push;
    t.eq([cp.level, /全部暫停/.test(cp.how)], ['setup', true], '全部暫停時不說「已經開通」');
    D.privacy.pauseAll(false);
    await settle(12);
    // 退訂：關掉開關 → 瀏覽器的訂閱取消＋伺服器刪掉
    let unsubbed = false;
    const reg = await env.navigator.serviceWorker.getRegistration();
    const s0 = await reg.pushManager.getSubscription();
    if (s0) s0.unsubscribe = () => { unsubbed = true; return Promise.resolve(true); };
    D.privacy.set('push', false);
    await settle(12);
    const co = (await D.capabilities({ fresh: true })).push;
    t.eq(co.level, 'setup', '開關關掉時不說「已經開通」');
    const uc = env.__calls.filter((c) => c.url === FN + '/unsubscribe');
    t.eq([unsubbed, uc.length >= 1, uc.length && uc[uc.length - 1].body.deviceId === subCall.body.deviceId, (await D.notify.status()).channel], [true, true, true, 'local'], '關掉通知：瀏覽器取消訂閱、伺服器刪掉這台（之後收件匣排的提醒也不會送到這台）');
  }
  {
    const { env, D } = device({ ua: 'iphone' });
    const r = await D.notify.enable();
    t.ok(r.code === 'need-setup' && !env.__order.includes('requestPermission'), 'Safari 沒加主畫面：不跳詢問，回要先加入主畫面');
  }
  {
    const { D } = device({ ua: 'iphone', standalone: true, permAnswer: 'denied' });
    const r = await D.notify.enable();
    t.eq(r.code, 'denied', '她按不允許：denied');
  }
  {
    const opts = { ua: 'iphone', standalone: true, server: 'notready' };
    const { D, env } = device(opts);
    const r = await D.notify.enable();
    t.ok(r.code === 'need-setup' && r.permission === 'granted' && /稍後重試/.test(r.text) && !/SQL|資料表/.test(r.text), '系統已允許但未訂閱，提示稍後重試');
    const c = (await D.capabilities({ fresh: true })).push;
    t.ok(c.unavailable && !c.needs.includes('notifications') && !env.__order.includes('subscribe'), '不要求重複授權或在服務故障時建立訂閱');
    opts.server = 'ready';
    const retry = await D.notify.enable();
    t.eq([retry.ok, retry.channel, env.__order.filter(x => x === 'requestPermission').length], [true, 'webpush', 1], '恢復後手動重試跳過快取，不再詢問權限');
  }
  {
    const { D, env } = device({ ua: 'iphone', standalone: true, perm: 'granted', server: 'down' });
    await D.capability('push');
    await settle();
    const count = env.__calls.length;
    const c = (await D.capabilities({ fresh: true })).push;
    await settle();
    t.ok(c.unavailable && /網路/.test(c.note) && count === env.__calls.length, '離線期間不因更新介面連續查詢服務');
  }
  {
    const { D } = device({ ua: 'androidXiaomi', badHost: true });
    const r = await D.notify.enable();
    t.eq(r.code, 'unsupported', '推播服務主機沒驗證過：不送');
  }
  {
    const { env, D } = device({ ua: 'iphone', standalone: true, login: false });
    const r = await D.notify.enable();
    t.ok(r.code === 'need-setup' && !env.__order.includes('requestPermission'), '沒登入：先說要登入，不跳詢問');
  }

  t.section('notify.sync：整批取代、隱私開關、關掉頁面時用 keepalive');
  {
    const { env, D } = device({ ua: 'iphone', standalone: true });
    await D.notify.enable();
    const item = { id: 'p_j1', at: Date.now() + 3600e3, kind: 'message', title: '餘溫', body: '沈硯傳了一則訊息', url: '/chat/c1', tag: 'msg-a' };
    let r = await D.notify.sync([item]);
    t.eq(r.code, 'off', '「關著也收得到」沒打開：核心擋下');
    D.privacy.set('push', true);
    const n0 = env.__calls.length;
    r = await D.notify.sync([item]);
    const put = env.__calls.slice(n0).find((c) => c.method === 'PUT');
    t.ok(r.ok && put && put.body.items.length === 1 && put.body.items[0].body === '沈硯傳了一則訊息', '排上去');
    t.eq(Object.keys(put.body.items[0]).sort(), ['at', 'body', 'id', 'kind', 'tag', 'title', 'url'], '送到伺服器的欄位只有這些');
    t.ok(!put.keepalive, '畫面看得到時不用 keepalive');
    const st = await D.notify.status();
    t.eq([st.scheduled, st.next && st.next.body], [1, '沈硯傳了一則訊息'], 'status 記得下一則');
    env.document.visibilityState = 'hidden';
    await D.notify.sync([item]);
    t.ok(env.__calls[env.__calls.length - 1].keepalive, '切到背景時用 keepalive（頁面關掉也送得出去）');
    env.document.visibilityState = 'visible';
    D.privacy.set('push', false);
    await settle();
    const last = env.__calls[env.__calls.length - 1];
    t.ok(last.method === 'PUT' && last.body.items.length === 0, '關掉開關：伺服器上排好的清空');
    const n1 = env.__calls.length;
    r = await D.notify.sync([]);
    t.ok(r.ok && env.__calls.length === n1, '已經清空了：空陣列不用再打網路');
  }
  {
    const { env, D } = device({ ua: 'iphone', standalone: true });
    D.privacy.set('push', true);
    const r = await D.notify.sync([{ id: 'x', at: Date.now() + 3600e3, kind: 'message', title: '餘溫', body: 'x' }]);
    t.ok(r.code === 'need-setup' && !env.__calls.some((c) => c.method === 'PUT'), '還沒打開通知：不排');
  }

  t.section('排推播：問後端、組通知的字、勿擾、預覽');
  {
    const now = Date.now();
    const prep = [
      { id: 'p_j1', at: now + 3600e3, characterId: 'a', name: '沈硯', url: '/chat/c1', kind: 'message', tag: 'msg-a' },
      { id: 'p_j2', at: now + 7200e3, characterId: 'b', name: '江嶼', url: '/chat/c2', kind: 'message', tag: 'msg-b' },
      { id: 'p_j3', at: now + 9000e3, characterId: 'a', name: '沈硯', url: '/chat/c1', kind: 'reminder', tag: 'rem-j3', label: '吃藥' },
      { id: 'p_j4', at: now + 9500e3, characterId: 'b', name: '江嶼', url: '/chat/c2', kind: 'call', tag: 'call-j4', label: '' },
    ];
    const { env, D } = device({ ua: 'iphone', standalone: true, prep });
    env.__promise = { a: { job: 'j1', at: now + 3600e3 }, b: { job: 'j2', at: now + 7200e3 } };
    env.YWRing = { inDnd: (d) => d.getTime() === now + 7200e3 || d.getTime() === now + 9500e3 };   // 江嶼的訊息與叫醒電話在勿擾時段
    await D.notify.enable();
    D.privacy.set('push', true);
    await settle();
    await env.YWPushSched.run();
    await settle();
    const pm = env.__calls.filter((c) => c.url === '/api/push/promise').pop();
    t.eq(pm && Object.keys(pm.body.promise), ['a'], '「排過」帳本：排程送上去之後才寫，而且只寫真的排上的（勿擾濾掉的江嶼不算）');
    const prepCall = env.__calls.filter((c) => c.url === '/api/push/prepare').pop();
    t.eq([prepCall.body.hours, prepCall.body.max, prepCall.body.minLeadSec], [24, 3, 600], '看得到畫面時：10 分鐘內的不排（頁面自己會說）');
    const put = env.__calls.filter((c) => c.method === 'PUT').pop();
    t.eq(put.body.items.map((x) => x.body), ['沈硯傳了一則訊息', '沈硯有件事要提醒妳', '江嶼打電話來叫妳'], '勿擾時段的訊息不排；提醒和叫醒電話照排；預覽關著不帶提醒的字');
    t.ok(put.body.items.every((x) => x.title === '餘溫' && !/吃藥/.test(x.body)), '通知不帶任何內容');
    await env.YWPushSched.setPreview(true);
    const put2 = env.__calls.filter((c) => c.method === 'PUT').pop();
    t.eq(put2.body.items[1].body, '沈硯提醒妳：吃藥', '開了預覽：只有她自己設的提醒帶上字');
    t.eq(put2.body.items[0].body, '沈硯傳了一則訊息', '開了預覽：TA 的訊息還是不帶內容');
    env.document.visibilityState = 'hidden';
    env.__fire('visibilitychange');
    await settle();
    const p3 = env.__calls.filter((c) => c.url === '/api/push/prepare').pop();
    t.eq(p3.body.minLeadSec, 60, '切到背景：整批排上去（1 分鐘後起）');
    t.ok(env.__calls[env.__calls.length - 1].keepalive, '切到背景的同步用 keepalive');
  }
  {
    const { env, D } = device({ ua: 'iphone', standalone: true, prep: [{ id: 'p_j1', at: Date.now() + 3600e3, characterId: 'a', name: '沈硯', url: '/chat/c1', kind: 'message', tag: 'm' }] });
    await D.notify.enable();
    D.privacy.set('push', true);
    env.localStorage.setItem('warmth.settings', JSON.stringify({ notify: false }));
    await settle();
    await env.YWPushSched.run();
    const put = env.__calls.filter((c) => c.method === 'PUT').pop();
    t.ok(!put || put.body.items.length === 0, '設定裡把通知整個關掉：不排');
  }
  {
    const { env, D } = device({ ua: 'iphone', standalone: true });
    await D.notify.enable();
    D.privacy.set('push', true);
    D.privacy.pauseAll(true);
    await settle();
    const last = env.__calls.filter((c) => c.method === 'PUT').pop();
    t.ok(!last || last.body.items.length === 0, '全部暫停：排程清空');
    await env.YWPushSched.run();
    await settle();
    const pm = env.__calls.filter((c) => c.url === '/api/push/promise').pop();
    t.ok(pm && Object.keys(pm.body.promise).length === 0, '全部暫停：「排過」帳本也清掉（之後打開不會跳過時間閘門補上）');
  }

  t.section('點通知打開那段聊天、主畫面捷徑、分享進來');
  {
    const navs = [];
    const { env } = device({ ua: 'iphone', standalone: true, search: '?yw_open=%2Fchat%2Fc_abc' });
    env.WarmthOS = { nav: (u) => { navs.push(u); return true; }, current: 'Home' };
    env.__timers.forEach((x) => { if (x.ms <= 500) x.fn(); });
    env.__timers.forEach((x) => { if (x.ms <= 500) x.fn(); });
    t.eq(env.sessionStorage.getItem('wos.openConv'), 'c_abc', '冷啟動帶 ?yw_open=/chat/…：記下要打開的聊天');
    t.ok(navs.some((u) => /os\/Main\.dc\.html$/.test(u)), '打開聊天');
    t.eq(env.__replaced, '/index.html', '網址上的參數清掉');
    env.__swMsg({ data: { type: 'yw-open', url: '/chat/c_def' } });
    env.__timers.forEach((x) => { if (x.ms <= 500) x.fn(); });
    t.eq(env.sessionStorage.getItem('wos.openConv'), 'c_def', '已經開著時：service worker 傳來的也照樣打開');
  }
  {
    const navs = [];
    const { env, D } = device({ ua: 'androidXiaomi', standalone: true, search: '?yw_st=&yw_sx=' + encodeURIComponent('這個好好笑 https://v.douyin.com/iABC123/ 複製此連結') + '&yw_su=' });
    env.WarmthOS = { nav: (u) => { navs.push(u); return true; } };
    let got = null;
    D.on('share', (x) => { got = x; });
    env.__timers.forEach((x) => { if (x.ms <= 500) x.fn(); });
    env.__timers.forEach((x) => { if (x.ms <= 500) x.fn(); });
    t.ok(got && got.kind === 'url' && got.url === 'https://v.douyin.com/iABC123/' && got.from === 'share-target', '從抖音分享進來：發 share 事件，網址從文字裡找出來');
    t.ok(navs.some((u) => /os\/Watch\.html$/.test(u)), '打開「一起看」');
    const p = await D.share.pending();
    t.eq(p.items.length, 1, 'share.pending 拿得到（一起看頁晚一點才開也不會漏）');
    t.eq((await D.share.pending()).items.length, 0, '拿過就清掉');
  }

  t.section('sw.js：推播每則都跳、點通知打開對的聊天、離線頁');
  {
    const fs = require('fs'), path = require('path'), vm = require('vm');
    const code = fs.readFileSync(path.join(t.root, 'sw.js'), 'utf8');
    const H = {}, shown = [], opened = [], posted = [], focused = [];
    let clientList = [];
    const cacheStore = new Map();
    const self = {
      addEventListener: (ty, fn) => { H[ty] = fn; },
      skipWaiting: () => {},
      location: new URL('https://watermelon0307.github.io/sw.js'),
      registration: { scope: 'https://watermelon0307.github.io/', showNotification: (title, opt) => { shown.push({ title, opt }); return Promise.resolve(); }, navigationPreload: { enable: () => Promise.resolve() }, pushManager: { subscribe: (o) => { posted.push({ resub: !!o.applicationServerKey }); return Promise.resolve({}); } } },
      clients: { matchAll: () => Promise.resolve(clientList), openWindow: (u) => { opened.push(u); return Promise.resolve(null); }, claim: () => Promise.resolve() },
    };
    // 首次安裝需經 fetch 檢查同源回應、類型和快取權限，再用 put 儲存。
    const OFF = 'https://watermelon0307.github.io/offline.html';
    const cacheObj = {
      match: async (u) => cacheStore.get(String(u))?.clone(),
      put: async (u, res) => { cacheStore.set(String(u), res.clone()); },
      keys: async () => [],
      delete: async (u) => cacheStore.delete(String(u)),
    };
    const caches = {
      open: async () => cacheObj,
      keys: async () => ['yw-offline-v0', 'yw-offline-v1', 'other'],
      delete: async (k) => { cacheStore.set('deleted:' + k, 1); return true; },
      match: cacheObj.match,
    };
    let netOK = true;
    const fetch = async (req, options) => {
      if (!netOK) throw new TypeError('offline');
      if (req !== OFF) return new Response('ONLINE');
      t.ok(options?.signal instanceof AbortSignal && !options.signal.aborted, '離線頁下載可以中止');
      const file = new Response('<h1>現在連不上餘溫</h1>', {headers:{'Content-Type':'text/html'}});
      return Object.defineProperties(file, { type: {value:'basic'}, url: {value:OFF} });
    };
    const ctx = vm.createContext({ self, caches, URL, Response, Headers, AbortController, setTimeout, clearTimeout, Promise, String, Number, JSON, Date, console, encodeURIComponent, fetch });
    vm.runInContext(code, ctx, { filename: 'sw.js' });
    const ev = (o) => { const w = []; return Object.assign({ waitUntil: (p) => w.push(p), respondWith: (p) => { ev.resp = p; }, __w: w }, o); };
    const done = async (e) => { await Promise.all(e.__w); };
    let e = ev({}); H.install(e); await done(e);
    t.eq(await (await cacheObj.match(OFF))?.text(), '<h1>現在連不上餘溫</h1>', '安裝時先存好離線頁');
    e = ev({}); H.activate(e); await done(e);
    t.ok(cacheStore.has('deleted:yw-offline-v0') && !cacheStore.has('deleted:other'), '舊的離線頁快取清掉，別人的不動');
    e = ev({ data: { json: () => ({ v: 1, id: 'p_j1', kind: 'message', title: '餘溫', body: '沈硯傳了一則訊息', url: '/chat/c1', tag: 'msg-a', at: 1 }) } });
    H.push(e); await done(e);
    t.eq([shown[0].title, shown[0].opt.body, shown[0].opt.tag, shown[0].opt.renotify, shown[0].opt.data.url, shown[0].opt.badge], ['餘溫', '沈硯傳了一則訊息', 'msg-a', true, '/chat/c1', './icons/badge-96.png'], '推播：照內容跳通知（同一位角色的會取代上一則）');
    e = ev({ data: null }); H.push(e); await done(e);
    t.eq([shown.length, shown[1].opt.body], [2, 'TA 傳了一則訊息'], '沒有內容的推播也一定跳（iPhone 規定）');
    e = ev({ data: { json: () => { throw new Error('x'); }, text: () => '奇怪的內容' } }); H.push(e); await done(e);
    t.eq(shown[2].title, '餘溫', '內容壞掉也跳');
    clientList = [{ url: 'https://watermelon0307.github.io/os/Main.dc.html', frameType: 'nested', postMessage: (m) => posted.push(m), focus: () => {} }, { url: 'https://watermelon0307.github.io/index.html', frameType: 'top-level', postMessage: (m) => posted.push(m), focus: () => { focused.push(1); return Promise.resolve(); } }];
    let closed = 0;
    e = ev({ notification: { data: { url: '/chat/c1' }, close: () => closed++ } }); H.notificationclick(e); await done(e);
    t.ok(closed === 1 && focused.length === 1 && posted.some((m) => m.type === 'yw-open' && m.url === '/chat/c1') && !opened.length, '餘溫開著：帶到前面、叫它打開那段聊天');
    clientList = [{ url: 'https://watermelon0307.github.io/os/Main.dc.html', frameType: 'nested', postMessage: () => {}, focus: () => {} }];
    e = ev({ notification: { data: { url: '/chat/c2' }, close: () => {} } }); H.notificationclick(e); await done(e);
    t.eq(opened[0], 'https://watermelon0307.github.io/index.html?yw_open=%2Fchat%2Fc2', '餘溫沒開：開新的、帶 ?yw_open');
    clientList = [];
    e = ev({ notification: { data: { url: 'https://evil.example.com/' }, close: () => {} } }); H.notificationclick(e); await done(e);
    t.eq(opened[1], 'https://watermelon0307.github.io/index.html?yw_open=%2F', '站外網址不打開（改回首頁）');
    e = ev({ request: { mode: 'cors', method: 'GET', url: 'https://api.example.com/x', headers: new Headers() } }); ev.resp = null; H.fetch(e);
    t.ok(ev.resp === null, '不是打開頁面的請求：完全不經過 service worker');
    e = ev({ request: { mode: 'navigate', method: 'GET', url: 'https://watermelon0307.github.io/index.html', headers: new Headers() }, preloadResponse: Promise.resolve(undefined) }); H.fetch(e);
    t.eq(await (await ev.resp).text(), 'ONLINE', '打開頁面：網路優先');
    netOK = false;
    e = ev({ request: { mode: 'navigate', method: 'GET', url: 'https://watermelon0307.github.io/index.html', headers: new Headers() }, preloadResponse: Promise.resolve(undefined) }); H.fetch(e);
    const back = await ev.resp;
    t.eq([back.status, await back.text()], [200, '<h1>現在連不上餘溫</h1>'], '沒網路：給剛才存的離線頁');
    clientList = [{ url: 'https://watermelon0307.github.io/index.html', postMessage: (m) => posted.push(m) }];
    e = ev({ oldSubscription: { options: { applicationServerKey: new Uint8Array(65).buffer } } }); H.pushsubscriptionchange(e); await done(e);
    t.ok(posted.some((m) => m.resub) && posted.some((m) => m.type === 'yw-push-resubscribe'), '推播服務換訂閱：先在本機重新訂閱，再請開著的頁面存到伺服器');
  }

  t.section('原生 App 裡不啟用');
  {
    const env = t.env({ ua: 'androidXiaomi', native: 'android' });
    env.setTimeout = () => 0; env.setInterval = () => 0;
    env.document = { readyState: 'complete', visibilityState: 'visible', addEventListener() {}, querySelector: () => null };
    env.addEventListener = () => {};
    env.sessionStorage = env.localStorage;
    const D = t.boot(env, ['yw-device-web.js']);
    t.ok(!D.adapters.includes('web'), 'Android App 版不用網頁轉接檔');
    t.ok(typeof env.YWPushSched === 'object', '排推播照樣跑（交給原生轉接檔排本機通知）');
  }
};

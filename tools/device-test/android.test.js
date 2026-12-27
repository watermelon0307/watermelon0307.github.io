/* Android 原生轉接檔（yw-device-android.js）：對外掛的對應、參數整理、錯誤碼、隱私開關、事件、本機通知
   用假的 Capacitor（t.env({native:'android', plugin})）跑，不需要手機。原生那一邊的 Java 另有 JUnit（native/android/app/src/test）。 */
'use strict';

const FILES = ['yw-device-android.js'];

function nerr(msg, code) { const e = new Error(msg); e.code = code; return e; }

/** 假的原生外掛：記下每次呼叫，回傳可以換 */
function fakePlugin(over = {}) {
  const calls = [];
  const rec = (name, ret) => async (a) => { calls.push([name, a]); return typeof ret === 'function' ? ret(a) : ret; };
  const p = {
    capabilities: rec('capabilities', { caps: { overlay: { level: 'setup', how: '到系統設定開', needs: ['overlay'], note: '' }, usage: { level: 'yes', how: '讀得到', needs: [], note: '' } }, android: { sdk: 34, brand: 'xiaomi', battery: 'optimized' } }),
    permissionStatus: rec('permissionStatus', (a) => ({ state: a.id === 'overlay' ? 'granted' : 'prompt' })),
    permissionRequest: rec('permissionRequest', { state: 'prompt', opened: true }),
    openSettings: rec('openSettings', { state: 'prompt', opened: true }),
    appsList: rec('appsList', (a) => ({ apps: a.apps.map((x) => ({ id: x.id, name: x.name, installed: x.id === 'douyin', pkg: x.id === 'douyin' ? 'com.ss.android.ugc.aweme.lite' : undefined })), others: a.all ? [{ name: '計算機', pkg: 'com.android.calculator2' }] : undefined })),
    appsOpen: rec('appsOpen', (a) => { if (a.name === '沒裝的') throw nerr('這支手機沒有裝「沒裝的」', 'NEED_SETUP'); if (a.id === 'netflix') throw nerr('這支手機沒有裝「Netflix」', 'NEED_SETUP'); return { text: '已打開「' + (a.name || a.pkg) + '」', via: 'native' }; }),
    sharePending: rec('sharePending', { items: [{ id: 'sh-1', kind: 'url', url: 'https://v.douyin.com/x/', from: 'intent', at: 1 }] }),
    notificationsStatus: rec('notificationsStatus', { access: 'granted', connected: true, enabled: true, apps: ['line'] }),
    notificationsAllow: rec('notificationsAllow', (a) => ({ apps: a.apps.length, enabled: a.enabled })),
    notificationsRecent: rec('notificationsRecent', { items: [{ key: 'k1', app: 'line', appName: 'LINE', title: '小安', text: '晚上要不要一起吃飯？', at: 5, canReply: true }] }),
    notificationsReply: rec('notificationsReply', { text: '已用「LINE」回覆', logPreview: 'LINE｜回覆 小安：好啊' }),
    overlayShow: rec('overlayShow', { showing: true }),
    overlayHide: rec('overlayHide', {}),
    chatHudShow: rec('chatHudShow', {}),
    chatHudHide: rec('chatHudHide', {}),
    overlayStatus: rec('overlayStatus', { showing: false, permission: 'denied' }),
    usageToday: rec('usageToday', { items: [{ pkg: 'com.ss.android.ugc.aweme', name: '抖音', minutes: 40 }, { pkg: 'com.xingin.xhs', name: '小紅書', minutes: 25 }, { pkg: 'com.ss.android.ugc.aweme.lite', name: '抖音極速版', minutes: 10 }, { pkg: 'com.android.chrome', name: 'Chrome', minutes: 5 }] }),
    usageRange: rec('usageRange', { items: [] }),
    walletCard: rec('walletCard', { active:true }),
    nudgeSet: rec('nudgeSet', (a) => ({ rules: a.rules.length })),
    nudgeClear: rec('nudgeClear', {}),
    nudgeStatus: rec('nudgeStatus', { rules: [], scheduled: false }),
    nudgeCheck: rec('nudgeCheck', { fired: 0 }),
  };
  Object.assign(p, over);
  return { p, calls, last: (n) => { for (let i = calls.length - 1; i >= 0; i--) if (calls[i][0] === n) return calls[i][1]; return undefined; }, count: (n) => calls.filter((c) => c[0] === n).length };
}

/** 假的 LocalNotifications（Capacitor 的本機通知外掛） */
function fakeLN() {
  const st = { pending: [], cancelled: [], channels: [], perm: 'prompt', listeners: {} };
  return {
    st,
    requestPermissions: async () => { st.perm = 'granted'; return { display: 'granted' }; },
    checkPermissions: async () => ({ display: st.perm }),
    createChannel: async (c) => { st.channels.push(c.id); },
    schedule: async (o) => { o.notifications.forEach((n) => { st.pending = st.pending.filter((x) => x.id !== n.id); st.pending.push(n); }); return { notifications: o.notifications.map((n) => ({ id: n.id })) }; },
    getPending: async () => ({ notifications: st.pending.filter((n) => n.schedule).map((n) => ({ id: n.id, title: n.title, body: n.body, schedule: n.schedule, extra: n.extra })) }),
    cancel: async (o) => { const ids = o.notifications.map((n) => n.id); st.cancelled.push(...ids); st.pending = st.pending.filter((n) => !ids.includes(n.id)); },
    addListener: (ev, fn) => { (st.listeners[ev] = st.listeners[ev] || []).push(fn); return { remove() {} }; },
  };
}

function boot(t, opt = {}) {
  const fp = fakePlugin(opt.over);
  const env = t.env({ ua: opt.ua || 'androidXiaomi', native: opt.native === undefined ? 'android' : opt.native, plugin: fp.p });
  let LN = null;
  if (env.Capacitor && opt.ln !== false) { LN = fakeLN(); env.Capacitor.Plugins.LocalNotifications = LN; }
  const scr = opt.screen === false ? null : fakeScreen(env, opt.screen || {});
  if (opt.routes) env.fetch = async (url) => { const k = Object.keys(opt.routes).find((x) => String(url) === x); return { ok: !!k, status: k ? 200 : 404, json: async () => (k ? opt.routes[k] : { error: 'not found' }) }; };
  const D = t.boot(env, FILES);
  return { D, fp, env, LN, scr };
}
const tick = () => new Promise((r) => setTimeout(r, 0));

/** 假的螢幕感知：YWNative（main 的 yw-native-runtime.js）＋YWScreen（yw-screen.js） */
function fakeScreen(env, opt = {}) {
  const st = { mode: 'idle', since: 0, calls: [], listeners: [] };
  const set = (m) => { st.mode = m; st.since = m === 'live' ? 5 : 0; st.listeners.forEach((fn) => fn({ mode: m, since: st.since })); };
  const S = {
    get status() { return { mode: st.mode, since: st.since }; },
    start: async () => { st.calls.push(['start']); if (opt.fail) throw Object.assign(new Error(opt.fail.text), { code: opt.fail.code }); set('live'); return { mode: 'live', since: 5 }; },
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

module.exports = async function (t) {
  t.section('起司錢包只收確認過的數字，點捷徑不會直接記帳');
  {
    const {D,env,fp}=boot(t);
    const card={action:'save',approved:true,currency:'TWD',spending:820,available:-300,progress:.425,renewal:120};
    const picked=await D.call('widget.wallet',{...card,account:'私人帳戶',merchant:'店家',picture:'不送出'});
    t.ok(picked.ok,'可以手動分享摘要');
    t.eq(fp.last('walletCard'),card,'不傳送欄位以外的資料');
    for(const bad of [{approved:false},{spending:Infinity},{spending:'3'},{currency:'USD-123'},{progress:2},{renewal:-10}]){
      t.ok(!(await D.call('widget.wallet',{...card,...bad})).ok,'拒絕未授權或錯誤欄位');
    }
    t.eq(fp.count('walletCard'),1,'不送出無效的內容');
    await D.call('widget.wallet',{action:'pin',approved:true,account:'忽略'});
    t.eq(fp.last('walletCard'),{action:'pin',approved:true},'單獨要求系統釘選');
    await D.call('widget.wallet',{action:'clear',spending:37});
    t.eq(fp.last('walletCard'),{action:'clear'},'撤回不夾帶數字');
    const routes=[];
    env.document={baseURI:'https://watermelon0307.github.io/',querySelector:()=>({})};
    env.URL=URL;env.setTimeout=fn=>fn();
    env.WarmthOS={nav:x=>routes.push(x)};
    env.__native.fire('deeplink',{url:'io.github.watermelon0307.warmth://wallet?view=add&amount=499'});
    env.__native.fire('deeplink',{url:'io.github.watermelon0307.warmth://wallet?view=__proto__'});
    t.eq(routes,['https://watermelon0307.github.io/os/Chizu.html#/ledger?new=out',
      'https://watermelon0307.github.io/os/Chizu.html#/ledger'],'捷徑只能切到允許的畫面');
  }
  t.section('只在 Android App 版啟用');
  {
    let { D } = boot(t);
    t.eq(D.adapters, ['android'], 'Android App：android 轉接檔啟用');
    ({ D } = boot(t, { native: null }));
    t.eq(D.adapters, [], 'Android 網頁版不啟用（沒有原生外掛）');
    ({ D } = boot(t, { ua: 'iphone', native: 'ios' }));
    t.eq(D.adapters, [], 'iPhone App 不啟用');
    ({ D } = boot(t, { ua: 'huaweiHarmony4', native: 'android' }));
    t.eq([D.adapters[0], D.info.brand], ['android', 'huawei'], '鴻蒙 4（Android 底）裝 APK 也用 android 轉接檔');
  }

  t.section('能力：原生回報的蓋過底稿，品牌資訊收著');
  {
    const { D, fp } = boot(t);
    const caps = await D.capabilities();
    t.eq([caps.overlay.level, caps.overlay.needs, caps.overlay.by], ['setup', ['overlay'], 'android'], '懸浮：原生說要先設定');
    t.eq([caps.usage.level, caps.usage.by], ['yes', 'android'], '使用時間：原生說已授權');
    t.eq(caps['notifications.read'].by, 'core', '原生沒回報的項目沿用核心底稿');
    const info = await D.call('android.info');
    t.eq([info.ok, info.info.brand], [true, 'xiaomi'], 'android.info 拿得到品牌');
    t.eq(fp.count('capabilities'), 1, '品牌資訊用能力表那次的結果，不再叫一次原生');
    const g = await D.call('android.guide', { id: 'autostart' });
    t.ok(g.ok && /自啟動/.test(g.guide.steps[0]) && g.guide.brand === 'xiaomi', '自啟動說明照品牌（小米）');
    const g2 = await D.call('android.guide', { id: 'autostart', brand: 'huawei' });
    t.ok(g2.guide.steps.some((s) => /純鴻蒙/.test(s)), '華為說明要講純鴻蒙裝不了 APK');
    const g3 = await D.call('android.guide', { id: 'restrictedSettings' });
    t.ok(/允許受限制的設定/.test(g3.guide.steps[1]), 'Android 13 的「允許受限制的設定」步驟');
    t.eq((await D.call('android.guide', { id: 'nope' })).code, 'unsupported', '沒有的說明回 unsupported');
    t.ok(typeof D.__test === 'object', '核心在');
  }
  {
    const { D } = boot(t, { over: { capabilities: undefined } });
    const caps = await D.capabilities();
    t.eq([caps.overlay.level, caps.overlay.by], ['setup', 'core'], '舊版 App（外掛沒有 capabilities）沿用核心底稿');
  }

  t.section('權限：這支手機的交給原生，其他的交給下一個');
  {
    const { D, fp } = boot(t);
    D.register({ id: 'next', priority: 1, match: () => true, methods: { 'permission.status': (a) => ({ ok: true, state: 'next:' + a.id }) } });
    await D.capabilities();
    let r = await D.permission.status('overlay');
    t.eq([r.ok, r.state, r.by], [true, 'granted', 'android'], 'overlay 由原生回答');
    t.ok(r.guide && /顯示在其他應用程式上層/.test(r.guide.title), '回答附上怎麼開的說明');
    r = await D.permission.status('login');
    t.eq([r.state, r.by], ['next:login', 'next'], 'login 不是手機權限 → 交給下一個轉接檔');
    t.eq(fp.calls.filter((c) => c[0] === 'permissionStatus').length, 1, '交出去的沒有叫原生');
    r = await D.permission.request('usageAccess');
    t.eq([r.ok, r.opened, fp.last('permissionRequest').id], [true, true, 'usageAccess'], '要權限 → 原生打開系統設定');
    r = await D.permission.openSettings('autostart');
    t.eq(fp.last('openSettings').id, 'autostart', '自啟動設定頁');
  }

  t.section('開 App：id → 套件名；清單外用名字；沒裝的給網頁版');
  {
    const { D, fp } = boot(t);
    D.privacy.set('apps.open', true);
    let r = await D.apps.open('douyin', { by: 'official_shenyan' });
    const a = fp.last('appsOpen');
    t.eq([r.ok, a.pkg, a.alt, a.by], [true, 'com.ss.android.ugc.aweme', ['com.ss.android.ugc.aweme.lite'], 'official_shenyan'], '抖音：主程式＋極速版的套件名一起給原生');
    r = await D.apps.open('kuaishou');
    t.eq(fp.last('appsOpen').alt, ['com.kuaishou.nebula'], '快手極速版');
    r = await D.call('apps.open', { id: '', name: '計算機' });
    t.eq([r.ok, fp.last('appsOpen').name, fp.last('appsOpen').pkg], [true, '計算機', ''], '清單外的 App 用名字找');
    r = await D.call('apps.open', { id: 'com.android.calculator2' });
    t.eq(fp.last('appsOpen').pkg, 'com.android.calculator2', '直接給套件名也可以');
    r = await D.apps.open('netflix');
    t.eq([r.ok, r.code, r.web], [false, 'need-setup', 'https://www.netflix.com/'], '沒裝：need-setup＋網頁版網址');
    t.ok(/網頁版/.test(r.text), '說可以改開網頁版');
    r = await D.apps.open('shortcuts');
    t.eq(r.code, 'unsupported', '「捷徑」是 iPhone 才有的');
    const l = await D.apps.list({ all: true });
    const dy = l.apps.find((x) => x.id === 'douyin');
    t.eq([l.ok, dy.installed, dy.kind, l.apps.some((x) => x.id === 'shortcuts')], [true, true, 'video', false], 'App 清單：有沒有裝、類別；iPhone 才有的不列');
    t.eq(l.others, [{ name: '計算機', pkg: 'com.android.calculator2' }], 'all:true 帶其他有圖示的 App');
  }

  t.section('看通知：開關、選 App、紀錄、回覆要確認');
  {
    const { D, fp, env } = boot(t);
    let r = await D.notifications.recent({});
    t.eq([r.ok, r.code], [false, 'off'], '沒打開就不讀');
    t.eq(fp.count('notificationsRecent'), 0, '連原生都不叫');
    r = await D.notifications.allow({ apps: ['line', 'wechat', 'com.example.chat', 'shortcuts'] });
    let al = fp.last('notificationsAllow');
    t.eq(al.enabled, false, '開關還關著：告訴原生先不要收');
    t.eq(al.apps.map((x) => x.id), ['line', 'wechat', 'com.example.chat'], 'App id 換成套件名；清單外的套件名照收；iPhone 才有的丟掉');
    t.eq(al.apps[0].pkgs, ['jp.naver.line.android'], 'LINE 的套件名');
    D.privacy.set('notifications.read', true);
    await tick();
    al = fp.last('notificationsAllow');
    t.eq(al.enabled, true, '打開開關：馬上告訴原生可以收了');
    const st = await D.notifications.status();
    t.eq(st.apps, ['line', 'wechat', 'com.example.chat'], '狀態回她選的 App id');
    r = await D.notifications.recent({ app: 'line', by: 'official_shenyan', byName: '沈硯' });
    t.eq([r.ok, fp.last('notificationsRecent').app], [true, 'line'], '讀 LINE 的通知');
    const log = D.privacy.entries()[0];
    t.eq([log.feature, log.byName], ['notifications.read', '沈硯'], '記進「TA 讀過什麼」');
    t.ok(/LINE｜小安：晚上要不要一起吃飯/.test(log.preview), '紀錄有摘要');
    await D.notifications.recent({app:'line',by:'chizu.ledger',byName:'起司錢包'});
    const entry=D.privacy.entries()[0];
    t.ok(entry.byName==='起司錢包'&&!entry.preview&&!/小安|吃飯/.test(JSON.stringify(entry)),'錢包查詢保留操作紀錄，不保存通知內容');
    D.privacy.set('notifications.reply', true);
    r = await D.notifications.reply({ key: 'k1', text: '好啊' });
    t.eq([r.ok, r.code, fp.count('notificationsReply')], [false, 'need-confirm', 0], '沒有她確認：不送、也不叫原生');
    r = await D.notifications.reply({ key: 'k1', text: '好啊', confirmed: true });
    t.eq([r.ok, fp.last('notificationsReply').confirmed], [true, true], '她按了送出才送');
    let got = [];
    D.on('notification', (d) => got.push(d));
    env.__native.fire('notification', { key: 'k2', app: 'line', title: '小安', text: '在嗎' });
    t.eq(got.length, 1, '開著：新通知轉給頁面');
    D.privacy.pauseAll(true);
    await tick();
    t.eq(fp.last('notificationsAllow').enabled, false, '全部暫停：叫原生停收並丟掉收著的');
    env.__native.fire('notification', { key: 'k3', app: 'line', title: '小安', text: '人呢' });
    t.eq(got.length, 1, '暫停時進來的通知不轉');
  }

  t.section('截圖、一起看（交給螢幕感知）、泡泡');
  {
    const routes = { '/api/conversations': [{ id: 'c_2', type: 'direct', members: ['official_linjian'], lastMessageAt: 9 }], '/api/characters': [{ id: 'official_linjian', name: '林見' }] };
    const { D, fp, env, scr } = boot(t, { routes });
    D.privacy.set('screen.capture', true);
    let r = await D.screen.capture({ by: 'official_shenyan', byName: '沈硯' });
    const os = scr.calls.find((c) => c[0] === 'openShare');
    t.eq([r.ok, r.panel, os && os[1].conversationId, os && os[1].name], [true, true, 'c_2', '林見'], '截一張給 TA 看：打開螢幕感知的面板（同聊天加號那一格）');
    t.eq(D.privacy.entries().length, 0, '只是打開面板：不記「TA 讀過」');
    D.privacy.set('screen.watch', true);
    const states = [];
    D.on('watch', (d) => states.push(d));
    r = await D.screen.watch.start({ intervalSec: 2, characterId: 'official_shenyan', name: '沈硯', app: 'xhs' });
    t.eq([r.ok, r.running, scr.mode], [true, true, 'live'], '一起看：開始螢幕感知（系統視窗由它問）');
    t.ok(D.privacy.entries().some((e) => e.feature === 'screen.watch' && /讓 TA 看螢幕/.test(e.what)), '開始一起看記一筆');
    t.eq(fp.last('appsOpen') && fp.last('appsOpen').pkg, 'com.xingin.xhs', '順便打開小紅書');
    t.eq(states.map((x) => [x.type, x.running]), [['state', true]], '螢幕感知開始 → 一起看頁收到 state');
    const fr = await D.call('screen.watch.frame', {});
    t.eq([fr.ok, fr.image.slice(0, 10)], [true, 'data:image'], '一起看要一張畫面：螢幕感知塗黑過的那張');
    D.privacy.pauseAll(true);
    await tick(); await tick();
    t.ok(scr.calls.some((c) => c[0] === 'stop'), '全部暫停：螢幕感知停');
    t.eq(states[states.length - 1].running, false, '停了 → 一起看頁收到');
    const off = await D.call('screen.watch.frame', {});
    t.eq([off.ok, off.code], [false, 'off'], '全部暫停中：不給畫面');
    r = await D.screen.watch.start({});
    t.eq([r.ok, r.code], [false, 'off'], '全部暫停中：不能重新開始');
    D.privacy.pauseAll(false);
    const old = boot(t, { screen: false });
    old.D.privacy.set('screen.capture', true);
    r = await old.D.screen.capture({});
    t.eq([r.ok, r.code], [false, 'unsupported'], '沒有螢幕感知的舊版 App：照實回做不到');
    t.ok(/更新 App/.test(r.text), '請她更新');
    const c = await D.capabilities({ fresh: true });
    t.eq([c['screen.capture'].by, c['screen.watch'].needs], ['android', ['screenCapture', 'notifications']], '能力表依螢幕感知回報');
    r = await D.call('overlay.hud',{status:'回覆中'});
    t.eq([r.ok,r.code,fp.count('chatHudShow')],[false,'off',0],'對話浮窗預設不傳到原生層');
    D.privacy.set('overlay', true);
    r = await D.call('overlay.hud',{status:'回覆中',text:'',active:true});
    t.eq([r.ok,fp.last('chatHudShow').status,fp.last('chatHudShow').text],[true,'回覆中',''],'收合時只傳狀態');
    r = await D.overlay.show({ text: '這個好好笑', name: '沈硯', ttlSec: 6 });
    t.eq([r.ok, fp.last('overlayShow').capture, fp.last('overlayShow').text], [true, true, '這個好好笑'], '泡泡說話；有「給 TA 看這個畫面」（打開螢幕感知的面板，那裡自己問同意）');
    D.privacy.set('screen.capture', false);
    await D.overlay.show({ text: '嗯' });
    t.eq(fp.last('overlayShow').capture, true, '「這台手機」沒有截圖開關了：泡泡的截圖鈕照樣在（螢幕感知每次自己問）');
    D.privacy.set('overlay', false);
    r = await D.call('overlay.hudHide',{});
    t.eq([r.ok,fp.count('chatHudHide')],[true,1],'關掉懸浮後仍能清除跨 App 浮窗');
    await tick();
    t.ok(fp.count('overlayHide') >= 1, '關掉懸浮：泡泡收起來');
    const shares = [];
    D.on('share', (d) => shares.push(d));
    env.__native.fire('share', { id: 'ov-1', kind: 'image', image: 'data:image/jpeg;base64,DDDD', from: 'overlay', at: 4 });
    env.__native.fire('share', { id: 'ov-1', kind: 'image', image: 'data:image/jpeg;base64,DDDD', from: 'overlay', at: 4 });
    t.eq(shares.length, 1, '同一張分享只轉一次');
    t.ok(!D.privacy.entries().some((e) => e.what === '從小泡泡給 TA 看了一張畫面'), '泡泡截的還沒交給 TA 之前不記「TA 讀過什麼」（外殼交完才記）');
    const pend = await D.share.pending();
    t.eq(pend.items.map((x) => x.id), ['ov-1', 'sh-1'], 'share.pending：這裡收過的＋原生排著的');
    const pend2 = await D.share.pending();
    t.eq(pend2.items.length, 0, '拿過的不再給');
  }

  t.section('使用時間：套件名換回 App、極速版併進抖音');
  {
    const { D } = boot(t);
    D.privacy.set('usage', true);
    const r = await D.usage.today({ by: 'official_shenyan', byName: '沈硯' });
    t.eq(r.items.map((x) => [x.app, x.minutes]), [['douyin', 50], ['xhs', 25], ['com.android.chrome', 5]], '抖音＋極速版＝50 分；清單外的用套件名');
    t.eq(r.items[0].name, '抖音', '名字用餘溫清單的');
    t.eq(D.privacy.entries()[0].preview, '抖音 50 分、小紅書 25 分、Chrome 5 分', '紀錄只有 App 名和分鐘數');
  }

  t.section('提醒放下手機');
  {
    const { D, fp } = boot(t);
    let r = await D.nudge.set({ rules: [{ app: 'douyin', afterMin: 30, characterId: 'official_shenyan', name: '沈硯', lines: ['看很久了'] }] });
    t.eq(r.code, 'off', '沒打開就不設');
    D.privacy.set('nudge', true);
    r = await D.nudge.set({ rules: [{ app: 'douyin', afterMin: 1, characterId: 'official_shenyan', name: '沈硯', lines: ['看很久了，眼睛休息一下'] }, { app: 'shortcuts', afterMin: 30 }], preview: true });
    const n = fp.last('nudgeSet');
    t.eq([r.ok, n.rules.length, n.rules[0].pkgs, n.rules[0].afterMin, n.preview, n.overlay], [true, 1, ['com.ss.android.ugc.aweme', 'com.ss.android.ugc.aweme.lite'], 5, true, false], '規則：套件名、最少 5 分鐘、預覽、泡泡（懸浮沒開就用通知）');
    D.privacy.set('overlay', true);
    await D.nudge.set({ rules: [{ app: 'xhs', afterMin: 40, name: '沈硯' }] });
    t.eq(fp.last('nudgeSet').overlay, true, '懸浮開著：提醒在泡泡裡說');
    r = await D.nudge.set({ rules: [{ app: 'shortcuts', afterMin: 30 }] });
    t.eq(r.code, 'unsupported', '全部找不到套件名就說做不到');
    D.privacy.set('nudge', false);
    await tick();
    t.ok(fp.count('nudgeClear') >= 1, '關掉提醒：原生的規則清掉');
  }

  t.section('關著也收得到：本機通知（LocalNotifications）');
  {
    const now = Date.now();
    const { D, LN } = boot(t);
    let r = await D.notify.enable();
    t.eq([r.ok, r.channel, LN.st.channels], [true, 'local', ['warmth.messages']], '開通知：要權限、建頻道');
    D.privacy.set('push', true);
    const items = [
      { id: 'p_a', at: now + 5 * 60000, kind: 'message', characterId: 'official_shenyan', title: '餘溫', body: '沈硯傳了一則訊息', url: '/chat/c1', tag: 'msg-official_shenyan' },
      { id: 'p_b', at: now + 30 * 1000, title: '餘溫', body: '太近了' },
      { id: 'p_c', at: now + 50 * 3600000, title: '餘溫', body: '太遠了' },
      { id: 'p_d', at: now + 3600000, kind: 'call', title: '餘溫', body: '沈硯打電話來叫妳', url: '/chat/c1' },
    ];
    r = await D.notify.sync(items);
    t.eq([r.ok, r.scheduled], [true, 2], '只排 1 分鐘後～48 小時內的');
    const p = LN.st.pending;
    t.ok(p.every((x) => Number.isInteger(x.id) && x.id > 0 && x.id < 2 ** 31), '本機通知 id 是正的 32 位元整數');
    t.eq([p[0].body, p[0].extra.url, p[0].extra.src, p[0].channelId, p[0].smallIcon], ['沈硯傳了一則訊息', '/chat/c1', 'yw', 'warmth.messages', 'ic_stat_warmth'], '內容只有「某某傳了一則訊息」，點了開那個聊天');
    t.ok(p[0].schedule.at instanceof Date && p[0].schedule.allowWhileIdle, '到點跳（省電時也跳）');
    const st = await D.notify.status();
    t.eq([st.ok, st.permission, st.scheduled], [true, 'granted', 2], '狀態');
    r = await D.notify.sync([items[3]]);
    t.eq([r.scheduled, LN.st.pending.length], [1, 1], '整批取代：舊的先取消');
    r = await D.notify.cancel({ tag: 'nope' });
    t.eq(r.cancelled, 0, '取消不存在的 tag');
    D.privacy.set('push', false);
    await tick(); await tick();
    t.eq(LN.st.pending.length, 0, '關掉「關著也收得到」：排好的全部取消');
    r = await D.notify.sync([]);
    t.eq([r.ok, r.scheduled], [true, 0], '關著也可以清空');
    r = await D.notify.sync(items);
    t.eq(r.code, 'off', '關著不能排新的');
  }
  {
    const { D } = boot(t, { ln: false });
    D.privacy.set('push', true);
    const r = await D.notify.sync([{ id: 'x', at: Date.now() + 120000 }]);
    t.eq([r.ok, r.code], [false, 'unsupported'], '舊版 App 沒有本機通知外掛：請更新 App');
  }

  t.section('事件：分享、連結、回到前景、泡泡、提醒');
  {
    const { D, env, LN } = boot(t);
    const ev = [];
    ['share', 'deeplink', 'caps', 'overlay', 'nudge'].forEach((k) => D.on(k, (d) => ev.push([k, d])));
    env.__native.fire('share', { id: 'sh-9', kind: 'url', url: 'https://www.xiaohongshu.com/x', from: 'intent' });
    env.__native.fire('deeplink', { url: 'io.github.watermelon0307.warmth://watch' });
    env.__native.fire('resume', { at: 1 });
    env.__native.fire('overlay', { type: 'back' });
    env.__native.fire('nudge', { app: 'douyin', minutes: 40, line: '看很久了' });
    t.eq(ev.map((x) => x[0]), ['share', 'deeplink', 'caps', 'overlay', 'nudge'], '原生事件都轉成 YWDevice 事件（回到前景＝能力可能變了）');
    LN.st.listeners.localNotificationActionPerformed[0]({ notification: { id: 1, extra: { src: 'yw', url: '/chat/c1', kind: 'message' } } });
    t.eq(ev[ev.length - 1], ['deeplink', { url: '/chat/c1', from: 'notification', kind: 'message' }], '點本機通知 → deeplink（打開那個聊天）');
    LN.st.listeners.localNotificationActionPerformed[0]({ notification: { id: 2, extra: { src: 'other' } } });
    t.eq(ev.length, 6, '別人的本機通知不管');
  }

  t.section('原生錯誤碼 → 核心的 code');
  {
    const codes = { UNSUPPORTED: 'unsupported', DENIED: 'denied', NEED_SETUP: 'need-setup', NEED_CONFIRM: 'need-confirm', CANCEL: 'cancel', BUSY: 'busy', WHATEVER: 'error' };
    for (const [nc, want] of Object.entries(codes)) {
      const { D } = boot(t, { over: { usageToday: async () => { throw nerr('原生說明：' + nc, nc); } } });
      D.privacy.set('usage', true);
      const r = await D.usage.today({});
      t.eq([r.ok, r.code, r.text], [false, want, '原生說明：' + nc], nc + ' → ' + want);
    }
    const { D } = boot(t);
    D.privacy.set('usage', true);
    const r = await D.usage.today({});
    t.eq(r.by, 'android', '成功的結果標明是 android 轉接檔做的');
    const dec = boot(t, { screen: { fail: { code: 'declined', text: '這次沒有開始：系統視窗沒有按同意' } } });
    dec.D.privacy.set('screen.watch', true);
    const r2 = await dec.D.screen.watch.start({});
    t.eq([r2.ok, r2.code], [false, 'cancel'], '螢幕感知：系統視窗沒同意 → cancel');
    const nt = boot(t, { screen: { fail: { code: 'notifications', text: '要先允許餘溫的通知' } } });
    nt.D.privacy.set('screen.watch', true);
    const r3 = await nt.D.screen.watch.start({});
    t.eq([r3.ok, r3.code], [false, 'need-setup'], '螢幕感知：通知沒開 → need-setup');
  }

  t.section('全部暫停：正在做的都停');
  {
    const { D, fp, LN, scr } = boot(t);
    ['push', 'screen.watch', 'overlay', 'nudge', 'notifications.read'].forEach((f) => D.privacy.set(f, true));
    scr.set('live');
    await D.notify.sync([{ id: 'p1', at: Date.now() + 600000, title: '餘溫', body: '沈硯傳了一則訊息' }]);
    D.privacy.pauseAll(true);
    await tick(); await tick();
    t.ok(scr.calls.some((c) => c[0] === 'stop') && fp.count('overlayHide') >= 1 && fp.count('nudgeClear') >= 1, '一起看（螢幕感知）、泡泡、提醒都停');
    t.eq(LN.st.pending.length, 0, '排好的通知取消');
    t.eq(fp.last('notificationsAllow').enabled, false, '通知不再收');
  }
};

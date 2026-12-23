/* WARMTH Remote（yw-phone-tools.js）：工具登記表、權限閘門、自動停下來的規則、一步一步的執行迴圈
   假的執行器（env.__executor）、假的模型回報（env.__feedback）只在這個測試檔裡用；上線的程式沒有假實作。 */
'use strict';
const path = require('path');

module.exports = async function (t) {
  const L = require(path.join(t.root, 'yw-phone-tools.js'));
  const SPEC = ['device.getInfo', 'device.getBattery', 'app.open', 'app.openPage', 'screen.analyze', 'screen.translate', 'screen.explain',
    'media.play', 'media.pause', 'media.next', 'media.previous', 'media.setVolume', 'system.vibrate', 'system.openSettings', 'system.flashlight',
    'alarm.create', 'timer.start', 'calendar.create', 'notification.create', 'navigation.open', 'camera.open', 'file.select', 'photo.select', 'message.draft', 'location.get', 'weather.here', 'task.stop'];
  const mk = (o = {}, extra = {}) => {
    const env = t.env(o);
    t.boot(env, o.adapters || []);
    Object.assign(env, { setTimeout, clearTimeout }, extra);
    return { env, T: L.create(env) };
  };
  const tick = (ms) => new Promise((r) => setTimeout(r, ms || 0));

  t.section('登記表：規格裡的工具都在，描述完整');
  {
    const { T } = mk({ ua: 'iphone' });
    const ids = T.list.map((x) => x.id);
    SPEC.forEach((id) => t.ok(ids.includes(id), '少了工具 ' + id));
    T.list.forEach((x) => {
      t.ok(/^(read|act|sensitive)$/.test(x.risk), x.id + ' 沒有風險等級');
      t.ok(x.key && x.name && x.cat && x.perm === 'device' && typeof x.params === 'object', x.id + ' 描述不完整');
      t.ok(Array.isArray(x.nativeOn), x.id + ' 沒寫哪個 App 版有原生做法');
    });
    t.eq(T.fromMark('手電筒', '開', {}), { tool: 'system.flashlight', params: { on: '開' } }, '手電筒標記');
    t.eq(T.fromMark('音樂', '暫停', {}).tool, 'media.pause', '音樂=暫停');
    t.ok(T.fromMark('音樂', '跳舞', {}).error, '看不懂的音樂動作要回錯誤');
    t.eq(T.fromMark('看畫面', '翻譯', { 語言: '日文' }), { tool: 'screen.translate', params: { lang: '日文' } }, '看畫面=翻譯');
    t.eq(T.fromMark('刪照片', '全部', {}), null, '清單以外的鍵不認');
    t.eq(T.validate('alarm.create', { time: '7:05' }).params.time, '07:05', '時間補零');
    t.ok(T.validate('alarm.create', { time: '25:00' }).error, '錯的時間要擋');
    t.ok(T.validate('app.openPage', { url: 'http://example.com' }).error, '只收 https');
    t.ok(T.validate('app.openPage', { url: 'javascript:alert(1)' }).error, '不收 javascript:');
    t.ok(T.validate('calendar.create', { start: '2026-12-24 19:00', title: '晚餐' }).params, '行事曆參數');
    t.eq(T.validate('media.setVolume', { level: '250' }).params.level, 100, '音量上限 100');
  }

  t.section('能不能用：現場偵測，沒有那個 API 就是做不到');
  {
    const ip = mk({ ua: 'iphone' }).T;
    t.eq(ip.status('system.flashlight').state, 'no', 'iPhone 瀏覽器不能開手電筒');
    t.ok(ip.status('system.flashlight').recipe && ip.status('system.flashlight').recipe.steps.length > 2, 'iPhone 手電筒要給「用捷徑做」的步驟');
    t.eq(ip.status('system.vibrate').state, 'no', 'iPhone 瀏覽器不能震動');
    t.eq(ip.status('device.getBattery').state, 'no', 'iPhone 瀏覽器沒有電量');
    t.eq(ip.status('media.setVolume').state, 'no', 'iPhone 不能改音量');
    t.eq(ip.status('system.openSettings').state, 'no', '網頁打不開系統設定');
    t.eq(ip.status('media.play').state, 'no', '沒有播放器就不能說可以播');
    t.eq(ip.status('alarm.create').state, 'no', '沒有餘溫的鬧鐘就不能說可以設');
    t.eq(ip.status('notification.create').state, 'no', '沒有 Notification 就不能跳通知');
    t.ok(ip.status('system.vibrate').reason.length > 4, '做不到要寫原因');
    t.eq(ip.available('device.getInfo'), true, '裝置資訊在瀏覽器就有');
    t.eq(ip.device.platform, 'ios-web', '平台');

    const an = mk({ ua: 'androidXiaomi' });
    an.env.navigator.vibrate = () => true;
    an.env.navigator.getBattery = () => Promise.resolve({ level: 0.82, charging: true });
    t.eq(an.T.status('system.vibrate').state, 'ready', 'Android 瀏覽器有 vibrate 就可用');
    const b = await an.T.run('device.getBattery', {});
    t.eq([b.ok, b.data.level, b.data.charging], [true, 82, true], '電量是真的讀回來的數字');
    const v = await an.T.run('system.vibrate', {});
    t.eq([v.ok, v.verified], [true, false], '震動：交給瀏覽器了，看不到有沒有真的震');
    const no = await an.T.run('system.openSettings', { page: 'WiFi' });
    t.eq([no.ok, no.code], [false, 'unsupported'], '做不到就回 unsupported');
    t.ok(/做不到/.test(no.text), '做不到要說原因');

    // 捷徑：她說建好了才算可用，而且照實說結果看不到
    ip.shortcuts.set('alarm.create', true);
    t.eq([ip.status('alarm.create').state, ip.status('alarm.create').via], ['ready', 'shortcut'], '建好捷徑才可用');
    t.eq(ip.shortcuts.url('alarm.create', { time: '07:30' }), 'shortcuts://run-shortcut?name=' + encodeURIComponent('餘溫鬧鐘') + '&input=text&text=07%3A30', '捷徑網址');
    an.T.shortcuts.set('alarm.create', true);
    t.ok(an.T.status('alarm.create').via !== 'shortcut', 'Android 沒有捷徑');
  }

  t.section('App 版：原生外掛怎麼回答就怎麼顯示；舊版 App 沒有就照實說');
  {
    const plugin = {
      controlStatus: () => Promise.resolve({ tools: { 'system.flashlight': { state: 'ready' }, 'calendar.create': { state: 'needs', reason: '要先允許行事曆' }, 'system.vibrate': { state: 'no', reason: '這台沒有震動馬達' } } }),
      controlRun: (a) => (a.tool === 'system.flashlight' ? Promise.resolve({ text: '手電筒開了', data: { on: true } }) : Promise.reject(Object.assign(new Error('這台沒有震動馬達'), { code: 'UNSUPPORTED' }))),
    };
    const { T } = mk({ ua: 'iphone', native: 'ios', plugin });
    await T.refresh(true);
    t.eq(T.status('system.flashlight').state, 'ready', '原生說可用');
    t.eq(T.status('calendar.create').state, 'needs', '原生說要授權');
    t.eq(T.status('system.vibrate').state, 'no', '原生說做不到');
    t.eq(T.status('device.getBattery').state, 'no', '原生沒回的工具＝這一版 App 沒有');
    const r = await T.run('system.flashlight', { on: '開' });
    t.eq([r.ok, r.data.on], [true, true], '原生結果原樣回來');
    const old = mk({ ua: 'iphone', native: 'ios', plugin: {} }).T;
    await old.refresh(true);
    t.eq(old.status('system.flashlight').state, 'no', '舊版 App 沒有 controlStatus：做不到');
    t.ok(/更新 App/.test(old.status('system.flashlight').reason), '要說請更新 App');
  }

  t.section('閘門');
  {
    const { T, env } = mk({ ua: 'androidXiaomi' }, { __executor: { status: () => ({ state: 'ready', reason: '', via: 'test' }), run: () => ({ ok: true, code: 'ok', text: '好', data: {} }) } });
    t.eq(T.gate({ tool: 'system.flashlight', params: { on: '開' }, origin: 'ta', authorized: false }).code, 'unauthorized', '沒授權的角色擋下');
    t.eq(T.gate({ tool: 'nope', params: {}, origin: 'ta', authorized: true }).code, 'unknown', '清單外的工具擋下');
    t.eq(T.gate({ tool: 'system.flashlight', params: { on: '閃' }, origin: 'ta', authorized: true }).code, 'bad-args', '參數不對擋下');
    const g1 = T.gate({ tool: 'system.flashlight', params: { on: '開' }, origin: 'ta', authorized: true });
    t.eq([g1.ok, g1.confirm], [true, true], '預設每次都問');
    T.setTool('system.flashlight', 'auto');
    t.eq(T.gate({ tool: 'system.flashlight', params: { on: '開' }, origin: 'ta', authorized: true }).confirm, false, '她設成直接做才不問');
    T.setTool('message.draft', 'auto');
    t.eq(T.gate({ tool: 'message.draft', params: { text: '晚點到' }, origin: 'ta', authorized: true }).confirm, true, '敏感動作不能設成直接做');
    T.setTool('system.vibrate', 'off');
    t.eq(T.gate({ tool: 'system.vibrate', params: {}, origin: 'ta', authorized: true }).code, 'off', '關掉的工具擋下');
    t.eq(T.gate({ tool: 'system.vibrate', params: {}, origin: 'user' }).ok, true, '她自己按的不受角色授權與開關限制');
    t.eq(T.gate({ tool: 'app.open', params: { app: '淘寶' }, origin: 'ta', authorized: true }).code, 'not-allowed', '購物 App 預設不在白名單');
    t.eq(T.gate({ tool: 'app.open', params: { app: '抖音' }, origin: 'ta', authorized: true }).ok, true, '清單裡的 App 可以');
    T.apps.set('douyin', false);
    t.eq(T.gate({ tool: 'app.open', params: { app: '抖音' }, origin: 'ta', authorized: true }).code, 'not-allowed', '她取消打勾就不行');
    t.eq(T.gate({ tool: 'app.open', params: { app: '某銀行' }, origin: 'ta', authorized: true }).code, 'not-allowed', '不認得的 App 擋下');
    T.stopAll();
    t.eq(T.gate({ tool: 'system.flashlight', params: { on: '開' }, origin: 'ta', authorized: true }).code, 'stopped', '停止之後 TA 的動作全擋');
    t.eq(JSON.parse(env.__store.get('yw.phonetools.v1')).stopped, true, '停止狀態存在本機，重新整理也還在');
    T.resume();
    t.eq(T.gate({ tool: 'system.flashlight', params: { on: '開' }, origin: 'ta', authorized: true }).ok, true, '恢復之後才可以');
  }

  t.section('自動停下來：付款、驗證碼、密碼、系統安全、年齡確認');
  {
    const h = L.haltCheck;
    t.eq(h('app.openPage', { url: 'https://shop.example.com/checkout' }).cat, 'payment', '結帳網址');
    t.eq(h('app.openPage', { url: 'https://accounts.google.com/signin' }).cat, 'password', '登入網址');
    t.eq(h('app.openPage', { url: 'https://zh.wikipedia.org/wiki/Cat' }), null, '一般網址放行');
    t.eq(h('message.draft', { text: '驗證碼是 482913' }).cat, 'captcha', '草稿裡有驗證碼');
    t.eq(h('message.draft', { text: '我晚點到，等我一下' }), null, '一般草稿放行');
    t.eq(h('system.openSettings', { page: '開發人員選項' }).cat, 'security', '清單外的設定頁');
    t.eq(h('navigation.open', { to: '台北101' }, { text: '請輸入驗證碼以繼續' }).cat, 'captcha', '畫面上有驗證碼');
    t.eq(h('navigation.open', { to: '台北101' }, { text: '確認付款 NT$1,280' }).cat, 'payment', '畫面上在付款');
    t.eq(h('navigation.open', { to: '台北101' }, { text: '請輸入登入密碼' }).cat, 'password', '畫面上在輸入密碼');
    t.eq(h('navigation.open', { to: '台北101' }, { text: '是否年滿 18 歲？' }).cat, 'age', '年齡確認不代按');
    t.eq(h('navigation.open', { to: '台北101' }, { text: '', excluded: true, app: '某銀行' }).cat, 'payment', '排除名單的 App 在前面');
    t.eq(h('navigation.open', { to: '台北101' }, { text: '今天天氣晴，氣溫 22 度' }), null, '一般畫面放行');
    t.eq(h('system.flashlight', { on: '開' }, { text: '確認付款' }), null, '不碰畫面的工具（手電筒）不用因為畫面停');
  }

  t.section('執行迴圈：一次一步，每一步都把真的結果交回去');
  {
    const sent = [], ran = [];
    let obs = null, model = null;
    const { T } = mk({ ua: 'androidXiaomi' }, {
      __executor: {
        status: () => ({ state: 'ready', reason: '', via: 'test' }),
        run: (id, p) => { ran.push(id); return id === 'device.getBattery' ? { ok: true, code: 'ok', text: '電量 31%', data: { level: 31 } } : id === 'media.pause' ? { ok: false, code: 'error', text: '播放器還在播' } : { ok: true, code: 'ok', text: '做好了：' + id, data: {}, verified: id !== 'navigation.open' }; },
        observe: () => obs,
      },
      __feedback: (conv, body) => { sent.push({ conv, body }); if (model) setTimeout(() => model(body), 0); return Promise.resolve(true); },
    });
    const asks = [];
    const ui = { confirm: (o) => { asks.push(o.line); return Promise.resolve(true); }, result() {}, deny() {}, handover() {} };
    const P = (tool, params, extra) => T.propose(Object.assign({ tool, params: params || {}, by: 'c1', byName: '沈硯', conv: 'conv1', authorized: true, ui }, extra || {}));

    const r1 = await P('device.getBattery');
    t.eq([r1.ok, r1.data.level], [true, 31], '第一步的真結果');
    t.eq(sent.length, 1, '做完一步就回報一次');
    t.eq(sent[0].conv, 'conv1', '回報到同一段聊天');
    t.eq(sent[0].body.type, 'phone_result', '走聊天後端的 phone_result');
    t.ok(/電量 31%/.test(sent[0].body.text) && /第 1／8 步/.test(sent[0].body.text), '回報裡是真的結果與步數');
    t.eq(T.task.state, 'running', '等模型決定下一步');
    const r2 = await P('media.pause');
    t.eq(r2.ok, false, '失敗就是失敗');
    t.ok(/沒有成功/.test(sent[1].body.text) && /播放器還在播/.test(sent[1].body.text), '失敗照實回報，不寫成成功');
    t.ok(/電量 31%/.test(sent[1].body.text), '回報帶著前面幾步的結果');
    const r3 = await P('navigation.open', { to: '台北101' });
    t.ok(r3.ok && /看不到/.test(sent[2].body.text), '交給別的 App 的動作：照實說之後看不到');
    t.eq(asks.length, 3, '每一步都先問過她');
    t.eq(T.task.steps.map((s) => s.state), ['ok', 'fail', 'ok'], '每一步的狀態');
    T.spoke('c1', false);
    t.eq(T.task.state, 'done', '模型不再帶動作＝做完');
    t.eq(T.log.length >= 3, true, '每一步都進紀錄');

    // 她說不用
    const r4 = await P('system.vibrate', {}, { ui: Object.assign({}, ui, { confirm: () => Promise.resolve(false) }) });
    t.eq([r4.ok, r4.code], [false, 'declined'], '她婉拒就不做');
    t.ok(!ran.includes('system.vibrate'), '婉拒的動作沒有執行');
    t.ok(/說不用/.test(sent[sent.length - 1].body.text), '婉拒也照實回報');
    T.spoke('c1', false);

    // 畫面上是付款：停下來交給她
    obs = { text: '確認付款 NT$ 990', app: '購物', excluded: false, risk: false };
    let handed = null;
    const r5 = await P('navigation.open', { to: '超商' }, { ui: Object.assign({}, ui, { handover: (g) => { handed = g; } }) });
    t.eq([r5.ok, r5.code, T.task.state], [false, 'halt', 'halted'], '付款畫面：停下來');
    t.ok(handed && /交給妳來/.test(handed.text), '跳「交給妳來」');
    t.ok(/到這裡為止/.test(sent[sent.length - 1].body.text), '告訴模型到此為止');
    obs = null;

    // 步數上限：模型一直要下一步，也只做 8 步
    const before = ran.length; let n = 0;
    model = () => { n++; P('device.getBattery'); };
    await P('device.getBattery');
    for (let i = 0; i < 60 && T.task.state === 'running'; i++) await tick(5);
    model = null;
    t.eq(T.task.state, 'max', '到上限就停');
    t.eq(ran.length - before, 8, '最多真的做 8 步');

    // 停止所有操作：正在等她確認的那一步不會做，也不回報
    let release = null; const sentBefore = sent.length, ranBefore = ran.length;
    const pending = P('system.vibrate', {}, { ui: Object.assign({}, ui, { confirm: () => new Promise((r) => { release = r; }) }) });
    await tick(5);
    t.eq(T.task.steps[T.task.steps.length - 1].state, 'confirm', '在等她確認');
    T.stopAll('測試');
    release(true);
    const r6 = await pending;
    t.eq([r6.ok, r6.code], [false, 'stopped'], '停止之後按了好也不做');
    t.eq([ran.length, sent.length], [ranBefore, sentBefore], '沒有執行、沒有回報給模型');
    t.eq(T.task.state, 'stopped', '這件事是停止狀態');
    const r7 = await P('device.getBattery');
    t.eq(r7.code, 'stopped', '停止之後新的動作一律擋下');
    T.resume();

    // 執行到一半按停止：結果回來也丟掉
    let done = null;
    const slow = mk({ ua: 'androidXiaomi' }, { __executor: { status: () => ({ state: 'ready' }), run: () => new Promise((r) => { done = r; }) }, __feedback: () => { slow.fed = true; return Promise.resolve(true); } });
    const p8 = slow.T.propose({ tool: 'system.flashlight', params: { on: '開' }, by: 'c1', byName: 'A', conv: 'x', authorized: true, ui });
    await tick(5);
    slow.T.stopAll();
    done({ ok: true, code: 'ok', text: '手電筒開了', data: {} });
    const r8 = await p8;
    t.eq([r8.code, !!slow.fed], ['stopped', false], '停止之後才回來的結果不交給模型');
    t.ok(slow.T.log.some((x) => /停止之後才回來/.test(x.text)), '但紀錄裡照實記下它其實做了');

    // 沒授權的角色：擋下，不開始任何事、不回報給模型（不讓它一直試）
    const sentN = sent.length, ranN = ran.length, taskId = T.task.id;
    const r9 = await P('device.getBattery', {}, { authorized: false, by: 'c2' });
    t.eq([r9.code, sent.length, ran.length, T.task.id], ['unauthorized', sentN, ranN, taskId], '沒授權的角色');

    // 同一個動作第二次還是沒成功：到此為止
    T.spoke('c1', false);
    await P('media.pause'); const again = await P('media.pause');
    t.eq([again.ok, T.task.state], [false, 'stopped'], '同一個動作失敗兩次就停');
    t.ok(/到這裡為止/.test(sent[sent.length - 1].body.text), '告訴模型不要再試');
  }

  t.section('定位、當地天氣：每次都先問，紀錄裡沒有城市也沒有座標');
  {
    const asked = [], calls = [], sent = [];
    const here = { canLocate: () => true, locateFor: async (by) => { calls.push(['loc', by]); return { ok: true, code: 'ok', text: '妳現在在「家」，台北附近（只是大概，沒有給座標）', log: '拿了一次大概的位置，座標沒有留下', verified: true }; }, weatherFor: async (by) => { calls.push(['wx', by]); return { ok: false, code: 'denied', text: '沒有允許定位，所以沒有拿到位置' }; } };
    const { T } = mk({ ua: 'androidXiaomi' }, { YWPerceptCollect: here, __feedback: async (conv, body) => { sent.push(body); return true; } });
    t.eq(mk({ ua: 'iphone' }).T.status('location.get').state, 'no', '沒有接上感知就不能說可以定位');
    T.setTool('location.get', 'auto'); T.setTool('weather.here', 'auto');
    t.eq([T.setting('location.get'), T.setting('weather.here')], ['ask', 'ask'], '設成自動也一樣每次問');
    t.ok(T.noteLines().some((x) => /當地天氣/.test(x)) && T.noteLines().some((x) => /\[\[手機 定位\]\]/.test(x)), '清單裡有');
    let yes = false;
    const go = (mark) => T.propose(Object.assign({ by: 'c1', byName: '小雨', conv: 'v1', authorized: true, ui: { confirm: (o) => { asked.push(o.line); return Promise.resolve(yes); } } }, T.fromMark(mark, '', {})));
    const r1 = await go('定位');
    t.eq([r1.code, calls.length, asked.length], ['declined', 0, 1], '她說不用：完全沒有拿位置');
    t.ok(/不留座標/.test(asked[0]), '確認卡寫清楚不留座標');
    t.ok(!/記下的地方/.test(T.status('location.get').reason), '沒開放常去的地方：只說會知道城市');
    here.sharesPlace = () => true;
    t.ok(/記下的地方.*離家/.test(T.status('location.get').reason), '有開放：同意前就說清楚還會知道什麼');
    yes = true;
    const r2 = await go('定位');
    t.eq([r2.ok, calls[0]], [true, ['loc', 'c1']], '同意了才拿一次');
    t.ok(/台北附近/.test(sent[sent.length - 1].text), 'TA 知道城市');
    t.ok(T.log.every((x) => !/台北|「家」|\d+\.\d/.test(x.text)), '操作紀錄裡沒有城市、地點或座標');
    const r3 = await go('當地天氣');
    t.eq([r3.ok, r3.code], [false, 'denied'], '系統不給位置就照實說');
    T.setTool('location.get', 'off');
    t.ok(!T.noteLines().some((x) => /手機 定位/.test(x)), '關掉就不列');
  }

  t.section('行事曆檔、給模型的清單');
  {
    const ics = L.icsOf({ start: '2026-12-24 19:00', title: '晚餐, 兩人', location: '台北車站', minutes: 90 }, 1796000000000);
    t.ok(/DTSTART:20261224T190000\r\n/.test(ics) && /DTEND:20261224T203000\r\n/.test(ics), '開始與結束時間');
    t.ok(/SUMMARY:晚餐\\, 兩人/.test(ics), '逗號要跳脫');
    const { T } = mk({ ua: 'iphone' });
    t.eq(T.noteLines().some((x) => /手電筒|震動|電量|音量/.test(x)), false, 'iPhone 瀏覽器做不到的工具不會告訴模型');
    t.ok(T.noteLines().some((x) => /裝置資訊/.test(x)), '做得到的才列');
    T.stopAll();
    t.eq(T.noteLines().length, 0, '停止時不給模型任何工具');
  }
};

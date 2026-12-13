// 手機 NEON OS（os/neon/sys/phone.js）：App 登記、通知（上限、去重、關掉）、鬧鐘、備忘錄上限、等一下、計算機、天氣、存檔大小、畫面
module.exports = async function (t) {
  const FILE = 'os/neon/sys/phone.js';
  t.section('原始碼');
  t.lint(FILE);
  const src = t.read(FILE);
  t.ok(!/=>/.test(src.replace(/'[^'\n]*'/g, "''")), '沒有箭頭函式');
  t.ok(!/\b(let|const|class)\s/.test(src.replace(/'[^'\n]*'/g, "''").replace(/\/\/[^\n]*/g, '')), '沒有 let／const／class');
  t.ok(!/^\s*document\./m.test(src.split('(function () {')[0]), '檔案頂層沒有碰 document');

  const mk = async (o) => { const w = t.world(Object.assign({ files: ['os/neon/lib.js', FILE] }, o || {})); await w.flush(); await w.flush(); return w; };
  const cp = (v) => JSON.parse(JSON.stringify(v));

  t.section('載入與保留清單');
  {
    const w = await mk();
    const P = w.window.NeonPhone, W = w.W;
    t.ok(P && P.v === 1, 'window.NeonPhone 存在');
    t.ok(W.sysList().indexOf('phone') >= 0, '用 W.sys 登記成 phone');
    t.ok(W.ui.has('phone.open'), '登記了 phone.open 掛點');
    t.eq(w.warns, [], '載入時沒有警告');
    const spec = ['ANGEL.NET', 'NEON MESSAGE', 'NEON CALL', 'NEON NEWS', 'NEON MAP', 'NEON WALLET', 'NEON BANK', 'NEON SHOP', 'NEON FOOD', 'NEON JOB', 'NEON HOME', 'NEON CALENDAR', 'NEON MUSIC', 'NEON CAMERA', 'NEON ALBUM', 'NEON DIARY', 'NEON CLOSET', 'NEON PET', 'NEON TRANSIT', 'NEON SCHOOL', 'NEON BUSINESS', 'NEON STOCK', 'NEON WEATHER', 'NEON SETTINGS'];
    t.eq(P.APPS.slice(0, 24).map((a) => a.n), spec, '前 24 個就是規格書 18.2 的 24 個 App（照順序）');
    t.eq(P.RESERVED.length, P.APPS.length, 'RESERVED 跟 APPS 一樣長');
    t.eq(new Set(P.RESERVED).size, P.RESERVED.length, '保留的 id 沒有重複');
    t.ok(P.APPS.every((a) => /^[a-z][a-z0-9_.-]{0,23}$/.test(a.id) && a.s && a.by), '每個保留的 App 都有 id、桌面名稱、由誰登記');
    ['wallet', 'bank', 'stock', 'shop', 'news', 'calendar', 'weather', 'idcard', 'saves'].forEach((id) => t.ok(P.RESERVED.indexOf(id) >= 0, '已經寫好的系統用的 id 有保留：' + id));
    t.eq(P.APPS.find((a) => a.id === 'food').by, '（不做）', 'NEON FOOD 標明不做');
    const all = P.apps();
    t.eq(all.length, 40, '桌面上 40 個 App（36 個在頁面、4 個在停靠列）');
    t.eq(all.filter((a) => a.dock).map((a) => a.id), ['msg', 'map', 'wallet', 'settings'], '停靠列');
    t.eq(all.filter((a) => a.page === 1).length, 20, '第 1 頁 20 個（規格的 24 個扣掉停靠列）');
    t.eq(all.filter((a) => a.ok).map((a) => a.id).sort(), ['album', 'calc', 'clock', 'dex', 'life', 'map', 'notes', 'settings', 'weather', 'works'].sort(), '只有 lib.js 的時候：內建的與 NeonLib 的捷徑可以開，其他都是開發中');
    t.ok(all.filter((a) => !a.ok).every((a) => /開發中/.test(a.why)), '開不了的都寫「開發中」');
  }

  t.section('App 登記');
  {
    const w = await mk();
    const P = w.window.NeonPhone, W = w.W;
    let opened = 0;
    t.eq(P.app({ id: 'job', n: 'NEON JOB', icon: '💼', sub: '找工作', open: () => { opened++; }, badge: () => 2, order: 10 }), true, '登記保留的 id');
    let a = P.apps().find((x) => x.id === 'job');
    t.eq([a.ok, a.reg, a.via, a.page, a.badge], [true, true, 'sys', 1, 2], '登記之後可以開、徽章照 badge()');
    t.eq(P.app({ id: 'job', n: 'NEON JOB 2', open: () => { opened += 10; } }), true, '同一個 id 再登記一次＝更新');
    t.eq(P.apps().filter((x) => x.id === 'job').length, 1, '還是只有一個');
    t.eq(P.open('job'), true, 'open(appId) 開得起來');
    t.eq(opened, 10, '用的是最後登記的 open');
    w.ui.closeAll();
    t.eq(P.app({ id: 'food', n: '外賣', open: () => {} }), false, 'NEON FOOD 不接受登記');
    t.eq(P.apps().find((x) => x.id === 'food').ok, false, 'NEON FOOD 還是開發中');
    t.eq(P.open('food'), false, 'NeonPhone.open("food") 打不開');
    t.eq(P.app({ id: 'settings', open: () => {} }), false, '內建的設定不能被換掉');
    t.eq(P.app({ id: 'Bad Id', open: () => {} }), false, 'id 不對');
    t.eq(P.app({ id: 'job' }), false, '沒有 open 函式');
    t.eq(P.app(null), false, '不是物件');
    t.ok(W.problems.some((p) => /手機/.test(p) && /FOOD/.test(p)), '登記錯誤記在 W.problems');
    t.eq(P.app({ id: 'zz.extra', n: '小工具', icon: '🧩', open: () => {}, order: 5 }), true, '清單外的 id 也收');
    a = P.apps().find((x) => x.id === 'zz.extra');
    t.eq([a.ok, a.page, a.s], [true, 2, '小工具'], '清單外的 App 排在後面（第 2 頁還有空位）、用自己的名字');
    for (let i = 0; i < 5; i++) P.app({ id: 'zz.more' + i, open: () => {}, order: 1 });
    t.eq(P.apps().filter((x) => x.page === 3).map((x) => x.id), ['zz.more4', 'zz.extra'], '第 2 頁滿 20 個之後放到第 3 頁（照 order 排：order 1 的在 order 5 的前面）');
    // 系統登記可以蓋過內建的備用畫面（例如天氣）
    t.eq(P.T.resolve('weather').by, 'phone', '沒人登記時天氣用手機內建的');
    P.app({ id: 'weather', n: '天氣', open: () => {} });
    t.eq(P.T.resolve('weather').by, 'sys', '系統登記之後用系統的');
    // 掛點備用：wallet.open 存在時，錢包用掛點打開
    let hooked = null;
    t.eq(P.T.resolve('wallet').ok, false, '沒有掛點時錢包是開發中');
    W.ui.reg('wallet.open', (ctx) => { hooked = ctx; });
    t.eq(P.T.resolve('wallet').by, 'hook', '有 wallet.open 掛點就用掛點');
    t.eq(P.open('wallet'), true, '錢包打得開');
    t.eq(hooked && hooked.src, 'phone', '掛點收到 { src: "phone" }');
    w.ui.closeAll();
    // 出錯的 App 不會弄壞手機
    P.app({ id: 'music', open: () => { throw new Error('boom'); }, badge: () => { throw new Error('boom'); } });
    t.eq(P.open('music'), false, 'App 的 open 丟錯：回傳 false');
    t.ok(w.toasts.some((x) => /打不開/.test(x)), '提示打不開');
    t.eq(P.apps().find((x) => x.id === 'music').badge, 0, 'badge 丟錯當成 0');
    w.ui.closeAll();
  }

  t.section('通知：上限、去重、關掉');
  {
    const w = await mk({ day: 3, min: 600 });
    const P = w.window.NeonPhone, R = P.R;
    t.eq(P.notify({ app: 'clock', text: '第一則', key: 'k1' }), true, '收下');
    t.eq(P.notify({ app: 'clock', text: '第一則（重複）', key: 'k1' }), false, 'key 一樣的只收第一次');
    t.eq(P.notify({ app: 'clock', text: '   ' }), false, '沒有內容不收');
    t.eq(P.notify({ app: 'bank', text: '同一件事' }), true, '沒有 key');
    t.eq(P.notify({ app: 'bank', text: '同一件事' }), false, '同一時間同樣的字只收一次');
    w.setMin(610);
    t.eq(P.notify({ app: 'bank', text: '同一件事' }), true, '時間不一樣就收');
    for (let i = 0; i < 70; i++) P.notify({ app: 'news', text: '新聞 ' + i, key: 'n' + i });
    const x = P.T.store().get();
    t.eq(x.nf.length, 60, '最多 60 則');
    t.eq(x.nf[0].text, '新聞 69', '新的在前面');
    t.eq(P.unread(), 60, '未讀 60');
    t.eq(P.unread('news'), 60, '每個 App 的未讀');
    t.eq(P.apps().find((a) => a.id === 'news').badge, 0, '還沒人登記的 App 不顯示徽章');
    P.notify({ app: 'clock', text: 'x'.repeat(200), key: 'long' });
    t.eq(P.T.store().get().nf[0].text.length, 80, '內容最多 80 字');
    t.eq(P.notify({ app: 'clock', text: '再來一次', key: 'k1' }), false, '舊的 key 被擠出通知列表之後仍然記得');
    R.clearAll(x); P.T.store().save();
    t.eq(P.notify({ app: 'news', text: '新聞 69', key: 'n69' }), false, '清除之後同一個 key 也不再收');
    const y = P.T.store().get(); R.mute(y, 'news', true); P.T.store().save();
    t.eq(P.notify({ app: 'news', text: '關掉了', key: 'm1' }), false, '關掉通知的 App 不收');
    t.eq(P.settings().off, ['news'], 'settings().off 列出關掉的 App');
    t.eq(P.notify({ app: '不合法', text: '系統訊息' }), true, 'app 不對時歸到手機自己');
    t.eq(P.T.store().get().nf[0].app, 'phone', '歸到 phone');
    // 開 App 會把它的通知標成已讀
    P.app({ id: 'bank', open: () => {} });
    P.notify({ app: 'bank', text: '帳單快到期了', key: 'bill1' });
    t.eq(P.unread('bank'), 1, '銀行有未讀');
    t.eq(P.apps().find((a) => a.id === 'bank').badge, 1, '登記了的 App 顯示未讀數');
    P.open('bank');
    t.eq(P.unread('bank'), 0, '開了銀行之後它的通知變已讀');
    w.ui.closeAll();
    // 標題畫面（還沒進城）不收
    w.state.scr = 'title';
    t.eq(P.notify({ app: 'clock', text: '標題畫面' }), false, '還沒進城不收通知');
    t.eq(P.open(), false, '還沒進城打不開');
    t.eq(P.settings(), null, '還沒進城 settings() 是 null');
    t.eq(P.sound(), true, '還沒進城 sound() 當成開');
    w.state.scr = 'city';
  }

  t.section('鬧鐘');
  {
    const w = await mk({ day: 2, min: 470 });
    const P = w.window.NeonPhone, R = P.R, st = P.T.store();
    t.eq(R.nextAt(480, 2 * 1440 + 470), 2 * 1440 + 480, '還沒到：今天');
    t.eq(R.nextAt(480, 2 * 1440 + 480), 3 * 1440 + 480, '剛好是現在：明天');
    t.eq(R.nextAt(420, 2 * 1440 + 470), 3 * 1440 + 420, '已經過了：明天');
    const T = () => w.W.T(w.H.snap());
    let x = st.get();
    t.eq(R.addAlarm(x, 480, '上班', 'day', T()).ok, true, '新增每天 08:00');
    t.eq(R.addAlarm(x, 485, '', 'once', T()).ok, true, '新增只響一次 08:05');
    t.eq(R.addAlarm(x, 1500, '', 'day', T()).ok, false, '時間不對');
    t.eq(R.addAlarm(x, 1200, '晚上', 'day', T()).ok, true, '第 3 個');
    t.eq(R.addAlarm(x, 1300, '', 'day', T()).err, '鬧鐘最多 3 個', '最多 3 個');
    st.save();
    w.fire('tick');
    t.eq(P.unread('clock'), 0, '還沒到時間不響');
    w.setMin(490); w.fire('tick');
    x = st.get();
    t.eq(P.unread('clock'), 2, '時間走過 08:00 和 08:05：響兩個');
    t.ok(x.nf.some((n) => /08:00 的鬧鐘響了：上班/.test(n.text)), '通知寫時間和名稱');
    t.eq(x.al.find((a) => a.hm === 485).on, 0, '只響一次的響完就關掉');
    t.eq(x.al.find((a) => a.hm === 480).at, 3 * 1440 + 480, '每天的排到明天');
    w.fire('tick');
    t.eq(P.unread('clock'), 2, '同一次不會再響');
    // 關掉的不響
    R.setAlarm(x, x.al.find((a) => a.hm === 1200).id, false, T()); st.save();
    w.setMin(1250); w.fire('act');
    t.eq(P.unread('clock'), 2, '關掉的鬧鐘不響');
    // 睡過頭：醒來時響
    w.nextDay();
    t.eq(P.unread('clock'), 2, '睡醒是 07:30：明天 08:00 的鬧鐘還沒到，不會提早響');
    w.setMin(481); w.fire('arrive');
    t.eq(P.unread('clock'), 3, '走到 08:01：響');
    w.setMin(400); // 測試用：倒回去也不會重複
    w.nextDay(); w.nextDay();
    x = st.get();
    t.ok(x.nf.filter((n) => /08:00/.test(n.text)).length >= 2, '跳過好幾天也只補響一次，之後照常');
    // 刪除
    const id = x.al[0].id;
    t.eq(R.delAlarm(x, id).ok, true, '刪除');
    t.eq(R.delAlarm(x, id).ok, false, '刪過的找不到');
    st.save();
    // 「等一下」走過鬧鐘也會響
    const w2 = await mk({ day: 5, min: 600 });
    const P2 = w2.window.NeonPhone, x2 = P2.T.store().get();
    P2.R.addAlarm(x2, 620, '倒垃圾', 'day', w2.W.T(w2.H.snap())); P2.T.store().save();
    P2.open('clock');
    w2.ui.click('等 30 分鐘');
    t.eq(w2.state.min, 630, '等 30 分鐘：時間真的往前');
    t.ok(P2.T.store().get().nf.some((n) => /10:20 的鬧鐘響了：倒垃圾/.test(n.text)), '等的時候走過鬧鐘：響');
    w2.ui.closeAll();
  }

  t.section('等一下（本體的規則）');
  {
    const w = await mk({ day: 4, min: 600, en: 80, food: 70 });
    const P = w.window.NeonPhone;
    t.eq(P.open('clock'), true, '開時鐘');
    t.eq(w.ui.title(), '時鐘', '標題');
    const before = cp(w.state);
    t.ok(w.ui.click('等 1 小時'), '點「等 1 小時」');
    t.eq(w.state.min, 660, '過了 60 分鐘');
    t.ok(w.state.en < before.en && w.state.food < before.food, '精力和飽食照常下降');
    t.eq(w.applied[w.applied.length - 1], { fx: { min: 60 }, src: 'phone' }, '一次 W.apply({ min: 60 })');
    t.ok(w.logs.some((l) => /等了 1 小時/.test(l.t)), '故事面板寫一行');
    w.ui.closeAll();
    w.setMin(1380);
    P.open('clock');
    const rows = w.ui.rows();
    t.eq(rows.filter((r) => /^等 /.test(r.title)).map((r) => r.dis), [false, false, false, true], '23:00：等 2 小時會跨過午夜，不能按');
    t.ok(/太晚了/.test(rows.find((r) => r.title === '等 2 小時').sub), '寫出原因');
    const n0 = w.applied.length;
    t.eq(w.ui.click('等 2 小時'), false, '按不下去');
    t.eq(w.applied.length, n0, '沒有結算');
    w.ui.closeAll();
  }

  t.section('備忘錄');
  {
    const w = await mk();
    const P = w.window.NeonPhone, R = P.R, st = P.T.store(), x = st.get();
    t.eq(R.addNote(x, '  ', 1).ok, false, '空的不存');
    t.eq(R.addNote(x, 'a'.repeat(301), 1).ok, false, '超過 300 字不存');
    t.eq(R.addNote(x, 'a'.repeat(300), 1).ok, true, '剛好 300 字可以');
    for (let i = 1; i < 30; i++) R.addNote(x, '第 ' + i + ' 則', 1 + i);
    t.eq(x.notes.length, 30, '30 則');
    t.eq(R.addNote(x, '第 31 則', 99).err, '備忘錄最多 30 則，先刪掉一些', '最多 30 則');
    const last = x.notes[29];
    t.eq(R.editNote(x, last.id, '改過了', 100).ok, true, '修改');
    t.eq([x.notes[0].id, x.notes[0].t, x.notes[0].u], [last.id, '改過了', 100], '改過的排到最前面');
    t.eq(R.editNote(x, last.id, '', 100).ok, false, '改成空的不行（要用刪除）');
    t.eq(R.delNote(x, last.id).ok, true, '刪除');
    t.eq(x.notes.length, 29, '剩 29 則');
    t.eq(R.delNote(x, 9999).ok, false, '沒有這則');
    t.eq(R.addNote(x, '換行\r\n第二行', 5).ok, true, '可以換行');
    t.eq(x.notes[0].t, '換行\n第二行', '換行統一成 \\n');
    st.save();
    // 畫面：新增、編輯、刪除
    st.reset();
    P.open('notes');
    t.eq(w.ui.title(), '備忘錄', '開備忘錄');
    t.ok(w.ui.click('新增備忘'), '按「新增備忘」');
    let ta = w.ui.top().querySelector('textarea'); ta.value = '星期六去海堤看日落';
    t.ok(w.ui.click('儲存'), '儲存');
    t.eq(st.get().notes.map((n) => n.t), ['星期六去海堤看日落'], '存進去了');
    t.eq(w.ui.title(), '備忘錄', '回到清單');
    t.ok(w.ui.rows().some((r) => r.title === '星期六去海堤看日落'), '清單上看得到');
    w.ui.rows().find((r) => r.title === '星期六去海堤看日落').el.click();
    ta = w.ui.top().querySelector('textarea'); t.eq(ta.value, '星期六去海堤看日落', '編輯畫面帶出原本的內容');
    ta.value = '星期日去海堤看日落'; w.ui.click('儲存');
    t.eq(st.get().notes.map((n) => n.t), ['星期日去海堤看日落'], '改好了');
    w.ui.rows().find((r) => /星期日/.test(r.title)).el.click();
    w.ui.click('刪除');
    t.eq(st.get().notes, [], '刪掉了');
    const w2 = w.reload(); await w2.flush(); await w2.flush();
    t.eq(w2.window.NeonPhone.T.store().get().notes, [], '重新整理之後也是空的');
    w.ui.closeAll();
  }

  t.section('存檔大小（全部放滿的最壞情況）');
  {
    const w = await mk();
    const P = w.window.NeonPhone, R = P.R, st = P.T.store(), x = st.get();
    for (let i = 0; i < 30; i++) R.addNote(x, '"\\'.repeat(150), 1e6 + i);
    for (let i = 0; i < 3; i++) R.addAlarm(x, 600 + i, '"\\"\\"\\"\\"\\"\\', 'day', 1e6);
    P.RESERVED.concat(['zz.a1', 'zz.a2', 'zz.a3', 'zz.a4', 'zz.a5']).forEach((id) => { if (id !== 'news') R.mute(x, id, true); });
    for (let i = 0; i < 200; i++) R.notify(x, { app: 'news', text: '"\\'.repeat(40), key: 'k'.repeat(36) + i }, 1e6 + i);
    t.eq([x.notes.length, x.al.length, x.nf.length, x.keys.length], [30, 3, 60, 80], '全部放滿');
    const n = R.size(x);
    t.ok(n < 40000, '最壞情況 JSON ' + n + ' 字元，小於 40,000');
    t.eq(st.save(), true, '存得進去');
    t.ok(R.size(R.blank()) < 300, '空白的很小');
  }

  t.section('設定與重新整理');
  {
    const w = await mk();
    const P = w.window.NeonPhone;
    t.eq(P.settings(), { theme: 'neon', wall: 'night', size: 'm', sound: true, banner: true, dynamic: false, off: [] }, '預設值');
    P.open('settings');
    t.eq(w.ui.title(), '設定', '開設定');
    t.ok(w.ui.click('淺色'), '主題：淺色');
    t.ok(w.ui.top().className.indexOf('t-light') >= 0, '設定畫面馬上換成淺色');
    const wall = w.ui.top().querySelector('[data-wall="aurora"]'); wall.click();
    t.ok(w.ui.click('大'), '字級：大');
    w.ui.rows().find((r) => r.title === '聲音').el.click();
    t.eq(P.sound(), false, '聲音關掉了');
    t.eq(w.ui.buttons().find((b) => /播放測試音/.test(b.textContent)).disabled, true, '聲音關掉時測試音不能按');
    w.ui.rows().find((r) => r.title === '動態桌布').el.click();
    w.ui.rows().find((r) => r.title === '城市裡的橫幅').el.click();
    t.eq(P.settings(), { theme: 'light', wall: 'aurora', size: 'l', sound: false, banner: false, dynamic: true, off: [] }, '全部改好');
    // 各個 App 的通知
    w.ui.rows().find((r) => r.title === '各個 App 的通知').el.click();
    t.eq(w.ui.title(), '各個 App 的通知', '通知設定');
    t.ok(!w.ui.rows().some((r) => r.title === '外賣'), '外賣不在清單上');
    w.ui.rows().find((r) => r.title === '新聞').el.click();
    t.eq(P.settings().off, ['news'], '新聞的通知關掉了');
    w.ui.close();
    t.ok(w.ui.rows().find((r) => r.title === '各個 App 的通知').sub.indexOf('1 個') >= 0, '回到設定：顯示關掉 1 個');
    // 關於手機：存檔使用量
    w.ui.rows().find((r) => r.title === '關於手機').el.click();
    const txt = w.ui.text();
    t.ok(/NEON OS 1\.0/.test(txt) && /存檔使用量/.test(txt) && /phone/.test(txt), '關於手機列出存檔使用量（含 phone）');
    const sizes = P.R.storeSizes(), ph = sizes.find((z) => z.id === 'phone');
    t.eq(ph && ph.n, JSON.stringify(w.H.ext('phone')).length, '數字就是存檔裡那份資料的 JSON 長度');
    w.ui.closeAll();
    const w2 = w.reload(); await w2.flush(); await w2.flush();
    t.eq(w2.window.NeonPhone.settings(), { theme: 'light', wall: 'aurora', size: 'l', sound: false, banner: false, dynamic: true, off: ['news'] }, '重新整理之後設定還在');
    w2.window.NeonPhone.open();
    const cls = w2.ui.top().className;
    t.ok(/t-light/.test(cls) && /nph-home/.test(cls) && /fs-l/.test(cls) && /nph-wp-dyn/.test(cls), '桌面套用主題、字級、動態桌布');
    w2.ui.closeAll();
    t.eq(P.R.setOpt(P.T.store().get(), 'th', 'pink').ok, false, '不認得的主題不收');
  }

  t.section('桌面、通知中心、行動與掛點');
  {
    const w = await mk({ day: 6, min: 540 });
    const P = w.window.NeonPhone, W = w.W;
    const act = w.acts().find((a) => a.n === '手機');
    t.ok(act && act.sub === '桌面、通知、設定', '城市行動「手機」的副標');
    act.run(); await w.flush(); await w.flush();
    t.eq(w.ui.count(), 1, '按「手機」打開桌面');
    t.eq(P.isOpen(), true, 'isOpen()');
    const top = w.ui.top();
    t.eq(top.querySelectorAll('.nph-page [data-app]').length, 36, '頁面上 36 個圖示');
    t.eq(top.querySelectorAll('.nph-dock [data-app]').length, 4, '停靠列 4 個');
    t.eq(top.querySelector('[data-app="food"]').disabled, true, '外賣是灰的、不能按');
    t.ok(/開發中/.test(top.querySelector('[data-app="food"]').textContent), '外賣寫「開發中」');
    t.eq(top.querySelector('[data-app="clock"]').disabled, false, '時鐘可以按');
    const statusText = top.querySelector('[data-k="status"]').textContent;
    t.ok(/09:00/.test(statusText) && /%/.test(statusText) && /°/.test(statusText), '狀態列有時間、電量、氣溫');
    t.ok(/4月12日 星期六/.test(w.ui.text()), '鎖定畫面的日期照遊戲日曆');
    // 通知與徽章
    P.notify({ app: 'clock', text: '測試通知', key: 't1' });
    t.ok(/1/.test(w.ui.top().querySelector('[data-k="bell"]').textContent), '鈴鐺顯示 1 則未讀（桌面即時重畫）');
    t.eq(w.ui.top().querySelector('[data-app="clock"] .bd').textContent, '1', '時鐘圖示的徽章');
    w.ui.top().querySelector('[data-k="bell"]').click();
    t.eq(w.ui.title(), '通知中心', '打開通知中心');
    t.ok(w.ui.rows().some((r) => r.sub === '測試通知'), '列出通知');
    w.ui.rows().find((r) => r.sub === '測試通知').el.click();
    t.eq(w.ui.title(), '時鐘', '點通知打開那個 App');
    t.eq(P.unread(), 0, '變成已讀');
    t.eq(w.ui.count(), 2, '通知中心關掉，時鐘疊在桌面上');
    // open() 時桌面已經開著：把上面的畫面關掉
    P.open();
    t.eq(w.ui.count(), 1, 'open() 回到桌面');
    P.notify({ app: 'news', text: 'A', key: 'a' }); P.notify({ app: 'news', text: 'B', key: 'b' });
    w.ui.top().querySelector('[data-k="bell"]').click();
    t.ok(w.ui.click('全部清除'), '全部清除');
    t.eq(P.T.store().get().nf, [], '清空了');
    t.ok(/目前沒有新的通知/.test(w.ui.text()), '顯示沒有通知');
    P.close();
    t.eq(w.ui.count(), 0, 'close() 全部關掉');
    t.eq(W.ui.open('phone.open', {}), true, 'phone.open 掛點打開手機');
    t.eq(P.isOpen(), true, '開了');
    P.close();
    // 登記在打開之後：桌面跟著重畫
    P.open();
    t.eq(w.ui.top().querySelector('[data-app="pet"]').disabled, true, '寵物還沒登記');
    P.app({ id: 'pet', open: () => {} }); await w.flush();
    t.eq(w.ui.top().querySelector('[data-app="pet"]').disabled, false, '登記之後桌面重畫、可以按');
    P.close();
  }

  t.section('跟已經寫好的系統接起來（照 W.BOOT 全部載入）');
  {
    const fs = require('fs'), path = require('path');
    const has = (f) => fs.existsSync(path.join(t.root, 'os/neon/sys', f));
    const w = t.world({ boot: true });
    for (let i = 0; i < 12; i++) await w.flush();
    const P = w.window.NeonPhone;
    t.ok(w.W.isReady(), '全部載完');
    const regd = P.apps().filter((a) => a.via === 'sys').map((a) => a.id);
    const want = { 'money.js': ['wallet', 'bank', 'stock'], 'mall.js': ['shop'], 'news.js': ['news', 'calendar', 'weather'], 'start.js': ['idcard', 'saves'], 'npc.js': ['contacts'] };
    Object.keys(want).forEach((f) => { if (has(f)) t.eq(want[f].filter((id) => regd.indexOf(id) < 0), [], f + ' 登記到保留的 id：' + want[f].join('、')); });
    t.eq(regd.filter((id) => P.RESERVED.indexOf(id) < 0), [], '系統登記的 App 都在保留清單裡（沒有多出一個重複的圖示）');
    t.eq(P.apps().find((a) => a.id === 'food').ok, false, '全部載入之後外賣仍然是開發中');
    ['wallet', 'shop', 'news', 'weather'].forEach((id) => { if (regd.indexOf(id) < 0) return; w.ui.closeAll(); t.eq(P.open(id), true, '開得起來：' + id); t.ok(w.ui.count() >= 2, id + ' 的畫面疊在桌面上'); });
    w.ui.closeAll();
    t.eq(P.notify({ app: 'message', text: '別名', key: 'alias1' }), true, '別名 message');
    t.eq(P.T.store().get().nf[0].app, 'msg', 'message 歸到 msg（NEON MESSAGE）');
    t.eq(w.errors, [], '沒有 console.error');
  }

  t.section('事件：不認得的種類一律略過');
  {
    const w = await mk();
    const P = w.window.NeonPhone, snap = w.H.snap();
    let threw = false;
    try { P.T.on('apply', snap, { src: 'x', fx: { coin: 1 } }); P.T.on('weird', snap, {}); P.T.on('job.hired', snap, null); P.T.on(undefined, null, null); } catch (e) { threw = true; }
    t.eq(threw, false, '各種事件都不會出錯');
    w.fire('apply', { src: 'test', fx: {} });
    t.eq(w.warns.filter((x) => /手機/.test(x)), [], '本體的 apply 事件沒有警告');
  }

  t.section('計算機');
  {
    const R = (await mk()).window.NeonPhone.R;
    const run = (keys) => { let s = R.calc0(); keys.split(' ').forEach((k) => { s = R.calcKey(s, k); }); return s.d; };
    t.eq(run('1 2 + 7 ='), '19', '12 + 7 = 19');
    t.eq(run('1 2 + 7 × 2 ='), '38', '依按的順序算（跟一般計算機一樣）');
    t.eq(run('0 . 1 + 0 . 2 ='), '0.3', '0.1 + 0.2 = 0.3');
    t.eq(run('1 ÷ 0 ='), '錯誤', '除以 0');
    t.eq(run('1 ÷ 0 = 5'), '5', '錯誤之後重新開始');
    t.eq(run('9 ⌫ 8'), '8', '退格');
    t.eq(run('5 ±'), '-5', '正負號');
    t.eq(run('5 0 %'), '0.5', '百分比');
    t.eq(run('1 0 − 3 = ='), '7', '多按一次等號不會亂算');
    t.eq(run('C'), '0', '清除');
  }

  t.section('天氣');
  {
    const w = await mk({ day: 9 });
    const R = w.window.NeonPhone.R;
    let same = 0;
    for (let d = 1; d <= 60; d++) if (R.wxOf(d) === t.fake.wxOf(d)) same++;
    t.eq(same, 60, '跟本體同一個算法（60 天都一樣）');
    const a = R.forecast(9, 5, 'rain'), b = R.forecast(9, 5, 'rain');
    t.eq(a.length, 6, '今天＋5 天');
    t.eq(a, b, '同一天算出來每次一樣');
    t.eq(a[0].k, 'rain', '今天用本體實際的天氣');
    t.ok(a.every((d) => d.lo < d.hi && d.rain >= 0 && d.rain <= 100), '氣溫與降雨機率合理');
    w.window.NeonPhone.open('weather');
    t.ok(/預報/.test(w.ui.text()) && w.ui.top().querySelectorAll('[data-k="forecast"] .nph-line').length === 5, '天氣 App 寫明是預報、列 5 天');
    w.ui.closeAll();
  }

  t.section('地圖');
  {
    const w = await mk({ dist: 'core', loc: '霓虹國際百貨' });
    const W = w.W;
    W.pack('zz-test', { venues: [{ id: 'core.zzshop', dist: 'core', near: ['霓虹國際百貨'], name: '測試小舖', cat: '購物', hours: [10, 22], objs: [{ code: 'NC-ZZ-001', name: '貨架', type: 'goods', sprite: 'shelf', actions: [{ id: 'look', label: '看看', min: 1 }] }] }, { id: 'core.zzcafe', dist: 'core', near: ['空橋咖啡'], name: '測試咖啡', cat: '餐飲', objs: [{ code: 'NC-ZZ-002', name: '吧台', type: 'device', sprite: 'counter', actions: [{ id: 'look', label: '看看', min: 1 }] }] }] });
    const P = w.window.NeonPhone;
    P.open('map');
    t.eq(w.ui.title(), '地圖', '開地圖');
    t.ok(w.ui.rows().some((r) => r.title === '測試小舖'), '這一帶的場所可以點');
    t.ok(!w.ui.rows().some((r) => r.title === '測試咖啡'), '同一區別的地點的場所只列資訊、不能點');
    t.ok(/測試咖啡/.test(w.ui.text()), '但看得到');
    t.eq(w.ui.top().querySelectorAll('[data-k="dists"] .nph-line').length, 6, '六個區');
    t.ok(/你在這裡/.test(w.ui.text()), '標出目前這一區');
    let opened = null; W.open = (id) => { opened = id; return Promise.resolve(); };
    w.ui.rows().find((r) => r.title === '測試小舖').el.click();
    t.eq(opened, 'core.zzshop', '點場所：W.open(場所 id)');
    t.eq(w.ui.count(), 0, '手機先收起來');
  }
};

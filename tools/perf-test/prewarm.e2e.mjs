// 閒置預載聊天（warmth-os.js「閒置預載」）的行為：
// 1. 性能設定關掉預載、裝置記憶體太小：都不預載。
// 2. 還在操作就一直等；停手之後才載。載好放進 warm，看不到、點不到，主畫面照常能點。
// 3. 之後點開聊天，直接用那份（算重開），聊天真的能用。
// 4. 載到一半就點開：同一份文件接手，不會再建第二份。
// 5. warm 滿了：還沒打開過的預載先讓位，使用者自己關掉的 App 留著。
// 6. 預載只建畫面：不讀名單、不寫資料庫也不寫設定（不然雲端存檔會以為這台有新變更）；打開之後才讀。
// 7. 這台開了雲端存檔但還沒安定（還沒登入好、等使用者選用哪一份、有變更沒傳）：不預載；同步完才載。
// 8. 手機的多工切換器：預載、還沒打開過的聊天不是「最近用過的 App」（不列、不算數目）；工作區裡有聊天才算進去，
//    工作區要把 App 放進背景而位置不夠時，預載的那份先讓位。
// 量測（快多少、花多少記憶體）在 tools/perf-test/prewarm.mjs。
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

async function boot({memory = 8, preload = true, slowChat = 0, cloud = false} = {}) {
  const made = await localBrowser({width: 390, height: 844});
  const {page, base} = made;
  const errors = [];
  page.on('pageerror', error => errors.push(String(error)));
  await page.addInitScript(({memory, preload, cloud}) => {
    if (window !== top) return;
    Object.defineProperty(window, 'YOWEN_AUTH_CONFIG', {get: () => ({}), set() {}});
    Object.defineProperty(navigator, 'deviceMemory', {value: memory});
    Object.defineProperty(navigator, 'connection', {value: null});
    sessionStorage.setItem('warmth.intro.session', '1');
    localStorage.setItem('warmth.fluid.v1', JSON.stringify({mode: 'fast', preload}));
    if (cloud) localStorage.setItem('warmth.cloud.on', 'u_test');
    for (const [key, value] of Object.entries({'warmth.intro.v2': '1', 'warmth.intro.seen': '1', 'warmth.beta.welcome.v1': '1',
      'warmth.guide.offer.v1': '1', 'warmth.create.auto': 'off', yowen_session: JSON.stringify({id: 'u_test', login: 'tester', nick: '測試'})})) localStorage.setItem(key, value);
  }, {memory, preload, cloud});
  if (slowChat) {
    await page.route('**/Main.dc.html*', async route => { await new Promise(resolve => setTimeout(resolve, slowChat)); await route.continue(); });
  }
  await page.goto(base + '/index.html?from=intro', {waitUntil: 'domcontentloaded'});
  await page.waitForFunction(() => window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible, null, {timeout: 60000});
  return {...made, errors, close: async () => { await made.browser.close(); made.srv.close(); }};
}
const state = page => page.evaluate(() => {
  const chat = [...document.querySelectorAll('.wos-win[data-page="Main"]')];
  const home = document.querySelector('.wos-win.top'), box = home.getBoundingClientRect();
  const hit = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
  return {prewarmed: WarmthOS.prewarmed, depth: WarmthOS.depth, chats: chat.length,
    chat: chat.map(el => ({cls: [...el.classList].filter(c => ['hid', 'pre', 'warm', 'top', 'ready'].includes(c)).sort().join(' '), inert: el.inert,
      shown: getComputedStyle(el).display !== 'none' && getComputedStyle(el).visibility !== 'hidden'})),
    homeHit: !!hit && home.contains(hit), warm: [...document.querySelectorAll('.wos-win.warm')].map(el => el.dataset.page).sort()};
});
const hist = page => page.evaluate(() => { const h = WarmthMonitor.snapshot('session').hist; return {warm: h['open-warm']?.n || 0, fresh: h['open-new']?.n || 0}; });
const settle = page => page.waitForFunction(() => !document.querySelector('.wos-moving'), null, {timeout: 15000});
// 放幾個角色和對話（直接寫資料庫，不經過會通知各畫面的 API）。
const seedRoles = (page, names) => page.evaluate(async names => {
  const a = YWVecMemApp, {db} = a, now = a.now().getTime();
  db.tx(() => names.forEach((name, i) => {
    db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)", 'pw_' + i, name, JSON.stringify({proactiveOff: true}), now, now);
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)", 'pwc_' + i, JSON.stringify(['pw_' + i]), now - i, now, now - 864e5);
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text','嗨',?)", 'pwm_' + i, 'pwc_' + i, 'pw_' + i, now - 6e4 - i);
  }));
  await __yuwenLocal.flush();
}, names);
// 聊天視窗現在的名單（還沒讀就是空的）。
const roster = page => page.evaluate(() => {
  const frame = [...document.querySelectorAll('iframe')].find(f => f.src.includes('Main.dc.html'));
  return Object.values(frame?.contentWindow?.WOS?.instance()?.__live?.charOf || {}).map(ch => ch.name).sort();
});
// 讀名單會連帶寫到的地方：角色狀態、關係列、預設表情、一起聽的對照表。
const touched = page => page.evaluate(() => {
  const n = table => YWVecMemApp.db.get(`SELECT count(*) n FROM ${table} WHERE substr(character_id, 1, 3) = 'pw_'`).n;
  return {state: n('char_state'), relationship: n('relationship'), stickers: n('stickers_ai'), listen: localStorage.getItem('warmth.listen.cids')};
});
async function openClose(page, file, name) {
  await page.evaluate(file => WarmthOS.nav(file), file);
  await page.waitForFunction(name => document.querySelector(`.wos-win.top.ready[data-page="${name}"]`), name, {timeout: 20000});
  await settle(page);
  await page.evaluate(() => WarmthOS.home());
  await page.waitForFunction(name => WarmthOS.depth === 0 && document.querySelector(`.wos-win.warm[data-page="${name}"]`), name, {timeout: 20000});
  await settle(page);
}

// 1a. 設定關掉預載
{
  const t = await boot({preload: false});
  try {
    assert.equal(await t.page.evaluate(() => WarmthFluid.policy.preload), false);
    await t.page.waitForTimeout(4500);
    const s = await state(t.page);
    assert.equal(s.prewarmed, 0);
    assert.equal(s.chats, 0, '關掉預載時不能偷偷建聊天文件');
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 性能設定關掉預載：不建聊天文件');
}
// 1b. 記憶體太小的裝置
{
  const t = await boot({memory: 2});
  try {
    await t.page.waitForTimeout(4500);
    const s = await state(t.page);
    assert.equal(s.prewarmed, 0);
    assert.equal(s.chats, 0, '2 GB 裝置不預載');
  } finally { await t.close(); }
  console.log('✓ 記憶體不到 4 GB：不預載');
}
// 2、3. 停手才載；載好之後看不到、點不到；點開直接用
{
  const t = await boot();
  try {
    const {page} = t;
    assert.equal(await page.evaluate(() => WarmthFluid.policy.preload), true);
    // 一直有操作：每 400 毫秒一次，持續 4 秒，這段時間不能開始載。
    for (let i = 0; i < 10; i++) {
      await page.evaluate(() => window.dispatchEvent(new Event('pointerdown')));
      await page.waitForTimeout(400);
    }
    let s = await state(page);
    assert.equal(s.chats, 0, '還在操作時不能開始預載');
    assert.equal(s.prewarmed, 0);
    await page.waitForFunction(() => WarmthOS.prewarmed === 1, null, {timeout: 30000});
    s = await state(page);
    assert.equal(s.chats, 1);
    assert.equal(s.chat[0].cls, 'hid ready warm', '預載好的聊天放在 warm');
    assert.equal(s.chat[0].inert, true);
    assert.equal(s.chat[0].shown, false);
    assert.equal(s.depth, 0, '預載不算開著的視窗');
    assert.equal(s.homeHit, true, '主畫面照常能點');
    assert.deepEqual(await hist(page), {warm: 0, fresh: 0}, '預載不算一次開啟');
    // 不會重複載：再等一輪也只有一份。
    await page.waitForTimeout(3500);
    s = await state(page);
    assert.equal(s.prewarmed, 1);
    assert.equal(s.chats, 1);
    // 點開：用的是預載那份。
    await page.evaluate(() => WarmthOS.nav('Main.dc.html'));
    await page.waitForFunction(() => document.querySelector('.wos-win.top.ready[data-page="Main"]') && WarmthMonitor.snapshot('session').hist['open-warm']?.n === 1, null, {timeout: 20000});
    s = await state(page);
    assert.equal(s.chats, 1, '沒有另外再建一份');
    assert.equal(s.chat[0].inert, false);
    assert.equal(s.chat[0].shown, true);
    assert.deepEqual(await hist(page), {warm: 1, fresh: 0});
    const frame = page.frames().find(f => f.url().includes('/Main.dc.html'));
    await frame.waitForFunction(() => !!window.WOS?.instance?.(), null, {timeout: 20000});
    await settle(page);
    // 回主畫面再開：仍然是同一份（跟平常關掉再開一樣）。
    await page.evaluate(() => WarmthOS.home());
    await page.waitForFunction(() => WarmthOS.depth === 0, null, {timeout: 20000});
    await settle(page);
    await page.evaluate(() => WarmthOS.nav('Main.dc.html'));
    await page.waitForFunction(() => WarmthMonitor.snapshot('session').hist['open-warm']?.n === 2, null, {timeout: 20000});
    assert.equal((await state(page)).chats, 1);
    assert.equal(await page.evaluate(() => WarmthOS.prewarmed), 1);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 停手之後才預載；放在背景看不到也點不到；點開直接用同一份');
}
// 4. 載到一半就點開
{
  const t = await boot({slowChat: 1500});
  try {
    const {page} = t;
    await seedRoles(page, ['半路甲']);
    await page.waitForFunction(() => document.querySelector('.wos-win.pre[data-page="Main"]'), null, {timeout: 30000});
    let s = await state(page);
    assert.equal(s.chat[0].cls, 'hid pre');
    assert.equal(s.prewarmed, 0);
    await page.evaluate(() => WarmthOS.nav('Main.dc.html'));
    await page.waitForFunction(() => document.querySelector('.wos-win.top.ready[data-page="Main"]') && WarmthMonitor.snapshot('session').hist['open-new']?.n === 1, null, {timeout: 30000});
    await settle(page);
    s = await state(page);
    assert.equal(s.chats, 1, '載到一半被點開：同一份文件接手');
    assert.equal(s.chat[0].inert, false);
    assert.equal(s.chat[0].shown, true);
    assert.equal(s.depth, 1);
    assert.equal(s.prewarmed, 0, '被接手的不算預載完成');
    const frames = page.frames().filter(f => f.url().includes('/Main.dc.html'));
    assert.equal(frames.length, 1);
    await frames[0].waitForFunction(() => !!window.WOS?.instance?.(), null, {timeout: 20000});
    // 被接手的那份要照平常讀名單（不能還停在「預載中先不讀」）。
    await page.waitForFunction(() => [...document.querySelectorAll('iframe')].some(f => f.src.includes('Main.dc.html') &&
      Object.values(f.contentWindow?.WOS?.instance()?.__live?.charOf || {}).some(ch => ch.name === '半路甲')), null, {timeout: 10000});
    // 回主畫面：這份照平常的路留在 warm，不會又預載一份。
    await page.evaluate(() => WarmthOS.home());
    await page.waitForFunction(() => WarmthOS.depth === 0 && document.querySelector('.wos-win.warm[data-page="Main"]'), null, {timeout: 20000});
    await page.waitForTimeout(3500);
    s = await state(page);
    assert.equal(s.chats, 1);
    assert.equal(s.prewarmed, 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 預載到一半就點開：同一份文件接手，沒有第二份');
}
// 5. warm 滿了：預載先讓位
{
  const t = await boot({memory: 4});   // 4 GB：warm 最多 3 個
  try {
    const {page} = t;
    await openClose(page, 'Notes.dc.html', 'Notes');
    await openClose(page, 'Clock.dc.html', 'Clock');
    await page.waitForFunction(() => WarmthOS.prewarmed === 1, null, {timeout: 30000});
    assert.deepEqual((await state(page)).warm, ['Clock', 'Main', 'Notes']);
    await openClose(page, 'Album.html', 'Album');
    let s = await state(page);
    assert.deepEqual(s.warm, ['Album', 'Clock', 'Notes'], '預載的聊天先讓位，使用者關掉的 App 都留著');
    // warm 滿著的時候不再預載。
    await page.waitForTimeout(4500);
    s = await state(page);
    assert.equal(s.prewarmed, 1);
    assert.equal(s.chats, 0);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ warm 滿了：還沒打開過的預載先讓位，滿著時不再預載');
}
// 6. 預載只建畫面、不讀寫資料；打開才讀
{
  const t = await boot();
  try {
    const {page} = t;
    await seedRoles(page, ['預載甲', '預載乙']);
    const before = await touched(page);
    assert.deepEqual(before, {state: 0, relationship: 0, stickers: 0, listen: null});
    await page.waitForFunction(() => WarmthOS.prewarmed === 1, null, {timeout: 30000});
    // 以前預載會照打開聊天那樣讀名單，3 秒內這幾個地方就會被寫到。
    await page.waitForTimeout(3000);
    assert.deepEqual(await touched(page), before, '預載期間不能寫資料庫或設定');
    assert.deepEqual(await roster(page), [], '預載期間不讀名單');
    // 預載之後才有的通知（例如背景建好新角色）也不會讓它偷偷去讀。
    await page.evaluate(async () => {
      const res = await fetch('/api/characters', {method: 'POST', headers: {'content-type': 'application/json'}, body: JSON.stringify({name: '預載丙', data: {age: 26, relation: '朋友'}})});
      if (!res.ok) throw Error('角色建立失敗');
    });
    await page.waitForTimeout(1500);
    assert.deepEqual(await roster(page), [], '還沒打開就不讀');
    assert.equal((await touched(page)).listen, null);
    // 打開：用預載那份，這時才讀，三個角色都在。
    await page.evaluate(() => WarmthOS.nav('Main.dc.html'));
    await page.waitForFunction(() => document.querySelector('.wos-win.top.ready[data-page="Main"]'), null, {timeout: 20000});
    await page.waitForFunction(() => [...document.querySelectorAll('iframe')].some(f => f.src.includes('Main.dc.html') &&
      Object.keys(f.contentWindow?.WOS?.instance()?.__live?.charOf || {}).length >= 3), null, {timeout: 10000});
    assert.deepEqual(await roster(page), ['預載丙', '預載乙', '預載甲'].sort());
    assert.deepEqual(await hist(page), {warm: 1, fresh: 0}, '打開的是預載那份');
    assert.equal((await state(page)).chats, 1);
    await page.waitForFunction(() => localStorage.getItem('warmth.listen.cids') !== null, null, {timeout: 10000});
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 預載只建畫面，不讀名單也不寫資料；打開之後才讀');
}
// 7. 雲端存檔還沒安定就不預載
{
  const t = await boot({cloud: true});
  try {
    const {page} = t;
    // 開了雲端存檔，但這個測試環境沒有登入：存檔還沒準備好。
    assert.notEqual(await page.evaluate(() => window.YWCloud?.status?.().on), true);
    await page.waitForTimeout(4500);
    let s = await state(page);
    assert.equal(s.chats, 0, '雲端存檔還沒準備好時不預載');
    // 換成各種還沒安定的狀態，每一種都等一輪。
    const cloudIs = status => page.evaluate(status => {
      window.YWCloud = {status: () => status};
      window.dispatchEvent(new CustomEvent('yw-cloud-change', {detail: status}));
    }, status);
    for (const status of [{on: true, state: 'wait', at: 1}, {on: true, state: 'pending', at: 1}, {on: true, state: 'syncing', at: 1}, {on: true, state: 'error', at: 1}, {on: true, state: 'idle', at: null}]) {
      await cloudIs(status);
      await page.waitForTimeout(3500);
      s = await state(page);
      assert.equal(s.chats, 0, '雲端存檔狀態 ' + JSON.stringify(status) + ' 時不預載');
      assert.equal(s.prewarmed, 0);
    }
    // 同步完成、這台有同步紀錄：開始預載。
    await cloudIs({on: true, state: 'idle', at: 1});
    await page.waitForFunction(() => WarmthOS.prewarmed === 1, null, {timeout: 30000});
    assert.equal((await state(page)).chats, 1);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 雲端存檔還沒安定（沒登入好、等選擇、有變更沒傳、同步中、同步失敗、還沒同步過）不預載；同步完才載');
}

// 8. 手機的多工切換器（寬度 <640）：預載、還沒打開過的聊天不是「最近用過的 App」
const switcher = page => page.locator('dialog.wos-sw');
const cards = page => page.locator('dialog.wos-sw .wos-sw-card').evaluateAll(els => els.map(c => c.dataset.page + ':' + c.dataset.state).sort());
const openSwitcher = async page => { assert.equal(await page.evaluate(() => WarmthOS.switcher()), true); await switcher(page).waitFor(); };
const closeSwitcher = async page => { await page.keyboard.press('Escape'); await switcher(page).waitFor({state: 'detached'}); };
// 最上面那個視窗的「最近」小鍵寫的數目；沒顯示就是空字串。
const chip = page => page.evaluate(() => { const c = document.querySelector('.wos-win.top .wos-recents'); return !c || c.hidden ? '' : c.querySelector('b').textContent; });
const workspace = (page, name, pages) => page.evaluate(([name, pages]) => localStorage.setItem('warmth.local.workspace.u_test.' + name,
  JSON.stringify({items: pages.map(page => ({page})), mode: 'cols', active: pages[0]})), [name, pages]);
async function openWorkspace(page, name, front) {
  await openSwitcher(page);
  await page.locator(`dialog.wos-sw [data-workspace="${name}"]`).click();
  await switcher(page).waitFor({state: 'detached'});
  await page.waitForFunction(front => document.querySelector(`.wos-win.top.ready[data-page="${front}"]`), front, {timeout: 20000});
  await settle(page);
}
{
  const t = await boot();
  try {
    const {page} = t;
    await seedRoles(page, ['切換甲', '切換乙']);
    await page.waitForFunction(() => WarmthOS.prewarmed === 1, null, {timeout: 30000});
    await page.evaluate(() => WarmthOS.nav('Notes.dc.html'));
    await page.waitForFunction(() => document.querySelector('.wos-win.top.ready[data-page="Notes"]'), null, {timeout: 20000});
    await settle(page);
    assert.deepEqual((await state(page)).warm, ['Main'], '預載的聊天還在背景');
    await page.waitForTimeout(200);   // 小鍵的數目排在下一個微任務才更新
    assert.equal(await chip(page), '', '只開過備忘錄：預載的聊天不算，「最近」小鍵不出現');
    await openSwitcher(page);
    assert.deepEqual(await cards(page), ['Notes:current'], '切換器不列還沒打開過的預載聊天');
    await closeSwitcher(page);
    // 工作區裡剛好有聊天：預載的那份從這裡起算背景保留的 App，切換器看得到；切過去才讀名單。
    await workspace(page, '寫作', ['Notes', 'Main']);
    await openWorkspace(page, '寫作', 'Notes');
    await page.waitForFunction(() => { const c = document.querySelector('.wos-win.top .wos-recents'); return c && !c.hidden && c.querySelector('b').textContent === '2'; }, null, {timeout: 10000});
    assert.deepEqual(await roster(page), [], '還在背景：名單還沒讀');
    assert.deepEqual(await touched(page), {state: 0, relationship: 0, stickers: 0, listen: null}, '還在背景：沒有寫資料');
    assert.equal((await state(page)).chats, 1, '用的是預載那份，沒有另外再建');
    await openSwitcher(page);
    assert.deepEqual(await cards(page), ['Main:warm', 'Notes:current']);
    await page.locator('dialog.wos-sw [data-page="Main"] .wos-sw-open').click();
    await switcher(page).waitFor({state: 'detached'});
    await page.waitForFunction(() => document.querySelector('.wos-win.top.ready[data-page="Main"]'), null, {timeout: 20000});
    await page.waitForFunction(() => [...document.querySelectorAll('iframe')].some(f => f.src.includes('Main.dc.html') &&
      Object.keys(f.contentWindow?.WOS?.instance()?.__live?.charOf || {}).length >= 2), null, {timeout: 10000});
    assert.deepEqual(await roster(page), ['切換甲', '切換乙'].sort(), '從切換器切過去：這時才讀名單');
    assert.equal((await state(page)).chats, 1);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 手機多工切換器：預載、沒打開過的聊天不列也不算數目；工作區裡有聊天才算，切過去才讀名單');
}
{
  const t = await boot({memory: 4});   // 4 GB：warm 最多 3 個
  try {
    const {page} = t;
    await openClose(page, 'Notes.dc.html', 'Notes');
    await openClose(page, 'Clock.dc.html', 'Clock');
    await page.waitForFunction(() => WarmthOS.prewarmed === 1, null, {timeout: 30000});
    assert.deepEqual((await state(page)).warm, ['Clock', 'Main', 'Notes'], '背景保留已經滿了，其中一個是預載的聊天');
    await workspace(page, '看圖', ['Album', 'WorldBook']);
    await openWorkspace(page, '看圖', 'Album');
    // 世界書要放進背景，位置滿了：收掉沒打開過的預載聊天，使用者自己關掉的備忘錄和時鐘留著。
    await page.waitForFunction(() => document.querySelector('.wos-win.warm[data-page="WorldBook"]'), null, {timeout: 20000});
    assert.deepEqual((await state(page)).warm, ['Clock', 'Notes', 'WorldBook']);
    assert.equal((await state(page)).chats, 0);
    await openSwitcher(page);
    assert.deepEqual(await cards(page), ['Album:current', 'Clock:warm', 'Notes:warm', 'WorldBook:warm']);
    await closeSwitcher(page);
    assert.deepEqual(t.errors, []);
  } finally { await t.close(); }
  console.log('✓ 手機工作區要把 App 放進背景而位置滿了：預載的聊天先讓位');
}

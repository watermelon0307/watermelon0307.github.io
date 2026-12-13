// 新霓市・商城與隨身裝備（os/neon/sys/mall.js、os/neon/w/carry.js）瀏覽器端到端測試
// 用法（在 repo 根目錄）：NEON_SHOTS=<截圖資料夾> node tools/neon-test/mall.e2e.mjs
// 真的點：線上商城（選分類→商品→數量→購物車→結帳→收據→隔天到貨）、試衣間（試穿→換上→存穿搭）、禮物包裝（選禮物→包裝紙→緞帶→卡片→自己寫留言→包起來→拆開）、
//         二手出售（賣給店家、上架寄賣→睡兩晚成交、回收）、隨身裝備（領基本配備、換上、帶在身上、使用、修理）；每一段都重新整理確認進度還在，帳本有紀錄，沒有頁面錯誤。
// 有場所畫面（NeonVenue）時從「隨身小舖」的物件走進去（跟玩家一樣）；沒有的話直接開掛點。手機那一邊用不帶場所的掛點。
import { openCity, checks, clickRow, clickBtn, clickChip, rows, sheetText, sheetTitle, sheetCount, closeAll, snap, apply, reload, shot } from './lib.mjs';

const T = checks('商城與隨身裝備');
const env = await openCity({ age: 24, coin: 20000, quiet: true, seed: { inv: { 'gift.plush': 2, 'carry.camera': 1, 'daily.shampoo': 3, 'carry.headphones': 1, 'carry.umbrella': 1 } } });
const { page } = env;
const wait = (ms) => page.waitForTimeout(ms);
const top = () => page.locator('.nui-ov').last();
const K = (k, i) => top().locator('[data-k="' + k + '"]').nth(i || 0);
const tapK = async (k, i) => { const b = K(k, i); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(300); };
const store = (id) => page.evaluate((i) => JSON.parse(JSON.stringify(window.NeonWorld.store(i).get())), id);
const led = () => page.evaluate(() => window.NeonWorld.ledger()[0] || {});
const inv = async (id) => (await snap(page)).inv[id] || 0;
const kind = () => page.evaluate(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); return a.length ? a[a.length - 1].getAttribute('data-nm') || '' : ''; });
const openHook = async (hook, ctx) => { const ok = await page.evaluate(([h, c]) => window.NeonWorld.ui.open(h, c || {}), [hook, ctx || {}]); await wait(400); return ok; };
// 最上層畫面：太小的按鈕（< 44px）與左右超出畫面的元素
const layout = () => page.evaluate(() => {
  const a = document.querySelectorAll('.nui-ov .nui-sh'); if (!a.length) return { small: ['沒有畫面'], wide: [] };
  const sh = a[a.length - 1], small = [], wide = [];
  sh.querySelectorAll('button').forEach((b) => { const r = b.getBoundingClientRect(); if (!r.width || b.classList.contains('nui-x')) return; if (r.height < 43.5 || r.width < 43.5) small.push((b.textContent || '').trim().slice(0, 12) + ' ' + Math.round(r.width) + '×' + Math.round(r.height)); });
  sh.querySelectorAll('*').forEach((e) => { const r = e.getBoundingClientRect(); if (r.width && (r.right > window.innerWidth + 1 || r.left < -1)) wide.push(e.tagName + '.' + String(e.className).slice(0, 20)); });
  return { small: small.slice(0, 5), wide: wide.slice(0, 5) };
});
const looksOk = async (name) => { const L = await layout(); T.eq(L, { small: [], wide: [] }, name + '：按鈕都夠大（≥44px）、沒有超出畫面'); };
const sleepOnce = async () => {
  const d = (await snap(page)).day;
  await page.evaluate(() => { window.NeonUI.closeAll(); return window.NeonHost.sleep(); });
  await page.waitForFunction((d0) => window.NeonHost.snap().day === d0 + 1 && !window.NeonHost.busy(), d, { timeout: 20000 });
  await wait(800);
};
// 從隨身小舖的物件走進掛點（有場所畫面時真的點：場所 → 房間 → 物件 → 行動）；回傳 'venue' 或 'hook'
const HAS_VENUE = await page.evaluate(() => !!(window.NeonVenue && typeof window.NeonVenue.open === 'function' && typeof window.NeonVenue.view === 'function'));
async function viaShop(code, room, act, hook, arg) {
  await closeAll(page);
  if (HAS_VENUE) {
    const s = await snap(page);
    if (s.min < 8 * 60 + 5) await apply(page, { min: 8 * 60 + 5 - s.min });   // 店 08:00 開
    await page.evaluate(() => { window.NeonVenue.view('list'); return window.NeonWorld.open('carry.shop'); });
    await wait(700);
    if ((await sheetTitle(page)) === '隨身小舖') {
      const tab = top().locator('[data-room="' + room + '"]');
      if (await tab.count()) { await tab.first().click(); await wait(300); }
      const obj = top().locator('button[data-obj="' + code + '"]');
      if (await obj.count()) {
        await obj.first().scrollIntoViewIfNeeded(); await obj.first().click(); await wait(400);
        const a = top().locator('[data-act="' + act + '"]');
        if (await a.count() && !(await a.first().isDisabled())) { await a.first().scrollIntoViewIfNeeded(); await a.first().click(); await wait(500); if (await kind()) return 'venue'; }
      }
    }
    await closeAll(page);
  }
  await openHook(hook, { venue: 'carry.shop', arg: arg || null });
  return 'hook';
}
const viaOk = (how, name) => T.ok(HAS_VENUE ? how === 'venue' : how === 'hook', name + (HAS_VENUE ? '：從隨身小舖的物件走進來（場所 → 物件 → 行動）' : '：場所畫面還沒有，直接開掛點'));

try {
  // ------------------------------------------------------------------
  T.section('載入');
  const boot = await page.evaluate(() => ({ mall: !!(window.NeonMall && window.NeonMall.v), carry: !!(window.NeonCarry && window.NeonCarry.v), hooks: ['mall.open', 'mall.sell', 'gift.wrap', 'fit.room', 'gear.open'].map((h) => window.NeonWorld.ui.has(h)), shop: !!window.NeonWorld.venue('carry.shop'), problems: window.NeonWorld.problems.filter((p) => /carry|mall|CR-SH/.test(p)), phone: !!window.NeonPhone, venue: !!window.NeonVenue }));
  T.ok(boot.mall && boot.carry && boot.shop, '商城、隨身物品資料包、隨身小舖都載入了');
  T.eq(boot.hooks, [true, true, true, true, true], '五個掛點都在');
  T.eq(boot.problems, [], '登記沒有問題');
  T.eq(env.missing.filter((p) => /sys\/mall\.js|w\/carry\.js/.test(p)), [], '自己的檔案都載得到');
  const s0 = await snap(page);
  T.eq([s0.coin, s0.inv['carry.camera']], [20000, 1], '起始：20,000 霓幣、背包裡有相機');
  T.ok((await page.evaluate(() => window.NeonWorld.here().some((v) => v.id === 'carry.shop'))) || s0.atHome, '這一帶看得到隨身小舖（在家除外）');

  // ------------------------------------------------------------------
  T.section('線上商城（手機那一邊：沒有場所）');
  T.ok(await openHook('mall.open', {}), 'mall.open 開得起來');
  T.eq(await sheetTitle(page), '線上商城', '標題');
  T.ok((await rows(page)).length >= 10, '有商品列');
  await looksOk('商城首頁');
  await shot(page, 'mall-01-shop');
  await clickChip(page, '包袋');
  await clickRow(page, '城市後背包');
  T.eq(await sheetTitle(page), '城市後背包', '商品頁');
  T.ok(/600 NC/.test(await sheetText(page)) && /明天早上/.test(await sheetText(page)), '線上價 600、明天到');
  await looksOk('商品頁');
  await shot(page, 'mall-02-item');
  await clickBtn(page, '放進購物車');
  await clickChip(page, '飲食用品');
  await clickRow(page, '隨身水壺');
  await tapK('plus');
  T.ok(/350 NC/.test(await K('sub').innerText()), '兩個水壺小計 350');
  await clickBtn(page, '放進購物車');
  T.eq((await store('mall')).cart, { 'carry.bag.backpack': 1, 'carry.bottle': 2 }, '購物車存起來了');
  await clickChip(page, '購物車');
  const cartText = (await sheetText(page)).replace(/\s+/g, '');
  T.ok(/商品小計950NC/.test(cartText) && /應付金額990NC/.test(cartText), '小計 950＋運費 40＝990');
  await looksOk('購物車');
  await shot(page, 'mall-03-cart');
  await clickBtn(page, '結帳付款');
  T.ok(/^訂單 N\d{4}$/.test(await sheetTitle(page)), '付款後跳出電子收據');
  await shot(page, 'mall-04-receipt');
  const s1 = await snap(page);
  T.eq(s1.coin, 20000 - 990, '扣 990');
  const l1 = await led();
  T.eq([l1.amt, l1.src], [-990, 'mall:order'], '帳本記了這一筆');
  await top().locator('.nui-x').first().click(); await wait(300);
  T.ok(/配送中/.test(await sheetText(page)), '訂單頁：配送中');
  await shot(page, 'mall-05-orders');
  await clickChip(page, '包裹');
  T.ok(/配送中/.test(await sheetText(page)) && /城市後背包/.test(await sheetText(page)), '包裹頁看得到配送中的包裹');
  await shot(page, 'mall-06-parcel');
  await closeAll(page);
  T.eq([await inv('carry.bag.backpack'), await inv('carry.bottle')], [0, 0], '今天還沒到貨');

  T.section('重新整理：訂單與包裹還在');
  await reload(page, { quiet: true });
  const x1 = await store('mall');
  T.eq([x1.ord.length, x1.par.length, x1.ord[0].t, Object.keys(x1.cart).length], [1, 1, 990, 0], '訂單 1 筆、包裹 1 包、購物車是空的');
  T.eq((await snap(page)).coin, 20000 - 990, '霓幣沒有變');

  // ------------------------------------------------------------------
  T.section('試衣間');
  let how = await viaShop('CR-SH-005', 'shop', 'fit', 'fit.room');
  viaOk(how, '試衣間');
  T.eq([await sheetTitle(page), await kind()], ['試衣間', 'fit'], '開得起來');
  const av0 = (await snap(page)).av, m0 = (await snap(page)).min;
  const target = av0.outfit === 2 ? '白袍' : '西裝', ti = av0.outfit === 2 ? 6 : 2;
  await clickChip(page, target);
  T.ok(/試穿中/.test(await sheetText(page)), '點服裝：變成試穿中');
  T.eq((await snap(page)).av.outfit, av0.outfit, '試穿不會真的換');
  await looksOk('試衣間');
  await shot(page, 'fit-01-try');
  await clickBtn(page, '換上這一套');
  const av1 = (await snap(page)).av;
  T.eq([av1.outfit, (await snap(page)).min - m0], [ti, 10], '換上了，花 10 分鐘');
  await clickBtn(page, '存成穿搭方案');
  T.eq((await store('mall.gear')).looks.length, 1, '存了一套穿搭');
  await shot(page, 'fit-02-worn');
  await closeAll(page); await closeAll(page);
  // 手機那一邊（不在試衣間、也不在家）不能換
  if (!(await snap(page)).atHome) {
    await openHook('fit.room', {});
    await clickChip(page, '連帽衫');
    T.ok(await K('wear').isDisabled() && /試衣間或回家/.test(await K('wear').innerText()), '不在試衣間：換上鈕鎖住，寫清楚要去哪裡');
    await closeAll(page);
  } else T.ok(true, '（人在家裡：在家本來就可以換，略過「不在試衣間」這一項）');

  // ------------------------------------------------------------------
  T.section('禮物包裝');
  how = await viaShop('CR-SH-026', 'svc', 'wrap', 'gift.wrap');
  viaOk(how, '禮物包裝');
  T.eq([await sheetTitle(page), await kind()], ['禮物包裝', 'wrap'], '開得起來');
  await shot(page, 'wrap-01-pick');
  await clickRow(page, '小熊玩偶');
  await clickChip(page, '櫻花粉'); await clickChip(page, '緋紅'); await clickChip(page, '葉子小卡');
  await K('own').fill('謝謝你上次幫我搬家');
  await wait(200);
  T.eq(await K('card-text').innerText(), '謝謝你上次幫我搬家', '自己寫的留言出現在卡片上');
  T.ok(/×1\.3/.test(await K('bonus').innerText()), '送禮加成 ×1.3（有卡片＋自己寫）');
  T.ok(/38 NC/.test(await sheetText(page)), '費用 20＋8＋10＝38');
  await looksOk('禮物包裝');
  await top().locator('.nui-bd').evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await shot(page, 'wrap-02-style');
  const c2 = (await snap(page)).coin;
  await clickBtn(page, '包起來');
  T.eq([c2 - (await snap(page)).coin, await inv('gift.plush'), await inv('wrap.gift.plush')], [38, 1, 1], '付 38、交出一個小熊、拿到一個包好的');
  const l2 = await led();
  T.eq([l2.amt, l2.src], [-38, 'mall:wrap'], '帳本');
  await top().locator('.nui-bd').evaluate((e) => { e.scrollTop = 0; });
  await shot(page, 'wrap-03-done');
  await tapK('gift');
  T.ok(/謝謝你上次幫我搬家/.test(await sheetText(page)) && /包裝好的小熊玩偶/.test(await sheetTitle(page)), '看得到包好的禮物與卡片');
  await looksOk('禮物頁');
  await shot(page, 'wrap-04-gift');
  await closeAll(page); await closeAll(page);
  await reload(page, { quiet: true });
  const gi = await page.evaluate(() => [window.NeonCatalog.name('wrap.gift.plush'), window.NeonMall.giftInfo('wrap.gift.plush')]);
  T.eq([gi[0], gi[1].msg, gi[1].bonus, gi[1].paper], ['包裝好的小熊玩偶', '謝謝你上次幫我搬家', 1.3, 'sakura'], '重新整理後：名字、留言、加成都在');
  T.eq((await snap(page)).av.outfit, ti, '重新整理後衣服也還穿著');
  // 拆開
  await openHook('gift.wrap', {});
  await tapK('gift'); await tapK('unwrap');
  T.eq([await inv('gift.plush'), await inv('wrap.gift.plush')], [2, 0], '拆開：小熊回到背包');
  await closeAll(page);

  // ------------------------------------------------------------------
  T.section('二手出售');
  how = await viaShop('CR-SH-025', 'svc', 'sell', 'mall.sell');
  viaOk(how, '二手寄賣櫃');
  T.eq([await sheetTitle(page), await kind()], ['二手出售', 'sell'], '開得起來');
  await looksOk('二手出售');
  await shot(page, 'sell-01-now');
  const c3 = (await snap(page)).coin;
  await clickRow(page, '洗髮精');
  T.ok(/19 NC/.test(await sheetText(page)), '店家出價 19');
  await shot(page, 'sell-02-item');
  await clickBtn(page, '賣掉');
  T.eq([(await snap(page)).coin - c3, await inv('daily.shampoo')], [19, 2], '賣一瓶洗髮精：+19');
  const l3 = await led();
  T.eq([l3.amt, l3.src], [19, 'mall:sell'], '帳本記了收入');
  await clickChip(page, '上架寄賣');
  await clickRow(page, '隨身相機');
  await clickChip(page, '快賣價');
  T.ok(/560 NC/.test(await sheetText(page)) && /532 NC/.test(await sheetText(page)), '快賣價 560，扣手續費後拿 532');
  await looksOk('上架');
  await shot(page, 'sell-03-list');
  await clickBtn(page, '上架');
  T.eq([await inv('carry.camera'), (await store('mall')).lst.length], [0, 1], '相機交給寄賣櫃');
  T.ok(/上架了/.test(await sheetText(page)), '畫面上有結果');
  await shot(page, 'sell-04-mine');
  // 手機那一邊：不能當場賣
  await closeAll(page); await closeAll(page);
  await openHook('mall.sell', {});
  await clickChip(page, '賣給店家');
  T.ok(/隨身小舖/.test(await sheetText(page)) && !(await K('sell-now').count()), '從手機開：告訴玩家要到店裡才能當場賣');
  await closeAll(page);
  // 回收
  how = await viaShop('CR-SH-024', 'svc', 'recycle', 'mall.sell', { mode: 'recycle' });
  viaOk(how, '回收箱');
  const c4 = (await snap(page)).coin;
  await clickRow(page, '洗髮精');
  T.eq([(await snap(page)).coin - c4, await inv('daily.shampoo')], [6, 1], '回收一瓶洗髮精：+6');
  await shot(page, 'sell-05-recycle');
  await closeAll(page); await closeAll(page);

  // ------------------------------------------------------------------
  T.section('隨身裝備（手機那一邊）');
  T.ok(await openHook('gear.open', {}), 'gear.open 開得起來');
  T.eq([await sheetTitle(page), await kind()], ['隨身裝備', 'gear'], '標題');
  await tapK('kit');
  T.eq([await inv('carry.phone'), await inv('carry.key'), await inv('carry.idcard')], [1, 1, 1], '領到市民基本配備');
  T.eq(await K('kit').count(), 0, '只能領一次');
  await tapK('slot-ears'); await tapK('equip');
  await tapK('slot-hand');
  await shot(page, 'gear-01-slot');
  await looksOk('換裝備');
  await tapK('equip');
  T.eq((await store('mall.gear')).on, { ears: 'carry.headphones', hand: 'carry.umbrella' }, '戴上耳機、帶著傘');
  T.eq(await page.evaluate(() => [window.NeonWorld.mod('xp', { skill: 'music' }), window.NeonMall.has('rain'), window.NeonMall.gear().map((g) => g.slot + ':' + g.k)]), [1.08, true, ['ears:x:ears', 'hand:umb']], '耳機讓音樂經驗 ×1.08；NeonMall.gear() 有資料');
  await closeAll(page);

  // ------------------------------------------------------------------
  T.section('睡一晚：包裹到貨');
  await sleepOnce();
  T.eq([await inv('carry.bag.backpack'), await inv('carry.bottle')], [1, 2], '隔天早上包裹送到背包');
  const x2 = await store('mall');
  T.eq([x2.par.length, x2.ord[0].st, x2.day], [0, 1, (await snap(page)).day], '包裹清掉、訂單變成已送達');
  await openHook('gear.open', {});
  await tapK('slot-bag'); await tapK('equip');
  await tapK('add-carry'); await clickRow(page, '隨身水壺');
  T.eq([(await store('mall.gear')).on.bag, (await store('mall.gear')).bag], ['carry.bag.backpack', ['carry.bottle']], '背上後背包、帶著水壺');
  await looksOk('隨身裝備');
  await shot(page, 'gear-02-main');
  await top().locator('.nui-bd').evaluate((e) => { e.scrollTop = e.scrollHeight; });
  await shot(page, 'gear-03-main-bottom');
  await clickRow(page, '隨身水壺');
  const sA = await snap(page);
  await looksOk('物品頁');
  await shot(page, 'gear-04-item');
  await tapK('use');
  const sB = await snap(page);
  T.eq([sB.min - sA.min, (await store('mall.gear')).dur['carry.bottle']], [2, 299], '喝水：花 2 分鐘、耐用 300→299');
  T.ok(sB.en > sA.en || sA.en >= 99, '精力增加');
  await closeAll(page); await closeAll(page);
  await reload(page, { quiet: true });
  const gearNow = await page.evaluate(() => window.NeonMall.gear().map((g) => g.id));
  T.eq(gearNow, ['carry.headphones', 'carry.bag.backpack', 'carry.umbrella', 'carry.bottle'], '重新整理後裝備都還在');
  T.eq(await page.evaluate(() => window.NeonWorld.mod('xp', { skill: 'music' })), 1.08, '重新整理後效果也在');

  // ------------------------------------------------------------------
  T.section('修理台');
  await page.evaluate(() => { const st = window.NeonWorld.store('mall.gear'); st.get().dur['carry.bag.backpack'] = 24; st.save(); });   // 測試用：把後背包磨到剩一成
  how = await viaShop('CR-SH-023', 'svc', 'repair', 'gear.open', { mode: 'repair' });
  viaOk(how, '修理台');
  T.eq(await sheetTitle(page), '修理台', '修理台的標題');
  const repRow = top().locator('[data-k="repair"]', { hasText: '城市後背包' });
  T.ok(/130 NC/.test(await repRow.innerText()), '後背包磨到剩一成：修理費 480×30%×90%＝130');
  await repRow.scrollIntoViewIfNeeded();
  await shot(page, 'gear-05-repair');
  const c5 = (await snap(page)).coin;
  await repRow.click(); await wait(400);
  T.eq([c5 - (await snap(page)).coin, (await store('mall.gear')).dur['carry.bag.backpack']], [130, undefined], '付 130，耐用度回滿');
  const l5 = await led();
  T.eq([l5.amt, l5.src], [-130, 'mall:repair'], '帳本');
  await closeAll(page); await closeAll(page);
  // 取貨櫃（場所那一邊開線上商城）
  how = await viaShop('CR-SH-027', 'svc', 'parcel', 'mall.open', { tab: 'parcel' });
  viaOk(how, '網購取貨櫃');
  T.ok(/現在沒有包裹/.test(await sheetText(page)), '取貨櫃：包裹都領完了');
  await closeAll(page); await closeAll(page);

  // ------------------------------------------------------------------
  T.section('再睡一晚：寄賣成交');
  const before = (await store('mall')).lst.length, cBefore = (await snap(page)).coin;
  await sleepOnce();
  const x3 = await store('mall');
  T.eq(x3.lst.length, 0, '快賣價最慢第二天一定成交（原本架上 ' + before + ' 格）');
  T.ok(x3.hist.some((h) => h.k === 's' && h.it === 'carry.camera' && h.a === 532), '成交紀錄：相機，入帳 532');
  const sold = await page.evaluate(() => window.NeonWorld.ledger().filter((e) => e.src === 'mall:sold'));
  T.eq(sold.map((e) => e.amt), [532], '帳本只有一筆二手成交 532');
  T.ok((await snap(page)).coin >= cBefore || before === 0, '霓幣沒有變少');
  await openHook('mall.sell', { arg: { mode: 'mine' } });
  T.ok(/寄賣成交/.test(await sheetText(page)), '我的寄賣：看得到成交紀錄');
  await shot(page, 'sell-06-history');
  await closeAll(page);

  // ------------------------------------------------------------------
  T.section('場景裡的角色');
  if (HAS_VENUE) {
    const s = await snap(page);
    if (s.min < 8 * 60 + 5) await apply(page, { min: 8 * 60 + 5 - s.min });
    await page.evaluate(() => { window.NeonVenue.view('scene'); return window.NeonWorld.open('carry.shop'); });
    await wait(1500);
    T.eq(await sheetTitle(page), '隨身小舖', '隨身小舖開得起來（場景）');
    await shot(page, 'shop-01-scene');
    await page.evaluate(() => window.NeonVenue.view('list'));
    await wait(500);
    T.ok((await top().locator('button[data-obj^="CR-SH-"]').count()) >= 10, '清單列出店裡的物件');
    await shot(page, 'shop-02-list');
    await closeAll(page);
  } else T.ok(true, '（場所畫面還沒有：略過場景截圖）');

  // ------------------------------------------------------------------
  T.section('手機 App');
  const ph = await page.evaluate(() => { const P = window.NeonPhone; if (!P || typeof P.open !== 'function') return 'none'; try { window.NeonUI.closeAll(); P.open('shop'); return 'ok'; } catch (e) { return 'err:' + e.message; } });
  if (ph === 'none') T.ok(true, '（手機系統還沒有：App 的登記由規則測試用替身檢查）');
  else { await wait(600); T.ok(ph === 'ok' && (await kind()) === 'mall', '從手機開 NEON SHOP 就是線上商城'); await shot(page, 'phone-01-shop'); await closeAll(page); }

  // ------------------------------------------------------------------
  T.section('收尾');
  T.eq(await sheetCount(page), 0, '畫面都關掉了');
  T.eq(env.errors, [], '整段沒有頁面錯誤');
  T.eq(env.warns.filter((w) => /mall|carry|NeonMall|商城/.test(w)), [], '沒有跟商城有關的警告');
  T.eq(await page.evaluate(() => [window.NeonWorld.store('mall').size() < 40000, window.NeonWorld.store('mall.gear').size() < 40000]), [true, true], '存檔大小都在上限內');
} catch (e) {
  T.ok(false, '測試中途出錯：' + ((e && e.stack) || e));
  try { await shot(page, 'mall-error'); } catch (e2) { /* 截不到就算了 */ }
}
await env.finish(T);

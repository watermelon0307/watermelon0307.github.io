// 新霓市・世界引擎（os/neon/world.js）與收藏紀錄（os/neon/lib.js）瀏覽器端到端測試
// 用法（在 repo 根目錄）：node tools/neon-test/world.e2e.mjs
// 真的開頁面、真的點：模組登記與就緒（缺的系統檔不影響）、行動列的「探索這一帶」「手機」、城市選單的列、
//   測試用的小資料包登記後找得到、W.store 與物件狀態重新整理後還在、W.pay 記進帳本、標題畫面也會就緒、
//   NeonLib 四個畫面（改名、刪除、縮圖、44px）、全程沒有沒接住的錯誤。
// 截圖放在 NEON_SHOTS（沒設就是系統暫存資料夾的 neon-e2e/），不會放進 repo。
import { openCity, checks, act, acts, clickRow, clickBtn, clickChip, rows, sheetText, sheetTitle, sheetCount, closeAll, snap, apply, reload, shot, quiet, dismissEncounters, waitCity, OPTIONAL } from './lib.mjs';

const T = checks('world e2e');
const env = await openCity({ age: 24, coin: 5000, quiet: true });
const { page } = env;
const W = (fn, arg) => page.evaluate(fn, arg);
const PACK = () => {
  window.NeonWorld.pack('e2e-test', {
    items: { 'alley.e2e.tea': { n: '測試紅茶', cat: '飲料', p: 45, keep: 3, use: { food: 6 }, desc: '測試用的茶。' } },
    txt: { 'alley.e2e.sign': '測試館的告示。' },
    venues: [{ id: 'alley.e2e.hall', dist: 'alley', near: ['我的家', '舊巷夜市'], name: '測試館', cat: '購物', blurb: '只在測試時出現。', objs: [
      { code: 'OL-ET-001', name: '測試檯燈', art: '💡', type: 'device', sprite: 'lamp', st: { on: false, n: 0 }, vars: { color: [['w', '奶油白'], ['b', '霧藍']] }, actions: [{ id: 'toggle', label: '開關', kind: 'toggle', key: 'on' }] }
    ] }]
  });
};

try {
  T.section('模組登記與就緒');
  await dismissEncounters(page);
  const info = await W(() => ({ v: window.NeonWorld.v, ready: window.NeonWorld.isReady(), mods: (window.NeonMods || []).map((m) => m.id), first: (window.NeonMods || [])[0].id, on: !!window.NeonWorld.M._on, soon: window.NeonWorld.SOON, boot: window.NeonWorld.bootInfo, sys: window.NeonWorld.sysList(), lib: !!window.NeonLib, hasH: window.NeonWorld.H === window.NeonHost }));
  T.eq([info.v, info.ready, info.soon, info.hasH], [1, true, '開發中', true], 'NeonWorld 存在、已經就緒、W.H 就是本體');
  T.ok(info.mods.indexOf('world') >= 0 && info.on, '本體登記了 world 模組');
  T.eq(info.first, 'world', 'world 是第一個登記的模組（在其他模組之前）');
  const bootN = await W(() => window.NeonWorld.BOOT.length);
  T.eq(info.boot.ok.concat(info.boot.missing).length, bootN, 'boot 清單 ' + bootN + ' 個檔案都有結果（載到 ' + info.boot.ok.length + '、缺 ' + info.boot.missing.length + '）');
  T.eq(info.boot.missing, [], 'boot 清單裡沒有缺檔');
  T.ok(info.boot.ok.indexOf('lib.js') >= 0 && info.lib && info.sys.indexOf('lib') >= 0, 'lib.js 載進來了，並且登記成系統 lib');
  T.ok(info.boot.missing.every((f) => OPTIONAL.test('/os/neon/' + f)), '缺的檔案都是還沒寫好的系統／場所畫面：' + (info.boot.missing.join('、') || '（沒有缺）'));
  T.eq(env.missing.filter((p) => !OPTIONAL.test(p)), [], '沒有其他缺檔');
  console.log('    （目前回 404 的檔案：' + (env.missing.join('、') || '沒有') + '）');
  const s0 = await snap(page);
  T.eq([s0.scr, s0.coin, s0.me.age, s0.day], ['city', 5000, 24, 1], '進城：霓幣 5,000、24 歲、第 1 天');
  T.eq(await W(() => window.NeonWorld.ledger()), [], '測試設定的起始霓幣沒有被記成收支');
  const cal = await W(() => { const s = window.NeonHost.snap(); return [window.NeonWorld.cal(s).text, s.date, s.season]; });
  T.eq(cal, ['市民元年 4月7日 星期一', { y: 2049, m: 4, d: 7 }, 'spring'], '遊戲日曆：第 1 天是市民元年 4 月 7 日，本體的日期跟著走');
  await shot(page, 'world-01-city');

  T.section('行動列');
  const list = await acts(page);
  T.eq(list.slice(0, 2).map((a) => [a.mod, a.n]), [['world', '探索這一帶'], ['world', '手機']], '行動列最前面兩個是「探索這一帶」「手機」');
  const hasVenue = await W(() => !!window.NeonVenue), hasPhone = await W(() => !!(window.NeonPhone && window.NeonPhone.open) || window.NeonWorld.ui.has('phone.open'));
  T.ok(hasVenue ? /個地方|附近還沒有場所/.test(list[0].sub) : list[0].sub === '開發中', '「探索這一帶」的副標：' + list[0].sub);
  T.ok(hasPhone ? list[1].sub !== '開發中' : list[1].sub === '開發中', '「手機」的副標：' + list[1].sub);
  const b1 = await act(page, '探索這一帶');
  T.ok(b1.h >= 44 && b1.w >= 44, '行動按鈕夠大（' + Math.round(b1.w) + '×' + Math.round(b1.h) + '）');
  T.ok((await sheetCount(page)) >= 1, '點「探索這一帶」開了一個畫面');
  if (!hasVenue) {
    T.ok(/開發中/.test(await sheetText(page)), '場所畫面還沒有：寫明「開發中」');
    T.eq((await rows(page)).length, 0, '「開發中」的說明裡沒有可以按的列');
  }
  await shot(page, 'world-02-area');
  await closeAll(page);
  await act(page, '手機');
  T.ok((await sheetCount(page)) >= 1 || hasPhone, '點「手機」有反應');
  if (!hasPhone) T.ok(/開發中/.test(await sheetText(page)), '手機還沒有：寫明「開發中」');
  await shot(page, 'world-03-phone');
  await closeAll(page);
  await W(() => { const P = window.NeonPhone; if (P && typeof P.close === 'function') P.close(); });
  T.eq((await snap(page)).coin, 5000, '看一看不會扣錢');

  T.section('城市選單');
  await act(page, '城市選單');
  T.eq(await sheetTitle(page), '城市選單', '城市選單打開');
  const menu = await rows(page);
  const mine = ['城市百科', '存檔與世界設定', '收藏與紀錄'].map((n) => menu.find((r) => r.title === n));
  T.ok(mine.every(Boolean), '選單裡有「城市百科」「存檔與世界設定」「收藏與紀錄」');
  T.eq(menu.slice(0, 3).map((r) => r.title), ['城市百科', '存檔與世界設定', '收藏與紀錄'], '排在選單最前面');
  T.ok(menu.every((r) => r.h >= 44), '每一列都至少 44px 高');
  const hooks = await W(() => [window.NeonWorld.ui.has('wiki.open'), window.NeonWorld.ui.has('start.saves')]);
  T.ok(hooks[0] ? mine[0].sub !== '開發中' : mine[0].sub === '開發中', '城市百科的副標：' + mine[0].sub);
  T.ok(hooks[1] ? mine[1].sub !== '開發中' : mine[1].sub === '開發中', '存檔與世界設定的副標：' + mine[1].sub);
  T.eq(mine[2].sub, '圖鑑、作品、人生紀錄、相簿', '收藏與紀錄可以開');
  await shot(page, 'world-04-menu');
  await clickRow(page, '城市百科');
  await page.waitForTimeout(300);
  T.ok((await sheetCount(page)) >= 1, '點「城市百科」有畫面');
  if (!hooks[0]) T.ok(/開發中/.test(await sheetText(page)) && (await sheetTitle(page)) === '城市百科', '百科還沒有：只說明還在開發中');
  await closeAll(page);
  T.eq((await snap(page)).coin, 5000, '選單看一看不會改數值');

  T.section('測試用的小資料包');
  await W(PACK);
  const pk = await W(() => { const Wd = window.NeonWorld; return { packs: Wd.packs().indexOf('e2e-test') >= 0, v: Wd.venue('alley.e2e.hall').name, near: Wd.venues({ dist: 'alley', near: '我的家' }).map((v) => v.id), other: Wd.venues({ dist: 'core' }).map((v) => v.id).indexOf('alley.e2e.hall'), here: Wd.here().map((v) => v.id), obj: Wd.obj('OL-ET-001').name, item: window.NeonCatalog.name('alley.e2e.tea'), txt: Wd.txt('alley.e2e.sign'), problems: Wd.problems.filter((p) => /e2e/.test(p)) }; });
  T.eq([pk.packs, pk.v, pk.obj, pk.item, pk.txt], [true, '測試館', '測試檯燈', '測試紅茶', '測試館的告示。'], '資料包登記：場所、物件、物品、閱讀內容都在');
  T.ok(pk.near.indexOf('alley.e2e.hall') >= 0 && pk.here.indexOf('alley.e2e.hall') >= 0, 'W.venues({ dist, near }) 與 W.here() 找得到它');
  T.eq(pk.other, -1, '別區找不到它');
  T.eq(pk.problems, [], '合規則的資料包沒有警告');
  await page.waitForTimeout(400);
  const sub2 = (await acts(page))[0].sub;
  T.ok(hasVenue ? /^\d+ 個地方$/.test(sub2) : sub2 === '開發中', '登記之後「探索這一帶」的副標：' + sub2);

  T.section('存檔、物件狀態、帳本');
  const pay = await W(() => {
    const Wd = window.NeonWorld, seen = [];
    Wd.on('spend', (d) => seen.push(d));
    const st = Wd.store('e2e.t', () => ({ v: 1, n: 0, list: [] })); st.get().n = 7; st.get().list.push('甲'); const saved = st.save();
    const o = Wd.st('OL-ET-001'); const first = JSON.stringify(o); o.on = true; o.n = 3; o.color = 'b'; const saved2 = Wd.stSave('OL-ET-001');
    const big = Wd.store('e2e.big', () => ({ s: '' })); big.get().s = 'x'.repeat(59000); const refused = big.save();
    const r = Wd.pay(120, 'e2e 午餐', { food: 10 }, 'e2e'), bad = Wd.pay(999999, '付不起');
    return { saved, saved2, first, refused, r, bad, seen, led: Wd.ledger(), coin: window.NeonHost.snap().coin, ext: [typeof window.NeonHost.ext('e2e.t'), typeof window.NeonHost.ext('e2e.big'), window.NeonHost.ext('w.alley').st] };
  });
  T.eq([pay.saved, pay.saved2, pay.refused], [true, true, false], 'store 存得進去；超過 58,000 字元的被拒絕');
  T.eq(pay.ext, ['object', 'undefined', { 'OL-ET-001': { on: true, n: 3, color: 'b' } }], '寫進本體的存檔（太大的那個沒有寫）');
  T.eq(pay.first, '{"on":false,"n":0,"color":"w"}', '物件狀態的初始值');
  T.eq([pay.r, pay.bad.ok, pay.bad.err, pay.coin], [{ ok: true, err: '' }, false, '霓幣不夠', 4880], 'W.pay 扣款成功；付不起的整筆失敗');
  T.eq(pay.led, [{ day: 1, hm: pay.led[0] ? pay.led[0].hm : '', amt: -120, memo: 'e2e 午餐', src: 'e2e', bal: 4880 }], '帳本記了一筆');
  T.eq(pay.seen, [{ amount: 120, memo: 'e2e 午餐', src: 'e2e', bal: 4880 }], "發了一次 'spend'");
  const ap = await apply(page, { coin: 45000, mood: 5 }, 'e2e-setup');
  T.eq([ap.ok, ap.calls, (await snap(page)).coin], [true, 3, 49880], 'apply()：45,000 拆成三次 NeonHost.apply');
  const led2 = await W(() => window.NeonWorld.ledger().map((e) => [e.amt, e.memo, e.src]));
  T.eq(led2, [[5000, '其他收支', 'e2e-setup'], [20000, '其他收支', 'e2e-setup'], [20000, '其他收支', 'e2e-setup'], [-120, 'e2e 午餐', 'e2e']], "別人直接 NeonHost.apply 的霓幣照 'apply' 通知補記（各一次）");
  const big = await W(() => { const r = window.NeonWorld.pay(45000, 'e2e 大筆', null, 'e2e'); return [r, window.NeonHost.snap().coin, window.NeonWorld.ledger()[0]]; });
  T.eq([big[0], big[1], big[2].amt, big[2].memo, big[2].bal], [{ ok: true, err: '' }, 4880, -45000, 'e2e 大筆', 4880], '超過單次上限的 W.pay：扣完、帳本一筆');

  T.section('重新整理：標題畫面也會就緒，回來之後資料還在');
  await page.waitForTimeout(800);
  await page.reload();
  await page.locator('button', { hasText: '繼續 ·' }).first().waitFor({ state: 'visible', timeout: 30000 });
  await page.waitForFunction(() => window.NeonWorld && window.NeonWorld.isReady(), null, { timeout: 30000 });
  const ti = await W(() => ({ scr: window.NeonHost.snap().scr, ready: window.NeonWorld.isReady(), acts: window.NeonWorld.M.acts(window.NeonHost.snap()).length, menu: window.NeonWorld.M.menu(window.NeonHost.snap()).length, pay: window.NeonWorld.pay(1, '標題畫面') }));
  T.eq(ti, { scr: 'title', ready: true, acts: 0, menu: 0, pay: { ok: false, err: '還沒進城' } }, '標題畫面：世界引擎就緒、沒有行動與選單、不能結算');
  await page.locator('button', { hasText: '繼續 ·' }).first().click();
  await waitCity(page);
  await quiet(page);
  await dismissEncounters(page);
  await W(PACK);
  const back = await W(() => { const Wd = window.NeonWorld; return { n: Wd.store('e2e.t', () => ({ v: 1, n: 0, list: [] })).get(), st: Wd.st('OL-ET-001'), led: Wd.ledger().map((e) => [e.amt, e.memo]), coin: window.NeonHost.snap().coin, big: window.NeonHost.ext('e2e.big') === undefined }; });
  T.eq(back.n, { v: 1, n: 7, list: ['甲'] }, 'W.store 的資料重新整理後還在');
  T.eq(back.st, { on: true, n: 3, color: 'b' }, '物件狀態重新整理後還在');
  T.eq([back.coin, back.led.length, back.led[0], back.led[4]], [4880, 5, [-45000, 'e2e 大筆'], [-120, 'e2e 午餐']], '霓幣與帳本重新整理後還在，沒有多出一筆');
  T.ok(back.big, '被拒絕的大資料沒有進存檔');

  T.section('收藏與紀錄（NeonLib）');
  const libAdd = await W(() => {
    const L = window.NeonLib;
    return [L.coll.add('alley.e2e.bear', { n: '測試小熊', cat: '玩偶', rare: '稀有', from: '測試館', story: '只在測試時出現的小熊。' }), L.coll.add('alley.e2e.bear', { n: '測試小熊' }), L.coll.add('alley.e2e.cake', { n: '草莓蛋糕', cat: '料理' }),
      L.works.add('song', { n: '測試之歌', score: 80, where: '我的家', data: { bpm: 100 } }), L.works.add('song', { n: '第二首' }), L.life.add('住所', '搬進測試公寓。', 'e2e.home'), L.life.add('住所', '重複的不記', 'e2e.home'),
      L.album.add({ n: '測試照片', where: '舊巷夜市', tone: 'neon' }), L.album.add({ n: '第二張', where: '海月沙灘', tone: 'sea' }), L.stat.inc('e2e.count'), L.stat.inc('e2e.count', 4)];
  });
  T.eq(libAdd, [true, false, true, 'song.1', 'song.2', true, false, 'p1', 'p2', 1, 5], '圖鑑、作品、人生紀錄、相簿、計數器都寫得進去');
  await act(page, '城市選單'); await clickRow(page, '收藏與紀錄');
  T.eq(await sheetTitle(page), '收藏與紀錄', '從城市選單開「收藏與紀錄」');
  T.eq((await rows(page)).map((r) => [r.title, r.sub]), [['城市物品圖鑑', '已收集 2 件'], ['我的作品', '2 件'], ['人生紀錄', '1 則'], ['相簿', '2 張']], '入口四列與數量');
  T.eq(await sheetCount(page), 1, '城市選單已經收起來（只剩一層）');
  await shot(page, 'world-05-lib');
  await clickRow(page, '城市物品圖鑑');
  T.ok(/已收集 2 件/.test(await sheetText(page)), '圖鑑：已收集 2 件');
  const chipH = await W(() => [...document.querySelectorAll('.nui-ov:last-child .nui-chip')].map((c) => Math.round(c.getBoundingClientRect().height)));
  T.ok(chipH.length === 3 && chipH.every((h) => h >= 44), '分類膠囊至少 44px 高（' + chipH.join('、') + '）');
  await clickChip(page, '玩偶 1');
  T.eq((await rows(page)).map((r) => [r.title, r.right]), [['測試小熊', '稀有']], '點分類只看那一類');
  await clickRow(page, '測試小熊');
  T.ok(/只在測試時出現的小熊。/.test(await sheetText(page)), '物品詳細頁有故事');
  await shot(page, 'world-06-coll');
  await closeAll(page);

  await W(() => { window.NeonLib.works.open(); });
  await page.waitForTimeout(300);
  await clickRow(page, '測試之歌');
  const inp = page.locator('.nui-ov').last().locator('input.nlb-in');
  T.eq([await inp.inputValue(), Math.round((await inp.boundingBox()).height) >= 44], ['測試之歌', true], '改名欄位帶著現在的名字、夠高');
  await inp.fill('測試之歌（定稿）');
  await clickBtn(page, '存下新名字');
  T.eq(await W(() => window.NeonLib.works.get('song.1').n), '測試之歌（定稿）', '改名真的存進去了');
  T.ok(/改好了/.test(await sheetText(page)), '畫面顯示改好了');
  await shot(page, 'world-07-work');
  await clickRow(page, '刪除這件作品');
  T.ok(/刪除「測試之歌（定稿）」？/.test(await sheetTitle(page)), '刪除前先問一次');
  await clickRow(page, '留著');
  T.eq(await W(() => window.NeonLib.works.count('song')), 2, '選「留著」沒有刪');
  await closeAll(page);
  await W(() => { window.NeonLib.works.open('song'); });
  await page.waitForTimeout(300);
  await clickRow(page, '第二首'); await clickRow(page, '刪除這件作品'); await clickRow(page, '刪除');
  T.eq(await W(() => [window.NeonLib.works.count('song'), window.NeonLib.works.get('song.2')]), [1, null], '選「刪除」真的刪掉');
  T.ok(/已經刪除：第二首/.test(await sheetText(page)), '清單顯示已經刪除');
  await closeAll(page);

  await W(() => { window.NeonLib.album.open(); });
  await page.waitForTimeout(300);
  const ph = await W(() => [...document.querySelectorAll('.nui-ov:last-child .nlb-ph')].map((b) => { const r = b.getBoundingClientRect(), s = b.querySelector('svg').getBoundingClientRect(); return [b.getAttribute('data-id'), Math.round(r.width) >= 44 && Math.round(r.height) >= 44, s.width > 40 && s.height > 30, b.querySelectorAll('svg rect, svg path, svg circle').length > 3]; }));
  T.eq(ph, [['p2', true, true, true], ['p1', true, true, true]], '相簿格子：新的在前、夠大、縮圖真的畫出來了');
  await shot(page, 'world-08-album');
  await page.locator('.nui-ov').last().locator('.nlb-ph[data-id="p1"]').click();
  await page.waitForTimeout(300);
  T.ok(/舊巷夜市/.test(await sheetText(page)) && (await sheetTitle(page)) === '測試照片', '點照片看大圖與地點');
  await clickRow(page, '刪除這張照片'); await clickRow(page, '刪除');
  T.eq(await W(() => [window.NeonLib.album.count(), window.NeonLib.album.get('p1')]), [1, null], '刪除照片真的刪掉');
  await closeAll(page);
  await W(() => { window.NeonLib.life.open(); });
  await page.waitForTimeout(300);
  T.ok(/搬進測試公寓。/.test(await sheetText(page)) && /第 1 天 · 市民元年 4月7日 星期一/.test(await sheetText(page)), '人生紀錄的時間軸（遊戲內日期）');
  await shot(page, 'world-09-life');
  await closeAll(page);

  await reload(page, { quiet: true });
  await dismissEncounters(page);
  const lib2 = await W(() => { const L = window.NeonLib; return [L.coll.count(), L.coll.has('alley.e2e.bear'), L.works.list().map((w) => [w.id, w.n]), L.life.count(), L.album.list().map((p) => p.id), L.stat.get('e2e.count'), L.works.add('song', { n: '第三首' })]; });
  T.eq(lib2, [2, true, [['song.1', '測試之歌（定稿）']], 1, ['p2'], 5, 'song.3'], '重新整理後：圖鑑、作品（改過的名字）、紀錄、相簿、計數都還在；作品編號接著編');
  const sizes = await W(() => { const s = window.NeonHost.snap(); void s; return ['world', 'w.alley', 'lib.coll', 'lib.w.song', 'lib.life', 'lib.album', 'lib.stat', 'e2e.t'].map((id) => { const v = window.NeonHost.ext(id); return v === undefined ? -1 : JSON.stringify(v).length; }); });
  T.ok(sizes.every((n) => n > 0 && n < 5000), '各個 store 都在、都很小（' + sizes.join('、') + ' 字元）');

  T.section('本體事件與新的一天');
  const evs = await W(async () => {
    const Wd = window.NeonWorld, got = [];
    ['day', 'apply', 'tick'].forEach((k) => Wd.on(k, (d) => got.push([k, !!(d && d.snap), k === 'apply' ? d.data.src : ''])));
    window.NeonHost.apply({ mood: 1 }, 'e2e-other');
    const slept = window.NeonHost.sleep();
    await new Promise((r) => setTimeout(r, 4500));
    return { got: got.filter((g) => g[0] !== 'tick'), slept, day: window.NeonHost.snap().day, cal: Wd.cal(window.NeonHost.snap()).text };
  });
  T.eq(evs.slept, true, '去睡覺');
  T.eq(evs.got, [['apply', true, 'e2e-other'], ['day', true, '']], "W.on 收到本體的 'apply' 與 'day'");
  T.eq([evs.day, evs.cal], [2, '市民元年 4月8日 星期二'], '第 2 天的日曆');
  await dismissEncounters(page);
  await closeAll(page);

  T.section('全程沒有錯誤');
  T.eq(env.errors, [], '沒有沒接住的錯誤、console.error 或壞掉的檔案');
  const myWarns = env.warns.filter((w) => /新霓市世界|新霓市紀錄/.test(w) && !/e2e\.big/.test(w));
  T.eq(myWarns, [], '世界引擎沒有印警告（除了故意存太大的那一次）');
  T.ok(env.warns.some((w) => /太大/.test(w) && /e2e\.big/.test(w)), '故意存太大的那一次有印警告');
} catch (e) {
  T.ok(false, '測試中斷：' + ((e && e.stack) || e));
  try { await shot(page, 'world-99-crash'); } catch (e2) {}
}
await env.finish(T);

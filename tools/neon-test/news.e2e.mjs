// 新霓市・新霓日報（NeonNews）的瀏覽器端到端測試：5 個掛點都用真的點擊走完主要流程
//   node tools/neon-test/news.e2e.mjs            （NEON_SHOTS=資料夾 可以指定截圖放哪裡）
// 日報（讀新聞、剪報、讀報）、天氣（預報、帶傘提醒）、行事曆（新增、刪除、其他系統登記的班表）、
// 節慶說明與攤位（聖誕節：買東西、打卡、問答、寫卡片、倒數日曆、集章換紀念品）、布置我的家。
// 每一步都看真正的存檔有沒有變、帳本有沒有記；重新整理後都還在；睡一晚之後天氣和預報對得上；整個過程不能有頁面錯誤。
import { openCity, checks, sheetText, sheetTitle, sheetCount, closeAll, snap, reload, shot, wait } from './lib.mjs';

const T = checks('新霓日報');
const env = await openCity({ age: 24, coin: 8000, quiet: true });
const { page } = env;

const ev = (fn, arg) => page.evaluate(fn, arg);
const N = (expr) => page.evaluate('(function () { var N = window.NeonNews, W = window.NeonWorld; return ' + expr + '; })()');
const top = () => page.locator('.nui-ov').last();
async function open(hook, ctx) {
  const ok = await ev(([h, c]) => { window.NeonUI.closeAll(); window.__nd = null; const x = Object.assign({}, c, { done: (ch) => { window.__nd = ch; } }); return !!window.NeonWorld.ui.open(h, x); }, [hook, ctx || {}]);
  await wait(420);
  return ok;
}
async function k(key) { const b = top().locator('[data-k="' + key + '"]').first(); if (!(await b.count())) throw new Error('畫面上找不到 data-k=' + key + '（' + (await sheetTitle(page)) + '）'); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(380); }
async function row(text) { const b = top().locator('button.nui-row', { hasText: text }).first(); if (!(await b.count())) throw new Error('畫面上找不到清單列：' + text + '（' + (await sheetTitle(page)) + '）'); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(380); }
async function chip(text) { const b = top().locator('button.nui-chip', { hasText: text }).first(); if (!(await b.count())) throw new Error('畫面上找不到膠囊：' + text); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(320); }
async function back() { await top().locator('.nui-x').first().click(); await wait(380); }
const count = async (key) => top().locator('[data-k="' + key + '"]').count();
const disabled = async (key) => top().locator('[data-k="' + key + '"]').first().isDisabled();
const text = () => sheetText(page);
const small = () => ev(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); if (!a.length) return []; return [...a[a.length - 1].querySelectorAll('.nui-bd button, .nui-ft button, .nui-bd input')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height < 43.5; }).map((b) => (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 12) + ' ' + Math.round(b.getBoundingClientRect().height)); });
const overflow = () => ev(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); if (!a.length) return 0; const bd = a[a.length - 1].querySelector('.nui-bd'); return bd ? Math.max(0, bd.scrollWidth - bd.clientWidth) : 0; });
const ledger = () => ev(() => window.NeonWorld.ledger().map((e) => ({ amt: e.amt, memo: e.memo, src: e.src, bal: e.bal })));
async function look(name) {
  const sm = await small(), of = await overflow();
  T.ok(sm.length === 0, name + '：按鈕都夠大（≥44px）' + (sm.length ? ' → ' + sm.join('、') : ''));
  T.ok(of <= 1, name + '：沒有左右超出畫面' + (of > 1 ? '（多 ' + of + 'px）' : ''));
  await shot(page, 'news-' + name);
}
async function sleepOnce() {
  const d0 = (await snap(page)).day;
  const went = await ev(() => { window.NeonUI.closeAll(); return window.NeonHost.sleep(); });
  if (!went) throw new Error('睡不著（本體拒絕）');
  await page.waitForFunction((d) => { const s = window.NeonHost.snap(); return s.day === d + 1 && !window.NeonHost.busy(); }, d0, { timeout: 30000 });
  await wait(900);
  await ev(() => window.NeonUI.closeAll());
  await wait(200);
}

try {
  T.section('載入');
  T.ok(await ev(() => !!window.NeonNews && window.NeonNews.v === 1), 'NeonNews 載入了');
  const hooks = ['news.open', 'cal.open', 'fest.info', 'fest.stall', 'wx.open'];
  T.eq(await ev((hs) => hs.filter((h) => !window.NeonWorld.ui.has(h)), hooks), [], '5 個掛點都有登記');
  T.eq(await N('W.mods.indexOf(N.T.mod) >= 0 && W.decor.indexOf(N.T.decor) >= 0'), true, '修正值與場景擴充都有掛上');

  // 把日子跳到市民元年 12 月 3 日（聖誕節第 3 天），天氣用本體同一套算法
  const D = await N('W.cal.of(1, 12, 3)');
  const wxD = await N('N.R.wxOf(' + D + ')');
  await ev((p) => sessionStorage.setItem('neon-e2e-patch', JSON.stringify(p)), { day: D, min: 600, wx: wxD, en: 100, food: 80, mood: 50, loc: 0 });
  await reload(page, { wait: 700, quiet: true });
  await ev(() => window.NeonUI.closeAll());
  const s0 = await snap(page);
  T.eq([s0.day, s0.min, s0.coin], [D, 600, 8000], '第 ' + D + ' 天 10:00、8,000 NC');
  T.eq(s0.atHome, false, '人在街上（不在家）');
  T.eq(await N('W.cal(' + D + ').text'), '市民元年 12月3日 ' + (await N('W.cal(' + D + ').wdName')), '日曆：12 月 3 日');
  T.eq(await N('N.fest()'), ['xmas'], 'NeonNews.fest() → ["xmas"]');
  T.eq(await N('N.fest(' + (D - 10) + ')'), [], '11 月 23 日沒有節慶');

  // ------------------------------------------------------------------
  T.section('news.open 新霓日報');
  const paper = await N('N.today()');
  T.ok(paper.length >= 8 && paper.length <= 12, '今天 8–12 則（' + paper.length + '）');
  T.ok(paper.some((it) => it.type === 'event' && it.fx), '至少一則有實際影響的世界事件');
  T.ok(paper.some((it) => it.type === 'fest'), '有聖誕節的新聞');
  T.ok(await open('news.open', {}), '打得開');
  T.eq(await count('news.' + (paper.length - 1)), 1, '每一則都在畫面上');
  T.ok((await text()).indexOf(paper[0].title) >= 0, '第一則的標題對得上');
  T.ok(/未讀 \d+/.test(await text()), '顯示未讀數');
  await look('00-paper');
  const evIx = paper.findIndex((it) => it.type === 'event');
  await k('news.' + evIx);
  T.eq(await sheetTitle(page), paper[evIx].title, '點新聞：打開內文');
  T.ok(/這則新聞的實際影響/.test(await text()) && /期限/.test(await text()) && /現在生效中/.test(await text()), '世界事件寫清楚影響、期限、生效中');
  await look('01-article');
  await k('clip');
  T.ok(/收進剪報了/.test(await text()) && (await disabled('clip')), '收進剪報：按鈕變成「已經在剪報裡」');
  await back();
  T.eq(await sheetTitle(page), '新霓日報', '返回日報');
  const unread0 = await N('N.unread()');
  T.eq(unread0, paper.length - 1, '讀過一則：未讀少一則');
  const m0 = (await snap(page)).min, md0 = (await snap(page)).mood;
  await k('news.read');
  const s1 = await snap(page);
  T.eq([s1.min - m0, s1.mood - md0], [10, 2], '讀報：花 10 分鐘、心情 +2');
  T.eq(await N('N.unread()'), 0, '讀完：未讀 0');
  T.ok(await disabled('news.read'), '讀報按鈕變成「今天的報紙讀完了」');
  await chip('有影響');
  T.eq(await top().locator('[data-type]').count(), paper.filter((it) => it.fx).length, '「有影響」只列有影響的新聞');
  await row('我的剪報');
  T.ok((await text()).indexOf(paper[evIx].title.slice(0, 20)) >= 0, '剪報裡有剛剛那則');
  await look('02-clips');
  await closeAll(page);

  // ------------------------------------------------------------------
  T.section('wx.open 天氣');
  T.ok(await open('wx.open', {}), '打得開');
  T.eq(await count('fc'), 5, '未來五天預報');
  T.ok(/預報/.test(await text()) && /實際天氣以當天早上為準/.test(await text()), '寫明是預報');
  const wxName = await N('N.wx().n');
  T.ok((await text()).indexOf('今天 · ' + wxName) >= 0, '今天的天氣＝本體的天氣（' + wxName + '）');
  await look('03-weather');
  await k('wx.rain');
  T.ok(/關著/.test(await text()), '帶傘提醒：關掉了');
  const fcTomorrow = await N('N.forecast(1)[1].k');
  await closeAll(page);

  // ------------------------------------------------------------------
  T.section('cal.open 行事曆');
  T.ok(await open('cal.open', {}), '打得開');
  T.ok(/12 月/.test(await text()) && /今天是 市民元年 12月3日/.test(await text()), '這個月的月曆');
  T.eq(await top().locator('.nnw-day.fest[aria-label*="聖誕節"]').count(), 26, '聖誕節的 26 天都標出來');
  T.eq(await top().locator('.nnw-day.fest[aria-label*="跨年活動"]').count(), 1, '跨年活動（31 日）也標出來');
  await look('04-cal');
  await k('cal.add');
  T.eq(await sheetTitle(page), '新增行程', '新增行程');
  await top().locator('input[data-k="cal.name"]').fill('e2e 練琴');
  const t0 = await top().locator('[data-k="cal.time"]').textContent();
  await k('cal.h+');
  const t1 = await top().locator('[data-k="cal.time"]').textContent();
  const toMin = (x) => Number(x.slice(0, 2)) * 60 + Number(x.slice(3));
  T.eq(toMin(t1) - toMin(t0), 60, '時間 +1 小時：' + t0 + ' → ' + t1);
  await chip('霓虹中心');
  await look('05-cal-add');
  await k('cal.save');
  T.ok(/已經記進行事曆/.test(await text()), '存好了，回到行事曆');
  const myList = await N('N.cal.list(' + D + ').filter(function (e) { return e.src === "me"; })');
  T.eq(myList.map((e) => [e.n, e.hm, e.dist]), [['e2e 練琴', t1, 'core']], 'cal.list 有這一筆');
  // 其他系統登記的班表
  T.ok(await N('N.cal.add({ day: ' + (D + 1) + ', hm: "09:00", n: "早班", src: "job", key: "e2e.shift" })') === 'e2e.shift', '其他系統用 cal.add 登記班表');
  await N('N.cal.add({ day: ' + (D + 2) + ', hm: "14:00", n: "e2e 保留", src: "me", key: "e2e.keep" })');
  await back(); await open('cal.open', {});
  T.ok(/早班/.test(await text()) && /班表/.test(await text()), '「接下來的行程」看得到班表');
  await k('cal.e');
  T.eq(await sheetTitle(page), 'e2e 練琴', '點行程：看內容');
  await look('06-cal-entry');
  await k('cal.del');
  T.eq(await N('N.cal.list(' + D + ').filter(function (e) { return e.src === "me"; }).length'), 0, '刪除：真的拿掉了');
  await open('cal.open', { arg: { day: D + 1 } });
  await k('cal.e');
  T.ok(/班表/.test(await text()) && (await count('cal.del')) === 0, '別的系統登記的：沒有刪除鍵，說明去哪裡調整');
  T.eq(await N('N.cal.del("e2e.shift")'), true, 'cal.del(key) 刪掉班表');
  await closeAll(page);

  // ------------------------------------------------------------------
  T.section('fest.info 節慶說明');
  T.ok(await open('fest.info', {}), '打得開');
  T.ok(/聖誕節/.test(await sheetTitle(page)) && /進行中・第 3 天/.test(await text()), '預設是進行中的聖誕節');
  T.ok(/全城人潮 \+20%/.test(await text()) && /現在生效中/.test(await text()), '寫出實際影響');
  T.ok(await disabled('fest.redeem'), '印章不夠：換紀念品的鍵不能按');
  T.eq(await top().locator('[data-k^="step."]').count(), 10, '聖誕節十件事');
  await look('07-fest-info');
  await row('十二個節慶一覽');
  T.eq(await top().locator('[data-k^="fest."]').count(), 12, '十二個節慶');
  await look('08-fest-list');
  await closeAll(page);

  // ------------------------------------------------------------------
  T.section('fest.stall 聖誕市集');
  T.ok(await open('fest.stall', {}), '打得開');
  T.ok((await count('fair.xmas')) === 1 && (await count('fair.winterfair')) === 1, '列出聖誕節和冬季市集');
  await look('09-fairs');
  await k('fair.xmas');
  T.ok(/聖誕節/.test(await sheetTitle(page)) && (await count('stall.shop')) === 1, '進到聖誕節的攤位');
  await look('10-fair');
  const L0 = (await ledger()).length;
  // 買東西
  await k('stall.shop');
  await k('goods.cocoa');
  await chip('2 個');
  const cocoa = await N('N.fair.goods("xmas").filter(function (g) { return g.key === "cocoa"; })[0]');
  const c0 = (await snap(page)).coin;
  await look('11-buy');
  await k('buy.go');
  let s2 = await snap(page);
  T.eq([c0 - s2.coin, s2.inv[cocoa.id]], [cocoa.price * 2, 2], '買兩杯熱可可：錢扣了、背包多 2 杯');
  T.ok(/集章卡多了一個章/.test(await text()), '第一次買：蓋章');
  await back();
  await k('goods.ball');
  await k('buy.go');
  const ball = await N('N.fair.goods("xmas").filter(function (g) { return g.key === "ball"; })[0]');
  T.eq((await snap(page)).inv[ball.id], 1, '買一顆彩球（裝飾）');
  await back(); await back();
  // 打卡
  const m1 = (await snap(page)).min;
  await k('stall.tree');
  await look('12-visit');
  await k('visit.go');
  T.eq((await snap(page)).min - m1, 25, '看大聖誕樹：花 25 分鐘');
  T.ok(/集章卡蓋了一個章/.test(await text()), '蓋章');
  await look('13-visit-done');
  await back();
  T.ok(await top().locator('[data-k="stall.tree"]', { hasText: '今天蓋過章' }).count() === 1, '攤位清單：今天蓋過章');
  // 問答
  await k('stall.quiz');
  const c1 = (await snap(page)).coin;
  await k('quiz.go');
  T.eq(c1 - (await snap(page)).coin, 10, '問答報名費 10 NC');
  const qs = await N('N.R.quizPick(N.R.fest("xmas"), ' + D + ')');
  for (let i = 0; i < 3; i++) {
    T.ok((await text()).indexOf(qs[i][0]) >= 0, '第 ' + (i + 1) + ' 題');
    if (i === 0) await look('14-quiz');
    await top().locator('[data-k="quiz.opt"]', { hasText: qs[i][1][qs[i][2]] }).first().click(); await wait(350);
  }
  T.ok(/答對 3／3 題/.test(await text()) && /問答滿分章/.test(await text()), '三題全對：滿分章');
  await look('15-quiz-done');
  await back();
  await k('stall.quiz');
  T.ok(await disabled('quiz.go'), '今天答過了：不能再答');
  await back();
  // 寫卡片
  await k('stall.card');
  await chip('雪花');
  const c2 = (await snap(page)).coin;
  await look('16-write');
  await k('write.go');
  T.eq(c2 - (await snap(page)).coin, 15, '寫聖誕卡 15 NC');
  T.ok(/一年寫一張/.test(await text()), '寫好了：一年一張');
  await back();
  // 倒數日曆
  await k('stall.advent');
  await k('advent.go');
  T.ok(/第 3 格打開了/.test(await text()), '倒數日曆：開了第 3 格');
  T.ok(await disabled('advent.go'), '今天開過了');
  await look('17-advent');
  await back();
  // 小遊戲攤位：小遊戲還沒做好的時候標「開發中」且不能按
  await k('stall.ring');
  await wait(600);
  const mok = await top().locator('[data-k="mini.go"]').first().getAttribute('data-ok');
  T.ok(mok === '1' ? !(await disabled('mini.go')) : (await disabled('mini.go')) && /開發中/.test(await text()), '小遊戲攤位：' + (mok === '1' ? '可以玩' : '標「開發中」、不能按'));
  await look('18-mini');
  await back();
  // 集滿五個章：換紀念品
  const st = await N('N.fair.state("xmas")');
  T.eq([st.stamps, st.need], [5, 5], '五個攤位各蓋一個章（5／5）');
  await k('fest.redeem');
  T.ok(/換到了「聖誕節紀念雪花球」/.test(await text()), '換到紀念雪花球');
  T.eq(((await snap(page)).items || []).filter((x) => x.id === 'fest.xmas.keep.1').map((x) => x.n), ['聖誕節紀念雪花球'], '紀念品收進收藏品');
  T.ok(await disabled('fest.redeem'), '今年換過了：不能再換');
  await look('19-redeem');
  await closeAll(page);
  const led = (await ledger()).slice(0, (await ledger()).length - L0);
  T.eq(led.filter((e) => e.src === 'news.fest').map((e) => e.amt).sort((a, b) => a - b), [-cocoa.price * 2, -15, -ball.price, -10].sort((a, b) => a - b), '帳本：熱可可、彩球、問答、卡片四筆（src news.fest）');
  T.ok(led.some((e) => /聖誕節・熱可可 ×2/.test(e.memo)), '帳本的說明寫得出買了什麼');

  // ------------------------------------------------------------------
  T.section('布置我的家');
  T.ok(await ev(() => !!window.NeonNews.open.home({ venue: 'home.rooms' })), '打得開（在家）');
  await wait(380);
  await chip('金色');
  await k('decor.place');
  T.eq(await N('N.home.list()'), [{ id: ball.id, n: '彩球', count: 1, tone: 'gold' }], '彩球擺到客廳（金色）');
  T.eq((await snap(page)).inv[ball.id] || 0, 0, '背包少一顆');
  await look('20-decor');
  await ev(() => { window.NeonUI.closeAll(); window.NeonNews.open.home({}); });
  await wait(380);
  T.ok((await disabled('decor.take')) && /你不在家/.test(await text()), '不在家：不能收、說明原因');
  await closeAll(page);

  // ------------------------------------------------------------------
  T.section('重新整理之後都還在');
  const keepExpr = 'JSON.stringify([N.fair.state("xmas"), N.cal.list(' + (D + 2) + ').map(function (e) { return e.key; }), N.home.list(), N.unread(), N.today().map(function (t) { return t.title; }), JSON.parse(localStorage.getItem("warmth.neon.save")).hub ? 1 : 0])';
  const keep = await N(keepExpr);
  const coinBefore = (await snap(page)).coin;
  await reload(page, { quiet: true });
  await ev(() => window.NeonUI.closeAll());
  T.eq(await N(keepExpr), keep, '集章、換過的紀念品、行事曆、家裡的布置、已讀、今天的報紙都一樣');
  T.eq((await snap(page)).coin, coinBefore, '霓幣一樣（沒有重複發東西）');
  await open('wx.open', {});
  T.ok(/關著/.test(await text()), '帶傘提醒還是關著');
  await open('news.open', {});
  T.ok(await disabled('news.read'), '今天的報紙還是讀過了（不能再讀一次拿心情）');
  await open('fest.stall', { arg: { fest: 'xmas', stall: 'advent' } });
  T.ok(await disabled('advent.go'), '倒數日曆今天那格還是開過了');
  await closeAll(page);

  // ------------------------------------------------------------------
  T.section('睡一晚');
  await sleepOnce();
  const s3 = await snap(page);
  T.eq(s3.day, D + 1, '第 ' + (D + 1) + ' 天');
  T.eq(s3.wx, fcTomorrow, '今天的天氣＝昨天的預報（' + fcTomorrow + '）');
  T.ok((await N('N.unread()')) > 0, '新的一天有新的報紙');
  await open('fest.stall', { arg: { fest: 'xmas', stall: 'advent' } });
  T.ok(!(await disabled('advent.go')) && /打開第 4 格/.test(await text()), '倒數日曆：今天可以開第 4 格');
  await back();
  await k('stall.quiz');
  T.ok(!(await disabled('quiz.go')), '問答：今天又可以答');
  await closeAll(page);
  T.eq((await N('N.fair.state("xmas")')).redeemed, true, '紀念品今年還是換過了');

  T.section('沒有錯誤');
  T.eq(env.errors, [], '整個過程沒有頁面錯誤');
  T.eq(env.warns.filter((w) => /新霓日報/.test(w)), [], '日報沒有印警告');
  console.log('  （還沒寫好的檔案：' + (env.missing.join('、') || '沒有') + '）');
} catch (e) {
  T.ok(false, '測試中斷：' + ((e && e.stack) || e));
  try { await shot(page, 'news-zz-crash'); } catch (e2) {}
  if (env.errors.length) console.log('  頁面錯誤：', env.errors.slice(0, 5));
}
await env.finish(T);

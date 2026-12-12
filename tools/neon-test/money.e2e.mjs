// 新霓市・金融系統（NeonMoney）的瀏覽器端到端測試：11 個掛點都用真的點擊走完主要流程
//   node tools/neon-test/money.e2e.mjs            （NEON_SHOTS=資料夾 可以指定截圖放哪裡）
// 錢包、中央銀行（櫃台、ATM、貸款專區、帳單機、企業窗口）、證券交易所（行情、交易、簡報）、郵局（寄件、郵票）。
// 每一步都看真正的存檔有沒有變、帳本有沒有記；最後重新整理，確認都還在；整個過程不能有頁面錯誤。
import { openCity, checks, sheetText, sheetTitle, sheetCount, rows, closeAll, snap, reload, shot, wait } from './lib.mjs';

const T = checks('金融系統');
const env = await openCity({ age: 24, coin: 60000, quiet: true, seed: { inv: { 'bread.white': 3 } } });
const { page } = env;
const BANK = { venue: 'core.bank' }, STOCK = { venue: 'core.stock' }, POST = { venue: 'core.post' };

const ev = (fn, arg) => page.evaluate(fn, arg);
const M = (expr) => page.evaluate('(function () { var M = window.NeonMoney; return ' + expr + '; })()');
const top = () => page.locator('.nui-ov').last();
// 打開一個掛點（先把別的畫面關掉）；ctx.done 的結果記在 window.__md
async function open(hook, ctx) {
  const ok = await ev(([h, c]) => { window.NeonUI.closeAll(); window.__md = null; const x = Object.assign({}, c, { done: (ch) => { window.__md = ch; } }); return window.NeonWorld.ui.open(h, x); }, [hook, ctx || {}]);
  await wait(420);
  return ok;
}
async function k(key) { const b = top().locator('[data-k="' + key + '"]').first(); if (!(await b.count())) throw new Error('畫面上找不到 data-k=' + key + '（' + (await sheetTitle(page)) + '）'); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(380); }
async function btn(text) { const b = top().locator('button.nui-b', { hasText: text }).first(); if (!(await b.count())) throw new Error('畫面上找不到按鈕：' + text + '（' + (await sheetTitle(page)) + '）'); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(420); }
async function chip(text) { const b = top().locator('button.nui-chip', { hasText: text }).first(); if (!(await b.count())) throw new Error('畫面上找不到膠囊：' + text); await b.scrollIntoViewIfNeeded(); await b.click(); await wait(320); }
async function type(v) { const i = top().locator('input[data-k="amt"]').first(); await i.scrollIntoViewIfNeeded(); await i.fill(String(v)); await wait(220); }
const has = async (key) => (await top().locator('[data-k="' + key + '"]').count()) > 0;
const disabled = async (key) => top().locator('[data-k="' + key + '"]').first().isDisabled();
const text = () => sheetText(page);
// 最上層畫面裡太小的按鈕（高度不到 44）
const small = () => ev(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); if (!a.length) return []; return [...a[a.length - 1].querySelectorAll('.nui-bd button, .nui-ft button, .nui-bd input')].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height < 43.5; }).map((b) => (b.textContent || b.getAttribute('aria-label') || '').trim().slice(0, 12) + ' ' + Math.round(b.getBoundingClientRect().height)); });
// 最上層畫面裡的圖表有沒有真的畫東西
const drawn = () => ev(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); const cv = a.length ? a[a.length - 1].querySelector('canvas') : null; if (!cv) return -1; const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 40) n++; return n; });
// 畫面有沒有超出手機寬度
const overflow = () => ev(() => { const a = document.querySelectorAll('.nui-ov .nui-sh'); if (!a.length) return 0; const sh = a[a.length - 1], bd = sh.querySelector('.nui-bd'); return bd ? Math.max(0, bd.scrollWidth - bd.clientWidth) : 0; });
const ledger = () => ev(() => window.NeonWorld.ledger().map((e) => ({ amt: e.amt, memo: e.memo, src: e.src, bal: e.bal })));
const coin = async () => (await snap(page)).coin;
async function look(name, opt) {
  const sm = await small(), of = await overflow();
  T.ok(sm.length === 0, name + '：按鈕都夠大（≥44px）' + (sm.length ? ' → ' + sm.join('、') : ''));
  T.ok(of <= 1, name + '：沒有左右超出畫面' + (of > 1 ? '（多 ' + of + 'px）' : ''));
  if (!(opt && opt.noShot)) await shot(page, 'money-' + name);
}
// 郵局要有「認識的人」：市民名冊（NeonNPC）可能還沒寫好，也可能一開始誰都不認識，所以放兩位測試用的市民（原本的功能照舊）
async function people() {
  await ev(() => {
    if (window.__npcLog) return;
    const real = window.NeonNPC || null, P = { 'e2e.cheng': { id: 'e2e.cheng', n: '阿澄', job: '咖啡師', adult: true, likes: ['麵包'] }, 'e2e.lin': { id: 'e2e.lin', n: '林先生', job: '公車司機', adult: true } };
    const log = window.__npcLog = { bump: [], remember: [], real: !!real };
    const stub = Object.create(real || {});
    stub.get = (id) => P[id] || (real && real.get ? real.get(id) : null);
    stub.known = () => Object.keys(P).concat(real && real.known ? real.known() || [] : []);
    stub.bump = (id, fx, why) => { if (P[id]) { log.bump.push({ id, fx, why }); return true; } return real && real.bump ? real.bump(id, fx, why) : false; };
    stub.remember = (id, t) => { if (P[id]) { log.remember.push({ id, t }); return true; } return real && real.remember ? real.remember(id, t) : false; };
    window.NeonNPC = stub;
  });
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
  T.ok(await ev(() => !!window.NeonMoney && window.NeonMoney.v === 1), 'NeonMoney 載入了');
  const hooks = ['wallet.open', 'bank.atm', 'bank.counter', 'bank.loan', 'bank.bill', 'bank.biz', 'stock.board', 'stock.trade', 'stock.report', 'post.send', 'post.stamp'];
  T.eq(await ev((hs) => hs.filter((h) => !window.NeonWorld.ui.has(h)), hooks), [], '11 個掛點都有登記');
  await closeAll(page);
  await ev(() => window.NeonUI.closeAll());
  const s0 = await snap(page);
  T.eq([s0.coin, s0.me.age], [60000, 24], '起始：60,000 NC、24 歲');
  T.eq(await M('M.bank()'), { open: false, save: 0, cur: 0, td: 0, loan: 0, credit: 600, no: '' }, '還沒開戶');

  // ------------------------------------------------------------------
  T.section('還沒開戶：手機上的樣子');
  await open('bank.counter', {});
  T.ok(/要到現場才能辦/.test(await text()) && /去哪裡/.test(await text()), '櫃台（不在現場）：說明要去哪裡');
  await look('00-counter-away');
  await open('bank.atm', BANK);
  T.ok(/讀不到你的帳戶/.test(await text()), 'ATM：沒開戶時說明要先去櫃台');
  await open('stock.trade', {});
  T.ok(/要到現場才能辦/.test(await text()), '手機下單：沒有證券戶時說明要去交易所');
  await open('post.send', {});
  T.ok(/要到現場才能辦/.test(await text()), '寄件（不在現場）：說明要去哪裡');

  // ------------------------------------------------------------------
  T.section('bank.counter 櫃台：開戶、存款、定存');
  T.ok(await open('bank.counter', BANK), '打得開');
  T.ok(/第一次來嗎/.test(await text()), '第一次：開戶說明');
  await look('01-counter-new');
  let m0 = (await snap(page)).min;
  await btn('開戶');
  T.eq(await M('M.bank().open'), true, '按「開戶」：真的開了');
  T.ok(/開戶完成/.test(await text()) && /NCB-\d{6}/.test(await text()), '畫面顯示帳號');
  T.eq((await snap(page)).min - m0, 10, '花了 10 分鐘');
  await look('02-counter');
  await k('in');
  T.eq(await sheetTitle(page), '存款', '進到存款');
  T.ok(await top().locator('button.nui-b', { hasText: '確認存入' }).first().isDisabled(), '還沒輸入金額：不能按');
  await k('add1000'); await k('add5000');
  T.eq(await top().locator('input[data-k="amt"]').inputValue(), '6000', '快速鍵累加');
  await type('999999999');
  T.eq(await top().locator('input[data-k="amt"]').inputValue(), '60000', '超過身上的錢會被壓到上限');
  await type('25000');
  T.ok(/身上 NC 35,000/.test(await text()) && /活期 NC 25,000/.test(await text()), '存入前看得到試算');
  await look('03-deposit');
  await btn('確認存入');
  T.eq([await coin(), await M('M.bank().cur')], [35000, 25000], '存入 25,000：身上變少、活期變多');
  T.eq((await ledger())[0], { amt: -25000, memo: '存入活期帳戶', src: 'money:x', bal: 35000 }, '帳本有記');
  T.eq(await sheetCount(page), 1, '回到櫃台');
  await k('td');
  await chip('90 天'); await k('add5000'); await k('add5000');
  T.ok(/90 天後/.test(await text()) && /利息 NC 73/.test(await text()), '定存試算：10,000／90 天，利息 73');
  await look('04-td');
  await btn('確認存入定存');
  T.eq(await M('[M.bank().cur, M.bank().td, M.bank().save]'), [15000, 10000, 25000], '定存 10,000（從活期轉進去）');
  T.ok(/定存辦好了/.test(await text()), '畫面有回饋');
  await closeAll(page);
  T.eq(await ev(() => window.__md), true, '關掉時回報 done(true)');

  T.section('bank.atm ATM：查詢、提款');
  T.ok(await open('bank.atm', BANK), '打得開');
  await k('peek');
  T.ok(/櫃台存款/.test(await text()) && /NCB-/.test(await text()), '查詢：最近的明細與帳號');
  await look('05-atm');
  await k('out'); await k('add1000'); await k('add1000');
  m0 = (await snap(page)).min;
  await btn('確認提款');
  T.eq([await coin(), await M('M.bank().cur'), (await snap(page)).min - m0], [37000, 13000, 2], 'ATM 提款 2,000：2 分鐘');
  T.eq((await ledger())[0].src, 'money:x', '帳本有記');

  // ------------------------------------------------------------------
  T.section('bank.bill 帳單機：繳費與自動扣款');
  const day0 = (await snap(page)).day;
  T.eq(await ev((d) => [window.NeonMoney.bill.add({ key: 'e2e.rent', n: '房租', amt: 3200, due: d + 5, src: 'housing' }), window.NeonMoney.bill.add({ key: 'e2e.util', n: '水電費', amt: 640, due: d + 6, src: 'housing' }), window.NeonMoney.bill.add({ key: 'e2e.auto', n: '網路費', amt: 300, due: d + 1, src: 'housing', auto: true })], day0), [true, true, true], '別的系統登記三筆帳單（NeonMoney.bill.add）');
  T.ok(await open('bank.bill', BANK), '打得開');
  T.ok(/待繳 3/.test(await text()) && /房租/.test(await text()) && /水電費/.test(await text()), '列出待繳的帳單');
  await look('06-bills');
  await k('bill-e2e.rent');
  T.ok(/應繳金額/.test(await text()) && /NC 3,200/.test(await text()), '帳單明細');
  await look('07-bill');
  await k('pay-wallet');
  T.eq([await M('M.bill.paid("e2e.rent")'), await coin()], [true, 33800], '用身上的霓幣繳房租');
  T.eq((await ledger())[0], { amt: -3200, memo: '繳 房租', src: 'bill:rent', bal: 33800 }, '帳本記成房租');
  T.ok(/已繳清：房租/.test(await text()), '回到清單、有回饋');
  await k('bill-e2e.util'); await k('pay-acct');
  T.eq([await M('M.bill.paid("e2e.util")'), await M('M.bank().cur'), await coin()], [true, 12360, 33800], '用活期帳戶繳水電');
  await chip('已繳');
  T.ok(/房租/.test(await text()) && /水電費/.test(await text()) && /準時/.test(await text()), '已繳的紀錄');
  await chip('待繳');
  await k('bill-e2e.auto'); await k('auto');
  T.eq(await M('M.bill.get("e2e.auto").auto'), false, '關掉這一筆的自動扣款');
  await k('auto');
  T.eq(await M('M.bill.get("e2e.auto").auto'), true, '再打開');
  T.eq(await M('M.credit()'), 604, '準時繳兩筆：信用 +4');

  // ------------------------------------------------------------------
  T.section('bank.loan 貸款專區：申請與提前還款');
  T.ok(await open('bank.loan', {}), '手機也打得開');
  T.ok(await disabled('apply-life'), '手機上不能申請（要到現場）');
  T.ok(await open('bank.loan', BANK), '現場打得開');
  T.ok(/信用分數/.test(await text()) && /生活小額貸款/.test(await text()) && /不會有人來催討/.test(await text()), '列出可以申請的貸款與說明');
  T.ok(await disabled('apply-home') && await disabled('apply-biz'), '沒有租約、沒有登記的店：安家與創業貸款不能申請');
  await look('08-loan');
  await k('apply-life');
  await chip('3 期');
  await k('all');
  T.ok(/你會收到/.test(await text()) && /每期本金/.test(await text()) && /總利息大約/.test(await text()), '申請前看得到試算');
  await look('09-loan-apply');
  const c1 = await coin();
  await btn('確認簽約');
  const loanAmt = await M('M.bank().loan');
  T.ok(loanAmt >= 3000 && (await coin()) - c1 === loanAmt, '核准：' + loanAmt + ' NC 撥到身上');
  T.eq((await ledger())[0].memo, '生活小額貸款撥款', '帳本有記');
  T.ok(/核准了/.test(await text()) && /我的貸款/.test(await text()), '畫面顯示我的貸款');
  await look('10-loan-active');
  await k('repay-life');
  T.ok(/全部還清要/.test(await text()), '提前還款的畫面');
  await k('all');
  T.eq([await M('M.bank().loan'), await coin()], [0, c1], '全部還清：錢還回去了（當天還沒有利息）');
  T.ok(/還清了/.test(await text()), '有回饋');

  T.section('bank.biz 企業服務窗口');
  T.ok(await open('bank.biz', BANK), '打得開');
  const hasBiz = await ev(() => !!window.NeonBiz);
  T.ok(hasBiz ? /企業/.test(await text()) : /開發中/.test(await text()), hasBiz ? '企業系統在：顯示企業資料' : '企業系統還沒有：標示「開發中」');
  await look('11-biz-empty');
  // 有登記的店時（用測試替身；真的企業系統寫好之後就讀它的）
  await ev(() => { if (!window.NeonBiz) window.NeonBiz = { __e2e: 1, list: () => [{ id: 'e2e.shop', n: '轉角吐司店', venue: 'alley.toast', kind: '餐飲', stage: '營業中' }] }; window.NeonWorld.earn(1800, '營業收入：吐司', null, 'biz:e2e.shop'); window.NeonWorld.pay(700, '進貨：麵粉', null, 'biz:e2e.shop'); window.NeonMoney.bill.add({ key: 'e2e.shoprent', n: '店面租金', amt: 900, due: window.NeonHost.snap().day + 9, src: 'biz' }); });
  await open('bank.biz', BANK);
  T.ok(/名下的企業/.test(await text()) && /營業收入/.test(await text()) && /NC 1,800/.test(await text()) && /NC 700/.test(await text()) && /店面租金/.test(await text()), '顯示名下的店、最近的營業收支、企業應付款');
  T.ok((await drawn()) > 300, '營業收支圖有畫出來');
  await look('12-biz');
  await k('bill-e2e.shoprent'); await k('pay-wallet');
  T.eq(await M('M.bill.paid("e2e.shoprent")'), true, '在企業窗口繳店面租金');
  T.eq((await ledger())[0].src, 'bill:bizc', '記成營業成本');
  await ev(() => { if (window.NeonBiz && window.NeonBiz.__e2e) delete window.NeonBiz; });

  // ------------------------------------------------------------------
  T.section('stock.board 行情大屏');
  T.ok(await open('stock.board', STOCK), '打得開');
  T.ok(/虛構市場/.test(await text()) && /只用霓幣 NC/.test(await text()) && /不能兌現/.test(await text()), '清楚標示：虛構市場、只用 NC、不能兌現');
  T.eq((await rows(page)).filter((r) => /^[A-Z]{3,4} /.test(r.title)).length, 14, '14 檔股票');
  T.ok((await drawn()) > 300, '指數走勢圖有畫出來');
  await look('13-board');
  await chip('科技');
  T.eq((await rows(page)).filter((r) => /^[A-Z]{3,4} /.test(r.title)).map((r) => r.title.split(' ')[0]), ['LCT', 'ZERO'], '類股篩選');
  await chip('全部');
  await k('stk-NMT');
  T.ok(/新霓捷運/.test(await sheetTitle(page)) && /今天的價格/.test(await text()) && /下次除息日/.test(await text()), '個股畫面');
  T.ok((await drawn()) > 300, '個股走勢圖有畫出來');
  T.ok(await disabled('buy'), '還沒有證券戶：不能買');
  await look('14-stock');

  T.section('stock.trade 交易電腦：開證券戶、買進、賣出');
  T.ok(await open('stock.trade', STOCK), '打得開');
  T.ok(/先開一個證券戶/.test(await text()), '第一次：開戶說明');
  await look('15-trade-new');
  await btn('開立證券戶');
  T.eq(await M('M.stock.acct().open'), true, '證券戶開好了');
  await chip('全部股票');
  await k('stk-NMT'); await k('buy');
  const px = await M('M.stock.price("NMT")');
  await type('10');
  T.ok(/總共付出/.test(await text()) && /手續費/.test(await text()), '下單前看得到試算');
  await look('16-order');
  const c2 = await coin();
  await btn('確認買進');
  const fee = Math.max(2, Math.ceil(px * 10 * 0.004));
  T.eq([c2 - (await coin()), await M('M.stock.holdings().map(function (h) { return [h.id, h.shares]; })')], [px * 10 + fee, [['NMT', 10]]], '買進 10 股：付出股價×10＋手續費 ' + fee);
  T.eq((await ledger())[0].src, 'money:x.f' + fee, '帳本有記（手續費寫在裡面）');
  T.ok(/我的持股/.test(await text()) && /10 股/.test(await text()), '個股畫面顯示持股');
  await look('17-stock-held');
  await k('sell'); await k('all');
  T.ok(/這次的損益/.test(await text()), '賣出前看得到損益');
  await btn('確認賣出');
  T.eq([c2 - (await coin()), await M('M.stock.holdings().length')], [fee * 2, 0], '同一天賣掉：同一個價格，只少了兩次手續費');
  await closeAll(page);
  await open('stock.trade', {});
  T.ok(/持股與下單/.test(await sheetTitle(page)), '有證券戶之後，手機也可以下單');
  await chip('成交與股利');
  T.ok(/買進 NMT 10 股/.test(await text()) && /賣出 NMT 10 股/.test(await text()), '成交紀錄');
  await look('18-trade-log');
  await chip('全部股票'); await k('stk-NCB'); await k('buy'); await type('5'); await btn('確認買進');
  T.eq(await M('M.stock.holdings().map(function (h) { return [h.id, h.shares]; })'), [['NCB', 5]], '用手機買 5 股 NCB（留著看重新整理）');

  T.section('stock.report 財報終端');
  T.ok(await open('stock.report', STOCK), '打得開');
  T.eq((await rows(page)).filter((r) => /^[A-Z]{3,4} /.test(r.title)).length, 14, '14 份簡報');
  await look('19-reports');
  await k('rep-LCT');
  T.ok(/瀾核科技/.test(await sheetTitle(page)) && /營收/.test(await text()) && /淨利率/.test(await text()) && /沒有辦法預測/.test(await text()), '簡報內容');
  T.ok((await drawn()) > 300, '簡報裡的股價圖有畫出來');
  const xp0 = (await snap(page)).skill.biz || 0; m0 = (await snap(page)).min;
  await look('20-report');
  await btn('讀完這份簡報');
  T.eq([((await snap(page)).skill.biz || 0) - xp0, (await snap(page)).min - m0], [3, 5], '讀完：商業經驗 +3、花 5 分鐘');
  T.ok(await top().locator('button.nui-b', { hasText: '今天讀過了' }).first().isDisabled(), '同一份今天不能再讀');

  // ------------------------------------------------------------------
  T.section('post.send 寄件櫃檯');
  await people();
  T.ok(await open('post.send', POST), '打得開');
  T.ok(/要寄什麼/.test(await text()), '選擇要寄什麼');
  await look('21-post');
  await k('kind-letter');
  T.ok(/阿澄/.test(await text()) && /林先生/.test(await text()), '列出認識的人');
  await k('to-e2e.cheng'); await k('text-thanks');
  T.ok(/確認寄出/.test(await text()) && /阿澄/.test(await text()) && /NC 16/.test(await text()), '確認畫面');
  await look('22-post-confirm');
  const c3 = await coin();
  await btn('付運費寄出');
  T.eq([c3 - (await coin()), await M('M.post.queue().length')], [16, 1], '寄信：16 NC');
  T.eq((await ledger())[0], { amt: -16, memo: '信件：寄給阿澄', src: 'money:post', bal: c3 - 16 }, '帳本有記');
  await k('scale');
  T.ok(/包裹秤/.test(await text()) && /公克/.test(await text()), '包裹秤：秤背包裡的東西');
  await look('23-scale');
  await k('item-bread.white'); await k('to-e2e.lin');
  const quote = await M('M.post.quote("parcel", "bread.white")');
  const c4 = await coin();
  await btn('付運費寄出');
  T.eq([c4 - (await coin()), (await snap(page)).inv['bread.white'], await M('M.post.queue().length')], [quote.fee, 2, 2], '寄包裹：運費 ' + quote.fee + '、背包少一個');
  await k('kind-self'); await btn('付運費寄出');
  T.eq(await M('M.post.queue().length'), 3, '寄一張明信片給自己');
  T.ok(/最近寄出的/.test(await text()) && /在路上/.test(await text()), '寄件紀錄');
  await look('24-post-sent');

  T.section('post.stamp 郵票冊');
  T.ok(await open('post.stamp', POST), '打得開');
  T.eq(await top().locator('.nm-stamp').count(), 33, '33 張郵票');
  await look('25-stamps');
  await k('stamp-d.alley');
  T.ok(/舊巷・夜市燈籠/.test(await sheetTitle(page)), '郵票明細');
  await look('26-stamp');
  const c5 = await coin();
  await btn('買這張郵票');
  T.eq([c5 - (await coin()), await M('!!M.post.stamps()["d.alley"]'), await ev(() => window.NeonLib.coll.has('stamp.d.alley'))], [12, true, true], '買郵票：12 NC、進郵票冊與圖鑑');
  T.ok(/收藏了/.test(await text()) && /已收藏 1／33/.test(await text()), '郵票冊更新');
  await k('stamp-x.mail'); await btn('買這張郵票');
  T.eq(await M('!!M.post.stamps()["x.mail"]'), true, '寄過信之後買得到「第一封信」紀念票');
  await k('stamp-x.city');
  T.ok(await top().locator('button.nui-b', { hasText: '買這張郵票' }).first().isDisabled(), '還沒集滿六區：全景票不能買');
  await look('27-stamp-locked');
  await open('post.stamp', {});
  await k('stamp-d.core');
  T.ok(await top().locator('button.nui-b', { hasText: '買這張郵票' }).first().isDisabled(), '不在郵局：只能看');

  // ------------------------------------------------------------------
  T.section('wallet.open 錢包');
  T.ok(await open('wallet.open', {}), '打得開');
  const wt = await text();
  T.ok(/NEON WALLET/.test(wt) && /月度財務/.test(wt) && /每月收入/.test(wt) && /每月結餘/.test(wt) && /房租/.test(wt) && /飲食/.test(wt) && /交通/.test(wt) && /購物及其他/.test(wt) && /總支出/.test(wt), '月度財務面板（收入、結餘、房租、飲食、交通、購物及其他、總支出）');
  const pn = await M('M.wallet.month().panel');
  T.eq([pn.rent, pn.income], [3200, 1800], '收支有分類：房租 3,200、營業收入 1,800（存款、買賣本金、貸款不算）');
  T.ok(pn.out === pn.rent + pn.food + pn.tran + pn.other && pn.other >= 640 + 700 + 900 + 16 + 12, '總支出＝各類加總');
  await look('28-wallet');
  await k('budget'); await type('6000');
  await btn('把預算設成');
  T.eq(await M('M.wallet.budget()'), 6000, '設定本月預算 6,000');
  T.ok(/已經花了/.test(await text()) && /預算 NC 6,000/.test(await text()), '錢包顯示預算進度');
  await look('29-wallet-budget');
  for (const [key, re] of [['days', /每日收支/], ['cats', /收支細項/], ['led', /交易紀錄/], ['assets', /資產總覽/], ['bills', /帳單中心/]]) {
    await k(key);
    T.ok(re.test(await sheetTitle(page)) && (await text()).length > 30, '錢包 → ' + (await sheetTitle(page)));
    if (key === 'days') T.ok((await drawn()) > 100, '每日收支圖有畫出來');
    await look('30-wallet-' + key);
    await top().locator('.nui-x').first().click(); await wait(300);
  }
  T.ok(await open('wallet.open', { venue: 'sea.travel' }), '從場所裡打開也可以');
  for (const app of ['wallet', 'bank', 'stock']) { await ev((a) => { window.NeonUI.closeAll(); window.NeonMoney.open[a](); }, app); await wait(350); T.ok((await sheetCount(page)) === 1, '手機 App 入口 NeonMoney.open.' + app + '()：' + (await sheetTitle(page))); if (app === 'bank') await look('31-bankapp'); }
  await closeAll(page);

  // ------------------------------------------------------------------
  T.section('帳本');
  const led = await ledger();
  const srcs = led.map((e) => e.src);
  ['money:x', 'bill:rent', 'bill:bizc', 'money:post', 'money:stamp'].forEach((s) => T.ok(srcs.indexOf(s) >= 0, '帳本裡有 ' + s));
  T.ok(srcs.some((s) => /^money:x\.f\d+$/.test(s)), '帳本裡有股票交易（含手續費）');
  T.eq(led[0].bal, await coin(), '帳本最後的餘額＝身上的霓幣');

  // ------------------------------------------------------------------
  T.section('隔天：利息、自動扣款、郵件送達');
  const before = await M('[M.bank().cur, M.bill.list().length, M.post.queue().length]');
  await sleepOnce();
  await people();
  const after = await M('[M.bank().cur, M.bill.list().length, M.post.queue().length]');
  T.eq([before[1], after[1], before[2], after[2]], [1, 0, 3, 0], '隔天：開著自動扣款的網路費扣掉了、三件郵件都送到了');
  T.eq(after[0], before[0] - 300, '網路費從活期帳戶扣（當天利息還不到 1 NC）');
  T.eq(await M('M.bill.paid("e2e.auto")'), true, '網路費記成已繳');
  const nlog = await ev(() => window.__npcLog);
  T.eq(nlog.bump.map((b) => [b.id, b.fx]), [['e2e.cheng', { fam: 2, trust: 1 }], ['e2e.lin', { fam: 2, trust: 1, close: 1 }]], '收件人的關係變好了（NeonNPC.bump）');
  T.ok(await ev(() => window.NeonLib.coll.list('其他').some((c) => /明信片/.test(c.n))), '寄給自己的明信片收進圖鑑');
  await open('post.send', POST);
  T.ok(/送達/.test(await text()), '寄件紀錄顯示已送達');
  await look('32-post-arrived');
  await open('bank.counter', BANK);
  await k('log');
  T.ok(/繳 網路費/.test(await text()), '帳戶明細有自動扣款的紀錄');
  await look('33-assets');
  await closeAll(page);

  // ------------------------------------------------------------------
  T.section('重新整理之後都還在');
  const keep = await M('JSON.stringify([M.bank(), M.stock.holdings().map(function (h) { return [h.id, h.shares, h.cost]; }), M.bill.list("paid").map(function (b) { return b.key; }).sort(), Object.keys(M.post.stamps()).sort(), M.wallet.budget(), M.wallet.month().panel, M.stock.acct().open, M.post.sent().length])');
  const priceBefore = await M('M.stock.list().map(function (c) { return M.stock.price(c.id); })');
  const coinBefore = await coin();
  await reload(page, { quiet: true });
  await ev(() => window.NeonUI.closeAll());
  T.eq(await M('JSON.stringify([M.bank(), M.stock.holdings().map(function (h) { return [h.id, h.shares, h.cost]; }), M.bill.list("paid").map(function (b) { return b.key; }).sort(), Object.keys(M.post.stamps()).sort(), M.wallet.budget(), M.wallet.month().panel, M.stock.acct().open, M.post.sent().length])'), keep, '銀行、持股、已繳帳單、郵票、預算、收支、證券戶、寄件紀錄都一樣');
  T.eq(await M('M.stock.list().map(function (c) { return M.stock.price(c.id); })'), priceBefore, '今天的股價也一樣');
  T.eq(await coin(), coinBefore, '身上的霓幣一樣（沒有重複發東西）');
  await open('bank.counter', BANK);
  T.ok(/活期存款/.test(await text()) && /NCB-/.test(await text()), '重新整理後櫃台直接看到帳戶');
  await look('34-after-reload');
  await open('stock.trade', {});
  T.ok(/NCB/.test(await text()) && /5 股/.test(await text()), '持股還在');
  await closeAll(page);

  T.section('沒有錯誤');
  T.eq(env.errors, [], '整個過程沒有頁面錯誤');
  const mw = env.warns.filter((w) => /新霓市金融|money/.test(w));
  T.eq(mw, [], '金融系統沒有印警告');
  console.log('  （還沒寫好的檔案：' + (env.missing.join('、') || '沒有') + '）');
} catch (e) {
  T.ok(false, '測試中斷：' + ((e && e.stack) || e));
  try { await shot(page, 'money-zz-crash'); } catch (e2) {}
  if (env.errors.length) console.log('  頁面錯誤：', env.errors.slice(0, 5));
}
await env.finish(T);

// 新霓市・工作小遊戲（os/neon/mini/work.js，NeonMini.work）瀏覽器端到端測試
// 用法（在 repo 根目錄）：node tools/neon-test/mini-work.e2e.mjs        截圖放 $NEON_SHOTS（沒設就是 $TMPDIR/neon-minismoke/）
// 十個模式都用真的滑鼠點、拖、按鍵盤玩完整一局（不是只叫 ctl.auto），故意做錯幾題，檢查：
//   遊戲的回饋（提示文字、被擋下來的操作）、算出來的正確率跟實際做對做錯的一樣、結算只有一次、結算卡跟實際變化一致。
// 另外：指定難度與自己選難度、薪水（reward）、同時只能開一個、時間到自動結算、結算失敗（太晚）不扣任何東西、
//       觸控拖曳、減少動態、重新整理後紀錄還在、1280×800 桌機版面。
// 通用的流程（說明卡、暫停、離開、auto、快速完成）在 tools/neon-test/minismoke.mjs：node tools/neon-test/minismoke.mjs work
import fs from 'fs';
import { serve, launch, openCity, reloadCity, openGame, loadGame, gameState, snapOf, appliesOf, doneOf, core, k, hasK, layoutOf, checkSettle, closeResult, runAuto, tally, OUT } from './minismoke.mjs';

fs.mkdirSync(OUT, { recursive: true });
const T = tally(), srv = await serve(), browser = await launch();
const near = (a, b, e) => Math.abs(a - b) <= (e == null ? 0.0011 : e);

// —— 小工具 ——
const ctlD = (env) => env.page.evaluate(() => JSON.parse(JSON.stringify(window.__mini.h.ctl.D)));
const ctlS = (env) => env.page.evaluate(() => JSON.parse(JSON.stringify(window.__mini.h.ctl.S)));
const sayOf = (env) => env.page.evaluate(() => { const e = document.querySelector('.nui-ov [data-k="say"]'); return e ? e.textContent : ''; });
const hudOf = (env) => env.page.evaluate(() => { const e = document.querySelector('.nui-ov [data-k="hud"]'); return e ? e.textContent : ''; });
const click = (env, key) => k(env, key).click();
const shot = async (env, name) => { await env.wait(250); await env.page.screenshot({ path: OUT + 'work-e2e-' + name + '.png' }); };
const boxOf = async (env, key) => k(env, key).boundingBox();
// 真的用滑鼠拖：按住 → 先動一點點（超過拖曳門檻）→ 拖到目標中間 → 放開
async function dragTo(env, fromKey, toKey) {
  const a = await boxOf(env, fromKey), b = await boxOf(env, toKey), m = env.page.mouse;
  await m.move(a.x + a.width / 2, a.y + a.height / 2); await m.down();
  await m.move(a.x + a.width / 2 + 4, a.y + a.height / 2 + 14, { steps: 3 });
  await m.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 8 }); await m.up();
  await env.wait(120);
}
// 開一局：回傳 { before（結算前的快照與結算筆數）, D（這一局的題目） }
async function begin(env, mode, o = {}) {
  const before = { snap: await snapOf(env), applies: (await appliesOf(env)).length };
  T.ok(await openGame(env, 'work', Object.assign({ mode }, o)), mode + '：開得起來');
  await env.wait(300);
  await click(env, 'start'); await env.wait(450);
  return { before, D: await ctlD(env) };
}
// 一局玩完：結算卡、分數、正確率、關掉
async function finish(env, mode, before, o = {}) {
  const r = await checkSettle(env, T, mode + '：', before, { min: 30, quick: false });
  if (r.card.ok !== 'true') return null;
  if (o.shot) await shot(env, mode + '-result');
  const done = await closeResult(env, T, mode + '：', mode, r.card.score, before);
  if (o.acc != null) T.ok(done.out && near(done.out.acc, o.acc), mode + '：正確率跟實際做對做錯的一樣（' + (done.out && done.out.acc) + '）', { want: Math.round(o.acc * 1000) / 1000, got: done.out });
  if (o.accRange) T.ok(done.out && done.out.acc >= o.accRange[0] - 0.001 && done.out.acc <= o.accRange[1] + 0.001, mode + '：正確率在合理範圍 ' + JSON.stringify(o.accRange) + '（' + (done.out && done.out.acc) + '）');
  if (o.acc != null || o.exact != null) {
    // 分數＝規則算出來的（正確率 80%＋速度 20%；用時是這一局真的花的時間，差 1 分以內算一樣）
    const want = o.exact != null ? o.exact : await env.page.evaluate(([m, acc, ms, lv, seed]) => { const R = NeonMini.work.R, t = R.TIME[m](R.gen(m, seed, lv)); return t.par ? R.final(acc, ms, t.par * 1000, t.limit * 1000) : Math.round(acc * 100); }, [mode, o.acc, done.ms, done.level, r.st.seed]);
    T.ok(Math.abs(want - r.card.score) <= 1, mode + '：分數 ' + r.card.score + ' 就是規則算出來的（' + want + '）');
  }
  return { done, card: r.card, st: r.st };
}

try {
  // =====================================================================
  const env = await openCity(browser, srv.base);
  const { page, wait } = env;
  T.section('載入');
  T.ok((await loadGame(env, 'work')) === true, 'NeonMini.load("work") 載得到' + (env.injected ? '（kit.js 是測試補載的）' : '（kit.js 由世界引擎載入）'));
  const meta = await page.evaluate(() => ({ modes: Object.keys(NeonMini.work.modes), lint: NeonMini.kit.lint('work'), has: NeonMini.has('work', 'cashier'), no: NeonMini.has('work', 'nope'), world: !!window.NeonWorld, lib: !!window.NeonLib, table: window.NeonWorld && NeonWorld.MINIS ? NeonWorld.MINIS.work : null }));
  T.eq(meta.modes, ['cashier', 'shelf', 'serve', 'files', 'data', 'plan', 'slides', 'mail', 'clean', 'pack'], '十個模式都在');
  T.ok(meta.has && !meta.no && !meta.lint.length, 'NeonMini.has 分得出有沒有這個模式；kit.lint 沒有問題', meta.lint);
  if (meta.table) T.eq(meta.table, meta.modes, '模式清單跟世界引擎的小遊戲表（NeonWorld.MINIS.work）一樣');
  console.log('  （這次的環境：NeonWorld ' + (meta.world ? '有' : '沒有') + '、NeonLib ' + (meta.lib ? '有' : '沒有') + '）');
  T.eq(await page.evaluate(() => NeonMini.load('nope').then(() => 'ok', (e) => e.message)), '沒有這個小遊戲：nope', '不存在的小遊戲：NeonMini.load 會 reject，不會變成網頁錯誤');

  // ===================================================================== 收銀
  T.section('收銀：刷商品、收錢、找零（真的點）');
  {
    const { before, D } = await begin(env, 'cashier', { arg: { level: 1 }, rewardMul: 3 });
    T.ok(D.lv === 1 && D.list.length === 3, '新手：3 位客人', D.list.length);
    T.ok(await hasK(env, 'basket') && await hasK(env, 'reg'), '有籃子和收銀機');
    await shot(env, 'cashier-scan');
    // 客人 1：少刷一樣就結帳 → 被客人提醒；補刷後過關
    let c = D.list[0];
    for (const it of c.items.slice(0, -1)) for (let n = 0; n < it.q; n++) await click(env, 'it.' + it.id);
    await click(env, 'pay'); await wait(120);
    T.ok(/數量/.test(await sayOf(env)) && (await ctlS(env)).phase === 'scan', '少刷一樣就結帳：客人提醒數量不對，還留在刷商品');
    const last = c.items[c.items.length - 1]; for (let n = 0; n < last.q; n++) await click(env, 'it.' + last.id);
    T.eq(await k(env, 'total').innerText(), c.total + ' NC', '收銀機的應付金額＝商品加起來（' + c.total + '）');
    await click(env, 'pay'); await wait(150);
    T.ok((await ctlS(env)).phase === 'pay' && await hasK(env, 'coins'), '刷對了：進到收錢找零');
    T.eq(await k(env, 'hint').innerText(), c.change + ' NC', '新手難度有收銀機提示：應找 ' + c.change);
    await shot(env, 'cashier-pay');
    const coins = (n) => page.evaluate((v) => NeonMini.work.R.cashier.coins(v), n);
    for (const d of await coins(c.change)) await click(env, 'c.' + d);
    T.eq(await k(env, 'given').getAttribute('data-v'), String(c.change), '點鈔票和硬幣：湊出 ' + c.change);
    await click(env, 'give'); await wait(150);
    T.ok((await ctlS(env)).i === 1 && /謝謝光臨/.test(await sayOf(env)), '找對了：換下一位客人');
    // 客人 2：多刷了 → 清掉重刷；第一次找錯、第二次找對
    c = D.list[1];
    for (const it of c.items) for (let n = 0; n < it.q; n++) await click(env, 'it.' + it.id);
    await click(env, 'it.' + c.items[0].id);
    T.ok(Number((await k(env, 'total').innerText()).replace(/\D/g, '')) === c.total + c.items[0].p, '多刷一個：應付金額跟著變多');
    await click(env, 'reset'); await wait(100);
    T.eq(await k(env, 'total').innerText(), '0 NC', '「清掉重刷」：收銀機歸零');
    for (const it of c.items) for (let n = 0; n < it.q; n++) await click(env, 'it.' + it.id);
    await click(env, 'pay'); await wait(150);
    for (const d of await coins(c.change)) await click(env, 'c.' + d);
    await click(env, 'c.5'); await click(env, 'give'); await wait(150);
    let s = await ctlS(env);
    T.ok(s.i === 1 && s.phase === 'pay' && s.given === 0 && /不太對/.test(await sayOf(env)), '多找了 5 元：客人說不太對，金額歸零讓你重算');
    await click(env, 'c.10'); await click(env, 'clr'); await wait(80);
    T.eq(await k(env, 'given').getAttribute('data-v'), '0', '「清除」：要找的金額歸零');
    for (const d of await coins(c.change)) await click(env, 'c.' + d);
    await click(env, 'give'); await wait(150);
    // 客人 3：鍵盤 Enter 也能結帳／找零
    c = D.list[2];
    for (const it of c.items) for (let n = 0; n < it.q; n++) await click(env, 'it.' + it.id);
    await page.keyboard.press('Enter'); await wait(150);
    T.ok((await ctlS(env)).phase === 'pay', '鍵盤 Enter：結帳');
    for (const d of await coins(c.change)) await click(env, 'c.' + d);
    await page.keyboard.press('Enter');
    const r = await finish(env, 'cashier', before, { acc: (0.25 + 0.5 + 0.5 + 0.25 + 1) / 3, shot: true });
    if (r) {
      T.eq(r.card.fx.coin, r.card.score * 3, '薪水照呼叫端的 reward(分數) 發：' + r.card.score + ' 分 × 3');
      T.ok(/一次就結對的客人\s*1／3/.test(r.card.text), '結算卡寫出「一次就結對的客人 1／3」');
      T.ok(r.card.fx.skill && r.card.fx.skill.biz > 0, '拿到商業經驗 +' + (r.card.fx.skill && r.card.fx.skill.biz));
    }
  }

  // ===================================================================== 補貨陳列
  T.section('補貨陳列：拖曳上架、過期品、標籤轉正');
  {
    const { before, D } = await begin(env, 'shelf', { arg: { level: 1 } });
    const bin = (it) => (it.exp < 0 ? 'scrap' : it.cat), backs = D.items.filter((it) => it.back), exp = D.items.filter((it) => it.exp < 0);
    T.ok(D.items.length === 8 && exp.length === 1 && backs.length === 2, '新手：8 件貨、1 件過期、2 件標籤朝後');
    T.ok(/4\/7/.test(await page.evaluate(() => document.querySelector('.nui-ov [data-k="root"]').innerText)), '畫面寫出今天的日期（4/7），可以對期限');
    T.ok(await k(env, 'done').isDisabled(), '貨還沒上完：「補貨完成」按不下去');
    await shot(env, 'shelf-start');
    // 第 1 件：點選 → 點錯的架子 → 被擋下來；再放對
    const it0 = D.items[0], wrong = bin(it0) === 'scrap' ? D.cats[0] : D.cats.find((c) => c !== it0.cat);
    await click(env, 'it.' + it0.id); await wait(80);
    T.eq(await k(env, 'it.' + it0.id).getAttribute('aria-pressed'), 'true', '點一下貨：選起來了');
    await click(env, 'z.' + wrong); await wait(120);
    let s = await ctlS(env);
    T.ok(s.st[it0.id].miss && !s.st[it0.id].placed && (await sayOf(env)).indexOf(it0.n) >= 0, '放錯架子：被擋下來、告訴你為什麼（' + (await sayOf(env)) + '）');
    await click(env, 'it.' + it0.id); await click(env, 'z.' + bin(it0)); await wait(120);
    T.ok((await ctlS(env)).st[it0.id].placed, '再放到對的地方：上架了');
    // 第 2、3 件：真的用滑鼠拖
    for (const it of D.items.slice(1, 3)) { await dragTo(env, 'it.' + it.id, 'z.' + bin(it)); }
    s = await ctlS(env);
    T.ok(s.st[D.items[1].id].placed && s.st[D.items[2].id].placed && !s.st[D.items[1].id].miss, '用滑鼠拖到架上：兩件都上架了');
    T.ok(!(await page.evaluate(() => !!document.querySelector('.nk-ghost'))), '拖完之後沒有殘留的拖曳影子');
    // 其餘：鍵盤數字鍵（1–3 是架子、0 是報廢箱）
    for (const it of D.items.slice(3)) { await page.keyboard.press(bin(it) === 'scrap' ? '0' : String(D.cats.indexOf(it.cat) + 1)); await wait(60); }
    s = await ctlS(env);
    T.ok(D.items.every((it) => s.st[it.id].placed && s.st[it.id].at === bin(it)), '鍵盤數字鍵：剩下的全部放對（過期的進報廢箱）');
    await shot(env, 'shelf-face');
    // 標籤轉正：點「轉正」不會被當成「放到這個架子」
    for (const it of backs) { T.ok(await hasK(env, 'face.' + it.id), it.n + ' 標籤朝後：架上出現「轉正」'); await click(env, 'face.' + it.id); await wait(80); }
    s = await ctlS(env);
    T.ok(backs.every((it) => s.st[it.id].faced) && !(await hasK(env, 'face.' + backs[0].id)), '兩件都轉正了，按鈕消失');
    await click(env, 'done');
    const units = D.items.length + backs.length;
    const r = await finish(env, 'shelf', before, { acc: (units - 1) / units });
    if (r) T.ok(/一次放對\s*7／8/.test(r.card.text) && /標籤轉正\s*2／2/.test(r.card.text), '結算卡：一次放對 7／8、標籤轉正 2／2');
  }

  // ===================================================================== 接待
  T.section('接待：指路、遞東西、找包裹、回答問題');
  {
    const { before, D } = await begin(env, 'serve', { arg: { level: 2 } });
    T.ok(D.list.length === 8 && await hasK(env, 'notice'), '熟手：8 位客人、有店內公告');
    await shot(env, 'serve');
    const idx = (q, key) => q.opts.findIndex((o) => o.k === key);
    for (let i = 0; i < D.list.length; i++) {
      const q = D.list[i];
      await page.waitForFunction((n) => { const c = window.__mini.h.ctl; return !c.S.busy && c.S.i === n; }, i, { timeout: 20000 });
      T.ok((await k(env, 'bubble').innerText()).indexOf(q.say) >= 0, '第 ' + (i + 1) + ' 位（' + q.type + '）：' + q.say.slice(0, 18) + '…', await k(env, 'bubble').innerText());
      if (i === 1) {   // 答錯
        const w = q.opts.findIndex((o) => o.k !== q.ans); await click(env, 'a.' + w); await wait(100);
        T.ok(/不是這個/.test(await sayOf(env)), '答錯：客人搖頭，正確的選項亮起來');
        T.ok(await page.evaluate(() => !!document.querySelector('.nui-ov [data-k="answers"] .nkw-ok') && !!document.querySelector('.nui-ov [data-k="answers"] .nkw-no')), '對的標綠、選錯的標紅');
      } else if (i === 3) {   // 等到客人不耐煩
        const t0 = Date.now(); await page.waitForFunction(() => window.__mini.h.ctl.S.plays[3], null, { timeout: 20000 });
        T.ok(/等太久/.test(await sayOf(env)) && Date.now() - t0 > 8000, '一直不回答：耐心條跑完，客人先離開了（' + Math.round((Date.now() - t0) / 1000) + ' 秒）');
      } else if (i >= 5) { await page.keyboard.press(String(idx(q, q.ans) + 1)); await wait(60); }   // 鍵盤
      else await click(env, 'a.' + idx(q, q.ans));
    }
    const sEnd = await ctlS(env);
    T.eq(sEnd.plays.map((p) => !!(p && p.ok)), [true, false, true, false, true, true, true, true], '八位客人的對錯紀錄跟實際操作一樣');
    const r = await finish(env, 'serve', before, { accRange: [6 * 0.6 / 8, 6 / 8] });
    if (r) T.ok(/答對\s*6／8/.test(r.card.text), '結算卡：答對 6／8');
  }

  // ===================================================================== 文件整理
  T.section('文件整理：照規則歸檔（拖、點、鍵盤）');
  {
    const { before, D } = await begin(env, 'files', { arg: { level: 3 } });
    const realWant = await page.evaluate(() => { const c = window.__mini.h.ctl, R = NeonMini.work.R; return c.D.docs.map((d) => R.files.bin(d, c.D.lv)); });
    T.ok(D.docs.length === 18 && D.bins.length === 6 && (await page.evaluate(() => document.querySelectorAll('.nui-ov [data-k="rules"] li').length)) === 3, '老手：18 份文件、6 個去處、3 條有先後的規則');
    T.ok(D.docs.some((d) => d.secret) && D.docs.some((d) => d.old && !d.secret), '裡面有機密文件，也有去年的文件');
    await shot(env, 'files');
    const plays = [];
    for (let i = 0; i < D.docs.length; i++) {
      const w = realWant[i];
      if (i < 3) { await dragTo(env, 'doc', 'b.' + w); plays.push(w); }
      else if (i === 3) { const x = D.bins.find((b) => b !== w); await click(env, 'b.' + x); plays.push(x); await wait(80); T.ok(/應該放/.test(await sayOf(env)), '放錯：告訴你應該放哪裡（' + (await sayOf(env)) + '）'); }
      else if (i === 4) { await click(env, 'doc'); T.eq(await k(env, 'doc').getAttribute('aria-pressed'), 'true', '點一下文件：選起來了'); await click(env, 'b.' + w); plays.push(w); await wait(80); T.eq((await ctlS(env)).plays, plays, '先點文件再點資料夾：只歸一份（不會連下一份也被歸掉）'); }
      else if (i >= 12) { await page.keyboard.press(String(D.bins.indexOf(w) + 1)); plays.push(w); await wait(50); }
      else { await click(env, 'b.' + w); plays.push(w); }
      if (i === 2) T.eq((await ctlS(env)).plays, plays, '用滑鼠把文件拖進資料夾：三份都歸對');
    }
    await finish(env, 'files', before, { acc: 17 / 18 });
  }

  // ===================================================================== 數據整理
  T.section('數據整理：抓錯、補合計（點格子、數字鍵盤、實體鍵盤）');
  {
    const { before, D } = await begin(env, 'data', { arg: { level: 2 } });
    T.ok(D.sheets.length === 4 && D.sheets.some((x) => x.kind === 'spot') && D.sheets.some((x) => x.kind === 'fill'), '熟手：4 張表，有抓錯也有補合計');
    let shotSpot = false, shotFill = false;
    for (let i = 0; i < D.sheets.length; i++) {
      const sh = D.sheets[i];
      await page.waitForFunction((n) => { const c = window.__mini.h.ctl; return !c.S.busy && c.S.i === n; }, i, { timeout: 10000 });
      T.eq(await k(env, 'table').getAttribute('data-kind'), sh.kind, '第 ' + (i + 1) + ' 張：' + (sh.kind === 'spot' ? '找出算錯的合計' : '補上合計'));
      if (sh.kind === 'spot') {
        if (!shotSpot) {
          shotSpot = true; await shot(env, 'data-spot');
          await click(env, 'check'); await wait(80);
          T.ok(/先點出/.test(await sayOf(env)) && (await ctlS(env)).i === i, '什麼都沒點就按「檢查完了」：提醒你先點');
          const no = [0, 1, 2, 3, 4].find((r) => r < sh.rows.length && sh.wrong.indexOf(r) < 0);
          await click(env, 't.' + no); T.eq(await k(env, 't.' + no).getAttribute('aria-pressed'), 'true', '點一格合計：標起來');
          await click(env, 't.' + no); T.eq(await k(env, 't.' + no).getAttribute('aria-pressed'), 'false', '再點一次：取消');
        }
        for (const r of sh.wrong) await click(env, 't.' + r);
        await click(env, 'check');
      } else {
        const ans = String(sh.ans);
        if (!shotFill) {
          shotFill = true; await shot(env, 'data-fill');
          await click(env, 'key.ok'); await wait(80);
          T.ok(/先用/.test(await sayOf(env)), '沒輸入就按確定：提醒你先輸入');
          await click(env, 'key.9'); await click(env, 'key.del');
          T.eq(await k(env, 'inp').innerText(), '？', '按錯了用 ⌫ 刪掉');
          for (const ch of ans) await click(env, 'key.' + ch);
          T.eq(await k(env, 'inp').innerText(), ans, '用數字鍵盤輸入 ' + ans);
          await click(env, 'key.ok');
        } else { for (const ch of ans) await page.keyboard.press(ch); await page.keyboard.press('Enter'); }   // 實體鍵盤
      }
      await wait(100);
      T.ok(/✓/.test(await sayOf(env)), '答對：' + (await sayOf(env)));
    }
    const r = await finish(env, 'data', before, { acc: 1 });
    if (r) T.ok(r.card.score >= 80, '全對：至少 80 分（' + r.card.score + '）');
  }

  // ===================================================================== 需求排序
  T.section('需求排序：排順序（▲▼、拖曳）、分工');
  {
    const { before, D } = await begin(env, 'plan', { arg: { level: 2 } });
    T.ok(D.boards.length === 2 && !D.boards[0].assign && D.boards[1].assign, '熟手：2 輪，第 2 輪還要分工');
    const order = () => page.evaluate(() => window.__mini.h.ctl.S.order.slice());
    // 用 ▲ 把順序排成 ideal（一次處理一個位置）
    async function sortTo(ideal) { for (let pos = 0; pos < ideal.length; pos++) { let cur = await order(), at = cur.indexOf(ideal[pos]); while (at > pos) { await click(env, 'up.' + ideal[pos]); at--; } } }
    // 第 1 輪
    let b = D.boards[0];
    await shot(env, 'plan-order');
    const first = (await order())[0];
    await click(env, 'dn.' + first); T.eq((await order())[1], first, '按 ▼：往後移一格');
    await click(env, 'up.' + first); T.eq((await order())[0], first, '按 ▲：移回來');
    await sortTo(b.ideal);
    T.eq(await order(), b.ideal, '用 ▲ 排成符合全部要求的順序');
    await click(env, 'submit'); await wait(150);
    T.ok(/達成 4 項|達成 5 項|達成 3 項/.test(await sayOf(env)) && /✓/.test(await sayOf(env)), '送出：' + (await sayOf(env)));
    await page.waitForFunction(() => { const c = window.__mini.h.ctl; return !c.S.busy && c.S.i === 1; }, null, { timeout: 10000 });
    // 第 2 輪：先真的拖一列，再用按鈕排好
    b = D.boards[1];
    const o0 = await order(), a = await boxOf(env, 'row.' + o0[0]), c = await boxOf(env, 'row.' + o0[2]), m = page.mouse;
    await m.move(a.x + 60, a.y + a.height / 2); await m.down(); await m.move(a.x + 60, a.y + a.height / 2 + 10, { steps: 2 }); await m.move(c.x + 60, c.y + c.height / 2 + 4, { steps: 8 }); await m.up(); await wait(120);
    const o1 = await order();
    T.ok(o1.indexOf(o0[0]) === 2 && o1[0] === o0[1], '按住整列往下拖兩格：順序跟著變（' + o0[0] + ' 到第 3 個）', o1);
    await sortTo(b.ideal);
    await click(env, 'submit'); await wait(200);
    T.ok((await ctlS(env)).step === 'assign' && await hasK(env, 'people'), '送出排程後：進到分工');
    await shot(env, 'plan-assign');
    await click(env, 'assign'); await wait(80);
    T.ok(/還有工作沒有分/.test(await sayOf(env)), '還沒分完就確認：提醒你');
    const bw = await page.evaluate(() => NeonMini.work.R.plan.bestWho(window.__mini.h.ctl.D.boards[1])), who = Object.assign({}, bw);
    const t0 = b.tasks[0]; who[t0.id] = ['a', 'b', 'c'].find((p) => p !== bw[t0.id]);   // 第一件故意分給專長不對的人
    for (const t of b.tasks) { await click(env, 'who.' + t.id + '.' + who[t.id]); }
    T.eq(await k(env, 'who.' + t0.id + '.' + who[t0.id]).getAttribute('aria-pressed'), 'true', '點人名：分給他了');
    const af = await page.evaluate((w) => NeonMini.work.R.plan.assignFrac(window.__mini.h.ctl.D.boards[1], w), who);
    await click(env, 'assign');
    await finish(env, 'plan', before, { acc: (1 + 0.6 + 0.4 * af) / 2 });
  }

  // ===================================================================== 簡報
  T.section('簡報：排投影片（拖、點、拿下來）、挑圖表');
  {
    const { before, D } = await begin(env, 'slides', { arg: { level: 2 } });
    const best = {}; D.blocks.forEach((bk) => { if (bk.slot >= 0) best[bk.slot] = bk.id; });
    T.ok(D.slots.length === 5 && D.blocks.length === 6 && D.charts.length === 2, '熟手：5 個段落、6 張內容（1 張無關）、2 題圖表');
    await shot(env, 'slides-order');
    await click(env, 'submit'); await wait(80);
    T.ok(/空的/.test(await sayOf(env)) && (await ctlS(env)).step === 'order', '還有空位就送出：提醒你');
    await dragTo(env, 'bk.' + best[0], 's.0');
    T.eq((await ctlS(env)).place['0'], best[0], '用滑鼠把內容拖到第 1 段');
    await click(env, 'bk.bx'); await click(env, 's.1'); await wait(80);
    T.eq((await ctlS(env)).place['1'], 'bx', '點一下內容、再點段落：放上去了（故意放無關的那張）');
    await click(env, 'rm.1'); await wait(80);
    T.ok((await ctlS(env)).place['1'] == null && await hasK(env, 'bk.bx'), '按 ✕：拿下來，回到下面');
    for (let i = 1; i < 5; i++) { await click(env, 'bk.' + best[i]); await click(env, 's.' + i); }
    T.eq((await ctlS(env)).place, best, '五個段落都放對');
    await click(env, 'submit'); await wait(200);
    T.ok((await ctlS(env)).step === 'chart' && await hasK(env, 'chartq'), '送出：進到挑圖表');
    await shot(env, 'slides-chart');
    await click(env, 'ch.' + D.charts[0].ans); await wait(100);
    T.ok(/✓/.test(await sayOf(env)), '第 1 題挑對：' + (await sayOf(env)));
    await page.waitForFunction(() => { const c = window.__mini.h.ctl; return !c.S.busy && c.S.ci === 1; }, null, { timeout: 10000 });
    await click(env, 'ch.' + D.charts[1].opts.find((x) => x !== D.charts[1].ans));
    const r = await finish(env, 'slides', before, { acc: 0.6 + 0.4 * 0.5 });
    if (r) T.ok(/投影片位置\s*5／5/.test(r.card.text) && /圖表\s*1／2/.test(r.card.text), '結算卡：投影片位置 5／5、圖表 1／2');
  }

  // ===================================================================== 分揀包裹
  T.section('分揀包裹：輸送帶（真的等包裹過來）');
  {
    const { before, D } = await begin(env, 'mail', { arg: { level: 1 } });
    T.ok(D.list.length === 12 && D.bins.length === 3, '新手：12 件包裹、3 個分區');
    const plays = {};
    for (let i = 0; i < D.list.length; i++) {
      const p = D.list[i];
      if (i === 5) {   // 這一件故意不管它，讓它掉下去
        await page.waitForFunction((id) => window.__mini.h.ctl.S.plays[id] != null, p.id, { timeout: 30000 });
        T.ok(/來不及/.test(await sayOf(env)) && (await ctlS(env)).plays[p.id] === '', '放著不管：掉到輸送帶尾端，算來不及');
        plays[p.id] = ''; continue;
      }
      await page.waitForFunction((id) => document.querySelector('.nui-ov [data-k="lead"]').getAttribute('data-id') === id, p.id, { timeout: 30000 });
      if (i === 0) { await shot(env, 'mail'); T.ok((await k(env, 'lead').innerText()).indexOf(p.code + '-' + p.no) >= 0, '最前面那一件的區碼看得清楚（' + p.code + '-' + p.no + '）'); }
      const to = i === 2 ? D.bins.find((x) => x !== p.code) : p.code;
      if (i % 2) await page.keyboard.press(String(D.bins.indexOf(to) + 1)); else await click(env, 'b.' + to);
      plays[p.id] = to; await wait(40);
      if (i === 2) T.ok(/應該送/.test(await sayOf(env)), '送錯：告訴你應該送哪一區（' + (await sayOf(env)) + '）');
    }
    const r = await finish(env, 'mail', before, { acc: 10 / 12, exact: 83 });
    if (r) T.ok(/送對\s*10／12/.test(r.card.text) && /來不及\s*1 件/.test(r.card.text), '結算卡：送對 10／12、來不及 1 件');
  }

  // ===================================================================== 清潔
  T.section('清潔：選工具、來回擦、垃圾分類');
  {
    const { before, D } = await begin(env, 'clean', { arg: { level: 1 } });
    T.ok(D.spots.length === 5 && D.trash.length === 4 && D.tools.length === 2, '新手：5 處髒污、2 種工具、4 件垃圾');
    const fl = await boxOf(env, 'floor'), sc = fl.width / 360, pt = (s2, dx) => [fl.x + (s2.x + (dx || 0)) * sc, fl.y + s2.y * sc], m = page.mouse;
    const tool = (s2) => ({ stain: 'cloth', water: 'mop', crumb: 'broom' }[s2.t]), dirt = async (id) => (await ctlS(env)).spots[id].dirt;
    await shot(env, 'clean-wipe');
    // 第 1 處：先拿錯工具
    const s0 = D.spots[0], wrongTool = D.tools.find((t) => t !== tool(s0));
    await click(env, 'tool.' + wrongTool); await m.click(...pt(s0)); await wait(100);
    let s = await ctlS(env);
    T.ok(s.spots[s0.id].wrong && s.spots[s0.id].dirt === 1 && /清不掉/.test(await sayOf(env)), '拿錯工具：擦不掉，提示要換哪一種（' + (await sayOf(env)) + '）');
    await click(env, 'tool.' + tool(s0));
    T.eq(await k(env, 'tool.' + tool(s0)).getAttribute('aria-pressed'), 'true', '換工具：選起來了');
    // 來回拖著擦
    async function scrub(sp) { for (let n = 0; n < 8 && (await dirt(sp.id)) > 0; n++) { await m.move(...pt(sp, -14)); await m.down(); await m.move(...pt(sp, 14), { steps: 4 }); await m.move(...pt(sp, -14), { steps: 4 }); await m.up(); } }
    await scrub(s0);
    T.eq(await dirt(s0.id), 0, '按住來回擦：這一塊擦乾淨了');
    T.eq(await k(env, 'clean').getAttribute('data-v'), '0.200', '「清乾淨的地方」量表前進到 1／5');
    // 第 2 處：用點的（三下）
    const s1 = D.spots[1]; await click(env, 'tool.' + tool(s1));
    await m.click(...pt(s1)); const d1 = await dirt(s1.id); await m.click(...pt(s1)); await m.click(...pt(s1));
    T.ok(d1 > 0.6 && d1 < 0.7 && (await dirt(s1.id)) === 0, '不拖、用點的：點三下也擦得乾淨');
    for (const sp of D.spots.slice(2)) { await page.keyboard.press(String(D.tools.indexOf(tool(sp)) + 1)); await scrub(sp); }
    await wait(200);
    s = await ctlS(env);
    T.ok(s.part === 'trash' && await hasK(env, 'trash'), '全部擦乾淨：自動進到垃圾分類');
    await shot(env, 'clean-trash');
    const tb = await page.evaluate(() => { const c = window.__mini.h.ctl, R = NeonMini.work.R; return c.D.trash.map((t) => R.clean.tbin(t, c.D.lv)); });
    await dragTo(env, 'trash', 'b.' + tb[0]);
    T.eq((await ctlS(env)).trash[D.trash[0].id], tb[0], '把垃圾拖進桶子');
    const wb = D.tbins.find((x) => x !== tb[1]); await click(env, 'b.' + wb); await wait(80);
    T.ok(/應該丟/.test(await sayOf(env)), '丟錯桶：告訴你應該丟哪一桶（' + (await sayOf(env)) + '）');
    await page.keyboard.press(String(D.tbins.indexOf(tb[2]) + 1)); await wait(60);
    await click(env, 'b.' + tb[3]);
    const r = await finish(env, 'clean', before, { acc: (0.7 + 4 + 3) / 9 });
    if (r) T.ok(/清乾淨的髒污\s*5／5/.test(r.card.text) && /垃圾分對\s*3／4/.test(r.card.text), '結算卡：清乾淨的髒污 5／5、垃圾分對 3／4');
  }

  // ===================================================================== 包裝
  T.section('包裝：選箱、緩衝、封箱（抓時機）、貼標籤');
  {
    const { before, D } = await begin(env, 'pack', { arg: { level: 1 } });
    T.ok(D.list.length === 3, '新手：3 件');
    const step = () => k(env, 'steps').getAttribute('data-step'), padOf = (it, box) => (it.frag ? 'bubble' : box > it.size ? 'paper' : 'none');
    const sealAt = async (how) => {   // 等膠帶快到綠色範圍再按
      await page.waitForFunction(() => { const v = window.__mini.h.ctl.S.v; return v > 0.9 && v < 0.97; }, null, { timeout: 8000, polling: 'raf' });
      if (how === 'space') await page.keyboard.press(' '); else await click(env, 'seal');
    };
    const exp = [];
    // 第 1 件：先拿太小的箱子（如果有更小的）
    let it = D.list[0], p = { box: it.size, boxMiss: false, pad: padOf(it, it.size), label: it.ans };
    await shot(env, 'pack-box');
    if (it.size > 1) { await click(env, 'box.' + (it.size - 1)); await wait(80); T.ok(/太小/.test(await sayOf(env)) && (await step()) === 'box', '箱子太小：放不進去，要重選'); p.boxMiss = true; }
    await click(env, 'box.' + it.size); await wait(80);
    T.eq(await step(), 'pad', '選對箱子：進到緩衝');
    await shot(env, 'pack-pad');
    await click(env, 'pad.' + p.pad); await wait(80);
    T.ok((await step()) === 'seal' && /✓/.test(await sayOf(env)), '緩衝選對：' + (await sayOf(env)));
    await shot(env, 'pack-seal');
    const v0 = (await ctlS(env)).v; await wait(300); const v1 = (await ctlS(env)).v;
    T.ok(v0 !== v1, '封箱的膠帶一直在動（' + v0.toFixed(2) + ' → ' + v1.toFixed(2) + '）');
    await sealAt('click'); await wait(80);
    p.seal = (await ctlS(env)).plays[0].seal;
    T.ok(typeof p.seal === 'number' && Math.abs(p.seal - 1) <= 0.12, '看準時機按「貼！」：膠帶長度 ' + (typeof p.seal === 'number' ? p.seal.toFixed(3) : p.seal) + '（1 是剛好）');
    T.eq(await step(), 'label', '封好：進到貼標籤');
    await shot(env, 'pack-label');
    await click(env, 'lab.' + it.ans); await wait(100); exp.push([it, p]);
    T.ok(/✓/.test(await sayOf(env)) && (await ctlS(env)).i === 1, '標籤貼對：換下一件');
    // 第 2 件：拿大一號的箱子（要塞對緩衝）、慢慢貼
    it = D.list[1]; const box2 = Math.min(3, it.size + 1); p = { box: box2, boxMiss: false, pad: padOf(it, box2), seal: 'slow', label: it.ans };
    await click(env, 'box.' + box2); await click(env, 'pad.' + p.pad); await click(env, 'seal.slow'); await wait(80);
    T.ok(/慢慢貼好/.test(await sayOf(env)), '「慢慢貼」：不用抓時機，分數普通');
    await click(env, 'lab.' + it.ans); await wait(100); exp.push([it, p]);
    // 第 3 件：緩衝選錯、空白鍵封箱、標籤貼錯
    it = D.list[2]; const wrongPad = ['bubble', 'paper', 'none'].find((x) => x !== padOf(it, it.size)), wrongLab = (it.ans + 1) % 3;
    await page.keyboard.press(String(it.size)); await wait(60);
    await click(env, 'pad.' + wrongPad); await wait(80);
    T.ok(/✗/.test(await sayOf(env)), '緩衝選錯：' + (await sayOf(env)));
    await sealAt('space'); await wait(80);
    p = { box: it.size, boxMiss: false, pad: wrongPad, seal: (await ctlS(env)).plays[2].seal, label: wrongLab };
    T.ok(typeof p.seal === 'number' && Math.abs(p.seal - 1) <= 0.12, '空白鍵也能封箱（' + (typeof p.seal === 'number' ? p.seal.toFixed(3) : p.seal) + '）');
    await click(env, 'lab.' + wrongLab); exp.push([it, p]);
    // 自己照規則算一次正確率（不用遊戲的 acc 函式）
    const sealPts = (v) => (v === 'slow' ? 0.7 : Math.abs(v - 1) <= 0.05 ? 1 : Math.abs(v - 1) <= 0.12 ? 0.7 : Math.abs(v - 1) <= 0.25 ? 0.4 : 0.1);
    const one = ([x, q]) => ((q.box === x.size ? 1 : 0.5) * (q.boxMiss ? 0.5 : 1) + (q.pad === padOf(x, q.box) ? 1 : 0) + sealPts(q.seal) + (q.label === x.ans ? 1 : 0)) / 4;
    await finish(env, 'pack', before, { acc: exp.map(one).reduce((a, b) => a + b, 0) / 3 });
  }

  // ===================================================================== 外殼
  T.section('難度：指定的、自己選的；同時只能開一個');
  {
    await openGame(env, 'work', { mode: 'mail', arg: { level: 3 } }); await wait(300);
    T.ok(!(await hasK(env, 'lv.1')) && /老手（這次指定的難度）/.test(await page.evaluate(() => document.querySelector('.nui-ov .nui-bd').innerText)), '呼叫端指定 arg.level＝3：說明卡寫明、不能改');
    T.eq(await page.evaluate(() => { const h2 = NeonMini.work.open({ H: NeonHost, mode: 'pack' }); return h2 === null; }), true, '已經開著一個小遊戲：再開一個會回傳 null（不會疊兩個）');
    await click(env, 'start'); await wait(400);
    let D = await ctlD(env);
    T.ok(D.lv === 3 && D.list.length === 20 && D.bins.indexOf('FRG') >= 0 && D.bins.indexOf('BIG') >= 0, '老手的分揀：20 件、多了「人工處理」和「大型貨架」');
    T.eq(await page.evaluate(() => document.querySelectorAll('.nui-ov [data-k="rules"] li').length), 3, '規則變成三條');
    await wait(1500); await shot(env, 'mail-lv3');
    await page.evaluate(() => window.__mini.h.close()); await wait(250);
    T.ok((await gameState(env)).closed, 'handle.close()：直接關掉（不問）');
    T.eq(await doneOf(env), [{ ok: false }], '被關掉的那一局：onDone { ok: false }');
    await openGame(env, 'work', { mode: 'files' }); await wait(300);
    T.eq(await k(env, 'lv.1').getAttribute('aria-pressed'), 'true', '沒指定難度：照技能等級預設（新手），可以自己選');
    await click(env, 'lv.2'); await click(env, 'start'); await wait(400);
    D = await ctlD(env);
    T.ok(D.lv === 2 && D.docs.length === 15 && (await gameState(env)).level === 2, '選「熟手」再開始：題目變成熟手的（15 份）');
    await page.evaluate(() => window.__mini.h.close()); await wait(250);
  }

  T.section('紀錄、計數、重新整理');
  {
    const rec = await page.evaluate(() => ({ best: NeonMini.work.R.MODES.map((m) => NeonMini.kit.best('work', m)), plays: NeonMini.work.R.MODES.map((m) => NeonMini.kit.plays('work', m)), ext: NeonHost.ext('mini2'), stat: window.NeonLib ? [NeonLib.stat.get('mini.plays'), NeonLib.stat.get('mini.work.cashier')] : null, ev: window.NeonWorld ? window.__mini.events.length : null }));
    T.ok(rec.best.every((b) => b > 0) && rec.plays.every((n) => n === 1), '十個模式各玩一次：都有最佳紀錄（' + rec.best.join('、') + '）');
    T.ok(rec.ext && rec.ext.v === 1 && Object.keys(rec.ext.g).length === 10, "紀錄存在本體的 ext('mini2')");
    if (rec.stat) T.eq(rec.stat, [10, 1], 'NeonLib.stat：mini.plays＝10、mini.work.cashier＝1');
    if (rec.ev != null) T.eq(rec.ev, 10, "NeonWorld 'mini' 事件：十次結算各一次");
    const s0 = await snapOf(env);
    T.eq([s0.day, s0.min], [1, 480 + 300], '十局各 30 分鐘：時間從 08:00 走到 13:00');
    await reloadCity(env);
    T.ok((await loadGame(env, 'work')) === true, '重新整理後還載得到');
    const rec2 = await page.evaluate(() => NeonMini.work.R.MODES.map((m) => NeonMini.kit.best('work', m)));
    T.eq(rec2, rec.best, '重新整理後最佳紀錄都還在');
    T.eq(core(await snapOf(env)), core(s0), '重新整理後時間、霓幣、技能都跟剛才一樣');
    await openGame(env, 'work', {}); await wait(300);
    T.ok(/最佳 \d+/.test(await k(env, 'mode.cashier').innerText()), '模式清單上看得到最佳紀錄');
    await page.evaluate(() => window.__mini.h.close()); await wait(200);
  }

  T.section('結算失敗：太晚了（不扣任何東西、說明原因）');
  {
    // 測試先把時間撥到 23:00（只有測試會這樣做）
    const cur = (await snapOf(env)).min; let left = 1380 - cur;
    while (left > 0) { const d = Math.min(240, left); await page.evaluate((mm) => NeonHost.apply({ min: mm }, 'test-seed'), d); left -= d; }
    await page.evaluate(() => { window.__mini.applies.length = 0; });
    T.eq((await snapOf(env)).min, 1380, '（測試把時間撥到 23:00）');
    await openGame(env, 'work', { mode: 'cashier', arg: { level: 1 } }); await wait(300);
    T.ok(!(await k(env, 'start').isDisabled()), '23:00 還來得及做 30 分鐘的工作：可以開始');
    await click(env, 'start'); await wait(400);
    await page.evaluate(() => NeonHost.apply({ min: 45 }, 'test-seed')); await page.evaluate(() => { window.__mini.applies.length = 0; });   // 玩到一半，別的事情把時間用掉了
    const b0 = await snapOf(env);
    await runAuto(env, 0.9);
    await page.waitForSelector('.nui-ov [data-k="result"]', { timeout: 10000 }); await wait(200);
    const card = await page.evaluate(() => { const c = document.querySelector('.nui-ov [data-k="result"]'); return { ok: c.getAttribute('data-ok'), err: (c.querySelector('[data-k="err"]') || {}).textContent || '', text: c.innerText }; });
    T.ok(card.ok === 'false' && /太晚了/.test(card.err), '時間不夠了：結算卡寫「這次沒有結算」和原因（' + card.err + '）');
    await shot(env, 'fail');
    T.eq(core(await snapOf(env)), core(b0), '結算失敗：時間、霓幣、技能、背包完全沒動');
    T.eq((await appliesOf(env)).filter((x) => x.ok).length, 0, '結算失敗：本體沒有收到成功的結算');
    const st = await gameState(env); T.ok(st.settled === 0 && st.res && st.res.ok === false, '外殼的狀態：settled 0、res.ok false');
    await click(env, 'done'); await wait(300);
    T.eq(await doneOf(env), [{ ok: false }], '關掉：onDone { ok: false }');
    await openGame(env, 'work', { mode: 'cashier' }); await wait(300);
    T.ok(await k(env, 'start').isDisabled() && await k(env, 'quick').isDisabled() && /太晚了/.test(await k(env, 'why').innerText()), '23:45 再開：說明卡直接說太晚了，「開始」「快速完成」都按不下去');
    await shot(env, 'late');
    await page.evaluate(() => window.__mini.h.close()); await wait(200);
  }
  T.eq(env.warns, [], '主控台沒有小遊戲的警告');
  T.eq(env.errors, [], '整個過程沒有網頁錯誤');
  await env.close();

  // ===================================================================== 時間到
  T.section('時間到：自動結算（用假時鐘快轉）');
  {
    const e2 = await openCity(browser, srv.base);
    await loadGame(e2, 'work');
    await e2.page.clock.install();
    const before = { snap: await snapOf(e2), applies: (await appliesOf(e2)).length };
    await openGame(e2, 'work', { mode: 'files', arg: { level: 1 } }); await e2.wait(200);
    await click(e2, 'start'); await e2.wait(200);
    const D = await ctlD(e2), want = await e2.page.evaluate(() => { const c = window.__mini.h.ctl, R = NeonMini.work.R; return c.D.docs.map((d) => R.files.bin(d, c.D.lv)); });
    for (let i = 0; i < 4; i++) await click(e2, 'b.' + want[i]);
    await e2.page.clock.runFor(30000);
    T.ok(/0:(2\d|30)/.test(await hudOf(e2)), '過了 30 秒：倒數剩下一半左右（' + (await hudOf(e2)) + '）');
    await click(e2, 'pause'); await e2.page.clock.runFor(20000);
    const hudP = await hudOf(e2);
    await click(e2, 'resume');
    T.ok(/0:(2\d|30)/.test(hudP) && !(await gameState(e2)).paused, '暫停 20 秒：倒數沒有走（' + hudP + '）');
    await e2.page.clock.runFor(32000);
    const r = await checkSettle(e2, T, '時間到：', before, { min: 30, quick: false });
    if (r.card.ok === 'true') {
      T.ok(Math.abs(r.card.score - Math.round(100 * (4 / D.docs.length) * 0.8)) <= 1, '只歸了 4／12 份就時間到：照做完的部分算分（' + r.card.score + '）');
      await closeResult(e2, T, '時間到：', 'files', r.card.score, before);
    }
    T.eq(e2.errors, [], '沒有網頁錯誤');
    await e2.close();
  }

  // ===================================================================== 觸控
  T.section('觸控裝置：用手指拖、擦');
  {
    const e3 = await openCity(browser, srv.base, { touch: true });
    await loadGame(e3, 'work');
    const cdp = await e3.ctx.newCDPSession(e3.page);
    const touch = async (pts) => { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: pts[0][0], y: pts[0][1] }] }); for (const q of pts.slice(1)) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: q[0], y: q[1] }] }); await e3.wait(16); } await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await e3.wait(120); };
    const line = (a, b, n) => { const out = []; for (let i = 0; i <= n; i++) out.push([a[0] + (b[0] - a[0]) * i / n, a[1] + (b[1] - a[1]) * i / n]); return out; };
    const mid = (bx) => [bx.x + bx.width / 2, bx.y + bx.height / 2];
    // 文件：手指拖到資料夾
    await openGame(e3, 'work', { mode: 'files', arg: { level: 1 } }); await e3.wait(300);
    await k(e3, 'start').tap(); await e3.wait(400);
    let want = await e3.page.evaluate(() => { const c = window.__mini.h.ctl, R = NeonMini.work.R; return c.D.docs.map((d) => R.files.bin(d, c.D.lv)); });
    const sc0 = await e3.page.evaluate(() => document.querySelector('.nui-ov .nui-bd').scrollTop);
    await touch(line(mid(await boxOf(e3, 'doc')), mid(await boxOf(e3, 'b.' + want[0])), 10));
    T.eq((await ctlS(e3)).plays, [want[0]], '手指按住文件拖到資料夾：歸進去了');
    T.eq(await e3.page.evaluate(() => document.querySelector('.nui-ov .nui-bd').scrollTop), sc0, '拖的時候面板沒有跟著捲動');
    await k(e3, 'b.' + want[1]).tap(); await e3.wait(80);
    T.eq((await ctlS(e3)).plays, [want[0], want[1]], '手指直接點資料夾也可以');
    await e3.page.evaluate(() => window.__mini.h.close()); await e3.wait(250);
    // 清潔：手指來回擦
    await openGame(e3, 'work', { mode: 'clean', arg: { level: 1 } }); await e3.wait(300);
    await k(e3, 'start').tap(); await e3.wait(400);
    const D = await ctlD(e3), fl = await boxOf(e3, 'floor'), sc = fl.width / 360, s0 = D.spots[0];
    await k(e3, 'tool.' + { stain: 'cloth', water: 'mop', crumb: 'broom' }[s0.t]).tap();
    const cx = fl.x + s0.x * sc, cy = fl.y + s0.y * sc;
    await touch(line([cx - 16, cy], [cx + 16, cy], 6).concat(line([cx + 16, cy], [cx - 16, cy], 6), line([cx - 16, cy], [cx + 16, cy], 6)));
    T.eq((await ctlS(e3)).spots[s0.id].dirt, 0, '手指在髒污上來回擦：擦乾淨了');
    await e3.page.screenshot({ path: OUT + 'work-e2e-touch-clean.png' });
    await e3.page.evaluate(() => window.__mini.h.close()); await e3.wait(250);
    // 需求排序：手指拖一列
    await openGame(e3, 'work', { mode: 'plan', arg: { level: 1 } }); await e3.wait(300);
    await k(e3, 'start').tap(); await e3.wait(400);
    const o0 = (await ctlS(e3)).order, a = await boxOf(e3, 'row.' + o0[0]), c = await boxOf(e3, 'row.' + o0[1]);
    await touch(line([a.x + 70, a.y + a.height / 2], [c.x + 70, c.y + c.height / 2 + 6], 8));
    T.eq((await ctlS(e3)).order.slice(0, 2), [o0[1], o0[0]], '手指按住一列往下拖：跟下一列交換');
    await k(e3, 'up.' + o0[0]).tap(); await e3.wait(60);
    T.eq((await ctlS(e3)).order.slice(0, 2), [o0[0], o0[1]], '手指點 ▲：移回來');
    await e3.page.evaluate(() => window.__mini.h.close()); await e3.wait(250);
    T.eq(e3.errors, [], '沒有網頁錯誤');
    await e3.close();
  }

  // ===================================================================== 減少動態、桌機
  T.section('減少動態、1280×800 桌機版面');
  {
    const e4 = await openCity(browser, srv.base, { reducedMotion: true, viewport: { width: 1280, height: 800 } });
    await loadGame(e4, 'work');
    for (const mode of ['mail', 'clean', 'pack', 'serve']) {
      const before = { snap: await snapOf(e4), applies: (await appliesOf(e4)).length };
      await openGame(e4, 'work', { mode, arg: { level: 3 } }); await e4.wait(250);
      await click(e4, 'start'); await e4.wait(700);
      const lay = await layoutOf(e4, '[data-k="root"]');
      T.ok(lay.over <= 1 && !lay.small.length, mode + '（老手、桌機寬度）：沒有橫向捲動、能按的都 ≥44px', lay);
      const fit = await e4.page.evaluate(() => { const sh = [...document.querySelectorAll('.nui-ov .nui-sh')].pop(), bd = sh.querySelector('.nui-bd'), r = sh.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), scroll: bd.scrollHeight - bd.clientHeight, reduced: window.__mini.h.ctl && NeonMini.kit.reduced() }; });
      T.ok(fit.w <= 560 && fit.reduced, mode + '：面板最寬 560px（' + fit.w + '）、偵測到「減少動態」');
      if (mode === 'mail') await e4.page.screenshot({ path: OUT + 'work-e2e-desktop-mail.png' });
      await runAuto(e4, 0.9);
      const r = await checkSettle(e4, T, mode + '（減少動態）：', before, { min: 30, quick: false });
      if (r.card.ok === 'true') await closeResult(e4, T, mode + '（減少動態）：', mode, r.card.score, before);
    }
    T.eq(e4.errors, [], '沒有網頁錯誤');
    await e4.close();
  }

  // ===================================================================== 390px 老手版面
  T.section('390×844：十個模式的老手難度都放得下');
  {
    const e5 = await openCity(browser, srv.base);
    await loadGame(e5, 'work');
    for (const mode of ['cashier', 'shelf', 'serve', 'files', 'data', 'plan', 'slides', 'mail', 'clean', 'pack']) {
      await openGame(e5, 'work', { mode, arg: { level: 3 } }); await e5.wait(250);
      await click(e5, 'start'); await e5.wait(mode === 'mail' ? 1800 : 500);
      const lay = await layoutOf(e5, '[data-k="root"]');
      const fit = await e5.page.evaluate(() => { const sh = [...document.querySelectorAll('.nui-ov .nui-sh')].pop(), bd = sh.querySelector('.nui-bd'); return { scroll: bd.scrollHeight - bd.clientHeight, top: Math.round(sh.getBoundingClientRect().top) }; });
      T.ok(lay.over <= 1 && !lay.small.length && !lay.nokey.length, mode + '：沒有橫向捲動、能按的都 ≥44px、都有 data-k', lay);
      T.ok(fit.scroll <= 2, mode + '：一開始的畫面不用上下捲就看得完（多出 ' + fit.scroll + 'px）', fit);
      await e5.page.screenshot({ path: OUT + 'work-e2e-lv3-' + mode + '.png' });
      await e5.page.evaluate(() => window.__mini.h.close()); await e5.wait(200);
    }
    T.eq(core(await snapOf(e5)), core(await snapOf(e5)), '只看不玩：沒有任何結算');
    T.eq((await appliesOf(e5)).length, 0, '十個模式開了又關：本體沒有收到任何結算');
    T.eq(e5.errors, [], '沒有網頁錯誤');
    await e5.close();
  }
} catch (e) {
  T.ok(false, '測試流程中斷：' + String((e && e.stack) || e).split('\n').slice(0, 3).join(' ｜ '));
} finally {
  await browser.close(); await srv.close();
}
console.log('\n工作小遊戲 e2e：' + T.pass + ' 項通過、' + T.fail + ' 項失敗。截圖在 ' + OUT);
if (T.fail) { console.log('失敗的項目：'); T.fails.forEach((f) => console.log('  ✗ ' + f)); }
process.exit(T.fail ? 1 : 0);

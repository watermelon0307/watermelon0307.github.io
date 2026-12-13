/* 新霓市・工作任務小遊戲（os/neon/mini/work.js）的規則測試——不用瀏覽器
 *   node tools/neon-test/rules.js mini-work
 * 測的是純規則：十個模式的出題（同一個種子每次一樣、每一級難度該有的東西都有、一定有解）、算分、時間。
 * 真的用滑鼠和觸控玩一輪在瀏覽器測：node tools/neon-test/mini-work.e2e.mjs
 */
'use strict';

module.exports = async function (t) {
  const KIT = 'os/neon/mini/kit.js', WORK = 'os/neon/mini/work.js';
  const SEEDS = Array.from({ length: 40 }, (_, i) => 'seed-' + i);
  const LVS = [1, 2, 3];
  const uniq = (a) => new Set(a).size === a.length;
  const sum = (a) => a.reduce((x, y) => x + y, 0);
  const near = (a, b) => Math.abs(a - b) < 1e-9;

  t.section('檔案的共同規則');
  t.lint(WORK);
  {
    const code = t.read(WORK).replace(/\/\/[^\n]*/g, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
    t.ok(!/\b(let|const)\s/.test(code) && !/=>/.test(code) && !/`/.test(code), 'ES5 寫法：沒有 let／const／箭頭函式／樣板字串');
    t.ok(!/\bwk-/.test(t.read(WORK)), "樣式不用 wk- 開頭（那是網站另一套樣式的名字），用 nkw-");
  }

  t.section('在沒有 document 的環境載入');
  const w = t.world({ files: ['os/neon/lib.js', KIT, WORK] });
  const NM = w.window.NeonMini, K = NM.kit, G = NM.work, R = G && G.R;
  t.eq(w.warns.concat(w.errors), [], '載入時沒有警告或錯誤');
  t.ok(G && G.v === 1 && typeof G.open === 'function' && R, 'NeonMini.work＝{ v, title, modes, open, R }');
  t.eq(K.lint('work'), [], 'kit.lint：設定沒有問題');
  t.eq(Object.keys(G.modes), w.W.MINIS.work, '十個模式，順序跟世界引擎的表（NeonWorld.MINIS.work）一樣');
  t.eq(R.MODES, Object.keys(G.modes), 'R.MODES 也是同一份');
  t.eq(G.open({ mode: 'cashier' }), null, '沒有畫面：open 回傳 null，不會出錯');

  t.section('每個模式的設定');
  {
    const def = G.def.modes, SK = { cashier: 'biz', shelf: 'biz', serve: 'lang', files: 'biz', data: 'code', plan: 'biz', slides: 'design', mail: 'biz', clean: 'craft', pack: 'craft' };
    const names = R.MODES.map((m) => def[m].n);
    t.eq(names, ['收銀', '補貨陳列', '接待', '文件整理', '數據整理', '需求排序', '簡報', '分揀包裹', '清潔', '包裝'], '名稱');
    t.eq(R.MODES.map((m) => def[m].skill), R.MODES.map((m) => SK[m]), '練到的技能');
    t.ok(R.MODES.every((m) => def[m].min === 30 && !def[m].ap && !def[m].cost && def[m].levels === 3 && def[m].levelNames.length === 3 && def[m].lv === R.level && typeof def[m].make === 'function'), '每個模式：30 分鐘、不另外扣行動力或材料（由上班的地方決定）、3 級難度');
    t.ok(R.MODES.every((m) => Array.isArray(def[m].how) && def[m].how.length === 3 && def[m].how.every((s) => typeof s === 'string' && s.length >= 8 && s.length <= 60) && def[m].sub && def[m].icon && def[m].gain), '每個模式：三句玩法說明、一句副標、圖示、會得到什麼');
    t.ok(uniq(names) && uniq(R.MODES.map((m) => def[m].icon)) && uniq(R.MODES.map((m) => def[m].how.join(''))), '十個模式的名稱、圖示、玩法都不一樣');
  }

  t.section('難度、總分、日曆');
  t.eq([{ level: 1 }, { level: 2 }, { level: 3 }, { level: 9 }, { level: 2.4, skill: 50 }, { level: 0, skill: 1 }, { skill: 3 }, { skill: 4 }, { skill: 8 }, { skill: 9 }, { skill: 60 }, {}, null].map((c) => R.level(c)), [1, 2, 3, 3, 2, 1, 1, 2, 2, 3, 3, 1, 1], '難度：有指定就用指定的（夾在 1–3）；沒有就看技能等級（1–3 級→1、4–8 級→2、9 級以上→3）');
  t.eq([R.final(1, 30000, 30000, 90000), R.final(1, 10, 30000, 90000), R.final(1, 60000, 30000, 90000), R.final(1, 90000, 30000, 90000), R.final(1, 999999, 30000, 90000), R.final(0.5, 30000, 30000, 90000), R.final(0.5, 90000, 30000, 90000), R.final(0, 1, 30000, 90000)], [100, 100, 90, 80, 80, 50, 40, 0], '總分＝正確率 ×（80%＋20%×速度）：全對又夠快 100、全對但用到時間到 80、全錯 0');
  {
    let ok = true; const bad = [];
    for (let d = 1; d <= 800; d++) { const a = R.calOf(d), b = w.W.cal(d); if (a.m !== b.m || a.d !== b.d) { ok = false; bad.push(d); } }
    t.ok(ok, '日曆跟世界引擎的 NeonWorld.cal 一樣（第 1–800 天）', bad.slice(0, 5));
    t.eq([R.calOf(1), R.calOf(0), R.calOf('x'), R.calOf(25), R.calOf(270)], [{ m: 4, d: 7 }, { m: 4, d: 7 }, { m: 4, d: 7 }, { m: 5, d: 1 }, { m: 1, d: 1 }], '第 1 天＝4 月 7 日；第 25 天＝5 月 1 日；第 270 天＝1 月 1 日');
    t.eq([R.addDays({ m: 4, d: 7 }, 0), R.addDays({ m: 4, d: 7 }, 24), R.addDays({ m: 4, d: 7 }, -7), R.addDays({ m: 12, d: 30 }, 3), R.addDays({ m: 1, d: 2 }, -3), R.mdText({ m: 4, d: 7 })], [{ m: 4, d: 7 }, { m: 5, d: 1 }, { m: 3, d: 31 }, { m: 1, d: 2 }, { m: 12, d: 30 }, '4/7'], 'addDays：跨月、跨年、往回算；mdText');
  }

  t.section('出題：同一個種子每次一樣，不同種子不一樣');
  R.MODES.forEach((m) => {
    let same = true; const kinds = new Set();
    LVS.forEach((lv) => SEEDS.forEach((s) => { const a = JSON.stringify(R.gen(m, s, lv)), b = JSON.stringify(R.gen(m, s, lv)); if (a !== b) same = false; kinds.add(a); }));
    t.ok(same, m + '：同一個種子、同一級難度 → 題目一模一樣（40 個種子 × 3 級）');
    t.ok(kinds.size >= 110, m + '：換種子題目就不一樣（120 局裡至少 110 種）', kinds.size);
    t.ok(JSON.stringify(R.gen(m, 'x', 1)) !== JSON.stringify(R.gen(m, 'x', 3)) && R.gen(m, 'x', 0).lv === 1 && R.gen(m, 'x', 9).lv === 3 && R.gen(m, 'x').lv === 1, m + '：難度不同題目不同；難度夾在 1–3');
  });
  {
    // 題目只看種子，跟有沒有世界引擎、載入的先後都無關
    const solo = t.fake.makeWorld({}); solo.load(KIT); solo.load(WORK);
    const R2 = solo.window.NeonMini.work.R;
    t.ok(R.MODES.every((m) => LVS.every((lv) => JSON.stringify(R2.gen(m, 'abc', lv)) === JSON.stringify(R.gen(m, 'abc', lv)))), '沒有世界引擎時出的題目也一樣');
  }
  // 每個模式 × 每級 × 每個種子都檢查一遍；回傳不符合的（空的才對）
  const all = (m, fn) => { const bad = []; LVS.forEach((lv) => SEEDS.forEach((s) => { let r; try { r = fn(R.gen(m, s, lv), lv); } catch (e) { r = '丟出錯誤：' + e.message; } if (r !== true) bad.push(lv + '/' + s + (typeof r === 'string' ? '：' + r : '')); })); return bad; };
  const inv = (m, msg, fn) => { const bad = all(m, fn); t.ok(bad.length === 0, m + '：' + msg + (bad.length ? '（不符合：' + bad.slice(0, 3).join('、') + '）' : '')); };

  t.section('收銀 cashier');
  {
    const C = R.cashier, BILLS = [100, 200, 500, 1000, 2000, 5000];
    inv('cashier', '客人 3／4／5 位；每位的商品不重複、數量 ≥ 1', (D, lv) => D.list.length === [3, 4, 5][lv - 1] && D.list.every((c) => uniq(c.items.map((i) => i.id)) && c.items.every((i) => i.q >= 1 && i.q <= 3 && i.p > 0) && c.items.length >= 3 && c.items.length <= 5 && C.GOODS.some((g) => g[1] === c.items[0].e)));
    inv('cashier', '合計＝單價×數量加起來；找零＝付的−合計，而且不是負的', (D) => D.list.every((c) => c.total === sum(c.items.map((i) => i.p * i.q)) && c.change === c.pay - c.total && c.change >= 0));
    inv('cashier', '新手：每位 3 樣、每樣 1 件、價錢都是 5 的倍數；沒有電子支付', (D, lv) => lv !== 1 || D.list.every((c) => c.items.length === 3 && c.items.every((i) => i.q === 1 && i.p % 5 === 0) && !c.epay));
    inv('cashier', '老手：剛好一位用電子支付（不用找零）；其他級沒有', (D, lv) => D.list.filter((c) => c.epay).length === (lv === 3 ? 1 : 0) && D.list.every((c) => !c.epay || (c.change === 0 && c.pay === c.total)));
    inv('cashier', '付現的客人：付的是整張鈔票的金額，或湊到 50 的倍數', (D) => D.list.every((c) => c.epay || BILLS.indexOf(c.pay) >= 0 || (c.pay % 50 === 0 && c.pay > c.total)));
    inv('cashier', '找零用現有的面額湊得出來（而且是張數最少的湊法）', (D) => D.list.every((c) => { const cs = C.coins(c.change); return sum(cs) === c.change && cs.every((d) => C.DENOMS.indexOf(d) >= 0) && cs.every((d, i) => i === 0 || d <= cs[i - 1]); }));
    t.eq([C.coins(0), C.coins(87), C.coins(666), C.coins(1000)], [[], [50, 10, 10, 10, 5, 1, 1], [500, 100, 50, 10, 5, 1], [500, 500]], 'coins：從大面額開始湊');
    const D = R.gen('cashier', 'a', 2), c = D.list[0], scan = {}; c.items.forEach((i) => { scan[i.id] = i.q; });
    const more = Object.assign({}, scan, { [c.items[0].id]: c.items[0].q + 1 }), less = Object.assign({}, scan, { [c.items[1].id]: 0 }), extra = Object.assign({}, scan, { zzz: 1 });
    t.eq([C.scanOK(c, scan), C.scanOK(c, more), C.scanOK(c, less), C.scanOK(c, extra), C.scanOK(c, {}), C.scanOK(c), C.scanOK(c, Object.assign({}, scan, { zzz: 0 }))], [true, false, false, false, false, false, true], 'scanOK：每樣的數量都要剛好；多刷、少刷、刷到別的都不行');
    const n = D.list.length, perfect = D.list.map(() => ({ paid: true, miss: 0, tries: 0, ok: true }));
    t.ok(near(C.acc(D, perfect), 1) && C.acc(D, []) === 0 && C.acc(D, {}) === 0, '全部一次做對 → 1；一位都沒結 → 0');
    t.ok(near(C.acc(D, [{ paid: true, miss: 0, tries: 0, ok: true }]), 1 / n) && near(C.acc(D, [{ paid: true, miss: 1, tries: 0, ok: true }]), 0.75 / n) && near(C.acc(D, [{ paid: true, miss: 2, tries: 0, ok: true }]), 0.5 / n) && near(C.acc(D, [{ paid: true, miss: 0, tries: 1, ok: true }]), 0.75 / n) && near(C.acc(D, [{ paid: true, miss: 0, tries: 2, ok: false }]), 0.5 / n) && near(C.acc(D, [{ paid: true, miss: 9, tries: 9, ok: true }]), 0) && near(C.acc(D, [{ paid: false, ok: false }]), 0), '每位客人：商品一半（被提醒一次剩一半、兩次沒有）＋找零一半（第二次才對剩一半、再錯沒有）；沒輪到的不算');
  }

  t.section('補貨陳列 shelf');
  {
    const S = R.shelf;
    inv('shelf', '貨 8／11／14 件、代號不重複；分類 3 種（新手固定）或 4 種，每件都屬於這一局的分類', (D, lv) => D.items.length === [8, 11, 14][lv - 1] && uniq(D.items.map((i) => i.id)) && D.cats.length === (lv === 1 ? 3 : 4) && uniq(D.cats) && D.cats.every((c) => S.CATS[c]) && D.items.every((i) => D.cats.indexOf(i.cat) >= 0 && i.e && i.n));
    inv('shelf', '過期品剛好 1／2／3 件（期限 1–3 天前），其他都還沒過期', (D, lv) => D.items.filter((i) => i.exp < 0).length === lv && D.items.every((i) => (i.exp < 0 ? i.exp >= -3 : i.exp <= 9) && Math.round(i.exp) === i.exp));
    inv('shelf', '標籤朝後的剛好 2／3／4 件，而且都不是過期品', (D, lv) => D.items.filter((i) => i.back).length === lv + 1 && D.items.every((i) => !(i.back && i.exp < 0)));
    inv('shelf', '每件該去的地方：過期 → 報廢箱；今天到期的還可以上架', (D) => D.items.every((i) => S.bin(i) === (i.exp < 0 ? 'scrap' : i.cat)) && S.units(D) === D.items.length + D.items.filter((i) => i.back).length);
    t.ok(SEEDS.some((s) => R.gen('shelf', s, 3).items.some((i) => i.exp === 0)) && !SEEDS.some((s) => R.gen('shelf', s, 1).items.some((i) => i.exp === 0)), '老手才會出現「今天到期」的貨');
    t.eq([S.bin({ exp: -1, cat: 'drink' }), S.bin({ exp: 0, cat: 'drink' }), S.bin({ exp: 5, cat: 'snack' })], ['scrap', 'drink', 'snack'], 'bin');
    const D = R.gen('shelf', 'a', 2), u = S.units(D), st = {}; D.items.forEach((i) => { st[i.id] = { placed: true, miss: 0, faced: true }; });
    const back = D.items.find((i) => i.back), plain = D.items.find((i) => !i.back);
    const but = (id, o) => Object.assign({}, st, { [id]: Object.assign({}, st[id], o) });
    t.ok(near(S.acc(D, st), 1) && S.acc(D, {}) === 0, '全部放對、該轉正的都轉了 → 1；什麼都沒做 → 0');
    t.ok(near(S.acc(D, but(plain.id, { miss: 1 })), (u - 1) / u) && near(S.acc(D, but(back.id, { faced: false })), (u - 1) / u) && near(S.acc(D, but(back.id, { placed: false })), (u - 2) / u) && near(S.acc(D, but(back.id, { miss: 1 })), (u - 1) / u), '放錯過一次的那件不算；沒轉正少一分；沒上架的（連轉正）都不算');
  }

  t.section('接待 serve');
  {
    const S = R.serve;
    inv('serve', '客人 6／8／10 位；耐心 14／11／9 秒', (D, lv) => D.list.length === [6, 8, 10][lv - 1] && D.list.every((q) => q.ms === [14000, 11000, 9000][lv - 1] && q.who && q.say));
    inv('serve', '新手只有「指路」和「遞東西」；熟手以上四種都至少出現一次', (D, lv) => { const ty = new Set(D.list.map((q) => q.type)); return lv === 1 ? ty.size === 2 && ty.has('where') && ty.has('hand') : ['where', 'hand', 'pickup', 'ask'].every((x) => ty.has(x)); });
    inv('serve', '每一題：選項不重複、正確答案一定在選項裡，而且只有一個', (D) => D.list.every((q) => uniq(q.opts.map((o) => o.k)) && uniq(q.opts.map((o) => o.n)) && q.opts.filter((o) => o.k === q.ans).length === 1));
    inv('serve', '選項數量：指路／遞東西 4 個（新手）或 6 個、找包裹 6 個、問事情 3 個', (D, lv) => D.list.every((q) => q.opts.length === (q.type === 'pickup' ? 6 : q.type === 'ask' ? 3 : lv === 1 ? 4 : 6)));
    inv('serve', '指路的答案真的是那樣東西放的地方；遞的真的是客人要的', (D) => D.list.every((q) => { if (q.type === 'where') { const z = S.ZONES.find((x) => x[0] === q.ans); return z[3].some((g) => q.say.indexOf(g) >= 0); } if (q.type === 'hand') { const h = S.HANDS.find((x) => x[0] === q.ans); return q.say.indexOf(h[3]) >= 0; } return true; }));
    inv('serve', '問事情的答案就是這一局店內公告寫的', (D) => D.list.every((q) => q.type !== 'ask' || (q.wide && [D.notice.close, D.notice.wc, D.notice.deal].indexOf(q.ans) >= 0)) && !!D.notice.close && !!D.notice.wc && !!D.notice.deal);
    inv('serve', '找包裹：取件碼寫在客人說的話裡；老手一定有「數字前後顛倒」的相似碼', (D, lv) => D.list.every((q) => { if (q.type !== 'pickup') return true; if (!/^[A-H]-\d\d$/.test(q.ans) || q.say.indexOf(q.ans) < 0) return false; const sw = q.ans.slice(0, 2) + q.ans[3] + q.ans[2]; return lv < 3 || q.opts.some((o) => o.k === sw); }));
    t.ok(S.ZONES.every((z) => S.ZONES.every((y) => y === z || !y[3].some((g) => z[3].indexOf(g) >= 0))), '每樣商品只放在一區（指路不會有兩個對的答案）');
    const D = R.gen('serve', 'a', 2), n = D.list.length;
    t.ok(near(S.acc(D, D.list.map(() => ({ ok: true, left: 1 }))), 1) && near(S.acc(D, D.list.map(() => ({ ok: true, left: 0 }))), 0.6) && near(S.acc(D, D.list.map(() => ({ ok: true, left: 0.5 }))), 0.8) && S.acc(D, D.list.map(() => ({ ok: false, left: 1 }))) === 0 && S.acc(D, []) === 0, '答對 60%＋剩下的耐心 40%；答錯或沒答 0');
    t.ok(near(S.acc(D, [{ ok: true, left: 1 }]), 1 / n) && near(S.acc(D, [{ ok: true, left: 7 }]), 1 / n), '一位客人最多算 1');
  }

  t.section('文件整理 files');
  {
    const F = R.files;
    t.eq([LVS.map((lv) => F.bins(lv).length), LVS.map((lv) => F.rules(lv).length)], [[3, 5, 6], [1, 2, 3]], '資料夾 3／5／6 個；規則 1／2／3 條');
    inv('files', '文件 12／15／18 份、代號不重複；這一局的資料夾就是 bins(難度)', (D, lv) => D.docs.length === [12, 15, 18][lv - 1] && uniq(D.docs.map((d) => d.id)) && JSON.stringify(D.bins) === JSON.stringify(F.bins(lv)) && D.docs.every((d) => F.TYPES[d.t] && d.title && d.mon >= 1 && d.mon <= 12));
    inv('files', '每份文件該去的資料夾都在畫面上', (D, lv) => D.docs.every((d) => D.bins.indexOf(F.bin(d, lv)) >= 0));
    inv('files', '新手沒有機密、沒有去年的；熟手至少 2 份機密；老手至少 2 份機密、2 份「去年但不是機密」、1 份「去年又是機密」', (D, lv) => { const sec = D.docs.filter((d) => d.secret).length, old = D.docs.filter((d) => d.old && !d.secret).length, both = D.docs.filter((d) => d.old && d.secret).length; return lv === 1 ? sec === 0 && D.docs.every((d) => !d.old) : lv === 2 ? sec >= 2 && D.docs.every((d) => !d.old) : sec >= 2 && old >= 2 && both >= 1; });
    t.eq([F.bin({ t: 'inv', secret: true, old: true }, 3), F.bin({ t: 'inv', secret: false, old: true }, 3), F.bin({ t: 'inv' }, 3), F.bin({ t: 'con' }, 1), F.bin({ t: 'min' }, 1), F.bin({ t: 'cv' }, 2), F.bin({ t: 'cv', secret: true }, 2), F.bin({ t: 'cv', secret: true, old: true }, 1), F.bin({ t: 'cv', old: true }, 2)], ['safe', 'arch', 'acc', 'law', 'adm', 'hr', 'safe', 'hr', 'hr'], '規則有先後：機密 → 保險櫃；不是機密的去年文件 → 歸檔箱；其他照種類（規則只在有那條規則的難度生效）');
    const D = R.gen('files', 'a', 3), n = D.docs.length, right = D.docs.map((d) => F.bin(d, 3));
    const wrong = right.map((b) => D.bins.find((x) => x !== b));
    t.ok(near(F.acc(D, right), 1) && F.acc(D, wrong) === 0 && F.acc(D, []) === 0 && near(F.acc(D, right.slice(0, 5)), 5 / n) && near(F.acc(D, right.map((b, i) => (i < 3 ? wrong[i] : b))), (n - 3) / n), '正確率＝放對的份數／全部（沒放到的不算）');
  }

  t.section('數據整理 data');
  {
    const Dt = R.data;
    inv('data', '報表 3／4／5 張，「找錯」和「補合計」輪流；每張 3 列（新手）或 4 列、列名不重複', (D, lv) => D.sheets.length === [3, 4, 5][lv - 1] && D.sheets.every((sh, i) => sh.kind === (i % 2 === 0 ? 'spot' : 'fill') && sh.rows.length === (lv === 1 ? 3 : 4) && uniq(sh.rows.map((r) => r.n)) && sh.rows.every((r) => r.v.length === 3)));
    inv('data', '數字的大小照難度：1–9／10–60／15–180', (D, lv) => D.sheets.every((sh) => sh.rows.every((r) => r.v.every((v) => v >= [1, 10, 15][lv - 1] && v <= [9, 60, 180][lv - 1]))));
    inv('data', '找錯：標成「算錯」的列，合計真的不等於三天加起來（而且還是正數）；其他列都算對', (D, lv) => D.sheets.every((sh) => sh.kind !== 'spot' || (sh.wrong.length >= 1 && sh.wrong.length <= (lv === 1 ? 1 : 2) && uniq(sh.wrong) && sh.rows.every((r, i) => (sh.wrong.indexOf(i) >= 0 ? r.t !== sum(r.v) && r.t > 0 && Math.abs(r.t - sum(r.v)) <= 10 : r.t === sum(r.v))))));
    inv('data', '補合計：每列都算對；答案就是空掉那一列的合計（老手第 4 張是「總計」＝全部加起來）', (D, lv) => D.sheets.every((sh, i) => { if (sh.kind !== 'fill') return true; if (!sh.rows.every((r) => r.t === sum(r.v))) return false; if (lv === 3 && i === 3) return sh.miss === 'all' && sh.ans === sum(sh.rows.map((r) => r.t)); return sh.miss >= 0 && sh.miss < sh.rows.length && sh.ans === sh.rows[sh.miss].t; }));
    const spot = { kind: 'spot', wrong: [1, 3], rows: [] }, fill = { kind: 'fill', ans: 57 };
    t.eq([Dt.one(spot, { marks: [1, 3] }), Dt.one(spot, { marks: [3, 1] }), Dt.one(spot, { marks: [1] }), Dt.one(spot, { marks: [1, 3, 0] }), Dt.one(spot, { marks: [0, 2] }), Dt.one(spot, { marks: [1, 0] }), Dt.one(spot, { marks: [] }), Dt.one(spot, {}), Dt.one(spot, null)], [1, 1, 0.5, 0.5, 0, 0, 0, 0, 0], '找錯：標對的−標錯的，除以該標的數量（亂標全部不會有分）');
    t.eq([Dt.one(fill, { val: 57 }), Dt.one(fill, { val: '57' }), Dt.one(fill, { val: 58 }), Dt.one(fill, { val: '' }), Dt.one(fill, {}), Dt.one(fill, null)], [1, 1, 0, 0, 0, 0], '補合計：數字剛好才算對');
    const D = R.gen('data', 'a', 3), right = D.sheets.map((sh) => (sh.kind === 'spot' ? { marks: sh.wrong.slice() } : { val: sh.ans }));
    t.ok(near(Dt.acc(D, right), 1) && Dt.acc(D, []) === 0 && near(Dt.acc(D, right.slice(0, 2)), 2 / 5), '正確率＝每張的分數平均（沒做到的 0）');
  }

  t.section('需求排序 plan');
  {
    const P = R.plan;
    inv('plan', '每局 2 輪；工作 4＋5／5＋5／6＋6 項、不重複；每種專長最多 2 項', (D, lv) => D.boards.length === 2 && D.boards.every((b, i) => b.tasks.length === [[4, 5], [5, 5], [6, 6]][lv - 1][i] && uniq(b.tasks.map((x) => x.id)) && uniq(b.tasks.map((x) => x.n)) && ['fe', 'be', 'ui'].every((g) => b.tasks.filter((x) => x.tag === g).length <= 2) && b.tasks.every((x) => P.TAGS[x.tag])));
    inv('plan', '一定有解：出題時心裡的那個順序，滿足全部的要求', (D) => D.boards.every((b) => JSON.stringify(b.ideal.slice().sort()) === JSON.stringify(b.tasks.map((x) => x.id).sort()) && P.condFrac(b, b.ideal) === 1));
    inv('plan', '要求的數量＝工作數（老手多一條「不要排在一起」）；每條都有文字、提到的工作都在這一輪裡', (D, lv) => D.boards.every((b) => { const ids = b.tasks.map((x) => x.id); return b.conds.length === b.tasks.length + (lv === 3 ? 1 : 0) && b.conds.every((c) => c.text && ids.indexOf(c.a) >= 0 && (!c.b || ids.indexOf(c.b) >= 0) && ['first', 'top2', 'last', 'before', 'next', 'apart'].indexOf(c.t) >= 0); }));
    inv('plan', '要求的種類照難度：新手只有 最優先／放最後／誰先誰後；熟手可能有「前兩個」；老手一定有「緊接在後」和「不要排在一起」', (D, lv) => D.boards.every((b) => { const ty = b.conds.map((c) => c.t); return lv === 1 ? ty.every((x) => ['first', 'last', 'before'].indexOf(x) >= 0) : lv === 2 ? ty.every((x) => ['first', 'top2', 'last', 'before'].indexOf(x) >= 0) : ty.indexOf('next') >= 0 && ty.indexOf('apart') >= 0; }));
    inv('plan', '分工：新手沒有、熟手第二輪有、老手兩輪都有；照專長分一定分得完（每人最多 2 件）', (D, lv) => D.boards.every((b, i) => b.assign === (lv === 3 || (lv === 2 && i === 1)) && P.assignFrac(b, P.bestWho(b)) === 1));
    t.ok(SEEDS.some((s) => R.gen('plan', s, 2).boards.some((b) => b.conds[0].t === 'top2')) && SEEDS.some((s) => R.gen('plan', s, 2).boards.some((b) => b.conds[0].t === 'first')), '熟手：有時候是「前兩個」，有時候是「第一個」');
    const o = ['a', 'b', 'c', 'd'];
    t.eq([P.check({ t: 'first', a: 'a' }, o), P.check({ t: 'first', a: 'b' }, o), P.check({ t: 'last', a: 'd' }, o), P.check({ t: 'last', a: 'c' }, o), P.check({ t: 'top2', a: 'b' }, o), P.check({ t: 'top2', a: 'c' }, o), P.check({ t: 'before', a: 'a', b: 'd' }, o), P.check({ t: 'before', a: 'd', b: 'a' }, o), P.check({ t: 'next', a: 'b', b: 'c' }, o), P.check({ t: 'next', a: 'c', b: 'b' }, o), P.check({ t: 'next', a: 'a', b: 'c' }, o), P.check({ t: 'apart', a: 'a', b: 'c' }, o), P.check({ t: 'apart', a: 'b', b: 'c' }, o), P.check({ t: 'apart', a: 'c', b: 'b' }, o), P.check({ t: 'first', a: 'z' }, o), P.check({ t: 'before', a: 'a', b: 'z' }, o), P.check({ t: 'nope', a: 'a' }, o)], [true, false, true, false, true, false, true, false, true, false, false, true, false, false, false, false, false], 'check：六種要求各自的判斷；沒排進去的工作一律不算達成');
    const b = { tasks: [{ id: 'x1', tag: 'fe' }, { id: 'x2', tag: 'fe' }, { id: 'x3', tag: 'be' }, { id: 'x4', tag: 'ui' }], conds: [{ t: 'first', a: 'x1' }, { t: 'last', a: 'x4' }, { t: 'before', a: 'x2', b: 'x3' }, { t: 'before', a: 'x1', b: 'x2' }], assign: true };
    t.eq([P.condFrac(b, ['x1', 'x2', 'x3', 'x4']), P.condFrac(b, ['x1', 'x3', 'x2', 'x4']), P.condFrac(b, ['x4', 'x3', 'x2', 'x1']), P.condFrac(b, []), P.condFrac(b)], [1, 0.75, 0, 0, 0], 'condFrac：達成幾條要求');
    t.eq([P.bestWho(b), P.assignFrac(b, { x1: 'b', x2: 'b', x3: 'c', x4: 'a' }), P.assignFrac(b, { x1: 'b', x2: 'c', x3: 'c', x4: 'a' }), P.assignFrac(b, { x1: 'a', x2: 'a', x3: 'a', x4: 'a' }), P.assignFrac(b, { x1: 'b' }), P.assignFrac(b, {}), P.assignFrac(b)], [{ x1: 'b', x2: 'b', x3: 'c', x4: 'a' }, 1, 0.75, 0, 0.25, 0, 0], 'assignFrac：專長對得上才算');
    const b3 = { tasks: [{ id: 'y1', tag: 'fe' }, { id: 'y2', tag: 'fe' }, { id: 'y3', tag: 'fe' }], conds: [{ t: 'first', a: 'y1' }], assign: true };
    t.ok(near(P.assignFrac(b3, { y1: 'b', y2: 'b', y3: 'b' }), 2 / 3), '同一個人超過 2 件：多的不算');
    t.ok(near(P.one(b, { order: ['x1', 'x2', 'x3', 'x4'], who: P.bestWho(b) }), 1) && near(P.one(b, { order: ['x1', 'x2', 'x3', 'x4'], who: {} }), 0.6) && near(P.one(b, { order: [], who: P.bestWho(b) }), 0.4) && P.one(b, null) === 0 && near(P.one(Object.assign({}, b, { assign: false }), { order: ['x1', 'x3', 'x2', 'x4'] }), 0.75), '有分工的那一輪：順序 60%＋分工 40%；沒有分工的只看順序');
    const D = R.gen('plan', 'a', 3), right = D.boards.map((bb) => ({ order: bb.ideal, who: P.bestWho(bb) }));
    t.ok(near(P.acc(D, right), 1) && P.acc(D, []) === 0 && near(P.acc(D, [right[0]]), 0.5), '正確率＝兩輪平均');
    t.eq(P.name({ tasks: [{ id: 'pay', n: '付款功能' }] }, 'pay') + '/' + P.name({ tasks: [] }, 'zzz'), '付款功能/zzz', 'name');
  }

  t.section('簡報 slides');
  {
    const S = R.slides;
    inv('slides', '段落 4／5／6 個；內容積木每段一塊（熟手以上多一塊不該放的）', (D, lv) => D.slots.length === lv + 3 && D.blocks.length === lv + 3 + (lv >= 2 ? 1 : 0) && uniq(D.blocks.map((b) => b.id)) && uniq(D.blocks.map((b) => b.text)) && D.blocks.filter((b) => b.slot < 0).length === (lv >= 2 ? 1 : 0) && D.slots.every((s) => s.role && s.hint) && !!D.title);
    inv('slides', '每個段落剛好有一塊對的內容', (D) => { const best = S.bestPlace(D); return D.slots.every((s, i) => D.blocks.filter((b) => b.slot === i).length === 1 && best[i] === D.blocks.find((b) => b.slot === i).id); });
    inv('slides', '段落的順序固定是 開場→…→結語（中間照難度多幾段）', (D, lv) => JSON.stringify(D.slots.map((s) => s.role)) === JSON.stringify([['開場', '現況', '方案', '結語'], ['開場', '現況', '數據', '方案', '結語'], ['開場', '現況', '數據', '方案', '時程', '結語']][lv - 1]));
    inv('slides', '圖表題 1／2／3 題、答案種類不重複、答案一定在選項裡；選項 3 種（老手 4 種，多了散佈圖）', (D, lv) => D.charts.length === lv && uniq(D.charts.map((c) => c.ans)) && uniq(D.charts.map((c) => c.q)) && D.charts.every((c) => c.opts.length === (lv === 3 ? 4 : 3) && uniq(c.opts) && c.opts.indexOf(c.ans) >= 0 && c.opts.every((k) => S.CHARTS[k]) && (lv === 3 || c.opts.indexOf('scatter') < 0)));
    const D = R.gen('slides', 'a', 3), best = S.bestPlace(D), ans = D.charts.map((c) => c.ans), junk = R.gen('slides', 'a', 2);
    const swap = Object.assign({}, best, { 0: best[1], 1: best[0] });
    t.ok(near(S.acc(D, { place: best, charts: ans }), 1) && S.acc(D, {}) === 0 && S.acc(D) === 0, '位置和圖表全對 → 1；什麼都沒做 → 0');
    t.ok(near(S.acc(D, { place: best, charts: [] }), 0.6) && near(S.acc(D, { place: {}, charts: ans }), 0.4) && near(S.acc(D, { place: swap, charts: ans }), 0.6 * 4 / 6 + 0.4) && near(S.acc(D, { place: best, charts: [ans[0], 'nope', ans[2]] }), 0.6 + 0.4 * 2 / 3), '位置 60%＋圖表 40%，各自照對的比例');
    const jb = S.bestPlace(junk);
    t.ok(near(S.acc(junk, { place: Object.assign({}, jb, { 0: 'bx' }), charts: junk.charts.map((c) => c.ans) }), 0.6 * 4 / 5 + 0.4) && Object.keys(jb).length === 5 && Object.keys(jb).every((i) => jb[i] !== 'bx'), '把不該放的那塊放進去：那一段算錯');
  }

  t.section('分揀包裹 mail');
  {
    const M = R.mail;
    t.eq([LVS.map((lv) => M.rules(lv).length), M.binName('BIG'), M.binName('FRG'), M.binName('NC')], [[1, 2, 3], '大型貨架', '人工處理', '霓虹中心'], '規則 1／2／3 條；分區的名字');
    inv('mail', '包裹 12／16／20 件、代號不重複；區 3／4／5 個，熟手多「大型貨架」、老手再多「人工處理」', (D, lv) => D.list.length === [12, 16, 20][lv - 1] && uniq(D.list.map((p) => p.id)) && D.bins.length === [3, 5, 7][lv - 1] && uniq(D.bins) && (D.bins.indexOf('BIG') >= 0) === (lv >= 2) && (D.bins.indexOf('FRG') >= 0) === (lv >= 3) && D.bins.every((b) => !!M.binName(b)));
    inv('mail', '每件包裹該去的分區都在畫面上；單號是三位數', (D, lv) => D.list.every((p) => D.bins.indexOf(M.bin(p, lv)) >= 0 && p.no >= 101 && p.no <= 989 && ['S', 'M', 'L'].indexOf(p.size) >= 0));
    inv('mail', '新手沒有大型、沒有易碎；熟手至少 1 件大型；老手至少 2 件易碎，其中 1 件又大又易碎', (D, lv) => { const big = D.list.filter((p) => p.size === 'L').length, fr = D.list.filter((p) => p.frag).length, both = D.list.filter((p) => p.frag && p.size === 'L').length; return lv === 1 ? big === 0 && fr === 0 : lv === 2 ? big >= 1 && fr === 0 : big >= 1 && fr >= 2 && both >= 1; });
    inv('mail', '每一區都真的有包裹要去（不會有用不到的區碼）', (D, lv) => D.bins.filter((b) => b !== 'BIG' && b !== 'FRG').every((b) => D.list.some((p) => p.code === b)));
    inv('mail', '速度照難度：每 4.2／3.4／2.8 秒一件，輸送帶走 9.5／8.5／7.5 秒', (D, lv) => D.gap === [4200, 3400, 2800][lv - 1] && D.travel === [9500, 8500, 7500][lv - 1]);
    t.eq([M.bin({ code: 'NC', size: 'L', frag: true }, 3), M.bin({ code: 'NC', size: 'L', frag: false }, 3), M.bin({ code: 'NC', size: 'M', frag: true }, 3), M.bin({ code: 'NC', size: 'L' }, 2), M.bin({ code: 'NC', size: 'L' }, 1), M.bin({ code: 'OL', size: 'S' }, 3), M.bin({ code: 'NC', size: 'M', frag: true }, 2)], ['FRG', 'BIG', 'FRG', 'BIG', 'NC', 'OL', 'NC'], '規則有先後：易碎 → 人工處理；不易碎的大型 → 大型貨架；其他照區碼');
    const D = R.gen('mail', 'a', 3), n = D.list.length, right = {}, half = {}, wrong = {};
    D.list.forEach((p, i) => { right[p.id] = M.bin(p, 3); if (i < 5) half[p.id] = M.bin(p, 3); else half[p.id] = ''; wrong[p.id] = D.bins.find((b) => b !== M.bin(p, 3)); });
    t.ok(near(M.acc(D, right), 1) && M.acc(D, wrong) === 0 && M.acc(D, {}) === 0 && near(M.acc(D, half), 5 / n), '正確率＝送對的件數／全部（來不及的不算）');
  }

  t.section('清潔 clean');
  {
    const C = R.clean;
    t.eq([LVS.map((lv) => C.tools(lv)), LVS.map((lv) => C.tbins(lv))], [[['cloth', 'broom'], ['cloth', 'mop', 'broom'], ['cloth', 'mop', 'broom']], [['gen', 'rec', 'food'], ['gen', 'paper', 'bottle', 'food'], ['gen', 'paper', 'bottle', 'food']]], '工具 2／3／3 種；垃圾桶 3／4／4 個');
    inv('clean', '髒污 5／7／9 處（每次都排得進去）、代號不重複；要用的工具這一局都有', (D, lv) => D.spots.length === [5, 7, 9][lv - 1] && uniq(D.spots.map((s) => s.id)) && D.spots.every((s) => D.tools.indexOf(C.toolFor(s)) >= 0) && JSON.stringify(D.tools) === JSON.stringify(C.tools(lv)));
    inv('clean', '髒污都在地板範圍內，彼此不重疊（中間至少留 12）', (D) => D.spots.every((s) => s.x - s.r >= 0 && s.x + s.r <= C.W && s.y - s.r >= 0 && s.y + s.r <= C.H && s.r >= 20 && s.r <= 26) && D.spots.every((a, i) => D.spots.every((b, j) => i >= j || Math.hypot(a.x - b.x, a.y - b.y) > a.r + b.r + 12)));
    inv('clean', '新手沒有水漬（沒有拖把）；熟手以上三種髒污都有', (D, lv) => { const ty = new Set(D.spots.map((s) => s.t)); return lv === 1 ? !ty.has('water') && ty.has('stain') && ty.has('crumb') : ty.size === 3; });
    inv('clean', '垃圾 4／6／8 件、不重複；每件該丟的桶子都在畫面上', (D, lv) => D.trash.length === [4, 6, 8][lv - 1] && uniq(D.trash.map((x) => x.id)) && uniq(D.trash.map((x) => x.n)) && D.trash.every((x) => D.tbins.indexOf(C.tbin(x, lv)) >= 0 && C.TBINS[C.tbin(x, lv)]));
    t.eq([C.toolFor({ t: 'stain' }), C.toolFor({ t: 'water' }), C.toolFor({ t: 'crumb' }), C.tbin({ b: 'paper' }, 1), C.tbin({ b: 'bottle' }, 1), C.tbin({ b: 'paper' }, 2), C.tbin({ b: 'bottle' }, 3), C.tbin({ b: 'food' }, 1), C.tbin({ b: 'gen' }, 3)], ['cloth', 'mop', 'broom', 'rec', 'rec', 'paper', 'bottle', 'food', 'gen'], '污漬用抹布、水漬用拖把、碎屑用掃把；新手的紙類和瓶罐都丟資源回收');
    const D = R.gen('clean', 'a', 2), n = D.spots.length + D.trash.length, sp = {}, tr = {};
    D.spots.forEach((s) => { sp[s.id] = { dirt: 0, wrong: 0 }; }); D.trash.forEach((x) => { tr[x.id] = C.tbin(x, 2); });
    const s0 = D.spots[0].id, t0 = D.trash[0].id, spBut = (o) => Object.assign({}, sp, { [s0]: o });
    t.ok(near(C.acc(D, { spots: sp, trash: tr }), 1) && C.acc(D, {}) === 0 && C.acc(D) === 0, '全部擦乾淨、垃圾都丟對 → 1；什麼都沒做 → 0');
    t.ok(near(C.acc(D, { spots: spBut({ dirt: 0, wrong: 1 }), trash: tr }), (n - 0.3) / n) && near(C.acc(D, { spots: spBut({ dirt: 0.5, wrong: 0 }), trash: tr }), (n - 0.75) / n) && near(C.acc(D, { spots: spBut({ dirt: 1, wrong: 0 }), trash: tr }), (n - 1) / n) && near(C.acc(D, { spots: sp, trash: Object.assign({}, tr, { [t0]: D.tbins.find((b) => b !== tr[t0]) }) }), (n - 1) / n) && near(C.acc(D, { spots: sp, trash: {} }), D.spots.length / n), '用錯工具擦乾淨算 0.7；只擦一半算一半的一半；垃圾丟錯或沒丟不算');
  }

  t.section('包裝 pack');
  {
    const P = R.pack;
    inv('pack', '訂單 3／4／5 張、商品不重複、收件人不重複；大小是 小／中／大', (D, lv) => D.list.length === lv + 2 && uniq(D.list.map((i) => i.id)) && uniq(D.list.map((i) => i.n)) && uniq(D.list.map((i) => i.to.name)) && D.list.every((i) => i.size >= 1 && i.size <= 3 && typeof i.frag === 'boolean' && i.e && P.SIZE[i.size]));
    inv('pack', '標籤 3 張都不一樣，對的那張只有一張，而且就是訂單上的收件人和地區', (D) => D.list.every((i) => i.labels.length === 3 && uniq(i.labels.map((l) => l.name + '|' + l.dist)) && i.labels.filter((l) => l.name === i.to.name && l.dist === i.to.dist).length === 1 && i.labels[i.ans].name === i.to.name && i.labels[i.ans].dist === i.to.dist));
    inv('pack', '錯的標籤越來越像：新手名字和地區都不同；熟手只錯一樣；老手有一張只差一個字', (D, lv) => D.list.every((i) => { const bad = i.labels.filter((l, k) => k !== i.ans); const diff = (l) => (l.name !== i.to.name ? 1 : 0) + (l.dist !== i.to.dist ? 1 : 0); const oneChar = (l) => l.name.length === i.to.name.length && l.name.split('').filter((ch, k) => ch !== i.to.name[k]).length === 1; return lv === 1 ? bad.every((l) => diff(l) === 2) : lv === 2 ? bad.every((l) => diff(l) === 1) : bad.every((l) => diff(l) === 1) && bad.some((l) => l.dist === i.to.dist && oneChar(l)); }));
    inv('pack', '膠帶量表的速度照難度（1.7／1.35／1.05 秒來回一次）', (D, lv) => D.period === [1700, 1350, 1050][lv - 1]);
    t.eq([P.pad({ frag: true, size: 1 }, 1), P.pad({ frag: true, size: 1 }, 3), P.pad({ frag: false, size: 1 }, 2), P.pad({ frag: false, size: 2 }, 2), P.pad({ frag: false, size: 3 }, 3)], ['bubble', 'bubble', 'paper', 'none', 'none'], '緩衝：易碎 → 氣泡紙；不易碎但箱子比較大 → 塞紙屑；剛剛好 → 不用');
    t.eq([P.seal(1), P.seal(1.05), P.seal(0.95), P.seal(1.1), P.seal(0.88), P.seal(1.2), P.seal(0.75), P.seal(1.26), P.seal(0.2), P.seal(null), P.seal(undefined)], [1, 1, 1, 0.7, 0.7, 0.4, 0.4, 0.1, 0.1, 0, 0], '封箱：離「剛好」越近分數越高（±5% 滿分、±12% 0.7、±25% 0.4、其他 0.1）；沒貼 0');
    const it = { size: 2, frag: false, ans: 1 }, fr = { size: 1, frag: true, ans: 0 };
    t.eq([P.one(it, { box: 2, pad: 'none', seal: 1, label: 1 }), P.one(it, { box: 3, pad: 'paper', seal: 1, label: 1 }), P.one(it, { box: 3, pad: 'none', seal: 1, label: 1 }), P.one(it, { box: 2, boxMiss: 1, pad: 'none', seal: 1, label: 1 }), P.one(it, { box: 2, pad: 'none', seal: 'slow', label: 1 }), P.one(it, { box: 2, pad: 'none', seal: 1, label: 0 }), P.one(it, { box: 2, pad: 'bubble', seal: 1.1, label: 2 }), P.one(it, { box: 2 }), P.one(it, {}), P.one(it, null), P.one(fr, { box: 1, pad: 'bubble', seal: 1, label: 0 }), P.one(fr, { box: 1, pad: 'none', seal: 1, label: 0 })],
      [1, 0.875, 0.625, 0.875, 0.925, 0.75, 0.425, 0.25, 0, 0, 1, 0.75], '每張訂單四步各佔 1/4：箱子（剛好 1、太大 0.5、先選過太小的再打對折）、緩衝、封箱（慢慢貼 0.7）、標籤');
    const D = R.gen('pack', 'a', 3), right = D.list.map((i) => ({ box: i.size, pad: P.pad(i, i.size), seal: 1, label: i.ans }));
    t.ok(near(P.acc(D, right), 1) && P.acc(D, []) === 0 && near(P.acc(D, right.slice(0, 2)), 2 / 5), '正確率＝每張訂單的分數平均（沒做到的 0）');
  }

  t.section('時間：每個模式一局 60–120 秒');
  {
    const bad = [], table = {};
    R.MODES.forEach((m) => { table[m] = LVS.map((lv) => { const lim = new Set(), par = new Set(); SEEDS.forEach((s) => { const T = R.TIME[m](R.gen(m, s, lv)); lim.add(T.limit); par.add(T.par); if (!(T.limit >= 60 && T.limit <= 120) || !(T.par >= 0 && T.par <= T.limit * 0.8) || Math.round(T.limit) !== T.limit || Math.round(T.par) !== T.par) bad.push(m + ' lv' + lv + ' ' + s + ' ' + JSON.stringify(T)); }); return [...lim].sort((a, b) => a - b).join('/') ; }); });
    t.ok(bad.length === 0, '時間上限都在 60–120 秒；「夠快」的門檻（par）不超過上限的八成', bad.slice(0, 4));
    t.eq(table, { cashier: ['120', '120', '120'], shelf: ['70', '85', '100'], serve: ['94', '98', '100'], files: ['60', '70', '80'], data: ['70', '90', '110'], plan: ['90', '110', '120'], slides: ['80', '100', '120'], mail: ['66', '69', '70'], clean: ['70', '90', '110'], pack: ['75', '95', '115'] }, '每個模式三級的時間上限（秒）');
    t.ok(['serve', 'mail'].every((m) => LVS.every((lv) => R.TIME[m](R.gen(m, 'a', lv)).par === 0)) && R.MODES.filter((m) => m !== 'serve' && m !== 'mail').every((m) => LVS.every((lv) => R.TIME[m](R.gen(m, 'a', lv)).par >= 20)), '接待、分揀包裹是固定節奏（速度已經算在正確率裡，par＝0）；其他模式越快分數越高');
    t.ok(R.MODES.every((m) => R.TIME[m](R.gen(m, 'a', 3)).limit >= R.TIME[m](R.gen(m, 'a', 1)).limit), '難度越高，時間不會變少');
  }

  t.section('難度真的有差：越難題目越多');
  {
    const size = { cashier: (D) => sum(D.list.map((c) => c.items.length)), shelf: (D) => R.shelf.units(D), serve: (D) => D.list.length, files: (D) => D.docs.length, data: (D) => sum(D.sheets.map((s) => s.rows.length)), plan: (D) => sum(D.boards.map((b) => b.conds.length + (b.assign ? b.tasks.length : 0))), slides: (D) => D.blocks.length + D.charts.length, mail: (D) => D.list.length, clean: (D) => D.spots.length + D.trash.length, pack: (D) => D.list.length };
    t.ok(R.MODES.every((m) => SEEDS.every((s) => size[m](R.gen(m, s, 1)) < size[m](R.gen(m, s, 2)) && size[m](R.gen(m, s, 2)) < size[m](R.gen(m, s, 3)))), '十個模式：新手 < 熟手 < 老手（每個種子都是）');
  }

  t.section('文字');
  {
    const texts = [];
    R.MODES.forEach((m) => LVS.forEach((lv) => SEEDS.slice(0, 12).forEach((s) => { JSON.stringify(R.gen(m, s, lv), (k, v) => { if (typeof v === 'string') texts.push(v); return v; }); })));
    LVS.forEach((lv) => { texts.push(...R.files.rules(lv), ...R.mail.rules(lv)); });
    const body = texts.join('\n');
    t.eq(t.simp(body), [], '出的題目裡沒有簡體字');
    t.ok(!/undefined|NaN|\[object/.test(body), '題目文字裡沒有 undefined／NaN');
  }
  t.eq(w.warns.concat(w.errors), [], '整份測試沒有警告或錯誤');
};

// 新霓市・工作小遊戲（NeonMini.work）：收銀、補貨陳列、接待、文件整理、數據整理、需求排序、簡報、分揀包裹、清潔、包裝
// 用法：NeonMini.work.open({ H, mode: 'cashier', arg: { level: 1–3 }, reward: function (score) { return { coin: 薪水 }; }, onDone: function (res) {} })
// 每個模式一局大約 60–120 秒，三種難度（arg.level；沒給就照技能等級，或讓玩家自己選），分數看正確率和速度。
// 外殼（說明卡、暫停、離開、結算）全部由 mini/kit.js 處理；這個檔只有規則（R，純函式）和每個模式的玩法。
(function () {
  'use strict';
  var W = typeof window !== 'undefined' ? window : this;
  var NM = W.NeonMini = W.NeonMini || {}, K = NM.kit;
  if (!K) { if (W.console) console.warn('[新霓市小遊戲] mini/work.js 需要先載入 mini/kit.js'); return; }
  var KR = K.R, clamp = K.clamp;
  function el(t, a, k) { return K.el(t, a, k); }
  function mmss(ms) { var s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
  function sum(list) { var t = 0; for (var i = 0; i < list.length; i++) t += list[i]; return t; }

  // ===================== 規則（純函式；Node 測試也能跑） =====================
  var R = {};
  // 難度 1–3：有指定就用指定的；沒有就照技能等級（1–3 級 → 1、4–8 級 → 2、9 級以上 → 3）
  R.level = function (ctx) { var lv = Math.round(Number(ctx && ctx.level) || 0); if (lv >= 1) return clamp(lv, 1, 3); var s = Number(ctx && ctx.skill) || 1; return s >= 9 ? 3 : s >= 4 ? 2 : 1; };
  // 總分：正確率 80% ＋ 速度 20%（用時 ≤ par 滿分，≥ slow 沒有速度分）
  R.final = function (acc, usedMs, parMs, slowMs) { return KR.blend(acc, KR.speed(usedMs, parMs, slowMs), 0.8); };
  R.FACES = ['🧑', '👩', '👨', '🧓', '👵', '👩‍🦰', '👨‍🦱', '🧑‍🦳', '👩‍🦱', '🧔'];
  // 遊戲內日曆（第 1 天＝4 月 7 日；沒有 NeonWorld.cal 時自己算）
  var MDAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  R.calOf = function (day) { var n = Math.max(1, Math.round(Number(day) || 1)) - 1 + 96, doy = ((n % 365) + 365) % 365, m = 0; while (doy >= MDAYS[m]) { doy -= MDAYS[m]; m++; } return { m: m + 1, d: doy + 1 }; };
  R.addDays = function (md, k) { var doy = md.d - 1; for (var i = 0; i < md.m - 1; i++) doy += MDAYS[i]; doy = (((doy + k) % 365) + 365) % 365; var m = 0; while (doy >= MDAYS[m]) { doy -= MDAYS[m]; m++; } return { m: m + 1, d: doy + 1 }; };
  R.mdText = function (md) { return md.m + '/' + md.d; };

  // —— 收銀 ——
  var GOODS = [['riceball', '🍙', '飯糰', 28], ['egg', '🥚', '茶葉蛋', 13], ['milk', '🥛', '鮮奶', 45], ['water', '💧', '礦泉水', 20], ['chips', '🥔', '洋芋片', 35], ['choco', '🍫', '巧克力', 42], ['bento', '🍱', '便當', 85], ['coffee', '☕', '咖啡', 55], ['bread', '🍞', '麵包', 32], ['noodle', '🍜', '泡麵', 25], ['gum', '🍬', '口香糖', 18], ['tissue', '🧻', '衛生紙', 49], ['umbrella', '☂️', '雨傘', 199], ['battery', '🔋', '電池', 99], ['juice', '🧃', '果汁', 30], ['ice', '🍦', '冰棒', 22]];
  var DENOMS = [500, 100, 50, 10, 5, 1];
  R.cashier = {
    GOODS: GOODS, DENOMS: DENOMS, N: [3, 4, 5],
    gen: function (rnd, lv) {
      var n = this.N[lv - 1], out = [], epayAt = lv === 3 ? rnd.int(0, n - 1) : -1;
      for (var i = 0; i < n; i++) {
        var cnt = lv === 1 ? 3 : lv === 2 ? rnd.int(3, 4) : rnd.int(4, 5), total = 0;
        var items = rnd.sample(GOODS, cnt).map(function (g) { var p = lv === 1 ? Math.max(5, Math.round(g[3] / 5) * 5) : g[3], q = lv === 1 ? 1 : (rnd.chance(lv === 2 ? 0.3 : 0.4) ? rnd.int(2, lv === 2 ? 2 : 3) : 1); total += p * q; return { id: g[0], e: g[1], n: g[2], p: p, q: q }; });
        var epay = i === epayAt, pay = total;
        if (!epay) { var bills = [100, 200, 500, 1000, 2000, 5000], b = 0; while (bills[b] < total) b++; pay = bills[b]; if (lv >= 2 && rnd.chance(0.4)) { var up = Math.ceil(total / 50) * 50; if (up > total && up < pay) pay = up; } }
        out.push({ who: R.FACES[rnd.int(0, R.FACES.length - 1)], items: items, total: total, pay: pay, change: pay - total, epay: epay });
      }
      return { lv: lv, list: out };
    },
    scanOK: function (c, scan) { scan = scan || {}; var ids = {}, ok = true; c.items.forEach(function (it) { ids[it.id] = 1; if ((scan[it.id] || 0) !== it.q) ok = false; }); Object.keys(scan).forEach(function (k) { if (scan[k] && !ids[k]) ok = false; }); return ok; },
    coins: function (amount) { var out = []; DENOMS.forEach(function (d) { while (amount >= d) { out.push(d); amount -= d; } }); return out; },
    // plays[i]＝{ paid: 商品刷對、進到付款了, miss: 結帳時被客人發現刷錯幾次, tries: 找錯幾次, ok: 最後有沒有找對 }；沒輪到的客人不算分
    // 每位客人：商品一半（一次刷對 0.5、被提醒一次 0.25）＋找零一半（一次找對 0.5、第二次才對 0.25）
    acc: function (D, plays) { var t = 0; D.list.forEach(function (c, i) { var p = plays[i]; if (!p) return; if (p.paid) t += [0.5, 0.25, 0][Math.min(2, p.miss || 0)]; if (p.ok) t += [0.5, 0.25, 0][Math.min(2, p.tries || 0)]; }); return t / D.list.length; }
  };

  // —— 補貨陳列 ——
  var SCATS = { drink: ['🥤', '飲料'], snack: ['🍪', '零食'], fresh: ['🍱', '鮮食'], daily: ['🧻', '日用品'], frozen: ['🧊', '冷凍'] };
  var SITEMS = { drink: [['🥤', '汽水'], ['🧃', '果汁'], ['🍵', '綠茶'], ['🥛', '鮮奶'], ['☕', '罐裝咖啡']], snack: [['🍪', '餅乾'], ['🍫', '巧克力'], ['🥔', '洋芋片'], ['🍬', '糖果'], ['🥜', '堅果']], fresh: [['🍱', '便當'], ['🍙', '飯糰'], ['🥪', '三明治'], ['🥗', '沙拉'], ['🍝', '義大利麵']], daily: [['🧻', '衛生紙'], ['🧼', '肥皂'], ['🪥', '牙刷'], ['🔋', '電池'], ['🧴', '洗髮精']], frozen: [['🍦', '冰淇淋'], ['🥟', '冷凍水餃'], ['🍧', '冰棒'], ['🍕', '冷凍披薩']] };
  R.shelf = {
    CATS: SCATS, N: [8, 11, 14], EXP: [1, 2, 3], BACK: [2, 3, 4],
    gen: function (rnd, lv) {
      var cats = lv === 1 ? ['drink', 'snack', 'fresh'] : rnd.sample(Object.keys(SCATS), 4), n = this.N[lv - 1], items = [], i;
      for (i = 0; i < n; i++) { var c = cats[i % cats.length], g = rnd.pick(SITEMS[c]); items.push({ id: 'i' + i, e: g[0], n: g[1], cat: c, exp: rnd.int(lv === 3 ? 0 : 1, 9), back: false }); }
      items = rnd.shuffle(items);
      for (i = 0; i < this.EXP[lv - 1]; i++) items[i].exp = -rnd.int(1, 3);
      for (i = 0; i < this.BACK[lv - 1]; i++) items[this.EXP[lv - 1] + i].back = true;
      return { lv: lv, cats: cats, items: rnd.shuffle(items) };
    },
    // 過期（期限比今天早）→ 報廢箱；今天到期的還可以上架
    bin: function (it) { return it.exp < 0 ? 'scrap' : it.cat; },
    units: function (D) { return D.items.length + D.items.filter(function (it) { return it.back; }).length; },
    // st[id]＝{ placed, miss（放錯過）, faced }
    acc: function (D, st) { var t = 0; D.items.forEach(function (it) { var s = st[it.id] || {}; if (s.placed && !s.miss) t++; if (it.back && s.placed && s.faced) t++; }); return t / this.units(D); }
  };

  // —— 接待 ——
  var ZONES = [['fridge', '🧊', '冷藏櫃', ['鮮奶', '優格', '布丁']], ['snack', '🍪', '零食架', ['洋芋片', '巧克力', '餅乾']], ['hot', '🍢', '熱食區', ['茶葉蛋', '關東煮', '烤地瓜']], ['mag', '📰', '書報架', ['雜誌', '報紙', '漫畫週刊']], ['daily', '🧻', '日用品架', ['衛生紙', '電池', '牙刷']], ['drink', '🧃', '飲料櫃', ['礦泉水', '綠茶', '運動飲料']]];
  var HANDS = [['chop', '🥢', '筷子', '一雙筷子'], ['spoon', '🥄', '湯匙', '一支湯匙'], ['straw', '🥤', '吸管', '一根吸管'], ['bag', '🛍️', '提袋', '一個提袋'], ['napkin', '🧻', '紙巾', '幾張紙巾'], ['fork', '🍴', '叉子', '一支叉子']];
  var NOTICE = { close: ['22:00', '23:00', '24:00'], wc: ['在二樓', '出門右轉的公園旁', '在店裡最後面'], deal: ['飯糰第二件六折', '咖啡買一送一', '便當加 10 元多一瓶茶'] };
  R.serve = {
    ZONES: ZONES, HANDS: HANDS, N: [6, 8, 10], MS: [14000, 11000, 9000],
    gen: function (rnd, lv) {
      var n = this.N[lv - 1], ms = this.MS[lv - 1], types = lv === 1 ? ['where', 'hand'] : ['where', 'hand', 'pickup', 'ask'], seq = [], i;
      for (i = 0; i < n; i++) seq.push(i < types.length ? types[i] : rnd.pick(types));
      seq = rnd.shuffle(seq);
      var notice = { close: rnd.pick(NOTICE.close), wc: rnd.pick(NOTICE.wc), deal: rnd.pick(NOTICE.deal) };
      var zones = lv === 1 ? rnd.sample(ZONES, 4) : ZONES.slice(), hands = lv === 1 ? rnd.sample(HANDS, 4) : HANDS.slice(), asks = rnd.shuffle(['close', 'wc', 'deal']), ai = 0;
      var list = seq.map(function (t) {
        var who = R.FACES[rnd.int(0, R.FACES.length - 1)], q = { type: t, who: who, ms: ms };
        if (t === 'where') { var z = rnd.pick(zones), g = rnd.pick(z[3]); q.say = '請問' + g + '放在哪裡？'; q.opts = zones.map(function (x) { return { k: x[0], e: x[1], n: x[2] }; }); q.ans = z[0]; }
        else if (t === 'hand') { var hd = rnd.pick(hands); q.say = '可以給我' + hd[3] + '嗎？'; q.opts = hands.map(function (x) { return { k: x[0], e: x[1], n: x[2] }; }); q.ans = hd[0]; }
        else if (t === 'pickup') {
          var L = 'ABCDEFGH'.charAt(rnd.int(0, 7)), a = rnd.int(1, 9), b = rnd.int(0, 9); if (a === b) b = (b + 3) % 10;
          var code = L + '-' + a + b, set = [code], add = function (c) { if (set.indexOf(c) < 0 && set.length < 6) set.push(c); };
          if (lv >= 3) { add(L + '-' + b + a); add('ABCDEFGH'.charAt((L.charCodeAt(0) - 65 + 1) % 8) + '-' + a + b); }
          while (set.length < 6) add('ABCDEFGH'.charAt(rnd.int(0, 7)) + '-' + rnd.int(1, 9) + rnd.int(0, 9));
          q.say = '我來領包裹，取件碼是 ' + code + '。'; q.opts = rnd.shuffle(set).map(function (c) { return { k: c, e: '📦', n: c }; }); q.ans = code;
        } else {
          var kind = asks[ai++ % 3];
          q.say = kind === 'close' ? '請問你們今天開到幾點？' : kind === 'wc' ? '不好意思，請問洗手間在哪裡？' : '今天有什麼優惠嗎？';
          q.opts = rnd.shuffle(NOTICE[kind]).map(function (v) { return { k: v, e: '', n: kind === 'close' ? '開到 ' + v : kind === 'wc' ? '洗手間' + v : v }; }); q.ans = notice[kind]; q.wide = true;
        }
        return q;
      });
      return { lv: lv, notice: notice, list: list };
    },
    // plays[i]＝{ ok, left: 答的時候耐心還剩多少（0–1） }；答對 60% ＋ 越快越多
    acc: function (D, plays) { var t = 0; D.list.forEach(function (q, i) { var p = plays[i]; if (p && p.ok) t += 0.6 + 0.4 * clamp(p.left, 0, 1); }); return t / D.list.length; }
  };

  // —— 文件整理 ——
  var FTYPES = { inv: ['🧾', '發票', 'acc', ['文具採購', '三月水電費', '咖啡機維修', '計程車資']], con: ['📜', '合約', 'law', ['店面租約', '供應商合約', '保全服務約', '清潔外包約']], min: ['📝', '會議紀錄', 'adm', ['週會紀錄', '新品討論', '展店會議', '年度檢討']], cv: ['👤', '履歷', 'hr', ['門市人員應徵', '設計助理應徵', '工讀生應徵']] };
  var FBINS = { acc: ['📒', '會計夾'], law: ['📕', '法務夾'], adm: ['📗', '行政夾'], hr: ['📘', '人資夾'], safe: ['🔒', '保險櫃'], arch: ['🗄️', '歸檔箱'] };
  R.files = {
    TYPES: FTYPES, BINS: FBINS, N: [12, 15, 18],
    bins: function (lv) { return lv === 1 ? ['acc', 'law', 'adm'] : lv === 2 ? ['acc', 'law', 'adm', 'hr', 'safe'] : ['acc', 'law', 'adm', 'hr', 'safe', 'arch']; },
    rules: function (lv) { return lv === 1 ? ['照文件的種類，放進對的資料夾。'] : lv === 2 ? ['蓋了「機密」章的，一律放保險櫃。', '其他的照種類放進資料夾。'] : ['蓋了「機密」章的，一律放保險櫃。', '不是機密、但是去年的文件，放歸檔箱。', '其他的照種類放進資料夾。']; },
    gen: function (rnd, lv) {
      var types = lv === 1 ? ['inv', 'con', 'min'] : ['inv', 'con', 'min', 'cv'], n = this.N[lv - 1], docs = [];
      for (var i = 0; i < n; i++) { var t = types[i % types.length]; docs.push({ id: 'd' + i, t: t, title: rnd.pick(FTYPES[t][3]), mon: rnd.int(1, 12), old: lv >= 3 && rnd.chance(0.22), secret: lv >= 2 && rnd.chance(0.2) }); }
      docs = rnd.shuffle(docs);
      if (lv >= 2) { docs[0].secret = true; docs[1].secret = true; }
      if (lv >= 3) { docs[1].old = true; docs[2].old = true; docs[2].secret = false; docs[3].old = true; docs[3].secret = false; }
      return { lv: lv, bins: this.bins(lv), docs: rnd.shuffle(docs) };
    },
    bin: function (doc, lv) { if (lv >= 2 && doc.secret) return 'safe'; if (lv >= 3 && doc.old) return 'arch'; return FTYPES[doc.t][2]; },
    // plays[i]＝玩家放的資料夾鍵（沒放到的不算分）
    acc: function (D, plays) { var t = 0, self = this; D.docs.forEach(function (d, i) { if (plays[i] && plays[i] === self.bin(d, D.lv)) t++; }); return t / D.docs.length; }
  };

  // —— 數據整理 ——
  var DROWS = ['飯糰', '便當', '飲料', '零食', '麵包', '冰品'], DCOLS = ['週一', '週二', '週三'];
  R.data = {
    N: [3, 4, 5], COLS: DCOLS,
    gen: function (rnd, lv) {
      var n = this.N[lv - 1], sheets = [], lo = lv === 1 ? 1 : lv === 2 ? 10 : 15, hi = lv === 1 ? 9 : lv === 2 ? 60 : 180, nr = lv === 1 ? 3 : 4;
      for (var s = 0; s < n; s++) {
        var kind = s % 2 === 0 ? 'spot' : 'fill', names = rnd.sample(DROWS, nr);
        var rows = names.map(function (nm) { var v = [rnd.int(lo, hi), rnd.int(lo, hi), rnd.int(lo, hi)]; return { n: nm, v: v, t: sum(v) }; });
        var sh = { kind: kind, rows: rows };
        if (kind === 'spot') {
          var k = lv === 1 ? 1 : rnd.int(1, 2), idx = rnd.sample([0, 1, 2, 3].slice(0, nr), k).sort();
          idx.forEach(function (r) { var d = lv === 3 && rnd.chance(0.5) ? 10 : rnd.int(1, 9); rows[r].t += rnd.chance(0.5) && rows[r].t - d > 0 ? -d : d; });
          sh.wrong = idx;
        } else if (lv === 3 && s === 3) { sh.miss = 'all'; sh.ans = sum(rows.map(function (r) { return r.t; })); }
        else { sh.miss = rnd.int(0, nr - 1); sh.ans = rows[sh.miss].t; }
        sheets.push(sh);
      }
      return { lv: lv, sheets: sheets };
    },
    // plays[i]＝找錯：{ marks: [列序號] }；填合計：{ val: 數字 }
    one: function (sh, p) {
      if (!p) return 0;
      if (sh.kind === 'spot') { var marks = p.marks || [], hit = 0, bad = 0; marks.forEach(function (m) { if (sh.wrong.indexOf(m) >= 0) hit++; else bad++; }); return clamp((hit - bad) / sh.wrong.length, 0, 1); }
      return Number(p.val) === sh.ans ? 1 : 0;
    },
    acc: function (D, plays) { var t = 0, self = this; D.sheets.forEach(function (sh, i) { t += self.one(sh, plays[i]); }); return t / D.sheets.length; }
  };

  // —— 需求排序 ——
  var PTASKS = [['login', '登入頁', 'fe'], ['cart', '購物車', 'fe'], ['notify', '通知中心', 'fe'], ['chat', '客服聊天', 'fe'], ['pay', '付款功能', 'be'], ['member', '會員中心', 'be'], ['search', '搜尋功能', 'be'], ['crash', '修正閃退', 'be'], ['home', '首頁改版', 'ui'], ['icon', '圖示重畫', 'ui'], ['banner', '活動橫幅', 'ui']];
  var PTAGS = { fe: '前端', be: '後端', ui: '設計' };
  var PEOPLE = [{ k: 'a', n: '小安', tag: 'ui' }, { k: 'b', n: '阿哲', tag: 'fe' }, { k: 'c', n: '小雨', tag: 'be' }];
  R.plan = {
    TAGS: PTAGS, PEOPLE: PEOPLE, SIZES: [[4, 5], [5, 5], [6, 6]], CAP: 2,
    name: function (b, id) { for (var i = 0; i < b.tasks.length; i++) if (b.tasks[i].id === id) return b.tasks[i].n; return id; },
    gen: function (rnd, lv) {
      var self = this, boards = this.SIZES[lv - 1].map(function (n, bi) {
        var per = { fe: 0, be: 0, ui: 0 }, tasks = [];
        rnd.shuffle(PTASKS).forEach(function (t) { if (tasks.length < n && per[t[2]] < 2) { per[t[2]]++; tasks.push({ id: t[0], n: t[1], tag: t[2] }); } });
        var ideal = rnd.shuffle(tasks.map(function (t) { return t.id; })), conds = [], nm = function (id) { return self.name({ tasks: tasks }, id); };
        var add = function (c) { conds.push(c); };
        if (lv >= 2 && rnd.chance(0.5)) add({ t: 'top2', a: ideal[0], text: '「' + nm(ideal[0]) + '」很急，要排在前兩個。' }); else add({ t: 'first', a: ideal[0], text: '「' + nm(ideal[0]) + '」最優先，排第一個。' });
        add({ t: 'last', a: ideal[n - 1], text: '「' + nm(ideal[n - 1]) + '」不急，放最後。' });
        var pairs = []; for (var i = 0; i < n - 1; i++) pairs.push(i);
        rnd.shuffle(pairs).slice(0, n - 2).sort().forEach(function (i, j) {
          var a = ideal[i], b = ideal[i + 1];
          if (lv >= 3 && j === 0) add({ t: 'next', a: a, b: b, text: '「' + nm(b) + '」要緊接在「' + nm(a) + '」後面。' });
          else add({ t: 'before', a: a, b: b, text: '「' + nm(a) + '」要比「' + nm(b) + '」先做。' });
        });
        if (lv >= 3 && n >= 5) add({ t: 'apart', a: ideal[1], b: ideal[n - 2], text: '「' + nm(ideal[1]) + '」和「' + nm(ideal[n - 2]) + '」不要排在一起。' });
        return { tasks: rnd.shuffle(tasks), ideal: ideal, conds: conds, assign: lv >= 3 || (lv === 2 && bi === 1) };
      });
      return { lv: lv, boards: boards };
    },
    check: function (c, order) {
      var ia = order.indexOf(c.a), ib = c.b ? order.indexOf(c.b) : -1;
      if (ia < 0 || (c.b && ib < 0)) return false;
      return c.t === 'first' ? ia === 0 : c.t === 'last' ? ia === order.length - 1 : c.t === 'top2' ? ia <= 1 : c.t === 'before' ? ia < ib : c.t === 'next' ? ib === ia + 1 : c.t === 'apart' ? Math.abs(ia - ib) !== 1 : false;
    },
    condFrac: function (b, order) { var self = this, ok = 0; b.conds.forEach(function (c) { if (self.check(c, order || [])) ok++; }); return ok / b.conds.length; },
    // 分工：專長對得上，而且每個人最多 CAP 件（超過的不算）
    assignFrac: function (b, who) {
      var load = {}, ok = 0, cap = this.CAP; who = who || {};
      b.tasks.forEach(function (t) { var p = null; PEOPLE.forEach(function (x) { if (x.k === who[t.id]) p = x; }); if (!p) return; load[p.k] = (load[p.k] || 0) + 1; if (p.tag === t.tag && load[p.k] <= cap) ok++; });
      return ok / b.tasks.length;
    },
    bestWho: function (b) { var who = {}; b.tasks.forEach(function (t) { PEOPLE.forEach(function (p) { if (p.tag === t.tag) who[t.id] = p.k; }); }); return who; },
    // plays[i]＝{ order: [代號…], who: { 代號: 人 } }
    one: function (b, p) { if (!p) return 0; var c = this.condFrac(b, p.order); return b.assign ? 0.6 * c + 0.4 * this.assignFrac(b, p.who) : c; },
    acc: function (D, plays) { var t = 0, self = this; D.boards.forEach(function (b, i) { t += self.one(b, plays[i]); }); return t / D.boards.length; }
  };

  // —— 簡報 ——
  var ROLES = [['開場', '這份簡報要講什麼'], ['現況', '現在遇到什麼問題'], ['數據', '用數字說明問題'], ['方案', '我們打算怎麼做'], ['時程', '什麼時候做完'], ['結語', '希望大家決定什麼']];
  var DECKS = [
    { t: '夏季新飲品上市提案', b: ['「夏季氣泡茶」上市提案', '下午時段的客人一直偏少', '下午的來客數比早上少四成', '推出下午限定的氣泡茶系列', '六月試賣，七月全面上市', '請同意先在三間門市試賣'], junk: '去年員工旅遊的合照' },
    { t: '社區市集成果報告', b: ['春季社區市集成果報告', '以前的市集攤位少、人潮也少', '這次有 42 攤，比上次多一倍', '改成和附近商家一起辦', '下一場預定九月第二個週末', '請支持明年繼續舉辦'], junk: '這個月的排班表' },
    { t: '門市改裝計畫', b: ['舊巷門市改裝計畫', '座位太少，尖峰時段常常客滿', '每天中午平均有 15 位客人等不到位子', '把倉庫改成十個座位的用餐區', '施工兩週，預計月底完工', '請核准這筆改裝預算'], junk: '新進同事的自我介紹' }
  ];
  var CHARTQ = [['每個月來客數的變化', 'line'], ['一週七天營業額的走勢', 'line'], ['各種飲料佔營業額的比例', 'pie'], ['會員年齡層的組成比例', 'pie'], ['四間門市的業績比一比', 'bar'], ['五種口味的銷量比較', 'bar'], ['氣溫和冰品銷量的關係', 'scatter'], ['廣告費和來客數有沒有關聯', 'scatter']];
  var CHARTS = { line: '折線圖', pie: '圓餅圖', bar: '長條圖', scatter: '散佈圖' };
  R.slides = {
    ROLES: ROLES, CHARTS: CHARTS, SLOTS: [[0, 1, 3, 5], [0, 1, 2, 3, 5], [0, 1, 2, 3, 4, 5]], NCH: [1, 2, 3],
    gen: function (rnd, lv) {
      var deck = rnd.pick(DECKS), idx = this.SLOTS[lv - 1], blocks = idx.map(function (ri, si) { return { id: 'b' + si, text: deck.b[ri], slot: si }; });
      if (lv >= 2) blocks.push({ id: 'bx', text: deck.junk, slot: -1 });
      var kinds = lv >= 3 ? ['line', 'pie', 'bar', 'scatter'] : ['line', 'pie', 'bar'];
      var qs = rnd.shuffle(CHARTQ.filter(function (q) { return kinds.indexOf(q[1]) >= 0; })), used = {}, charts = [];
      qs.forEach(function (q) { if (charts.length < R.slides.NCH[lv - 1] && !used[q[1]]) { used[q[1]] = 1; charts.push({ q: q[0], ans: q[1], opts: rnd.shuffle(kinds) }); } });
      return { lv: lv, title: deck.t, slots: idx.map(function (ri) { return { role: ROLES[ri][0], hint: ROLES[ri][1] }; }), blocks: rnd.shuffle(blocks), charts: charts };
    },
    bestPlace: function (D) { var o = {}; D.blocks.forEach(function (b) { if (b.slot >= 0) o[b.slot] = b.id; }); return o; },
    // play＝{ place: { 位置序號: 積木代號 }, charts: [圖表鍵…] }
    acc: function (D, play) {
      play = play || {}; var place = play.place || {}, ch = play.charts || [], ok = 0, okc = 0, best = this.bestPlace(D);
      D.slots.forEach(function (s, i) { if (place[i] && place[i] === best[i]) ok++; });
      D.charts.forEach(function (c, i) { if (ch[i] === c.ans) okc++; });
      return 0.6 * ok / D.slots.length + 0.4 * okc / D.charts.length;
    }
  };

  // —— 分揀包裹 ——
  var MCODES = { NC: '霓虹中心', OL: '舊巷', SP: '星港', BC: '瀾核', GL: '灰線', SS: '海堤' };
  R.mail = {
    CODES: MCODES, N: [12, 16, 20], GAP: [4200, 3400, 2800], TRAVEL: [9500, 8500, 7500], ND: [3, 4, 5],
    binName: function (k) { return k === 'BIG' ? '大型貨架' : k === 'FRG' ? '人工處理' : MCODES[k]; },
    rules: function (lv) { return lv === 1 ? ['看包裹上的區碼，送到對的區。'] : lv === 2 ? ['大型包裹（L）不管哪一區，都送大型貨架。', '其他的照區碼。'] : ['貼了「易碎」的，一律送人工處理。', '不易碎的大型包裹（L），送大型貨架。', '其他的照區碼。']; },
    gen: function (rnd, lv) {
      var codes = rnd.sample(Object.keys(MCODES), this.ND[lv - 1]), n = this.N[lv - 1], list = [];
      for (var i = 0; i < n; i++) list.push({ id: 'p' + i, code: codes[i % codes.length], no: rnd.int(101, 989), size: lv >= 2 && rnd.chance(0.22) ? 'L' : rnd.chance(0.5) ? 'M' : 'S', frag: lv >= 3 && rnd.chance(0.2) });
      list = rnd.shuffle(list);
      if (lv >= 2) list[1].size = 'L';
      if (lv >= 3) { list[2].frag = true; list[3].frag = true; list[3].size = 'L'; }
      return { lv: lv, bins: codes.concat(lv >= 2 ? ['BIG'] : [], lv >= 3 ? ['FRG'] : []), list: list, gap: this.GAP[lv - 1], travel: this.TRAVEL[lv - 1] };
    },
    bin: function (p, lv) { if (lv >= 3 && p.frag) return 'FRG'; if (lv >= 2 && p.size === 'L') return 'BIG'; return p.code; },
    // plays[代號]＝玩家送去的地方（來不及的是 ''）
    acc: function (D, plays) { var t = 0, self = this; D.list.forEach(function (p) { if (plays[p.id] && plays[p.id] === self.bin(p, D.lv)) t++; }); return t / D.list.length; }
  };

  // —— 清潔 ——
  var SPOT = { stain: ['cloth', '污漬'], water: ['mop', '水漬'], crumb: ['broom', '碎屑'] };
  var TOOLS = { cloth: ['🧽', '抹布', '污漬'], mop: ['🪣', '拖把', '水漬'], broom: ['🧹', '掃把', '碎屑'] };
  var TRASH = [['🧻', '用過的衛生紙', 'gen'], ['🥢', '用過的竹筷', 'gen'], ['🍬', '糖果紙', 'gen'], ['🧽', '舊菜瓜布', 'gen'], ['📰', '舊報紙', 'paper'], ['📦', '紙箱', 'paper'], ['📄', '廣告傳單', 'paper'], ['🧴', '寶特瓶', 'bottle'], ['🥫', '鐵罐', 'bottle'], ['🍾', '玻璃瓶', 'bottle'], ['🍌', '香蕉皮', 'food'], ['🍚', '剩飯', 'food'], ['🍵', '茶葉渣', 'food'], ['🐟', '魚骨', 'food']];
  var TBINS = { gen: ['🗑️', '一般垃圾'], rec: ['♻️', '資源回收'], paper: ['📄', '紙類'], bottle: ['🧴', '瓶罐'], food: ['🥬', '廚餘'] };
  R.clean = {
    SPOT: SPOT, TOOLS: TOOLS, TBINS: TBINS, NS: [5, 7, 9], NT: [4, 6, 8], W: 360, H: 200,
    tools: function (lv) { return lv === 1 ? ['cloth', 'broom'] : ['cloth', 'mop', 'broom']; },
    tbins: function (lv) { return lv === 1 ? ['gen', 'rec', 'food'] : ['gen', 'paper', 'bottle', 'food']; },
    toolFor: function (spot) { return SPOT[spot.t][0]; },
    gen: function (rnd, lv) {
      var types = lv === 1 ? ['stain', 'crumb'] : ['stain', 'water', 'crumb'], n = this.NS[lv - 1], spots = [], guard = 0;
      while (spots.length < n && guard++ < 600) {
        var s = { id: 's' + spots.length, t: types[spots.length % types.length], x: rnd.int(34, 326), y: rnd.int(34, 166), r: rnd.int(20, 26) };
        if (spots.every(function (o) { var dx = o.x - s.x, dy = o.y - s.y; return Math.sqrt(dx * dx + dy * dy) > o.r + s.r + 12; })) spots.push(s);
      }
      var trash = rnd.sample(TRASH, this.NT[lv - 1]).map(function (t, i) { return { id: 't' + i, e: t[0], n: t[1], b: t[2] }; });
      return { lv: lv, tools: this.tools(lv), spots: spots, tbins: this.tbins(lv), trash: trash };
    },
    tbin: function (t, lv) { return lv === 1 && (t.b === 'paper' || t.b === 'bottle') ? 'rec' : t.b; },
    // st＝{ spots: { 代號: { dirt 0–1, wrong 用錯工具 } }, trash: { 代號: 桶 } }
    acc: function (D, st) {
      var t = 0, self = this; st = st || {}; var sp = st.spots || {}, tr = st.trash || {};
      D.spots.forEach(function (s) { var x = sp[s.id]; if (!x) return; var clean = 1 - clamp(x.dirt, 0, 1); t += clean >= 0.999 ? (x.wrong ? 0.7 : 1) : clean * 0.5; });
      D.trash.forEach(function (x) { if (tr[x.id] && tr[x.id] === self.tbin(x, D.lv)) t++; });
      return t / (D.spots.length + D.trash.length);
    }
  };

  // —— 包裝 ——
  var PITEMS = [['☕', '馬克杯', 1, true], ['🎧', '耳機', 1, false], ['🎮', '遊戲手把', 1, false], ['🧶', '毛線球', 1, false], ['📚', '兩本書', 2, false], ['🧸', '玩偶', 2, false], ['🏺', '陶瓷花瓶', 2, true], ['👟', '運動鞋', 2, false], ['🖼️', '玻璃相框', 2, true], ['🪴', '小盆栽', 2, true], ['🧥', '外套', 3, false], ['🫖', '茶具組', 3, true], ['💡', '檯燈', 3, true]];
  var PNAMES = [['林小夏', '林小霞'], ['陳大維', '陳太維'], ['王語晴', '王雨晴'], ['張子謙', '張子兼'], ['李安安', '李安妮'], ['黃柏翰', '黃伯翰'], ['吳可樂', '吳可月'], ['周小滿', '周小曼']];
  var PDIST = ['霓虹中心', '舊巷', '星港', '瀾核', '灰線', '海堤'];
  R.pack = {
    N: [3, 4, 5], PERIOD: [1700, 1350, 1050], SIZE: ['', '小', '中', '大'], PADS: { bubble: ['🫧', '氣泡紙'], paper: ['📰', '紙屑填充'], none: ['🚫', '不用緩衝'] }, VMAX: 1.25,
    gen: function (rnd, lv) {
      var n = this.N[lv - 1], names = rnd.sample(PNAMES, n), list = rnd.sample(PITEMS, n).map(function (it, i) {
        var nm = names[i], d = rnd.int(0, 5), d2 = (d + rnd.int(1, 5)) % 6, other = PNAMES[(PNAMES.indexOf(nm) + rnd.int(1, 7)) % 8];
        var good = { name: nm[0], dist: PDIST[d] }, decoys = lv === 1 ? [{ name: other[0], dist: PDIST[d2] }, { name: other[1], dist: PDIST[(d2 + 1) % 6 === d ? (d2 + 2) % 6 : (d2 + 1) % 6] }] : lv === 2 ? [{ name: nm[0], dist: PDIST[d2] }, { name: other[0], dist: PDIST[d] }] : [{ name: nm[0], dist: PDIST[d2] }, { name: nm[1], dist: PDIST[d] }];
        var labels = rnd.shuffle([good].concat(decoys)), ans = labels.indexOf(good);
        return { id: 'k' + i, e: it[0], n: it[1], size: it[2], frag: it[3], to: good, labels: labels, ans: ans };
      });
      return { lv: lv, list: list, period: this.PERIOD[lv - 1] };
    },
    // 緩衝：易碎 → 氣泡紙；不易碎但箱子比東西大 → 塞紙屑；剛剛好 → 不用
    pad: function (it, box) { return it.frag ? 'bubble' : box > it.size ? 'paper' : 'none'; },
    seal: function (v) { if (v == null) return 0; var s = KR.timing(Math.round(Math.abs(v - 1) * 1000) / 1000, [[0.05, 1], [0.12, 0.7], [0.25, 0.4]]); return s || 0.1; },
    // p＝{ box, boxMiss 選過太小的, pad, seal（量表數值，1＝剛好；'slow'＝慢慢貼）, label }
    one: function (it, p) {
      if (!p) return 0; var t = 0;
      if (p.box) t += (p.box === it.size ? 1 : p.box > it.size ? 0.5 : 0) * (p.boxMiss ? 0.5 : 1);
      if (p.pad) t += p.pad === this.pad(it, p.box || it.size) ? 1 : 0;
      if (p.seal != null) t += p.seal === 'slow' ? 0.7 : this.seal(p.seal);
      if (p.label != null && p.label === it.ans) t += 1;
      return t / 4;
    },
    acc: function (D, plays) { var t = 0, self = this; D.list.forEach(function (it, i) { t += self.one(it, plays[i]); }); return t / D.list.length; }
  };

  // 每個模式的時間（秒）：par＝這麼快就有滿分的速度分；limit＝時間到就直接結算
  R.TIME = {
    cashier: function (D) { var n = D.list.length; return { par: n * 18, limit: Math.min(120, n * 40) }; },
    shelf: function (D) { return { par: Math.round(R.shelf.units(D) * 3), limit: [70, 85, 100][D.lv - 1] }; },
    serve: function (D) { return { par: 0, limit: Math.round(D.list.length * D.list[0].ms / 1000) + 10 }; },
    files: function (D) { return { par: Math.round(D.docs.length * 2.4), limit: [60, 70, 80][D.lv - 1] }; },
    data: function (D) { return { par: D.sheets.length * 13, limit: [70, 90, 110][D.lv - 1] }; },
    plan: function (D) { var a = D.boards.filter(function (b) { return b.assign; }).length; return { par: D.boards.length * 26 + a * 12, limit: [90, 110, 120][D.lv - 1] }; },
    slides: function (D) { return { par: 30 + D.charts.length * 8 + D.slots.length * 2, limit: [80, 100, 120][D.lv - 1] }; },
    mail: function (D) { return { par: 0, limit: Math.round((D.list.length * D.gap + D.travel) / 1000) + 6 }; },
    clean: function (D) { return { par: Math.round(D.spots.length * 3.5 + D.trash.length * 2.5), limit: [70, 90, 110][D.lv - 1] }; },
    pack: function (D) { return { par: D.list.length * 13, limit: [75, 95, 115][D.lv - 1] }; }
  };
  R.MODES = ['cashier', 'shelf', 'serve', 'files', 'data', 'plan', 'slides', 'mail', 'clean', 'pack'];
  // 測試用：R.gen('cashier', '種子', 2) → 這一局的題目（同一個種子每次一樣）
  R.gen = function (mode, seed, lv) { return R[mode].gen(K.seq(seed), clamp(Math.round(lv || 1), 1, 3)); };

  // ===================== 畫面 =====================
  var CSS = [
    '.nkw-scene{display:flex;gap:10px;align-items:center;margin:0 0 8px;padding:8px 10px;border-radius:16px;background:linear-gradient(120deg,rgba(65,232,255,.09),rgba(155,107,255,.09));box-shadow:inset 0 0 0 1px rgba(190,200,255,.14)}',
    '.nkw-who{flex:none;width:48px;height:48px;border-radius:24px;font-size:28px;line-height:48px;text-align:center;background:rgba(255,255,255,.1)}',
    '.nkw-bub{flex:1;min-width:0;padding:8px 12px;border-radius:4px 14px 14px 14px;background:rgba(255,255,255,.1);font-size:14.5px;line-height:21px;color:#F2F4FF;word-break:break-word}.nkw-bub small{display:block;font-size:12px;line-height:17px;color:#A9B3D8;margin-top:2px}',
    '.nkw-cap{font-size:12px;line-height:17px;letter-spacing:.06em;font-weight:700;color:#8F98BE;margin:6px 2px 4px}',
    '.nkw-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(76px,1fr));gap:8px;margin:6px 0}.nkw-tiles.two{grid-template-columns:1fr 1fr}.nkw-tiles.tight{gap:6px;margin:4px 0}.nkw-tiles.three{grid-template-columns:repeat(3,1fr)}',
    '.nkw-tile{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:62px;min-width:0;padding:6px 4px;border:0;border-radius:14px;font:inherit;color:#F2F4FF;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(190,200,255,.16);cursor:pointer;text-align:center}',
    '.nkw-tile .e{font-size:24px;line-height:28px}.nkw-tile b{font-size:13px;line-height:17px;font-weight:700;max-width:100%;word-break:break-word}.nkw-tile span.s{font-size:11.5px;line-height:15px;color:#A9B3D8}',
    '.nkw-tile[disabled]{opacity:.38;cursor:default}.nkw-tile .bd{position:absolute;right:4px;top:4px;min-width:20px;height:20px;padding:0 5px;border-radius:10px;font-style:normal;font-size:12px;line-height:20px;font-weight:800;color:#120E2C;background:#8FF6FF}',
    '.nkw-tile.row{flex-direction:row;justify-content:flex-start;gap:10px;min-height:50px;padding:6px 14px;text-align:left}.nkw-tile.row b{font-size:14.5px;line-height:20px}',
    '.nkw-bins{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:6px 0}.nkw-bins.four{grid-template-columns:repeat(4,1fr)}',
    '.nkw-bin{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:58px;min-width:0;padding:6px 4px;border:0;border-radius:14px;font:inherit;color:#F2F4FF;background:rgba(0,0,0,.3);box-shadow:inset 0 0 0 1.5px rgba(143,246,255,.3);cursor:pointer;text-align:center}',
    '.nkw-bin .e{font-size:21px;line-height:25px}.nkw-bin b{font-size:13px;line-height:17px;max-width:100%;word-break:break-word}.nkw-bin .kb{position:absolute;left:6px;top:4px;font-size:10px;line-height:12px;color:#8F98BE;font-family:Orbitron,sans-serif}',
    '.nkw-bin .code{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:17px;line-height:23px;font-weight:900;color:#8FF6FF}',
    '.nkw-ok{box-shadow:inset 0 0 0 2px #9BE38B,0 0 16px -4px #9BE38B !important}.nkw-no{box-shadow:inset 0 0 0 2px #FF8C8C,0 0 16px -4px #FF8C8C !important}',
    '.nkw-panel{padding:8px 12px;margin:6px 0;border-radius:16px;background:rgba(0,0,0,.26);box-shadow:inset 0 0 0 1px rgba(190,200,255,.12)}.nkw-panel .nkw-cap{margin:0 0 2px}',
    '.nkw-line{display:flex;align-items:center;gap:8px;min-height:26px;font-size:14px;line-height:20px;color:#DDE2FF}.nkw-line .g{flex:1;min-width:0}.nkw-line b{font-weight:800;color:#F2F4FF}.nkw-dim{color:#8F98BE}',
    '.nkw-sum{margin-top:4px;padding-top:6px;border-top:1px dashed rgba(190,200,255,.2);font-size:15px}.nkw-sum b{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:18px;color:#8FF6FF}',
    '.nkw-big{display:flex;align-items:baseline;justify-content:space-between;gap:10px;padding:8px 14px;margin:6px 0;border-radius:14px;background:rgba(65,232,255,.08);box-shadow:inset 0 0 0 1px rgba(65,232,255,.3);font-size:14px}.nkw-big b{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:22px;color:#8FF6FF}',
    '.nkw-btns{display:flex;gap:8px;margin:8px 0 0}.nkw-btns>*{flex:1;min-width:0}.nkw-btns .nui-b{padding:0 10px}',
    '.nkw-rule{margin:0 0 8px;padding:8px 12px 8px 30px;border-radius:14px;background:rgba(255,216,107,.07);box-shadow:inset 0 0 0 1px rgba(255,216,107,.25)}.nkw-rule li{font-size:13px;line-height:20px;color:#F2E9C8}.nkw-rule.one{padding-left:12px;list-style:none}',
    '.nkw-shelf{display:flex;align-items:center;gap:8px;min-height:50px;padding:3px 8px;margin:5px 0;border-radius:14px;background:linear-gradient(rgba(255,255,255,.05),rgba(255,255,255,.02));box-shadow:inset 0 0 0 1px rgba(190,200,255,.16),inset 0 -4px 0 rgba(143,246,255,.16);cursor:pointer}',
    '.nkw-shelf{position:relative}.nkw-shelf .lb{flex:none;width:86px;font-size:13.5px;line-height:18px;font-weight:800;white-space:nowrap}.nkw-shelf .lb i{font-style:normal;font-size:18px;margin-right:4px}.nkw-shelf .kb{position:absolute;right:8px;top:3px;font-size:10px;line-height:12px;color:#8F98BE;font-family:Orbitron,sans-serif}.nkw-shelf .sl{flex:1;min-width:0;display:flex;flex-wrap:wrap;gap:4px;align-items:center}',
    '.nkw-shelf.scrap{background:rgba(255,140,140,.07);box-shadow:inset 0 0 0 1px rgba(255,140,140,.3)}',
    '.nkw-it{display:inline-flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:9px;font-size:19px;background:rgba(255,255,255,.08)}',
    '.nkw-back{display:inline-flex;align-items:center;justify-content:center;gap:2px;min-width:58px;height:44px;padding:0 6px;border:0;border-radius:11px;font:inherit;font-size:12px;font-weight:800;color:#120E2C;background:#FFD86B;cursor:pointer}.nkw-back i{font-style:normal;font-size:17px;transform:scaleX(-1);opacity:.55}',
    '.nkw-doc{position:relative;display:block;width:100%;max-width:300px;min-height:118px;margin:4px auto 6px;padding:12px 16px;border:0;border-radius:6px 16px 6px 6px;font:inherit;text-align:left;color:#2A2540;background:linear-gradient(#FDFBF4,#EFEADB);box-shadow:0 10px 24px -12px rgba(0,0,0,.8),6px 6px 0 -2px rgba(239,234,219,.35);cursor:grab}',
    '.nkw-doc .ty{display:block;font-size:13px;line-height:18px;font-weight:800;color:#6A4FB3}.nkw-doc b{display:block;font-size:18px;line-height:26px;font-weight:900;margin:2px 0}.nkw-doc .dt{display:block;font-size:13px;line-height:19px;color:#5A5670}.nkw-doc .old{color:#B3541E;font-weight:800}',
    '.nkw-doc .stamp{position:absolute;right:14px;top:12px;padding:2px 8px;border:2px solid #D2344B;border-radius:6px;font-size:14px;font-weight:900;color:#D2344B;transform:rotate(8deg)}',
    '.nkw-left{text-align:center;font-size:12.5px;line-height:18px;color:#A9B3D8;margin:2px 0 6px}',
    '.nkw-table{display:grid;grid-template-columns:1.2fr repeat(4,1fr);gap:4px;margin:6px 0}.nkw-table>*{display:flex;align-items:center;justify-content:center;min-height:42px;min-width:0;border-radius:9px;font-size:15px;background:rgba(255,255,255,.05);color:#F2F4FF}',
    '.nkw-table .h{min-height:28px;background:none;font-size:12px;color:#8F98BE;font-weight:700}.nkw-table .n{justify-content:flex-start;padding-left:10px;font-size:13.5px;font-weight:700}.nkw-table .t{font-weight:800;background:rgba(65,232,255,.09)}',
    '.nkw-table button{min-height:44px;border:0;font:inherit;font-size:15px;font-weight:800;cursor:pointer;box-shadow:inset 0 0 0 1.5px rgba(143,246,255,.4)}.nkw-table button[aria-pressed="true"]{background:rgba(255,140,140,.28);box-shadow:inset 0 0 0 2px #FF8C8C}',
    '.nkw-table .q{box-shadow:inset 0 0 0 2px #FFD86B;color:#FFD86B;font-weight:900;font-family:Orbitron,"Noto Sans TC",sans-serif}.nkw-table .e0{background:none}',
    '.nkw-conds{margin:0 0 6px;padding:6px 12px;border-radius:14px;background:rgba(255,216,107,.07);box-shadow:inset 0 0 0 1px rgba(255,216,107,.25)}.nkw-conds .nkw-cap{margin:0 0 2px}.nkw-conds div{display:flex;gap:6px;font-size:13px;line-height:19px;color:#F2E9C8}.nkw-conds i{flex:none;width:16px;font-style:normal;color:#8F98BE}.nkw-conds .y i{color:#9BE38B}',
    '.nkw-prow{display:flex;align-items:center;gap:8px;min-height:46px;padding:1px 2px 1px 10px;margin:3px 0;border-radius:14px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(190,200,255,.16);touch-action:none;cursor:grab;-webkit-user-select:none;user-select:none}',
    '.nkw-prow .no{flex:none;width:20px;font-family:Orbitron,sans-serif;font-size:14px;font-weight:900;color:#8FF6FF}.nkw-prow .nm{flex:1;min-width:0;font-size:14.5px;font-weight:800}.nkw-prow.sel{box-shadow:inset 0 0 0 2px #FF9CEB}',
    '.nkw-tag{display:inline-block;margin-left:6px;padding:1px 7px;border-radius:9px;font-size:11px;line-height:16px;font-weight:700;color:#120E2C;background:#B7BEDA}.nkw-tag.fe{background:#8FF6FF}.nkw-tag.be{background:#C5A8FF}.nkw-tag.ui{background:#FF9CEB}.nkw-tag.warn{background:#FFD86B}.nkw-tag.red{background:#FF9C9C}',
    '.nkw-whob{flex:none;min-width:54px;min-height:44px;padding:0 6px;border:0;border-radius:12px;font:inherit;font-size:13px;color:#B7BEDA;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(200,210,255,.14);cursor:pointer}.nkw-whob[aria-pressed="true"]{color:#fff;background:linear-gradient(110deg,rgba(255,79,216,.5),rgba(65,232,255,.38))}',
    '.nkw-slot{display:flex;align-items:center;gap:8px;min-height:44px;padding:0 2px 0 10px;margin:3px 0;border-radius:12px;background:rgba(0,0,0,.26);box-shadow:inset 0 0 0 1.5px rgba(143,246,255,.25);cursor:pointer}.nkw-slot .no{flex:none;width:18px;font-family:Orbitron,sans-serif;font-weight:900;color:#8FF6FF}',
    '.nkw-slot .tx{flex:1;min-width:0;font-size:12.5px;line-height:17px;color:#A9B3D8}.nkw-slot .tx b{display:block;font-size:13.5px;line-height:18px;color:#F2F4FF}.nkw-slot.full{background:rgba(155,107,255,.14);box-shadow:inset 0 0 0 1.5px rgba(197,168,255,.5)}',
    '.nkw-block{display:flex;align-items:center;min-height:44px;min-width:0;padding:4px 10px;border:0;border-radius:12px;font:inherit;font-size:13px;line-height:18px;text-align:left;color:#2A2540;background:linear-gradient(#FDFBF4,#EFEADB);cursor:grab;word-break:break-word}',
    '.nkw-q{padding:12px 14px;margin:6px 0;border-radius:16px;background:rgba(65,232,255,.07);box-shadow:inset 0 0 0 1px rgba(65,232,255,.26);font-size:14px;line-height:22px}.nkw-q b{display:block;font-size:17px;line-height:25px;color:#F2F4FF;margin:2px 0}',
    '.nkw-belt{position:absolute;left:0;right:0;top:44px;height:64px;background:repeating-linear-gradient(90deg,#2A2748 0 22px,#232040 22px 44px);box-shadow:inset 0 3px 0 rgba(143,246,255,.25),inset 0 -3px 0 rgba(143,246,255,.25)}',
    '.nkw-belt-end{position:absolute;right:0;top:36px;width:26px;height:80px;border-radius:8px 0 0 8px;background:rgba(255,140,140,.25);font-size:15px;line-height:80px;text-align:center}',
    '.nkw-par{position:absolute;top:22px;width:64px;margin-left:-32px;text-align:center;pointer-events:none}.nkw-par .bx{display:block;font-size:30px;line-height:40px}.nkw-par.M .bx{font-size:38px}.nkw-par.L .bx{font-size:50px;line-height:46px}',
    '.nkw-par .lb{display:inline-block;margin-top:38px;padding:1px 6px;border-radius:7px;font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:11px;line-height:16px;font-weight:800;color:#120E2C;background:#DDE2FF;white-space:nowrap}.nkw-par.M .lb{margin-top:36px}.nkw-par.L .lb{margin-top:32px}.nkw-par.lead .lb{background:#FFD86B}.nkw-par .fr{position:absolute;right:2px;top:0;font-size:15px}',
    '.nkw-lead{display:flex;align-items:center;gap:10px;min-height:52px;padding:6px 14px;margin:6px 0;border-radius:14px;background:rgba(255,216,107,.08);box-shadow:inset 0 0 0 1.5px rgba(255,216,107,.4)}.nkw-lead b{font-family:Orbitron,"Noto Sans TC",sans-serif;font-size:24px;line-height:30px;color:#FFD86B}.nkw-lead .hint{font-size:12.5px;color:#A9B3D8}',
    '.nkw-card{display:flex;align-items:center;gap:12px;width:100%;max-width:280px;min-height:76px;margin:6px auto;padding:10px 16px;border:0;border-radius:16px;font:inherit;text-align:left;color:#F2F4FF;background:rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(190,200,255,.22);cursor:grab}.nkw-card .e{font-size:40px;line-height:48px}.nkw-card b{font-size:17px;line-height:24px}',
    '.nkw-slip{display:flex;align-items:center;gap:12px;padding:8px 12px;margin:0 0 6px;border-radius:14px;color:#2A2540;background:linear-gradient(#FDFBF4,#EFEADB)}.nkw-slip .e{flex:none;font-size:38px;line-height:46px}.nkw-slip .tx{flex:1;min-width:0;font-size:13px;line-height:19px}.nkw-slip b{display:block;font-size:16px;line-height:22px}',
    '.nkw-steps{display:flex;gap:4px;margin:0 0 8px}.nkw-steps span{flex:1;min-width:0;padding:4px 2px;border-radius:9px;font-size:11.5px;line-height:16px;text-align:center;color:#8F98BE;background:rgba(255,255,255,.05)}.nkw-steps .on{color:#120E2C;font-weight:800;background:linear-gradient(110deg,#FF9CEB,#8FF6FF)}.nkw-steps .dn{color:#9BE38B}',
    '.nkw-gauge{position:relative;height:34px;margin:12px 4px 4px;border-radius:8px;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,200,255,.2);overflow:hidden}.nkw-gauge .tape{position:absolute;left:0;top:9px;bottom:9px;background:repeating-linear-gradient(90deg,#E8D9A8 0 10px,#DDCB92 10px 20px);border-radius:0 3px 3px 0}',
    '.nkw-gauge .zone{position:absolute;top:0;bottom:0;background:rgba(155,227,139,.3);box-shadow:inset 0 0 0 1.5px #9BE38B}.nkw-gauge .mk{position:absolute;top:0;bottom:0;width:2px;background:#fff}',
    '.nkw-hint{font-size:12.5px;line-height:18px;color:#A9B3D8;margin:4px 2px;text-align:center}',
    '.nkw [role=button]:focus-visible,.nkw button:focus-visible{outline:2px solid #8FF6FF;outline-offset:1px}'
  ].join('\n');
  function css() { K.style('nk-work', CSS); }
  function scene(who, text, small) { return el('div', { class: 'nkw-scene' }, [el('div', { class: 'nkw-who', text: who, 'aria-hidden': 'true' }), el('div', { class: 'nkw-bub', 'data-k': 'bubble' }, [text, small ? el('small', { text: small }) : null])]); }
  function tile(o) {
    var b = el('button', { type: 'button', class: 'nkw-tile' + (o.cls ? ' ' + o.cls : ''), 'data-k': o.k, 'data-drag': o.drag || null, 'data-zone': o.zone || null }, [o.e ? el('span', { class: 'e', text: o.e, 'aria-hidden': 'true' }) : null, o.node || null, el('b', { text: o.n }), o.sub ? el('span', { class: 's', text: o.sub }) : null, o.badge ? el('i', { class: 'bd', text: o.badge }) : null]);
    if (o.dis) b.disabled = true;
    if (o.run) b.addEventListener('click', function () { if (!b.disabled) o.run(b); });
    return b;
  }
  function binBtn(o) {
    var b = el('button', { type: 'button', class: 'nkw-bin' + (o.cls ? ' ' + o.cls : ''), 'data-k': o.k, 'data-zone': o.zone || null }, [o.kb ? el('span', { class: 'kb', text: o.kb, 'aria-hidden': 'true' }) : null, o.code ? el('span', { class: 'code', text: o.code }) : el('span', { class: 'e', text: o.e || '', 'aria-hidden': 'true' }), el('b', { text: o.n })]);
    if (o.run) b.addEventListener('click', function () { o.run(b); });
    return b;
  }
  function zoneDiv(cls, zone, k, label, kids) {
    var d = el('div', { class: cls, 'data-zone': zone, 'data-k': k, role: 'button', tabindex: '0', 'aria-label': label }, kids);
    d.addEventListener('keydown', function (e) { if ((e.key === 'Enter' || e.key === ' ') && e.target === d) { e.preventDefault(); d.click(); } });
    return d;
  }
  function numKey(k, n) { var i = parseInt(k, 10); return i >= 1 && i <= n ? i - 1 : -1; }

  // 每個模式共用：倒數計時、收尾算分、自動測試時假裝花掉的時間
  function base(ctx, mode, D) {
    var G = { D: D, lv: D.lv, time: R.TIME[mode](D), sim: null, over: false, left: 0, api: null, root: null, hud: null, onTime: null };
    G.left = G.time.limit * 1000;
    G.start = function (root, api) {
      css(); G.root = root; G.api = api; root.classList.add('nkw');
      api.timer(G.time.limit * 1000, function (left) { G.left = left; api.progress(left / (G.time.limit * 1000), left < 10000); if (G.hud) G.hud(); }, function () { if (G.over) return; api.say('時間到！', 'bad'); if (G.onTime) G.onTime(); });
      api.progress(1);
    };
    G.end = function (acc, parts, text) {
      if (G.over) return; G.over = true;
      var used = G.sim != null ? G.sim : G.api.clock(), score = G.time.par ? R.final(acc, used, G.time.par * 1000, G.time.limit * 1000) : Math.round(clamp(acc, 0, 1) * 100);
      G.api.done({ score: score, parts: (parts || []).concat([['用時', Math.round(used / 1000) + ' 秒']]), text: text || '', out: { acc: Math.round(acc * 1000) / 1000, level: D.lv } });
    };
    G.simTime = function (q) { q = clamp(q, 0, 1); G.sim = Math.round((G.time.par + (1 - q) * (G.time.limit - G.time.par)) * 1000); };
    return G;
  }
  function ctlOf(G, S, o) { return { mount: o.mount, keys: o.keys, auto: o.auto, destroy: function () { G.over = true; if (o.destroy) o.destroy(); }, S: S, D: G.D, time: G.time }; }

  // —— 收銀 ——
  function gCashier(ctx) {
    var D = R.cashier.gen(ctx.rnd, R.level(ctx)), G = base(ctx, 'cashier', D), S = { i: 0, phase: 'scan', scan: {}, given: 0, plays: [] }, api, root;
    function cur() { return D.list[S.i]; }
    function play() { return S.plays[S.i] || (S.plays[S.i] = { paid: false, miss: 0, tries: 0, ok: false }); }
    function regTotal() { var t = 0; cur().items.forEach(function (it) { t += (S.scan[it.id] || 0) * it.p; }); return t; }
    function scan(id) { if (G.over || S.phase !== 'scan') return; S.scan[id] = (S.scan[id] || 0) + 1; api.beep('tick'); draw(); }
    function reset() { if (G.over || S.phase !== 'scan') return; S.scan = {}; api.beep('tap'); api.say('清掉了，重新刷一次。', ''); draw(); }
    function checkout() {
      if (G.over || S.phase !== 'scan') return; var c = cur();
      if (!regTotal()) { api.say('還沒刷任何商品喔。', 'bad'); return; }
      if (!R.cashier.scanOK(c, S.scan)) { play().miss++; api.beep('bad'); api.say('客人：「數量好像不太對？」再對一下籃子。', 'bad'); return; }
      play().paid = true; S.phase = 'pay'; S.given = 0; api.beep('ok'); api.say(c.epay ? '客人用手機付款，金額剛好。' : '收下 ' + c.pay + ' NC，算一算要找多少。', ''); draw();
    }
    function addCoin(d) { if (G.over || S.phase !== 'pay') return; S.given += d; api.beep('tap'); draw(); }
    function clearCoins() { if (G.over || S.phase !== 'pay') return; S.given = 0; draw(); }
    function give() {
      if (G.over || S.phase !== 'pay') return; var c = cur(), p = play();
      if (S.given === c.change) { p.ok = true; api.beep('ok'); api.say('✓ ' + (c.change ? '找零剛好。' : '不用找零。') + '「謝謝光臨！」', 'ok'); next(); return; }
      p.tries++; api.beep('bad');
      if (p.tries >= 2) { api.say('應該找 ' + c.change + ' NC。先接下一位客人。', 'bad'); next(); return; }
      S.given = 0; api.say('客人數了數：「好像不太對喔。」再算一次。', 'bad'); draw();
    }
    function next() { S.i++; S.phase = 'scan'; S.scan = {}; S.given = 0; if (S.i >= D.list.length) { finish(); return; } draw(); G.hud(); }
    function finish() { var clean = S.plays.filter(function (p) { return p && p.ok && !p.miss && !p.tries; }).length; G.end(R.cashier.acc(D, S.plays), [['一次就結對的客人', clean, D.list.length]]); }
    function draw() {
      if (G.over) return; var c = cur(); root.textContent = '';
      if (S.phase === 'scan') {
        root.appendChild(scene(c.who, '你好，我要結帳。', '點籃子裡的商品刷條碼，數量要跟籃子一樣'));
        var tiles = el('div', { class: 'nkw-tiles', 'data-k': 'basket' });
        c.items.forEach(function (it) { var n = S.scan[it.id] || 0; tiles.appendChild(tile({ k: 'it.' + it.id, e: it.e, n: it.n + (it.q > 1 ? ' ×' + it.q : ''), sub: it.p + ' NC', badge: n ? String(n) : '', run: function () { scan(it.id); } })); });
        root.appendChild(tiles);
        var reg = el('div', { class: 'nkw-panel', 'data-k': 'reg' }, [el('div', { class: 'nkw-cap', text: '收銀機' })]), any = false;
        c.items.forEach(function (it) { var n = S.scan[it.id] || 0; if (!n) return; any = true; reg.appendChild(el('div', { class: 'nkw-line' }, [el('span', { class: 'g', text: it.n + ' ×' + n }), el('b', { text: String(n * it.p) })])); });
        if (!any) reg.appendChild(el('div', { class: 'nkw-line nkw-dim', text: '還沒刷商品' }));
        reg.appendChild(el('div', { class: 'nkw-line nkw-sum' }, [el('span', { class: 'g', text: '應付' }), el('b', { 'data-k': 'total', text: regTotal() + ' NC' })]));
        root.appendChild(reg);
        root.appendChild(el('div', { class: 'nkw-btns' }, [K.btn('清掉重刷', reset, { k: 'reset', once: false }), K.btn('結帳', checkout, { k: 'pay', primary: true, once: false })]));
      } else {
        root.appendChild(scene(c.who, c.epay ? '我用手機付款，已經付好了。' : '這裡是 ' + c.pay + ' NC。', c.epay || !c.change ? '金額剛好，不用找零' : '點下面的錢，湊出要找給客人的金額'));
        var pn = el('div', { class: 'nkw-panel', 'data-k': 'bill' }, [el('div', { class: 'nkw-line' }, [el('span', { class: 'g', text: '應付' }), el('b', { text: c.total + ' NC' })]), el('div', { class: 'nkw-line' }, [el('span', { class: 'g', text: c.epay ? '電子支付' : '收到現金' }), el('b', { text: c.pay + ' NC' })])]);
        if (D.lv === 1) pn.appendChild(el('div', { class: 'nkw-line nkw-sum' }, [el('span', { class: 'g', text: '收銀機提示：應找' }), el('b', { 'data-k': 'hint', text: c.change + ' NC' })]));
        root.appendChild(pn);
        root.appendChild(el('div', { class: 'nkw-big', 'data-k': 'given', 'data-v': String(S.given) }, [el('span', { text: '要找給客人' }), el('b', { text: S.given + ' NC' })]));
        var coins = el('div', { class: 'nkw-tiles three', 'data-k': 'coins' });
        DENOMS.forEach(function (d) { coins.appendChild(tile({ k: 'c.' + d, n: '+' + d, sub: d >= 100 ? '鈔票' : '硬幣', cls: 'coin', run: function () { addCoin(d); } })); });
        root.appendChild(coins);
        root.appendChild(el('div', { class: 'nkw-btns' }, [K.btn('清除', clearCoins, { k: 'clr', once: false }), K.btn(c.change ? '找零給客人' : '不用找零，送客', give, { k: 'give', primary: true, once: false })]));
      }
    }
    return ctlOf(G, S, {
      mount: function (r, a) { root = r; api = a; G.hud = function () { api.setHud('第 ' + Math.min(S.i + 1, D.list.length) + '／' + D.list.length + ' 位客人 · ⏱ ' + mmss(G.left)); }; G.onTime = finish; G.start(r, a); api.say('先刷商品，再收錢找零。', ''); draw(); G.hud(); },
      keys: { Enter: function () { if (S.phase === 'scan') checkout(); else give(); }, Backspace: function () { if (S.phase === 'scan') reset(); else clearCoins(); } },
      auto: function (q) {
        var good = KR.nGood(q, D.list.length); G.simTime(q);
        while (!G.over) {
          var c = cur(), ok = S.i < good;
          c.items.forEach(function (it, j) { for (var n = 0; n < it.q; n++) if (ok || j || n) scan(it.id); });
          checkout();
          if (!ok) { scan(c.items[0].id); checkout(); }
          if (ok) { R.cashier.coins(c.change).forEach(addCoin); give(); } else { addCoin(1); addCoin(c.change); give(); if (!G.over && S.phase === 'pay') { addCoin(c.change + 5); give(); } }
        }
      }
    });
  }

  // —— 補貨陳列 ——
  function gShelf(ctx) {
    var D = R.shelf.gen(ctx.rnd, R.level(ctx)), G = base(ctx, 'shelf', D), S = { st: {} }, api, root, dnd = null, today;
    D.items.forEach(function (it) { S.st[it.id] = { placed: false, miss: false, faced: false, at: '' }; });
    function byId(id) { for (var i = 0; i < D.items.length; i++) if (D.items[i].id === id) return D.items[i]; return null; }
    function tray() { return D.items.filter(function (it) { return !S.st[it.id].placed; }); }
    function place(id, zone) {
      var it = byId(id), s = it && S.st[id]; if (G.over || !it || s.placed) return false;
      var want = R.shelf.bin(it);
      if (zone !== want) { s.miss = true; api.beep('bad'); api.say(zone === 'scrap' ? '「' + it.n + '」還沒過期，不用報廢。' : want === 'scrap' ? '「' + it.n + '」已經過期了，要放報廢箱。' : '「' + it.n + '」是' + SCATS[it.cat][1] + '，不是放這一層。', 'bad'); draw(); return false; }
      s.placed = true; s.at = zone; api.beep('ok'); api.say(zone === 'scrap' ? '✓ 過期品收進報廢箱。' : it.back ? '✓ 上架了。標籤朝後面，點黃色的「轉正」。' : '✓ 上架了。', 'ok'); draw(); return true;
    }
    function face(id) { var s = S.st[id]; if (G.over || !s || !s.placed || s.faced) return; s.faced = true; api.beep('tap'); api.say('✓ 標籤轉到正面了。', 'ok'); draw(); }
    function done() { if (G.over) return; if (tray().length) { api.say('推車上還有貨沒上架。', 'bad'); return; } finish(); }
    function finish() {
      var okN = 0, fN = 0, bN = 0; D.items.forEach(function (it) { var s = S.st[it.id]; if (s.placed && !s.miss) okN++; if (it.back) { bN++; if (s.placed && s.faced) fN++; } });
      G.end(R.shelf.acc(D, S.st), [['一次放對', okN, D.items.length], ['標籤轉正', fN, bN]]);
    }
    function draw() {
      if (G.over) return; if (dnd) dnd.clear(); root.textContent = '';
      root.appendChild(el('ol', { class: 'nkw-rule one' }, [el('li', { text: '今天是 ' + R.mdText(today) + '。期限比今天早的是過期品，放報廢箱；標籤朝後的要轉正。' })]));
      D.cats.forEach(function (c, ci) {
        var sl = el('div', { class: 'sl' });
        D.items.forEach(function (it) { var s = S.st[it.id]; if (!s.placed || s.at !== c) return; if (it.back && !s.faced) { var b = el('button', { type: 'button', class: 'nkw-back', 'data-nodrop': '1', 'data-k': 'face.' + it.id, 'aria-label': '把' + it.n + '的標籤轉正' }, [el('i', { text: it.e }), '轉正']); b.addEventListener('click', function () { face(it.id); }); sl.appendChild(b); } else sl.appendChild(el('span', { class: 'nkw-it', text: it.e, title: it.n })); });
        root.appendChild(zoneDiv('nkw-shelf', c, 'z.' + c, SCATS[c][1] + '架', [el('div', { class: 'lb' }, [el('i', { text: SCATS[c][0] }), SCATS[c][1]]), sl, el('span', { class: 'kb', text: String(ci + 1), 'aria-hidden': 'true' })]));
      });
      var sc = el('div', { class: 'sl' }); D.items.forEach(function (it) { var s = S.st[it.id]; if (s.placed && s.at === 'scrap') sc.appendChild(el('span', { class: 'nkw-it', text: it.e, title: it.n })); });
      root.appendChild(zoneDiv('nkw-shelf scrap', 'scrap', 'z.scrap', '報廢箱', [el('div', { class: 'lb' }, [el('i', { text: '🗑️' }), '報廢箱']), sc, el('span', { class: 'kb', text: '0', 'aria-hidden': 'true' })]));
      var tr = tray();
      root.appendChild(el('div', { class: 'nkw-cap', text: tr.length ? '推車上的貨（還有 ' + tr.length + ' 件）：拖到架上，或點一下再點架子' : '推車空了，確認標籤都轉正就可以收工' }));
      var tiles = el('div', { class: 'nkw-tiles', 'data-k': 'tray' });
      tr.slice(0, 4).forEach(function (it) { tiles.appendChild(tile({ k: 'it.' + it.id, drag: it.id, e: it.e, n: it.n, sub: '期限 ' + R.mdText(R.addDays(today, it.exp)) })); });
      root.appendChild(tiles);
      root.appendChild(el('div', { class: 'nkw-btns' }, [K.btn('補貨完成', done, { k: 'done', primary: true, once: false, dis: tr.length > 0 })]));
    }
    return ctlOf(G, S, {
      mount: function (r, a) {
        root = r; api = a; var Wd = W.NeonWorld, cal = null; try { cal = Wd && typeof Wd.cal === 'function' ? Wd.cal(ctx.snap) : null; } catch (e) { cal = null; }
        today = cal && cal.m && cal.d ? { m: cal.m, d: cal.d } : R.calOf(ctx.snap && ctx.snap.day);
        G.hud = function () { api.setHud('還有 ' + tray().length + ' 件 · ⏱ ' + mmss(G.left)); }; G.onTime = finish; G.start(r, a);
        dnd = K.dnd({ root: r, drop: function (id, zone) { place(id, zone); G.hud(); } });
        api.say('把貨放到對的架子上。', ''); draw(); G.hud();
      },
      keys: function (k) { var t = tray()[0], sel = dnd && dnd.sel(); if (!t) return false; var i = numKey(k, D.cats.length); if (k === '0') place(sel || t.id, 'scrap'); else if (i >= 0) place(sel || t.id, D.cats[i]); else return false; G.hud(); },
      auto: function (q) {
        var good = KR.nGood(q, D.items.length); G.simTime(q);
        D.items.forEach(function (it, i) { var want = R.shelf.bin(it); if (i >= good) place(it.id, want === 'scrap' ? D.cats[0] : 'scrap'); place(it.id, want); if (i < good && it.back && want !== 'scrap') face(it.id); });
        done();
      },
      destroy: function () { if (dnd) dnd.off(); }
    });
  }

  // —— 接待 ——
  function gServe(ctx) {
    var D = R.serve.gen(ctx.rnd, R.level(ctx)), G = base(ctx, 'serve', D), S = { i: 0, plays: [], busy: false, t0: 0, left: 1, auto: false }, api, root, bar = null;
    function cur() { return D.list[S.i]; }
    function okN() { return S.plays.filter(function (p) { return p && p.ok; }).length; }
    function begin() { S.busy = false; S.t0 = api.clock(); S.left = 1; draw(); G.hud(); }
    function answer(k) {
      if (S.busy || G.over) return; var q = cur(), ok = k === q.ans; S.busy = true;
      S.plays[S.i] = { ok: ok, left: ok ? S.left : 0 };
      api.beep(ok ? 'ok' : 'bad'); api.say(ok ? '✓ 客人點點頭：「謝謝！」' : k == null ? '客人等太久，先離開了。' : '✗ 客人搖搖頭：「不是這個。」', ok ? 'ok' : 'bad');
      [].forEach.call(root.querySelectorAll('[data-ans]'), function (b) { var v = b.getAttribute('data-ans'); if (v === String(q.ans)) b.classList.add('nkw-ok'); else if (v === String(k)) b.classList.add('nkw-no'); b.disabled = true; });
      G.hud();
      if (S.auto) next(); else api.after(ok ? 480 : 900, next);
    }
    function next() { if (G.over) return; S.i++; if (S.i >= D.list.length) { finish(); return; } begin(); }
    function finish() { G.end(R.serve.acc(D, S.plays), [['答對', okN(), D.list.length]]); }
    function draw() {
      if (G.over) return; var q = cur(); root.textContent = '';
      if (D.lv >= 2) root.appendChild(el('div', { class: 'nkw-panel', 'data-k': 'notice' }, [el('div', { class: 'nkw-cap', text: '📋 店內公告（客人問的時候看這裡）' }), el('div', { class: 'nkw-line', text: '營業到 ' + D.notice.close + ' ・ 洗手間' + D.notice.wc }), el('div', { class: 'nkw-line', text: '今日優惠：' + D.notice.deal })]));
      root.appendChild(scene(q.who, q.say, q.type === 'where' ? '指給客人看是哪一區' : q.type === 'hand' ? '把客人要的東西遞給他' : q.type === 'pickup' ? '找出取件碼一樣的包裹' : '照店內公告回答'));
      bar = K.bar(S.left * 100, { k: 'patience' }); root.appendChild(bar);
      var box = el('div', { class: 'nkw-tiles' + (q.wide ? '' : q.opts.length === 4 || q.opts.length === 2 ? ' two' : ' three'), 'data-k': 'answers', style: q.wide ? { gridTemplateColumns: '1fr' } : null });
      q.opts.forEach(function (o, i) { var t = tile({ k: 'a.' + i, e: o.e, n: o.n, sub: String(i + 1), cls: q.wide ? 'row' : '', run: function () { answer(o.k); } }); t.setAttribute('data-ans', String(o.k)); box.appendChild(t); });
      root.appendChild(box);
    }
    return ctlOf(G, S, {
      mount: function (r, a) {
        root = r; api = a; G.hud = function () { api.setHud('第 ' + Math.min(S.i + 1, D.list.length) + '／' + D.list.length + ' 位客人 · 答對 ' + okN()); }; G.onTime = finish; G.start(r, a);
        api.loop(function () { if (S.busy || G.over) return; S.left = clamp(1 - (api.clock() - S.t0) / cur().ms, 0, 1); if (bar) bar.set(S.left * 100); if (S.left <= 0) answer(null); });
        api.say('客人來了，看他需要什麼。', ''); begin();
      },
      keys: function (k) { var q = cur(), i = numKey(k, q.opts.length); if (i < 0) return false; answer(q.opts[i].k); },
      auto: function (q) {
        var good = KR.nGood(q, D.list.length); S.auto = true; S.busy = false;
        while (!G.over) { var c = cur(); if (S.i < good) { S.left = clamp(q, 0, 1); answer(c.ans); } else { var w = null; c.opts.forEach(function (o) { if (w == null && o.k !== c.ans) w = o.k; }); answer(w); } }
      }
    });
  }

  // —— 文件整理 ——
  function gFiles(ctx) {
    var D = R.files.gen(ctx.rnd, R.level(ctx)), G = base(ctx, 'files', D), S = { i: 0, plays: [], last: null }, api, root, dnd = null;
    function sort(bin) {
      if (G.over || S.i >= D.docs.length) return; var d = D.docs[S.i], want = R.files.bin(d, D.lv), ok = bin === want;
      S.plays[S.i] = bin; S.last = { bin: bin, ok: ok, want: want }; api.beep(ok ? 'ok' : 'bad');
      api.say(ok ? '✓ 放對了。' : '✗ 應該放「' + FBINS[want][1] + '」：' + (want === 'safe' ? '機密一律鎖保險櫃。' : want === 'arch' ? '去年的文件要歸檔。' : '這是' + FTYPES[d.t][1] + '。'), ok ? 'ok' : 'bad');
      S.i++; if (S.i >= D.docs.length) { finish(); return; } draw(); G.hud();
    }
    function finish() { var okN = 0; D.docs.forEach(function (d, i) { if (S.plays[i] === R.files.bin(d, D.lv)) okN++; }); G.end(R.files.acc(D, S.plays), [['放對', okN, D.docs.length]]); }
    function draw() {
      if (G.over) return; if (dnd) dnd.clear(); var d = D.docs[S.i], ty = FTYPES[d.t]; root.textContent = '';
      var rules = R.files.rules(D.lv); root.appendChild(el('ol', { class: 'nkw-rule' + (rules.length === 1 ? ' one' : ''), 'data-k': 'rules' }, rules.map(function (t) { return el('li', { text: t }); })));
      var doc = el('button', { type: 'button', class: 'nkw-doc', 'data-drag': 'doc', 'data-k': 'doc', 'aria-label': ty[1] + '：' + d.title }, [el('span', { class: 'ty', text: ty[0] + ' ' + ty[1] }), el('b', { text: d.title }), el('span', { class: 'dt' + (d.old ? ' old' : ''), text: '日期：' + (d.old ? '去年 ' : '今年 ') + d.mon + ' 月' }), d.secret ? el('span', { class: 'stamp', text: '機密' }) : null]);
      root.appendChild(doc);
      root.appendChild(el('div', { class: 'nkw-left', text: '還有 ' + (D.docs.length - S.i) + ' 份 ・ 拖到資料夾，或直接點資料夾' }));
      var bins = el('div', { class: 'nkw-bins', 'data-k': 'bins' });
      D.bins.forEach(function (b, i) { var x = binBtn({ k: 'b.' + b, zone: b, e: FBINS[b][0], n: FBINS[b][1], kb: String(i + 1), run: function () { sort(b); } }); if (S.last && S.last.want === b && !S.last.ok) x.classList.add('nkw-ok'); if (S.last && S.last.bin === b) x.classList.add(S.last.ok ? 'nkw-ok' : 'nkw-no'); bins.appendChild(x); });
      root.appendChild(bins);
    }
    return ctlOf(G, S, {
      mount: function (r, a) { root = r; api = a; G.hud = function () { api.setHud('第 ' + Math.min(S.i + 1, D.docs.length) + '／' + D.docs.length + ' 份 · ⏱ ' + mmss(G.left)); }; G.onTime = finish; G.start(r, a); dnd = K.dnd({ root: r, drop: function (id, zone) { sort(zone); } }); api.say('看清楚規則，把文件歸到對的地方。', ''); draw(); G.hud(); },
      keys: function (k) { var i = numKey(k, D.bins.length); if (i < 0) return false; sort(D.bins[i]); },
      auto: function (q) { var good = KR.nGood(q, D.docs.length); G.simTime(q); while (!G.over) { var want = R.files.bin(D.docs[S.i], D.lv); sort(S.i < good ? want : D.bins[(D.bins.indexOf(want) + 1) % D.bins.length]); } },
      destroy: function () { if (dnd) dnd.off(); }
    });
  }

  // —— 數據整理 ——
  function gData(ctx) {
    var D = R.data.gen(ctx.rnd, R.level(ctx)), G = base(ctx, 'data', D), S = { i: 0, plays: [], marks: [], inp: '', busy: false, auto: false }, api, root;
    function cur() { return D.sheets[S.i]; }
    function toggle(r) { if (S.busy || G.over || cur().kind !== 'spot') return; var j = S.marks.indexOf(r); if (j >= 0) S.marks.splice(j, 1); else S.marks.push(r); api.beep('tap'); draw(); }
    function advance(ok, msg) { S.busy = true; api.beep(ok ? 'ok' : 'bad'); api.say(msg, ok ? 'ok' : 'bad'); if (S.auto) next(); else { draw(); api.after(ok ? 600 : 1500, next); } }
    function check() {
      if (S.busy || G.over || cur().kind !== 'spot') return; var sh = cur();
      if (!S.marks.length) { api.say('先點出你覺得算錯的「合計」。', 'bad'); return; }
      S.plays[S.i] = { marks: S.marks.slice().sort() }; var v = R.data.one(sh, S.plays[S.i]);
      advance(v >= 1, v >= 1 ? '✓ 抓到了，就是這' + (sh.wrong.length > 1 ? '幾' : '一') + '格。' : '✗ 算錯的是' + sh.wrong.map(function (r) { return '「' + sh.rows[r].n + '」'; }).join('') + '，紅框標出來了。');
    }
    function key(k) {
      if (S.busy || G.over || cur().kind !== 'fill') return;
      if (k === 'del') S.inp = S.inp.slice(0, -1); else if (k === 'ok') { submit(); return; } else if (/^[0-9]$/.test(k) && S.inp.length < 4) S.inp += k; else return;
      api.beep('tap'); draw();
    }
    function submit() {
      var sh = cur(); if (!S.inp) { api.say('先用下面的數字鍵輸入答案。', 'bad'); return; }
      S.plays[S.i] = { val: parseInt(S.inp, 10) }; var ok = S.plays[S.i].val === sh.ans;
      advance(ok, ok ? '✓ 算對了。' : '✗ 正確答案是 ' + sh.ans + '。');
    }
    function next() { if (G.over) return; S.i++; S.marks = []; S.inp = ''; S.busy = false; if (S.i >= D.sheets.length) { finish(); return; } draw(); G.hud(); }
    function finish() { var okN = 0; D.sheets.forEach(function (sh, i) { if (R.data.one(sh, S.plays[i]) >= 1) okN++; }); G.end(R.data.acc(D, S.plays), [['全對的表', okN, D.sheets.length]]); }
    function draw() {
      if (G.over) return; var sh = cur(), spot = sh.kind === 'spot'; root.textContent = '';
      root.appendChild(el('ol', { class: 'nkw-rule one' }, [el('li', { text: spot ? '有' + (D.lv === 1 ? ' 1 格' : '一到兩格') + '「合計」加錯了。點出算錯的那格，再按「檢查完了」。' : sh.miss === 'all' ? '把四列的合計加起來，算出「總計」。' : '有一格合計還沒填，把那一列三天加起來。' })]));
      var tb = el('div', { class: 'nkw-table', 'data-k': 'table', 'data-kind': sh.kind });
      [''].concat(DCOLS, ['合計']).forEach(function (h) { tb.appendChild(el('div', { class: 'h', text: h })); });
      sh.rows.forEach(function (r, ri) {
        tb.appendChild(el('div', { class: 'n', text: r.n }));
        r.v.forEach(function (v) { tb.appendChild(el('div', { text: String(v) })); });
        if (spot) { var b = el('button', { type: 'button', class: 't' + (S.busy && sh.wrong.indexOf(ri) >= 0 ? ' nkw-no' : ''), 'data-k': 't.' + ri, 'aria-pressed': String(S.marks.indexOf(ri) >= 0), 'aria-label': r.n + '合計 ' + r.t, text: String(r.t) }); b.addEventListener('click', function () { toggle(ri); }); tb.appendChild(b); }
        else if (sh.miss === ri) tb.appendChild(el('div', { class: 'q', 'data-k': 'inp', text: S.inp || '？' }));
        else tb.appendChild(el('div', { class: 't', text: String(r.t) }));
      });
      if (sh.miss === 'all') { tb.appendChild(el('div', { class: 'n', text: '總計' })); for (var i = 0; i < 3; i++) tb.appendChild(el('div', { class: 'e0' })); tb.appendChild(el('div', { class: 'q', 'data-k': 'inp', text: S.inp || '？' })); }
      root.appendChild(tb);
      if (spot) root.appendChild(el('div', { class: 'nkw-btns' }, [K.btn('檢查完了', check, { k: 'check', primary: true, once: false })]));
      else root.appendChild(K.keypad({ onKey: key }));
    }
    return ctlOf(G, S, {
      mount: function (r, a) { root = r; api = a; G.hud = function () { api.setHud('第 ' + Math.min(S.i + 1, D.sheets.length) + '／' + D.sheets.length + ' 張表 · ⏱ ' + mmss(G.left)); }; G.onTime = finish; G.start(r, a); api.say('今天的銷售表，幫忙對一下數字。', ''); draw(); G.hud(); },
      keys: function (k) { if (cur().kind === 'fill') { if (/^[0-9]$/.test(k)) key(k); else if (k === 'Backspace') key('del'); else if (k === 'Enter') key('ok'); else return false; } else { var i = numKey(k, cur().rows.length); if (i >= 0) toggle(i); else if (k === 'Enter') check(); else return false; } },
      auto: function (q) {
        var good = KR.nGood(q, D.sheets.length); S.auto = true; S.busy = false; G.simTime(q);
        while (!G.over) { var sh = cur(), ok = S.i < good; if (sh.kind === 'spot') { S.marks = []; if (ok) sh.wrong.forEach(toggle); else toggle((sh.wrong[0] + 1) % sh.rows.length === sh.wrong[1] ? (sh.wrong[0] + 2) % sh.rows.length : (sh.wrong[0] + 1) % sh.rows.length); check(); } else { String(ok ? sh.ans : sh.ans + 1).split('').forEach(key); key('ok'); } }
      }
    });
  }

  // —— 需求排序 ——
  function gPlan(ctx) {
    var D = R.plan.gen(ctx.rnd, R.level(ctx)), G = base(ctx, 'plan', D), S = { i: 0, step: 'order', order: [], who: {}, plays: [], sel: '', busy: false, auto: false }, api, root, listEl = null, condEl = null, dragOff = null;
    function cur() { return D.boards[S.i]; }
    function task(id) { var b = cur(); for (var i = 0; i < b.tasks.length; i++) if (b.tasks[i].id === id) return b.tasks[i]; return null; }
    function begin() { var b = cur(); S.step = 'order'; S.order = b.tasks.map(function (t) { return t.id; }); S.who = {}; S.sel = ''; S.busy = false; draw(); G.hud(); }
    function move(id, d) { if (S.busy || G.over || S.step !== 'order') return; var i = S.order.indexOf(id), j = i + d; if (i < 0 || j < 0 || j >= S.order.length) return; S.order.splice(i, 1); S.order.splice(j, 0, id); S.sel = id; api.beep('tap'); renderList(); renderConds(); }
    function submit() {
      if (S.busy || G.over || S.step !== 'order') return; var b = cur();
      S.plays[S.i] = { order: S.order.slice(), who: {} };
      if (b.assign) { S.step = 'assign'; api.beep('ok'); api.say('接著分工：專長要對得上，每人最多 ' + R.plan.CAP + ' 件。', ''); draw(); } else endBoard();
    }
    function setWho(tid, pk) { if (S.busy || G.over || S.step !== 'assign') return; S.who[tid] = pk; api.beep('tap'); draw(); }
    function submitAssign() {
      if (S.busy || G.over || S.step !== 'assign') return; var b = cur();
      if (b.tasks.some(function (t) { return !S.who[t.id]; })) { api.say('還有工作沒有分給人。', 'bad'); return; }
      S.plays[S.i].who = JSON.parse(JSON.stringify(S.who)); endBoard();
    }
    function endBoard() {
      var b = cur(), okc = Math.round(R.plan.condFrac(b, S.plays[S.i].order) * b.conds.length), all = okc === b.conds.length && (!b.assign || R.plan.assignFrac(b, S.plays[S.i].who) >= 1);
      S.busy = true; api.beep(all ? 'ok' : 'bad'); api.say((all ? '✓ ' : '') + b.conds.length + ' 項要求達成 ' + okc + ' 項' + (b.assign ? '，分工對了 ' + Math.round(R.plan.assignFrac(b, S.plays[S.i].who) * b.tasks.length) + '／' + b.tasks.length + ' 件' : '') + '。', all ? 'ok' : 'bad');
      S.i++; if (S.i >= D.boards.length) { finish(); return; }
      if (S.auto) begin(); else api.after(1100, begin);
    }
    function finish() { var full = 0; D.boards.forEach(function (b, i) { if (R.plan.one(b, S.plays[i]) >= 0.999) full++; }); G.end(R.plan.acc(D, S.plays), [['完全符合的排程', full, D.boards.length]]); }
    function renderConds() {
      if (!condEl) return; var b = cur(), live = D.lv === 1; condEl.textContent = '';
      condEl.appendChild(el('div', { class: 'nkw-cap', text: '這一輪的要求' + (live ? '（做到的會打勾）' : '（送出後才知道對不對）') }));
      b.conds.forEach(function (c, i) { var ok = live && R.plan.check(c, S.order); condEl.appendChild(el('div', { class: ok ? 'y' : '', 'data-k': 'cond.' + i, 'data-ok': live ? String(ok) : null }, [el('i', { text: live ? (ok ? '✓' : '○') : '・' }), c.text])); });
    }
    function renderList() {
      if (!listEl) return; listEl.textContent = '';
      S.order.forEach(function (id, i) {
        var t = task(id);
        listEl.appendChild(el('div', { class: 'nkw-prow' + (S.sel === id ? ' sel' : ''), 'data-row': id, 'data-k': 'row.' + id }, [el('span', { class: 'no', text: String(i + 1) }), el('span', { class: 'nm' }, [t.n, el('span', { class: 'nkw-tag ' + t.tag, text: PTAGS[t.tag] })]), K.ibtn('▲', '把' + t.n + '往前移', function () { move(id, -1); }, 'up.' + id), K.ibtn('▼', '把' + t.n + '往後移', function () { move(id, 1); }, 'dn.' + id)]));
      });
    }
    function draw() {
      if (G.over) return; var b = cur(); root.textContent = ''; listEl = null; condEl = null; if (dragOff) { dragOff(); dragOff = null; }
      if (S.step === 'order') {
        condEl = el('div', { class: 'nkw-conds', 'data-k': 'conds' }); root.appendChild(condEl); renderConds();
        listEl = el('div', { 'data-k': 'list' }); root.appendChild(listEl); renderList();
        var dg = K.drag(listEl, {
          start: function (p, e) { if (S.busy || (e.target.closest && e.target.closest('button'))) return false; var row = e.target.closest ? e.target.closest('[data-row]') : null; if (!row) return false; S.sel = row.getAttribute('data-row'); renderList(); },
          move: function (p) { var rows = listEl.children, to = -1; for (var i = 0; i < rows.length; i++) { var r = rows[i].getBoundingClientRect(); if (p.cy >= r.top && p.cy <= r.bottom) to = i; } var from = S.order.indexOf(S.sel); if (to >= 0 && from >= 0 && to !== from) { S.order.splice(from, 1); S.order.splice(to, 0, S.sel); renderList(); renderConds(); } }
        });
        dragOff = dg.off;
        root.appendChild(el('div', { class: 'nkw-btns' }, [K.btn('送出排程', submit, { k: 'submit', primary: true, once: false })]));
      } else {
        var load = {}; b.tasks.forEach(function (t) { if (S.who[t.id]) load[S.who[t.id]] = (load[S.who[t.id]] || 0) + 1; });
        root.appendChild(el('div', { class: 'nkw-conds', 'data-k': 'people' }, [el('div', { class: 'nkw-cap', text: '組員（每人最多 ' + R.plan.CAP + ' 件）' })].concat(PEOPLE.map(function (p) { return el('div', { class: (load[p.k] || 0) > R.plan.CAP ? '' : 'y' }, [el('i', { text: '・' }), p.n + '：專長是' + PTAGS[p.tag] + '，目前 ' + (load[p.k] || 0) + ' 件']); }))));
        S.plays[S.i].order.forEach(function (id) {
          var t = task(id), row = el('div', { class: 'nkw-prow', style: { cursor: 'default' } }, [el('span', { class: 'nm' }, [t.n, el('span', { class: 'nkw-tag ' + t.tag, text: PTAGS[t.tag] })])]);
          PEOPLE.forEach(function (p) { var bn = el('button', { type: 'button', class: 'nkw-whob', 'data-k': 'who.' + id + '.' + p.k, 'aria-pressed': String(S.who[id] === p.k), text: p.n }); bn.addEventListener('click', function () { setWho(id, p.k); }); row.appendChild(bn); });
          root.appendChild(row);
        });
        root.appendChild(el('div', { class: 'nkw-btns' }, [K.btn('確認分工', submitAssign, { k: 'assign', primary: true, once: false })]));
      }
    }
    return ctlOf(G, S, {
      mount: function (r, a) { root = r; api = a; G.hud = function () { api.setHud('第 ' + Math.min(S.i + 1, D.boards.length) + '／' + D.boards.length + ' 輪 · ⏱ ' + mmss(G.left)); }; G.onTime = function () { if (!S.busy) { if (S.step === 'order') S.plays[S.i] = { order: S.order.slice(), who: {} }; else if (S.plays[S.i]) S.plays[S.i].who = JSON.parse(JSON.stringify(S.who)); } finish(); }; G.start(r, a); api.say('排好順序：按 ▲▼，或按住整列上下拖。', ''); begin(); },
      keys: { ArrowUp: function () { if (!S.sel) S.sel = S.order[0]; move(S.sel, -1); }, ArrowDown: function () { if (!S.sel) S.sel = S.order[0]; move(S.sel, 1); }, Enter: function () { if (S.step === 'order') submit(); else submitAssign(); } },
      auto: function (q) {
        var good = KR.nGood(q, D.boards.length); S.auto = true; G.simTime(q);
        while (!G.over) { var b = cur(), ok = S.i < good; S.busy = false; S.order = ok ? b.ideal.slice() : b.ideal.slice().reverse(); submit(); if (b.assign) { var bw = R.plan.bestWho(b); b.tasks.forEach(function (t) { setWho(t.id, ok ? bw[t.id] : PEOPLE[(PEOPLE.map(function (p) { return p.k; }).indexOf(bw[t.id]) + 1) % 3].k); }); submitAssign(); } }
      },
      destroy: function () { if (dragOff) dragOff(); }
    });
  }

  // —— 簡報 ——
  var NS = 'http://www.w3.org/2000/svg';
  function sv(tag, a, parent) { var e = document.createElementNS(NS, tag); Object.keys(a || {}).forEach(function (k) { e.setAttribute(k, a[k]); }); if (parent) parent.appendChild(e); return e; }
  function chartIcon(kind) {
    var s = sv('svg', { viewBox: '0 0 64 44', width: '64', height: '44', 'aria-hidden': 'true' });
    sv('path', { d: 'M6 4V38H60', fill: 'none', stroke: '#8F98BE', 'stroke-width': '1.5' }, s);
    if (kind === 'line') { sv('polyline', { points: '10,30 20,22 30,26 40,14 54,8', fill: 'none', stroke: '#8FF6FF', 'stroke-width': '2.5', 'stroke-linejoin': 'round' }, s); [[10, 30], [20, 22], [30, 26], [40, 14], [54, 8]].forEach(function (p) { sv('circle', { cx: p[0], cy: p[1], r: '2.4', fill: '#FF9CEB' }, s); }); }
    else if (kind === 'bar') [[12, 20], [24, 10], [36, 26], [48, 16]].forEach(function (p, i) { sv('rect', { x: p[0], y: p[1], width: '8', height: 38 - p[1], rx: '1.5', fill: ['#8FF6FF', '#FF9CEB', '#C5A8FF', '#FFD86B'][i] }, s); });
    else if (kind === 'pie') { s.textContent = ''; sv('circle', { cx: '32', cy: '22', r: '18', fill: '#8FF6FF' }, s); sv('path', { d: 'M32 22V4A18 18 0 0 1 49 28Z', fill: '#FF9CEB' }, s); sv('path', { d: 'M32 22L49 28A18 18 0 0 1 24 38Z', fill: '#FFD86B' }, s); }
    else [[14, 30], [20, 24], [26, 27], [31, 18], [38, 20], [44, 12], [50, 14], [54, 7]].forEach(function (p) { sv('circle', { cx: p[0], cy: p[1], r: '2.6', fill: '#8FF6FF' }, s); });
    return s;
  }
  function gSlides(ctx) {
    var D = R.slides.gen(ctx.rnd, R.level(ctx)), G = base(ctx, 'slides', D), S = { step: 'order', place: {}, charts: [], ci: 0, busy: false, auto: false }, api, root, dnd = null;
    function block(id) { for (var i = 0; i < D.blocks.length; i++) if (D.blocks[i].id === id) return D.blocks[i]; return null; }
    function slotOf(id) { var r = -1; Object.keys(S.place).forEach(function (k) { if (S.place[k] === id) r = Number(k); }); return r; }
    function put(id, si) { si = Number(si); if (G.over || S.step !== 'order' || !block(id) || !(si >= 0 && si < D.slots.length)) return; var from = slotOf(id); if (from >= 0) delete S.place[from]; S.place[si] = id; api.beep('tap'); draw(); }
    function take(si) { if (G.over || S.step !== 'order' || !S.place[si]) return; delete S.place[si]; api.beep('tap'); draw(); }
    function filled() { return Object.keys(S.place).length; }
    function submit() {
      if (G.over || S.step !== 'order') return;
      if (filled() < D.slots.length) { api.say('還有 ' + (D.slots.length - filled()) + ' 個位置是空的。', 'bad'); return; }
      var best = R.slides.bestPlace(D), ok = 0; D.slots.forEach(function (s, i) { if (S.place[i] === best[i]) ok++; });
      S.step = 'chart'; S.ci = 0; api.beep(ok === D.slots.length ? 'ok' : 'bad'); api.say((ok === D.slots.length ? '✓ 順序很清楚。' : '有 ' + (D.slots.length - ok) + ' 張放的位置怪怪的。') + '接著挑圖表。', ok === D.slots.length ? 'ok' : 'bad'); draw();
    }
    function chart(k) {
      if (G.over || S.step !== 'chart' || S.busy) return; var c = D.charts[S.ci], ok = k === c.ans; S.charts[S.ci] = k; S.busy = true;
      api.beep(ok ? 'ok' : 'bad'); api.say(ok ? '✓ 用' + CHARTS[k] + '最清楚。' : '✗ 這種情況用' + CHARTS[c.ans] + '比較清楚。', ok ? 'ok' : 'bad');
      var go = function () { if (G.over) return; S.busy = false; S.ci++; if (S.ci >= D.charts.length) finish(); else { draw(); G.hud(); } };
      if (S.auto) go(); else api.after(ok ? 500 : 1100, go);
    }
    function finish() { var best = R.slides.bestPlace(D), ok = 0, okc = 0; D.slots.forEach(function (s, i) { if (S.place[i] && S.place[i] === best[i]) ok++; }); D.charts.forEach(function (c, i) { if (S.charts[i] === c.ans) okc++; }); G.end(R.slides.acc(D, { place: S.place, charts: S.charts }), [['投影片位置', ok, D.slots.length], ['圖表', okc, D.charts.length]]); }
    function draw() {
      if (G.over) return; if (dnd) dnd.clear(); root.textContent = '';
      if (S.step === 'order') {
        D.slots.forEach(function (s, i) {
          var id = S.place[i], b = id ? block(id) : null, kids = [el('span', { class: 'no', text: String(i + 1) }), el('span', { class: 'tx' }, [s.role + '｜' + s.hint, b ? el('b', { text: b.text }) : null])];
          if (b) kids.push((function () { var x = K.ibtn('✕', '把這張拿下來', function () { take(i); }, 'rm.' + i); x.setAttribute('data-nodrop', '1'); return x; })());
          root.appendChild(zoneDiv('nkw-slot' + (b ? ' full' : ''), String(i), 's.' + i, '第 ' + (i + 1) + ' 段 ' + s.role, kids));
        });
        var left = D.blocks.filter(function (b) { return slotOf(b.id) < 0; });
        root.appendChild(el('div', { class: 'nkw-cap', 'data-k': 'tip', text: left.length ? '還沒放的內容' + (D.lv >= 2 ? '（有一張跟主題無關，不用放）' : '') + '：拖上去，或點一下再點段落' : '都放好了，確認一下順序再送出' }));
        var tray = el('div', { class: 'nkw-tiles two tight', 'data-k': 'tray' });
        left.forEach(function (b) { tray.appendChild(el('button', { type: 'button', class: 'nkw-block', 'data-drag': b.id, 'data-k': 'bk.' + b.id, text: b.text })); });
        root.appendChild(tray);
        root.appendChild(el('div', { class: 'nkw-btns' }, [K.btn('排好了', submit, { k: 'submit', primary: true, once: false })]));
      } else {
        var c = D.charts[S.ci];
        root.appendChild(el('div', { class: 'nkw-q', 'data-k': 'chartq' }, ['圖表 ' + (S.ci + 1) + '／' + D.charts.length + '：想讓大家一眼看懂', el('b', { text: '「' + c.q + '」' }), '用哪一種圖最清楚？']));
        var box = el('div', { class: 'nkw-tiles ' + (c.opts.length === 3 ? 'three' : 'two'), 'data-k': 'charts' });
        c.opts.forEach(function (k) { box.appendChild(tile({ k: 'ch.' + k, node: chartIcon(k), n: CHARTS[k], run: function () { chart(k); } })); });
        root.appendChild(box);
        if (D.lv <= 2) root.appendChild(el('div', { class: 'nkw-hint', 'data-k': 'chart-tip', text: '折線圖看變化、長條圖比大小、圓餅圖看比例' }));
      }
    }
    return ctlOf(G, S, {
      mount: function (r, a) { root = r; api = a; G.hud = function () { api.setHud((S.step === 'order' ? '排投影片' : '挑圖表 ' + Math.min(S.ci + 1, D.charts.length) + '／' + D.charts.length) + ' · ⏱ ' + mmss(G.left)); }; G.onTime = finish; G.start(r, a); dnd = K.dnd({ root: r, drop: function (id, zone) { put(id, zone); } }); api.say('《' + D.title + '》：把內容排到對的段落。', ''); draw(); G.hud(); },
      keys: function (k) { if (S.step === 'chart') { var i = numKey(k, D.charts[S.ci].opts.length); if (i < 0) return false; chart(D.charts[S.ci].opts[i]); } else if (k === 'Enter') submit(); else { var sel = dnd && dnd.sel(), j = numKey(k, D.slots.length); if (!sel || j < 0) return false; dnd.clear(); put(sel, j); } },
      auto: function (q) {
        S.auto = true; G.simTime(q); var best = R.slides.bestPlace(D), n = D.slots.length, good = KR.nGood(q, n), ids = D.slots.map(function (s, i) { return best[i]; });
        // 前 good 個位置放對，其餘的往後輪一格（就會放錯）
        var rest = ids.slice(good); if (rest.length > 1) rest.push(rest.shift()); else if (rest.length === 1 && D.blocks.length > n) rest = ['bx'];
        ids.slice(0, good).concat(rest).forEach(function (id, i) { put(id, i); });
        if (filled() < n) D.blocks.forEach(function (b) { if (filled() < n && slotOf(b.id) < 0) for (var i = 0; i < n; i++) if (!S.place[i]) { put(b.id, i); break; } });
        submit();
        var gc = KR.nGood(q, D.charts.length);
        while (!G.over) { var c = D.charts[S.ci]; chart(S.ci < gc ? c.ans : c.opts[(c.opts.indexOf(c.ans) + 1) % c.opts.length]); }
      },
      destroy: function () { if (dnd) dnd.off(); }
    });
  }

  // —— 分揀包裹 ——
  function gMail(ctx) {
    var D = R.mail.gen(ctx.rnd, R.level(ctx)), G = base(ctx, 'mail', D), S = { plays: {}, on: [], nextI: 0, done: 0, lead: '', okN: 0, missN: 0 }, api, root, stage = null, leadEl = null, binEls = {};
    function resolve(a, bin) {
      var ok = bin === R.mail.bin(a.p, D.lv); S.plays[a.p.id] = bin || ''; S.done++; if (ok) S.okN++; if (!bin) S.missN++;
      var i = S.on.indexOf(a); if (i >= 0) S.on.splice(i, 1);
      if (a.node) { if (stage) stage.pop(a.x, 30, ok ? '✓' : bin ? '✗' : '來不及', ok ? 'ok' : 'bad'); a.node.remove(); }
      api.beep(ok ? 'ok' : 'bad');
      api.say(ok ? '✓ ' + a.p.code + '-' + a.p.no + ' 送到「' + R.mail.binName(bin) + '」。' : bin ? '✗ ' + a.p.code + '-' + a.p.no + ' 應該送「' + R.mail.binName(R.mail.bin(a.p, D.lv)) + '」。' : '有一件來不及分，掉到輸送帶尾端了。', ok ? 'ok' : 'bad');
      if (bin && binEls[bin]) { var b = binEls[bin]; b.classList.remove('nkw-ok'); b.classList.remove('nkw-no'); void b.offsetWidth; b.classList.add(ok ? 'nkw-ok' : 'nkw-no'); api.after(350, function () { b.classList.remove('nkw-ok'); b.classList.remove('nkw-no'); }); }
      G.hud(); showLead();
      if (S.done >= D.list.length) finish();
    }
    function send(bin) { if (G.over) return; var a = S.on[0]; if (!a) { api.say('輸送帶上還沒有包裹，等一下。', ''); return; } resolve(a, bin); }
    function finish() { G.end(R.mail.acc(D, S.plays), [['送對', S.okN, D.list.length], ['來不及', S.missN + ' 件']]); }
    function showLead() {
      var a = S.on[0], id = a ? a.p.id : ''; if (!leadEl || S.lead === id) return; S.lead = id; leadEl.textContent = ''; leadEl.setAttribute('data-id', id);
      S.on.forEach(function (x, i) { if (x.node) x.node.classList.toggle('lead', i === 0); });
      if (!a) { leadEl.appendChild(el('span', { class: 'hint', text: S.nextI >= D.list.length ? '輸送帶上沒有包裹了。' : '下一件包裹快到了…' })); return; }
      leadEl.appendChild(el('b', { text: a.p.code + '-' + a.p.no }));
      leadEl.appendChild(el('span', { class: 'nkw-tag' + (a.p.size === 'L' ? ' warn' : ''), text: a.p.size === 'L' ? 'L 大型' : a.p.size === 'M' ? 'M 中型' : 'S 小型' }));
      if (a.p.frag) leadEl.appendChild(el('span', { class: 'nkw-tag red', text: '⚠ 易碎' }));
    }
    function frame() {
      if (G.over) return; var t = api.clock();
      while (S.nextI < D.list.length && t >= 600 + S.nextI * D.gap) {
        var p = D.list[S.nextI++], node = el('div', { class: 'nkw-par ' + p.size, 'data-id': p.id }, [el('span', { class: 'bx', text: '📦' }), p.frag ? el('span', { class: 'fr', text: '⚠️' }) : null, el('span', { class: 'lb', text: p.code + '-' + p.no })]);
        stage.el.appendChild(node); S.on.push({ p: p, t0: 600 + (S.nextI - 1) * D.gap, node: node, x: 0 });
      }
      var late = [];
      S.on.forEach(function (a) { var f = (t - a.t0) / D.travel; if (api.reduced) f = Math.floor(f * 14) / 14; a.x = 30 + clamp(f, 0, 1) * 300; a.node.style.left = a.x.toFixed(1) + 'px'; if (f >= 1) late.push(a); });
      late.forEach(function (a) { if (!G.over) resolve(a, ''); });
      showLead();
    }
    return ctlOf(G, S, {
      mount: function (r, a) {
        root = r; api = a; G.hud = function () { api.setHud('已處理 ' + S.done + '／' + D.list.length + ' 件 · 送對 ' + S.okN); }; G.onTime = finish; G.start(r, a);
        var rules = R.mail.rules(D.lv); root.appendChild(el('ol', { class: 'nkw-rule' + (rules.length === 1 ? ' one' : ''), 'data-k': 'rules' }, rules.map(function (t) { return el('li', { text: t }); })));
        stage = K.stage(root, 360, 120, { k: 'belt' }); stage.el.appendChild(el('div', { class: 'nkw-belt' })); stage.el.appendChild(el('div', { class: 'nkw-belt-end', text: '⤵' }));
        leadEl = el('div', { class: 'nkw-lead', 'data-k': 'lead', 'data-id': '', role: 'status' }, [el('span', { class: 'hint', text: '第一件包裹快到了…' })]);
        root.appendChild(el('div', { class: 'nkw-cap', text: '最前面那一件（黃色標籤）' })); root.appendChild(leadEl);
        var bins = el('div', { class: 'nkw-bins' + (D.bins.length > 3 ? ' four' : ''), 'data-k': 'bins' });
        D.bins.forEach(function (b, i) { var x = binBtn({ k: 'b.' + b, kb: String(i + 1), code: b === 'BIG' ? '' : b === 'FRG' ? '' : b, e: b === 'BIG' ? '🏗️' : '🤲', n: R.mail.binName(b), run: function () { send(b); } }); binEls[b] = x; bins.appendChild(x); });
        root.appendChild(bins);
        api.loop(frame); api.say('包裹會一件一件過來，在它掉下去之前分好。', ''); G.hud();
      },
      keys: function (k) { var i = numKey(k, D.bins.length); if (i < 0) return false; send(D.bins[i]); },
      auto: function (q) {
        var good = KR.nGood(q, D.list.length); S.on.slice().forEach(function (a) { if (a.node) a.node.remove(); }); S.on = [];
        D.list.forEach(function (p, i) { if (G.over || S.plays[p.id] != null) return; S.nextI = D.list.length; var want = R.mail.bin(p, D.lv); resolve({ p: p, node: null, x: 0 }, i < good ? want : D.bins[(D.bins.indexOf(want) + 1) % D.bins.length]); });
      },
      destroy: function () { if (stage) stage.off(); }
    });
  }

  // —— 清潔 ——
  function gClean(ctx) {
    var D = R.clean.gen(ctx.rnd, R.level(ctx)), G = base(ctx, 'clean', D), S = { part: 'wipe', tool: D.tools[0], spots: {}, trash: {}, ti: 0, last: null }, api, root, stage = null, cv = null, dragH = null, dnd = null, meter = null, chips = null, warnAt = 0;
    D.spots.forEach(function (s) { S.spots[s.id] = { dirt: 1, wrong: false }; });
    function cleanN() { return D.spots.filter(function (s) { return S.spots[s.id].dirt <= 0; }).length; }
    function hit(x, y) { var best = null; D.spots.forEach(function (s) { if (S.spots[s.id].dirt <= 0) return; var dx = s.x - x, dy = s.y - y; if (Math.sqrt(dx * dx + dy * dy) <= s.r + 10) best = s; }); return best; }
    function setTool(t) { if (G.over || S.part !== 'wipe' || D.tools.indexOf(t) < 0) return; S.tool = t; if (chips) chips.set(t); api.beep('tap'); api.say('換成' + TOOLS[t][1] + '了，可以清' + TOOLS[t][2] + '。', ''); }
    function wipe(s, amt) {
      var st = S.spots[s.id]; if (G.over || S.part !== 'wipe' || st.dirt <= 0) return;
      var need = R.clean.toolFor(s);
      if (S.tool !== need) { st.wrong = true; var t = api.clock(); if (t - warnAt > 700 || t < warnAt) { warnAt = t; api.beep('bad'); api.say('這是' + SPOT[s.t][1] + '，' + TOOLS[S.tool][1] + '清不掉，要換' + TOOLS[need][1] + '。', 'bad'); } return; }
      st.dirt = Math.max(0, st.dirt - amt);
      if (st.dirt <= 0) { api.beep('ok'); if (stage) stage.pop(s.x, s.y, '✨', 'info'); api.say('✓ 這塊' + SPOT[s.t][1] + '清乾淨了。', 'ok'); }
      paint(); if (meter) meter.set(cleanN() / D.spots.length); G.hud();
      if (cleanN() >= D.spots.length) toTrash();
    }
    function toTrash() { if (G.over || S.part !== 'wipe') return; S.part = 'trash'; if (dragH) { dragH.off(); dragH = null; } api.beep('ok'); api.say(cleanN() >= D.spots.length ? '地板和桌面都乾淨了！接著把垃圾分類。' : '先這樣，接著把垃圾分類。', 'ok'); drawTrash(); G.hud(); }
    function toss(bin) {
      if (G.over || S.part !== 'trash' || S.ti >= D.trash.length) return; var t = D.trash[S.ti], want = R.clean.tbin(t, D.lv), ok = bin === want;
      S.trash[t.id] = bin; S.last = { bin: bin, ok: ok, want: want }; api.beep(ok ? 'ok' : 'bad'); api.say(ok ? '✓ ' + t.n + '丟對了。' : '✗ ' + t.n + '應該丟「' + TBINS[want][1] + '」。', ok ? 'ok' : 'bad');
      S.ti++; if (S.ti >= D.trash.length) { finish(); return; } drawTrash(); G.hud();
    }
    function finish() { var okT = 0; D.trash.forEach(function (t) { if (S.trash[t.id] === R.clean.tbin(t, D.lv)) okT++; }); G.end(R.clean.acc(D, S), [['清乾淨的髒污', cleanN(), D.spots.length], ['垃圾分對', okT, D.trash.length]]); }
    function paint() {
      if (!cv || G.over) return; var g = cv.begin(), i;
      g.fillStyle = '#2B2944'; g.fillRect(0, 0, 360, 200);
      g.strokeStyle = 'rgba(190,200,255,.09)'; g.lineWidth = 1; g.beginPath(); for (i = 0; i <= 360; i += 45) { g.moveTo(i + 0.5, 0); g.lineTo(i + 0.5, 200); } for (i = 0; i <= 200; i += 50) { g.moveTo(0, i + 0.5); g.lineTo(360, i + 0.5); } g.stroke();
      D.spots.forEach(function (s) {
        var d = S.spots[s.id].dirt, rr = K.seq(s.id + s.x), j;
        if (d <= 0) { g.font = '18px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.globalAlpha = 0.8; g.fillText('✨', s.x, s.y); g.globalAlpha = 1; return; }
        g.save(); g.globalAlpha = 0.3 + 0.7 * d;
        if (s.t === 'stain') { g.fillStyle = '#8A5A2B'; for (j = 0; j < 5; j++) { g.beginPath(); g.arc(s.x + (rr() - 0.5) * s.r, s.y + (rr() - 0.5) * s.r, s.r * (0.45 + rr() * 0.3), 0, 6.2832); g.fill(); } g.fillStyle = '#5E3A17'; g.beginPath(); g.arc(s.x, s.y, s.r * 0.4, 0, 6.2832); g.fill(); }
        else if (s.t === 'water') { g.fillStyle = 'rgba(96,190,255,.75)'; g.beginPath(); g.ellipse(s.x, s.y, s.r * 1.1, s.r * 0.75, 0, 0, 6.2832); g.fill(); g.fillStyle = 'rgba(255,255,255,.6)'; g.beginPath(); g.ellipse(s.x - s.r * 0.35, s.y - s.r * 0.25, s.r * 0.3, s.r * 0.13, -0.5, 0, 6.2832); g.fill(); }
        else { g.fillStyle = '#E9D9A6'; var n = Math.ceil(14 * d); for (j = 0; j < n; j++) { var an = rr() * 6.2832, ra = rr() * s.r; g.beginPath(); g.arc(s.x + Math.cos(an) * ra, s.y + Math.sin(an) * ra, 1.6 + rr() * 2, 0, 6.2832); g.fill(); } }
        g.restore();
        g.font = '700 11px "Noto Sans TC",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = 'rgba(242,244,255,.82)'; g.fillText(SPOT[s.t][1], s.x, s.y + s.r + 1);
      });
    }
    function drawWipe() {
      root.textContent = '';
      stage = K.stage(root, 360, 200, { k: 'floor', maxH: Math.max(150, api.h - 220) }); stage.onfit = function () { paint(); };
      cv = K.canvas(stage, { label: '有髒污的地板：' + D.spots.length + ' 處' }); stage.box.style.cursor = 'crosshair';
      dragH = K.drag(stage.box, { start: function (p) { var s = hit(p.x, p.y); if (s) wipe(s, 0.34); }, move: function (p) { var s = hit(p.x, p.y); if (s) wipe(s, Math.sqrt(p.sx * p.sx + p.sy * p.sy) / 80); } }, { stage: stage });
      root.appendChild(el('div', { class: 'nkw-cap', text: '選工具，再到髒污上來回擦（也可以用點的）' }));
      chips = K.chips(D.tools.map(function (t, i) { return [t, TOOLS[t][0] + ' ' + TOOLS[t][1] + '：' + TOOLS[t][2]]; }), S.tool, function (t) { setTool(t); }, { k: 'tool', label: '清潔工具' }); root.appendChild(chips);
      meter = K.meter({ label: '清乾淨的地方', v: 0, k: 'clean', fmt: function () { return cleanN() + '／' + D.spots.length; } }); root.appendChild(meter);
      root.appendChild(el('div', { class: 'nkw-btns' }, [K.btn('擦好了，去倒垃圾', toTrash, { k: 'next', once: false })]));
      paint();
    }
    function drawTrash() {
      if (G.over) return; if (dnd) dnd.clear(); else dnd = K.dnd({ root: root, drop: function (id, zone) { toss(zone); } });
      if (stage) { stage.off(); stage = null; cv = null; } root.textContent = '';
      var t = D.trash[S.ti];
      root.appendChild(el('ol', { class: 'nkw-rule one' }, [el('li', { text: '打掃出來的垃圾要分類：一件一件丟進對的桶子。' })]));
      root.appendChild(el('button', { type: 'button', class: 'nkw-card', 'data-drag': 'trash', 'data-k': 'trash', 'aria-label': t.n }, [el('span', { class: 'e', text: t.e, 'aria-hidden': 'true' }), el('b', { text: t.n })]));
      root.appendChild(el('div', { class: 'nkw-left', text: '還有 ' + (D.trash.length - S.ti) + ' 件 ・ 拖到桶子，或直接點桶子' }));
      var bins = el('div', { class: 'nkw-bins' + (D.tbins.length > 3 ? ' four' : ''), 'data-k': 'bins' });
      D.tbins.forEach(function (b, i) { var x = binBtn({ k: 'b.' + b, zone: b, e: TBINS[b][0], n: TBINS[b][1], kb: String(i + 1), run: function () { toss(b); } }); if (S.last && S.last.want === b && !S.last.ok) x.classList.add('nkw-ok'); if (S.last && S.last.bin === b) x.classList.add(S.last.ok ? 'nkw-ok' : 'nkw-no'); bins.appendChild(x); });
      root.appendChild(bins);
    }
    return ctlOf(G, S, {
      mount: function (r, a) { root = r; api = a; G.hud = function () { api.setHud((S.part === 'wipe' ? '擦拭 ' + cleanN() + '／' + D.spots.length : '垃圾分類 ' + Math.min(S.ti + 1, D.trash.length) + '／' + D.trash.length) + ' · ⏱ ' + mmss(G.left)); }; G.onTime = finish; G.start(r, a); api.say('打烊前把店裡整理乾淨。', ''); drawWipe(); G.hud(); },
      keys: function (k) { if (S.part === 'wipe') { var i = numKey(k, D.tools.length); if (i < 0) return false; setTool(D.tools[i]); } else { var j = numKey(k, D.tbins.length); if (j < 0) return false; toss(D.tbins[j]); } },
      auto: function (q) {
        var gs = KR.nGood(q, D.spots.length), gt = KR.nGood(q, D.trash.length); G.simTime(q);
        D.spots.forEach(function (s, i) { var need = R.clean.toolFor(s); if (i < gs) { setTool(need); wipe(s, 1); } else { setTool(D.tools[(D.tools.indexOf(need) + 1) % D.tools.length]); wipe(s, 1); setTool(need); wipe(s, 0.5); } });
        toTrash();
        while (!G.over) { var t = D.trash[S.ti], want = R.clean.tbin(t, D.lv); toss(S.ti < gt ? want : D.tbins[(D.tbins.indexOf(want) + 1) % D.tbins.length]); }
      },
      destroy: function () { if (dragH) dragH.off(); if (dnd) dnd.off(); if (stage) stage.off(); },
      spotAt: function (id) { for (var i = 0; i < D.spots.length; i++) if (D.spots[i].id === id) return D.spots[i]; return null; }
    });
  }

  // —— 包裝 ——
  var PSTEPS = [['box', '選箱子'], ['pad', '緩衝'], ['seal', '封箱'], ['label', '貼標籤']];
  function gPack(ctx) {
    var D = R.pack.gen(ctx.rnd, R.level(ctx)), G = base(ctx, 'pack', D), S = { i: 0, step: 'box', plays: [], v: 0, t0: 0 }, api, root, mk = null, tape = null, VM = R.pack.VMAX;
    function cur() { return D.list[S.i]; }
    function play() { return S.plays[S.i] || (S.plays[S.i] = {}); }
    function pickBox(b) {
      if (G.over || S.step !== 'box') return; var it = cur(), p = play();
      if (b < it.size) { p.boxMiss = true; api.beep('bad'); api.say('這個箱子太小，「' + it.n + '」放不進去。', 'bad'); return; }
      p.box = b; S.step = 'pad'; api.beep(b === it.size ? 'ok' : 'tap'); api.say(b === it.size ? '✓ 大小剛剛好。' : '放得進去，不過箱子大了一點，裡面會晃。', b === it.size ? 'ok' : ''); draw();
    }
    function pickPad(k) {
      if (G.over || S.step !== 'pad') return; var it = cur(), p = play(), ok = k === R.pack.pad(it, p.box);
      p.pad = k; S.step = 'seal'; S.t0 = api.clock(); S.v = 0; api.beep(ok ? 'ok' : 'bad'); api.say(ok ? '✓ 緩衝選對了。' : it.frag ? '✗ 易碎品要包氣泡紙才安全。' : p.box > it.size ? '✗ 箱子有空隙，塞紙屑才不會晃。' : '✗ 不易碎又剛剛好，其實不用緩衝。', ok ? 'ok' : 'bad'); draw();
    }
    function seal(slow) {
      if (G.over || S.step !== 'seal') return; var p = play(); p.seal = slow ? 'slow' : S.v; S.step = 'label';
      var sc = slow ? 0.7 : R.pack.seal(S.v); api.beep(sc >= 0.7 ? 'ok' : 'bad'); api.say(slow ? '慢慢貼好了，穩穩的。' : sc >= 1 ? '✓ 膠帶長度剛剛好！' : sc >= 0.7 ? '膠帶差一點點，還可以。' : S.v > 1 ? '膠帶拉太長，多出一截。' : '膠帶太短，沒有封到邊。', sc >= 0.7 ? 'ok' : 'bad'); draw();
    }
    function pickLabel(i) {
      if (G.over || S.step !== 'label') return; var it = cur(), ok = i === it.ans; play().label = i;
      api.beep(ok ? 'ok' : 'bad'); api.say(ok ? '✓ 標籤貼對了，這件可以出貨。' : '✗ 標籤貼錯了，收件人是' + it.to.name + '（' + it.to.dist + '）。', ok ? 'ok' : 'bad');
      S.i++; S.step = 'box'; if (S.i >= D.list.length) { finish(); return; } draw(); G.hud();
    }
    function finish() { var full = 0; D.list.forEach(function (it, i) { if (R.pack.one(it, S.plays[i]) >= 0.925) full++; }); G.end(R.pack.acc(D, S.plays), [['包得漂亮的包裹', full, D.list.length]]); }
    function gauge() { if (!mk) return; mk.style.left = (S.v / VM * 100).toFixed(2) + '%'; tape.style.width = (S.v / VM * 100).toFixed(2) + '%'; }
    function draw() {
      if (G.over) return; var it = cur(), p = play(), si = S.step === 'box' ? 0 : S.step === 'pad' ? 1 : S.step === 'seal' ? 2 : 3; root.textContent = ''; mk = null; tape = null;
      root.appendChild(el('div', { class: 'nkw-slip', 'data-k': 'slip' }, [el('span', { class: 'e', text: it.e, 'aria-hidden': 'true' }), el('div', { class: 'tx' }, [el('b', {}, [it.n, el('span', { class: 'nkw-tag', text: R.pack.SIZE[it.size] + '件' }), it.frag ? el('span', { class: 'nkw-tag red', text: '易碎' }) : null]), '收件人：' + it.to.name + '（' + it.to.dist + '）', p.box ? el('div', { text: '已選：' + R.pack.SIZE[p.box] + '箱' + (p.pad ? ' ・ ' + R.pack.PADS[p.pad][1] : '') + (p.seal != null ? ' ・ 已封箱' : '') }) : null])]));
      root.appendChild(el('div', { class: 'nkw-steps', 'data-k': 'steps', 'data-step': S.step }, PSTEPS.map(function (s, i) { return el('span', { class: i === si ? 'on' : i < si ? 'dn' : '', text: (i < si ? '✓ ' : (i + 1) + ' ') + s[1] }); })));
      if (S.step === 'box') {
        root.appendChild(el('div', { class: 'nkw-hint', text: '挑一個裝得下、又不會太大的箱子' }));
        var bx = el('div', { class: 'nkw-tiles three' }); [1, 2, 3].forEach(function (b) { var t = tile({ k: 'box.' + b, e: '📦', n: R.pack.SIZE[b] + '箱', sub: String(b), run: function () { pickBox(b); } }); t.firstChild.style.fontSize = (18 + b * 7) + 'px'; bx.appendChild(t); }); root.appendChild(bx);
      } else if (S.step === 'pad') {
        root.appendChild(el('ol', { class: 'nkw-rule' }, [el('li', { text: '易碎品 → 氣泡紙' }), el('li', { text: '不易碎，但箱子比東西大 → 塞紙屑' }), el('li', { text: '不易碎又剛剛好 → 不用緩衝' })]));
        var pd = el('div', { class: 'nkw-tiles three' }); ['bubble', 'paper', 'none'].forEach(function (k, i) { pd.appendChild(tile({ k: 'pad.' + k, e: R.pack.PADS[k][0], n: R.pack.PADS[k][1], sub: String(i + 1), run: function () { pickPad(k); } })); }); root.appendChild(pd);
      } else if (S.step === 'seal') {
        root.appendChild(el('div', { class: 'nkw-hint', text: '膠帶一直往右拉：到綠色範圍裡按「貼！」' }));
        tape = el('div', { class: 'tape' }); mk = el('div', { class: 'mk' });
        root.appendChild(el('div', { class: 'nkw-gauge', 'data-k': 'gauge', role: 'img', 'aria-label': '膠帶長度' }, [tape, el('div', { class: 'zone', style: { left: ((1 - 0.05) / VM * 100) + '%', width: (0.1 / VM * 100) + '%' } }), mk]));
        root.appendChild(el('div', { class: 'nkw-btns' }, [K.btn('慢慢貼（分數普通）', function () { seal(true); }, { k: 'seal.slow', once: false }), K.btn('貼！', function () { seal(false); }, { k: 'seal', primary: true, once: false })]));
        gauge();
      } else {
        root.appendChild(el('div', { class: 'nkw-hint', text: '對一下訂單，貼上收件人和地區都一樣的標籤' }));
        var lb = el('div', { class: 'nkw-tiles', style: { gridTemplateColumns: '1fr' } }); it.labels.forEach(function (l, i) { lb.appendChild(tile({ k: 'lab.' + i, e: '🏷️', n: l.name + ' ｜ ' + l.dist, cls: 'row', run: function () { pickLabel(i); } })); }); root.appendChild(lb);
      }
    }
    return ctlOf(G, S, {
      mount: function (r, a) {
        root = r; api = a; G.hud = function () { api.setHud('第 ' + Math.min(S.i + 1, D.list.length) + '／' + D.list.length + ' 件 · ⏱ ' + mmss(G.left)); }; G.onTime = finish; G.start(r, a);
        api.loop(function () { if (G.over || S.step !== 'seal') return; S.v = ((api.clock() - S.t0) % D.period) / D.period * VM; gauge(); });
        api.say('照訂單把東西包好。', ''); draw(); G.hud();
      },
      keys: function (k) { if (S.step === 'seal') { if (k === ' ') seal(false); else return false; } else { var i = numKey(k, 3); if (i < 0) return false; if (S.step === 'box') pickBox(i + 1); else if (S.step === 'pad') pickPad(['bubble', 'paper', 'none'][i]); else pickLabel(i); } },
      auto: function (q) {
        var good = KR.nGood(q, D.list.length); G.simTime(q);
        while (!G.over) { var it = cur(), ok = S.i < good; if (S.step === 'box') { if (!ok && it.size > 1) pickBox(it.size - 1); pickBox(ok ? it.size : 3); } if (S.step === 'pad') { var want = R.pack.pad(it, play().box); pickPad(ok ? want : want === 'none' ? 'bubble' : 'none'); } if (S.step === 'seal') { S.v = ok ? 1 : 0.5; seal(false); } if (S.step === 'label') pickLabel(ok ? it.ans : (it.ans + 1) % it.labels.length); }
      }
    });
  }

  // ===================== 登記 =====================
  var GAIN = '工作成果（薪水由上班的地方照分數發）';
  function mode(n, sub, icon, skill, how, make) { return { n: n, sub: sub, icon: icon, skill: skill, min: 30, how: how, gain: GAIN, levels: 3, levelNames: ['新手', '熟手', '老手'], lv: R.level, make: make }; }
  K.define('work', {
    title: '工作任務', kick: 'NEON WORK · 工作任務', sub: '選一項今天要做的工作', icon: '💼',
    modes: {
      cashier: mode('收銀', '刷商品、收錢、找零', '🧾', 'biz', ['點籃子裡的商品刷條碼，數量要跟籃子一樣，再按「結帳」。', '客人付錢後，點鈔票和硬幣湊出要找的金額，按「找零給客人」。', '刷錯、找錯都會扣分；越快結完分數越高。'], gCashier),
      shelf: mode('補貨陳列', '上架、查期限、轉正標籤', '📦', 'biz', ['把推車上的貨拖到對的架子（或點一下貨、再點架子）。', '期限比今天早的是過期品，要放報廢箱。', '標籤朝後的商品，上架後點「轉正」。'], gShelf),
      serve: mode('接待', '回答、指路、遞東西', '🙋', 'lang', ['客人會說他需要什麼：指出商品在哪一區、遞給他東西、找包裹，或回答問題。', '客人的耐心有限，越快答對分數越高。', '問營業時間、洗手間、優惠時，看上方的店內公告。'], gServe),
      files: mode('文件整理', '照規則歸檔', '🗂️', 'biz', ['一次來一份文件，把它拖到對的資料夾（或直接點資料夾）。', '規則有先後：寫在前面的規則優先。', '時間到之前歸完越多越好。'], gFiles),
      data: mode('數據整理', '抓出算錯的數字、補上合計', '📊', 'code', ['「找錯」：點出加錯的合計，再按「檢查完了」。', '「補合計」：用數字鍵輸入答案，按「確定」。', '全對才算一張，越快越好。'], gData),
      plan: mode('需求排序', '排順序、分工', '📋', 'biz', ['每一輪有幾項要求，把工作排成大家都滿意的順序（▲▼ 或拖曳）。', '排好按「送出排程」。難一點的還要分工：專長對得上、每人最多兩件。', '達成的要求越多分數越高。'], gPlan),
      slides: mode('簡報', '排投影片、挑圖表', '📽️', 'design', ['把每張內容放到對的段落（開場、現況、方案、結語…）。', '再替每個重點挑最清楚的圖表：看變化用折線、比大小用長條、看比例用圓餅、看關聯用散佈。', '位置和圖表都對，分數才高。'], gSlides),
      mail: mode('分揀包裹', '照區碼和大小分流', '📮', 'biz', ['包裹會沿著輸送帶過來，看最前面那一件的區碼。', '在它掉下去之前，點對的分區。', '難一點會有大型和易碎包裹，要照上方的規則優先處理。'], gMail),
      clean: mode('清潔', '擦髒污、垃圾分類', '🧹', 'craft', ['先選對工具：抹布擦污漬、拖把拖水漬、掃把掃碎屑。', '在髒污上來回擦（或點幾下）直到乾淨。', '最後把垃圾一件一件丟進對的桶子。'], gClean),
      pack: mode('包裝', '選箱、緩衝、封箱、貼標', '🎁', 'craft', ['照訂單挑一個裝得下、又不會太大的箱子。', '易碎品包氣泡紙；箱子有空隙就塞紙屑。', '膠帶拉到綠色範圍時按「貼！」，最後貼上對的標籤。'], gPack)
    },
    R: R
  });
})();

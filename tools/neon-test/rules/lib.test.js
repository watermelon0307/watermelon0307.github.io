/* NeonLib（os/neon/lib.js）的規則測試：node tools/neon-test/rules.js lib
   範圍：圖鑑（新舊判斷、分類、稀有度、分片、放滿）、作品（上限 30、資料 1,500 字元、改名、刪除、id 不重用）、
   人生紀錄（只記一次、上限 300）、相簿（上限 200、縮圖）、計數器；每個 store 的大小；重新整理與開新人生；
   四個畫面（用真的 NeonUI 畫在假 DOM 上）：分類、改名、刪除都真的改到存檔。 */
'use strict';

module.exports = async function (t) {
  const j = (v) => JSON.parse(JSON.stringify(v));
  const mk = (o) => t.world(Object.assign({ files: ['os/neon/lib.js'] }, o));
  const extLen = (w, id) => { const v = w.H.ext(id); return v === undefined ? 0 : JSON.stringify(v).length; };
  const allExt = (w) => Object.keys(w.state.ext || {}).filter((id) => id !== 'world');   // world 是 NeonWorld 自己的帳本，不算 lib 的

  // ---------------------------------------------------------------- 原始碼與登記
  t.section('原始碼與登記');
  t.lint('os/neon/lib.js'); t.lint('tools/neon-test/rules/lib.test.js');
  {
    const src = t.read('os/neon/lib.js'), code = src.replace(/\/\/.*$/gm, '');
    t.ok(!/=>/.test(code), 'lib.js 不用箭頭函式（ES5 風格）');
    t.ok(!/claude|gpt|openai|anthropic|playwright/i.test(src), 'lib.js 裡沒有模型或工具的名字');
    t.ok(!/AI ?生成|人工智慧生成/.test(src), '文字裡沒有提到生成');
    t.ok(!/戀愛|曖昧|約會|心動|情人|告白/.test(src), '沒有戀愛向的文字');
    const w = mk({ coin: 500 }), L = w.L, W = w.W;
    t.ok(L && L.v === 1, 'window.NeonLib 存在');
    t.eq(j(W.sysList()), ['lib'], "用 W.sys({ id: 'lib' }) 登記");
    t.eq(j(W.ui.list()), [], '不登記合約表上的 UI 掛點（由各系統自己登記）');
    t.eq(w.mods.map((m) => m.id), ['world'], '不另外登記成本體模組');
    t.eq(allExt(w), [], '載入時不寫任何存檔');
    t.eq(w.warns.concat(w.errors), [], '載入沒有警告或錯誤');
    t.eq(['coll', 'works', 'life', 'album', 'stat'].map((k) => typeof L[k]), ['object', 'object', 'object', 'object', 'object'], '五個部分都在');
    t.eq(['coll', 'works', 'life', 'album'].map((k) => typeof L[k].open).concat([typeof L.open]), ['function', 'function', 'function', 'function', 'function'], '四個畫面與入口都有 open()');
    t.eq(j(L.CATS), ['料理', '古董', '玩偶', '飾品', '家具', '服裝', '票券', '海洋', '植物', '寵物', '郵票', '印章', '唱片', '節慶', '感官', '其他'], '圖鑑分類照合約');
    t.eq(j(L.RARES), ['普通', '精緻', '稀有', '特殊', '季節限定', '活動限定'], '稀有度照合約');
    t.eq(Object.keys(j(L.KINDS)), 'song garment painting pixel nail bracelet bouquet photo recipe design game product magazine sticker itabag plush perfume jewelry sand bonsai script stage'.split(' '), '作品種類照合約');
    t.eq(j(L.LIFE), ['住所', '工作', '學業', '創作', '旅行', '朋友', '城市', '節慶', '成就'], '人生紀錄種類照合約');
    const w0 = t.fake.makeWorld(); w0.load('os/neon/lib.js');
    t.eq(typeof w0.window.NeonLib, 'undefined', '沒有 NeonWorld 時 lib.js 什麼都不做、也不丟錯');
  }

  // ---------------------------------------------------------------- 圖鑑
  t.section('圖鑑：coll');
  {
    const w = mk({ day: 4, coin: 500 }), L = w.L, W = w.W, C = L.coll;
    const ev = []; W.on('coll', function (d) { ev.push(j(d)); });
    t.eq([C.count(), j(C.list()), C.has('x.a')], [0, [], false], '一開始是空的');
    t.eq(C.add('core.plush.bear', { n: '霓虹小熊', cat: '玩偶', rare: '稀有', from: '虹光百貨', story: '限量一百隻，耳朵上有編號。' }), true, '第一次收集：是新的');
    t.eq(ev, [{ id: 'core.plush.bear', n: '霓虹小熊', cat: '玩偶', rare: '稀有' }], "發 'coll' 事件");
    t.eq(C.add('core.plush.bear', { n: '改名的小熊', cat: '古董' }), false, '已經有了：不是新的');
    t.eq([C.err, ev.length], ['', 1], '重複收集不算錯誤，也不再發事件');
    t.eq(j(C.get('core.plush.bear')), { id: 'core.plush.bear', n: '霓虹小熊', cat: '玩偶', rare: '稀有', day: 4, from: '虹光百貨', story: '限量一百隻，耳朵上有編號。' }, 'get：保留第一次的資料與取得日');
    t.eq(C.has('core.plush.bear'), true, 'has');
    t.eq(C.get('nope'), null, 'get 沒有的是 null');
    t.eq(C.add('sea.shell.1', { n: '櫻色貝殼' }), true, '只給名稱也可以');
    t.eq([j(C.get('sea.shell.1')).cat, j(C.get('sea.shell.1')).rare], ['其他', '普通'], '沒給分類是「其他」、沒給稀有度是「普通」');
    t.eq(C.add('sea.shell.2', { n: '怪分類', cat: '不存在', rare: '傳說' }), true, '不認得的分類與稀有度');
    t.eq([j(C.get('sea.shell.2')).cat, j(C.get('sea.shell.2')).rare], ['其他', '普通'], '不認得的當成「其他」「普通」');
    [['', { n: '沒代號' }], ['bad id', { n: '有空白' }], ['x.a', {}], ['x.a', { n: '   ' }], ['x.a', null], [null, { n: 'x' }], ['x'.repeat(49), { n: '太長' }]].forEach((c, i) => {
      t.eq([C.add(c[0], c[1]), C.err], [false, '圖鑑資料不對'], '資料不對的不收（' + i + '）');
    });
    t.eq(C.count(), 3, '資料不對的沒有進圖鑑');
    C.add('x.long', { n: '名'.repeat(40), from: '地'.repeat(40), story: '故'.repeat(300), cat: '料理' });
    const lg = j(C.get('x.long'));
    t.eq([lg.n.length, lg.from.length, lg.story.length], [24, 16, 100], '名稱 24 字、地點 16 字、故事 100 字以內');
    w.nextDay(); C.add('alley.food.1', { n: '蔥油餅', cat: '料理', rare: '精緻' });
    t.eq(j(C.list()).map((c) => [c.id, c.day]), [['core.plush.bear', 4], ['sea.shell.1', 4], ['sea.shell.2', 4], ['x.long', 4], ['alley.food.1', 5]], 'list：照取得的先後');
    t.eq(j(C.list('料理')).map((c) => c.id), ['x.long', 'alley.food.1'], 'list(分類)');
    t.eq([C.count(), C.count('料理'), C.count('古董')], [5, 2, 0], 'count');
    t.eq(allExt(w), ['lib.coll'], '只寫到 lib.coll');

    const w2 = w.reload();
    t.eq([w2.L.coll.count(), w2.L.coll.has('alley.food.1'), j(w2.L.coll.get('core.plush.bear')).rare], [5, true, '稀有'], '重新整理後圖鑑還在');
    t.eq(w2.L.coll.add('core.plush.bear', { n: '霓虹小熊' }), false, '重新整理後一樣認得已經有的');
    w2.newLife();
    t.eq([w2.L.coll.count(), w2.L.coll.has('core.plush.bear')], [0, false], '開新人生：圖鑑清空');
    t.eq(w2.L.coll.add('core.plush.bear', { n: '霓虹小熊' }), true, '新人生可以重新收集');

    const wt = mk({ scr: 'title' });
    t.eq([wt.L.coll.add('x.a', { n: '標題畫面' }), wt.L.coll.err], [false, '還沒進城'], '還沒進城不能收集');
  }
  {
    // 分片與放滿
    const w = mk({ coin: 500 }), C = w.L.coll;
    const meta = (i) => ({ n: '收藏品第' + String(i).padStart(4, '0') + '號', cat: '郵票', rare: '特殊', from: '郵政總局紀念櫃檯', story: '這是一段剛好很長的物品故事，用來把圖鑑的每一片都塞到接近上限，看看會不會超過。'.repeat(3) });
    let added = 0, i = 0, firstFail = -1;
    const t0 = Date.now();
    for (; i < 1400; i++) { if (C.add('stamp.series.' + String(i).padStart(4, '0') + '.' + 'x'.repeat(28), meta(i))) added++; else { firstFail = i; break; } }
    t.ok(firstFail > 0, '放得夠多之後會放滿（第 ' + firstFail + ' 件開始放不下）');
    t.eq(C.err, '圖鑑已經放滿了', '放滿的原因寫在 coll.err');
    t.ok(added >= 700, '最大尺寸的項目至少放得下 700 件（實際 ' + added + ' 件，' + (Date.now() - t0) + ' 毫秒）');
    const ids = ['lib.coll', 'lib.coll1', 'lib.coll2', 'lib.coll3', 'lib.coll4', 'lib.coll5'];
    t.eq(allExt(w).sort(), ids.slice().sort(), '分成六片');
    const sizes = ids.map((id) => extLen(w, id));
    t.ok(sizes.every((n) => n > 25000 && n <= 30000), '每一片都在 30,000 字元以內：' + sizes.join('、'));
    t.eq(C.count(), added, 'count 跨分片');
    t.eq([C.has('stamp.series.0000.' + 'x'.repeat(28)), C.has('stamp.series.' + String(added - 1).padStart(4, '0') + '.' + 'x'.repeat(28)), C.has('stamp.series.' + String(firstFail).padStart(4, '0') + '.' + 'x'.repeat(28))], [true, true, false], 'has 跨分片；放不下的那件沒有進去');
    t.eq(j(C.list()).length, added, 'list 跨分片');
    t.eq(C.add('stamp.series.0005.' + 'x'.repeat(28), meta(5)), false, '放滿之後已經有的還是回傳 false');
    t.eq(C.err, '', '已經有的不算錯誤');
    t.eq(C.add('tiny.1', { n: '小東西' }), true, '小一點的項目還塞得進剩下的空位');
    const w2 = w.reload();
    t.eq(w2.L.coll.count(), added + 1, '重新整理後全部都在');
    t.eq(w2.warns.filter((x) => /太大/.test(x)), [], '沒有任何一次存檔因為太大被拒絕');
  }

  // ---------------------------------------------------------------- 作品
  t.section('作品：works');
  {
    const w = mk({ day: 2, coin: 500 }), L = w.L, W = w.W, K = L.works;
    const ev = []; W.on('make', function (d) { ev.push(j(d)); }); W.on('lib.del', function (d) { ev.push(['del', j(d)]); });
    t.eq([K.count(), j(K.list()), K.get('song.1')], [0, [], null], '一開始沒有作品');
    const id = K.add('song', { n: '雨夜的霓虹', data: { bpm: 96, key: 'Am', notes: [[0, 60, 2], [2, 64, 2]] }, score: 87.6, where: 'Aurora 錄音室' });
    t.eq(id, 'song.1', 'add 回傳作品 id（種類.流水號）');
    t.eq(ev, [{ kind: 'song', id: 'song.1', n: '雨夜的霓虹' }], "發 'make' 事件");
    t.eq(j(K.get(id)), { id: 'song.1', kind: 'song', n: '雨夜的霓虹', data: { bpm: 96, key: 'Am', notes: [[0, 60, 2], [2, 64, 2]] }, score: 88, where: 'Aurora 錄音室', day: 2 }, 'get：分數四捨五入成整數');
    const got = K.get(id); got.data.bpm = 1; got.n = '偷改';
    t.eq([K.get(id).data.bpm, K.get(id).n], [96, '雨夜的霓虹'], 'get 給的是副本（改它不會動到存檔）');
    t.eq(K.add('song', {}), 'song.2', '什麼都沒給也可以存');
    t.eq(j(K.get('song.2')), { id: 'song.2', kind: 'song', n: '歌曲 2', data: null, score: null, where: '', day: 2 }, '沒給名稱用「種類 流水號」，沒給分數是 null');
    t.eq([K.add('painting', { n: '畫', score: 250 }), K.get('painting.1').score, K.add('painting', { n: '畫2', score: -5 }), K.get('painting.2').score], ['painting.1', 100, 'painting.2', 0], '分數夾在 0–100');
    t.eq([K.add('nope', { n: 'x' }), K.err], [null, '不認得的作品種類'], '不認得的種類：null、原因在 works.err');
    t.eq([K.add('toString', { n: 'x' }), K.err], [null, '不認得的作品種類'], '物件內建的鍵不算種類');
    t.eq(K.add('pixel', { n: '好的', data: 'x'.repeat(1498) }), 'pixel.1', '資料 JSON 剛好 1,500 字元可以存');
    t.eq(K.err, '', '成功之後 err 清空');
    t.eq([K.add('pixel', { n: '太大', data: 'x'.repeat(1499) }), K.err], [null, '作品資料太大了（上限 1500 字元）'], '資料 JSON 超過 1,500 字元：null');
    const cyc = {}; cyc.self = cyc;
    t.eq([K.add('pixel', { n: '循環', data: cyc }), K.err], [null, '作品資料不能存'], '不能序列化的資料：null');
    t.eq(K.count('pixel'), 1, '沒存成功的不佔位置');

    // 改名、刪除
    t.eq([K.rename('song.1', '  雨夜  的霓虹（混音版）  '), K.get('song.1').n], [true, '雨夜 的霓虹（混音版）'], 'rename（頭尾空白去掉、連續空白併成一個）');
    t.eq([K.rename('song.1', ''), K.rename('song.1', '   '), K.rename('song.404', '沒有這件'), K.rename('nope.1', 'x')], [false, false, false, false], 'rename：空名字或沒有這件都是 false');
    t.eq(K.get('song.1').n, '雨夜 的霓虹（混音版）', 'rename 失敗不會改到');
    t.eq(K.rename('song.1', '名'.repeat(40)) && K.get('song.1').n.length, 24, '名字最多 24 個字');
    w.nextDay();
    K.add('song', { n: '晨間電車' });
    t.eq(j(K.list('song')).map((x) => [x.id, x.day]), [['song.3', 3], ['song.2', 2], ['song.1', 2]], 'list(種類)：新的在前');
    t.eq(j(K.list()).map((x) => x.id), ['song.3', 'song.2', 'song.1', 'painting.2', 'painting.1', 'pixel.1'], 'list()：全部種類，新的在前');
    t.eq([K.count(), K.count('song'), K.count('stage'), K.count('nope')], [6, 3, 0, 0], 'count');
    t.eq([K.del('song.2'), K.get('song.2'), K.count('song')], [true, null, 2], 'del');
    t.eq(ev[ev.length - 1], ['del', { what: 'works', kind: 'song', id: 'song.2' }], "刪除發 'lib.del'");
    t.eq([K.del('song.2'), K.del('nope.9'), K.del('')], [false, false, false], 'del 沒有的回傳 false');
    t.eq(K.add('song', { n: '新的一首' }), 'song.4', '刪掉的 id 不會再拿來用');
    t.eq(allExt(w).sort(), ['lib.w.painting', 'lib.w.pixel', 'lib.w.song'], '每一類作品各自一個 store');

    const w2 = w.reload(), K2 = w2.L.works;
    t.eq(j(K2.list('song')).map((x) => x.id), ['song.4', 'song.3', 'song.1'], '重新整理後作品還在');
    t.eq(j(K2.get('song.1')).data, { bpm: 96, key: 'Am', notes: [[0, 60, 2], [2, 64, 2]] }, '作品資料完整');
    t.eq(K2.add('song', { n: '再一首' }), 'song.5', '重新整理後流水號接著編');
    w2.newLife();
    t.eq([w2.L.works.count(), w2.L.works.add('song', { n: '新人生第一首' })], [0, 'song.1'], '開新人生：作品清空、流水號重來');
    const wt = mk({ scr: 'title' });
    t.eq([wt.L.works.add('song', { n: '標題畫面' }), wt.L.works.err], [null, '還沒進城'], '還沒進城不能存作品');
  }
  {
    // 上限 30 件、每個 store 的大小
    const w = mk({ coin: 500 }), K = w.L.works;
    const big = (i) => ({ n: '最大尺寸的作品第' + String(i).padStart(2, '0') + '號名稱加長到二十四字', data: '畫'.repeat(1498), score: 100, where: '全息設計中心創作工作室二樓' });
    const ids = []; for (let i = 1; i <= 30; i++) ids.push(K.add('painting', big(i)));
    t.eq(ids, Array.from({ length: 30 }, (x, i) => 'painting.' + (i + 1)), '同一類可以存 30 件');
    t.eq([K.full('painting'), K.full('song'), K.full('nope')], [true, false, false], 'full()');
    t.eq([K.add('painting', { n: '第 31 件' }), K.err], [null, '「畫作」已經有 30 件了，先整理舊的作品再存'], '第 31 件：null，原因寫明要先整理');
    t.eq(K.count('painting'), 30, '還是 30 件');
    const sizes = ['lib.w.painting', 'lib.w.painting.b'].map((id) => extLen(w, id));
    t.ok(sizes.every((n) => n > 0 && n < 40000), '30 件最大尺寸的作品：兩個 store 都在 40,000 字元以內（' + sizes.join('、') + '）');
    t.eq(w.warns.filter((x) => /太大/.test(x)), [], '沒有因為太大被拒絕存檔');
    t.eq(K.add('song', { n: '別的種類不受影響' }), 'song.1', '別的種類照樣可以存');
    t.eq(K.del('painting.3'), true, '刪掉一件舊的');
    t.eq([K.full('painting'), K.add('painting', big(31))], [false, 'painting.31'], '空出位置之後可以再存，號碼接著編');
    t.eq(K.del('painting.20') && K.add('painting', big(32)), 'painting.32', '刪後半的也一樣');
    t.eq(j(K.list('painting')).map((x) => x.id).slice(0, 3), ['painting.32', 'painting.31', 'painting.30'], '清單照新舊排（不管存在哪一個 store）');
    t.eq(j(K.list('painting')).length, 30, '一共 30 件');
    t.eq([K.rename('painting.31', '改名'), K.get('painting.31').n, K.rename('painting.29', '後半也能改'), K.get('painting.29').n], [true, '改名', true, '後半也能改'], '兩個 store 裡的作品都能改名');
    const w2 = w.reload();
    t.eq([w2.L.works.count('painting'), w2.L.works.get('painting.32').data.length, w2.L.works.get('painting.3')], [30, 1498, null], '重新整理後 30 件都在、資料完整');
  }

  // ---------------------------------------------------------------- 人生紀錄
  t.section('人生紀錄：life');
  {
    const w = mk({ day: 1, min: 600, coin: 500 }), L = w.L, W = w.W, F = L.life;
    const ev = []; W.on('memo', function (d) { ev.push(j(d)); });
    t.eq([F.count(), j(F.list())], [0, []], '一開始沒有紀錄');
    t.eq(F.add('住所', '搬進青禾公寓 302 室。', 'home.first'), true, '記一筆');
    t.eq(ev, [{ kind: '住所', text: '搬進青禾公寓 302 室。', day: 1 }], "發 'memo' 事件");
    t.eq(F.add('住所', '又搬一次（同一個鍵）', 'home.first'), false, 'onceKey 相同：只記第一次');
    t.eq(F.add('住所', '另一個鍵', 'home.second'), true, '不同的鍵可以記');
    t.eq(F.add('工作', '在薄荷咖啡館上了第一天班。'), true, '不給 onceKey：每次都記');
    t.eq(F.add('工作', '在薄荷咖啡館上了第一天班。'), true, '不給 onceKey：同樣的文字也可以再記');
    t.eq(F.add('不存在的種類', '走過了六個區。'), true, '不認得的種類也記得下來');
    t.eq(j(F.list())[4].kind, '城市', '不認得的種類歸在「城市」');
    t.eq([F.add('工作', ''), F.add('工作', '   '), F.add('工作', null)], [false, false, false], '沒有文字不記');
    F.add('成就', '字'.repeat(200));
    t.eq(j(F.list())[5].text.length, 60, '文字最多 60 個字');
    w.setMin(1320); w.nextDay(); F.add('旅行', '第一次到海堤。');
    t.eq(j(F.list()).map((e) => [e.day, e.hm, e.kind]), [[1, '10:00', '住所'], [1, '10:00', '住所'], [1, '10:00', '工作'], [1, '10:00', '工作'], [1, '10:00', '城市'], [1, '10:00', '成就'], [2, '07:30', '旅行']], 'list：照時間先後，有日期與時間');
    t.eq(F.count(), 7, 'count');
    const w2 = w.reload();
    t.eq([w2.L.life.count(), w2.L.life.add('住所', '重新整理後再搬', 'home.first')], [7, false], '重新整理後紀錄還在，只記一次的鍵也還記得');
    const wt = mk({ scr: 'title' });
    t.eq(wt.L.life.add('城市', '標題畫面'), false, '還沒進城不記');

    // 上限 300
    const w3 = mk({ coin: 500 }), F3 = w3.L.life;
    for (let i = 1; i <= 320; i++) F3.add(L.LIFE[i % 9], '第' + String(i).padStart(3, '0') + '件事。' + '記'.repeat(52), 'k' + i);
    const list = j(F3.list());
    t.eq([list.length, list[0].text.slice(0, 6), list[299].text.slice(0, 6)], [300, '第021件事', '第320件事'], '最多 300 則：最舊的被擠掉');
    t.eq(F3.add('城市', '被擠掉的鍵不會復活', 'k1'), false, '被擠掉的那幾則，只記一次的鍵仍然有效');
    for (let i = 321; i <= 1300; i++) F3.add('城市', '事' + i, 'k' + i);
    t.ok(extLen(w3, 'lib.life') < 40000, 'lib.life 在 40,000 字元以內（' + extLen(w3, 'lib.life') + '）');
    t.eq(w3.H.ext('lib.life').once.length, 1000, '只記一次的鍵最多留 1,000 個');
    t.eq(w3.warns.filter((x) => /太大/.test(x)), [], '沒有因為太大被拒絕存檔');
  }

  // ---------------------------------------------------------------- 相簿
  t.section('相簿：album');
  {
    const w = mk({ day: 3, min: 1200, coin: 500, dist: 'sea', loc: 0 }), L = w.L, W = w.W, A = L.album;
    const ev = []; W.on('lib.photo', function (d) { ev.push(j(d)); });
    t.eq([A.count(), j(A.list()), A.get('p1')], [0, [], null], '一開始沒有照片');
    const id = A.add({ n: '海月沙灘的黃昏', where: '海月沙灘', who: '阿澄', tone: 'dusk' });
    t.eq(id, 'p1', 'add 回傳照片 id');
    t.eq(ev, [{ id: 'p1', n: '海月沙灘的黃昏', where: '海月沙灘' }], "發 'lib.photo' 事件");
    t.eq(j(A.get('p1')), { id: 'p1', day: 3, min: 1200, hm: '20:00', n: '海月沙灘的黃昏', where: '海月沙灘', who: '阿澄', tone: 'dusk' }, 'get');
    t.eq(A.add({ n: '夜裡的摩天輪' }), 'p2', '只給名稱也可以');
    t.eq([j(A.get('p2')).tone, j(A.get('p2')).who, j(A.get('p2')).where], ['night', '', ''], '沒給色調：晚上拍的是 night');
    w.setMin(600);
    t.eq(j(A.get(A.add({ n: '白天' }))).tone, 'day', '沒給色調：白天拍的是 day');
    t.eq([A.add({}), A.err], [null, '照片要有名稱'], '沒有名稱：null');
    t.eq([A.add(null), A.add({ n: '   ' })], [null, null], '空的不收');
    t.eq(j(A.list()).map((p) => p.id), ['p3', 'p2', 'p1'], 'list：新的在前');
    const long = j(A.get(A.add({ n: '名'.repeat(50), where: '地'.repeat(50), who: '人'.repeat(50), tone: 'x'.repeat(50) })));
    t.eq([long.n.length, long.where.length, long.who.length, long.tone.length], [20, 16, 16, 10], '名稱 20 字、地點與同行 16 字、色調 10 字以內');
    t.eq([A.del('p2'), A.get('p2'), A.count()], [true, null, 3], 'del');
    t.eq([A.del('p2'), A.del('nope')], [false, false], 'del 沒有的回傳 false');
    t.eq(A.add({ n: '號碼不重用' }), 'p5', '刪掉的 id 不會再拿來用');

    // 縮圖
    const norm = (s) => s.replace(/nlbg\d+/g, 'G');
    const s1 = A.svg(A.get('p1')), s1b = A.svg(A.get('p1')), s3 = A.svg(A.get('p3'));
    t.ok(/^<svg [^>]*viewBox="0 0 120 90"/.test(s1) && /<\/svg>$/.test(s1), '縮圖是一段 inline SVG');
    t.eq(norm(s1), norm(s1b), '同一張照片每次畫出來都一樣');
    t.ok(norm(s1) !== norm(s3), '不同的照片畫出來不一樣');
    t.ok(s1 !== s1b, '每次的漸層 id 不同（同一頁放很多張不會互相蓋到）');
    t.ok(!/海月|阿澄|黃昏/.test(s1) && !/<text|<image|href|script/i.test(s1), '縮圖裡沒有玩家輸入的文字、圖片或連結');
    const bad = A.svg({ n: '<img src=x onerror=1>', where: '"><script>', tone: '"><b>' });
    t.ok(!/onerror|<script|<img|<b>/.test(bad), '奇怪的名稱與色調不會跑進 SVG 裡');
    ['dawn', 'day', 'dusk', 'night', 'neon', 'sea', 'green', 'snow', 'rain', 'warm', 'indoor'].forEach((tone) => { const s = A.svg({ n: '測試', where: '這裡', tone: tone }); t.ok(/<svg/.test(s) && s.length > 300 && s.length < 6000, '色調 ' + tone + ' 畫得出來'); });
    t.ok(/<svg/.test(A.svg()), '不給照片也畫得出來（不丟錯）');

    const w2 = w.reload();
    t.eq(j(w2.L.album.list()).map((p) => p.id), ['p5', 'p4', 'p3', 'p1'], '重新整理後照片還在');
    t.eq(w2.L.album.add({ n: '接著編號' }), 'p6', '重新整理後流水號接著編');
    w2.newLife();
    t.eq(w2.L.album.count(), 0, '開新人生：相簿清空');

    // 上限 200
    const w3 = mk({ coin: 500 }), A3 = w3.L.album;
    for (let i = 1; i <= 200; i++) A3.add({ n: '照片名稱加長到剛好二十個字第' + String(i).padStart(3, '0') + '張的', where: '海堤植物園的玻璃溫室二樓平台', who: '住在隔壁的室友與她的同事們', tone: 'greenhouse' });
    t.eq([A3.count(), A3.full()], [200, true], '最多 200 張');
    t.eq([A3.add({ n: '第 201 張' }), A3.err], [null, '相簿滿了（200 張），先刪掉幾張再拍'], '滿了：null，原因寫明要先刪（不會偷偷丟掉舊照片）');
    t.eq(A3.get('p1').n.slice(-5), '001張的', '最舊的照片還在');
    t.ok(extLen(w3, 'lib.album') < 40000, 'lib.album 在 40,000 字元以內（' + extLen(w3, 'lib.album') + '）');
    t.eq([A3.del('p7'), A3.full(), A3.add({ n: '刪一張之後可以再拍' })], [true, false, 'p201'], '刪一張之後可以再拍');
    const wt = mk({ scr: 'title' });
    t.eq([wt.L.album.add({ n: '標題畫面' }), wt.L.album.err], [null, '還沒進城'], '還沒進城不能拍');
  }

  // ---------------------------------------------------------------- 計數器
  t.section('計數器：stat');
  {
    const w = mk({ coin: 500 }), L = w.L, W = w.W, S = L.stat;
    const ev = []; W.on('stat', function (d) { ev.push(j(d)); });
    t.eq([S.get('cook.done'), j(S.all())], [0, {}], '沒記過的是 0');
    t.eq([S.inc('cook.done'), S.inc('cook.done'), S.inc('cook.done', 5), S.get('cook.done')], [1, 2, 7, 7], 'inc：預設加 1，也可以指定');
    t.eq(ev, [{ key: 'cook.done', v: 1, d: 1 }, { key: 'cook.done', v: 2, d: 1 }, { key: 'cook.done', v: 7, d: 5 }], "發 'stat' 事件");
    t.eq([S.inc('coin.net', -30), S.inc('coin.net', 2.5), S.get('coin.net')], [-30, -27.5, -27.5], '可以加負數與小數');
    t.eq([S.max('arcade.best', 60), S.max('arcade.best', 45), S.max('arcade.best', 88), S.get('arcade.best')], [60, 60, 88, 88], 'max：只留比較大的');
    t.eq([S.inc('', 1), S.inc('有中文', 1), S.inc('a b', 1), S.inc('x'.repeat(41), 1), S.inc(null)], [0, 0, 0, 0, 0], '鍵不合規則（空的、中文、空白、太長）不記');
    t.eq([S.inc('cook.done', NaN), S.inc('cook.done', 'abc'), S.inc('cook.done', Infinity), S.get('cook.done')], [7, 7, 7, 7], '不是數字的增量不會弄壞計數');
    t.eq(j(S.all()), { 'cook.done': 7, 'coin.net': -27.5, 'arcade.best': 88 }, 'all');
    const all = S.all(); all['cook.done'] = 999;
    t.eq(S.get('cook.done'), 7, 'all 給的是副本');
    t.eq(S.get('toString'), 0, '物件內建的鍵是 0');
    const w2 = w.reload();
    t.eq([w2.L.stat.get('cook.done'), w2.L.stat.get('arcade.best')], [7, 88], '重新整理後計數還在');
    w2.newLife();
    t.eq(w2.L.stat.get('cook.done'), 0, '開新人生：計數清空');
    for (let i = 0; i < 700; i++) S.inc('k' + String(i).padStart(4, '0') + '.' + 'x'.repeat(34));
    t.eq(Object.keys(j(S.all())).length, 600, '最多 600 個鍵');
    t.ok(w.warns.some((x) => /計數器太多了/.test(x)), '超過會印警告（不會默默吃掉）');
    t.eq(S.inc('cook.done'), 8, '已經有的鍵照樣可以加');
    t.ok(extLen(w, 'lib.stat') < 40000, 'lib.stat 在 40,000 字元以內（' + extLen(w, 'lib.stat') + '）');
  }

  // ---------------------------------------------------------------- 存檔大小總表
  t.section('每個 store 都遠低於本體的上限');
  {
    const w = mk({ coin: 500 }), L = w.L;
    for (let i = 0; i < 900; i++) L.coll.add('c.' + i + '.' + 'y'.repeat(30), { n: '收藏' + i + '的名稱加長到二十四個字為止喔喔喔', cat: '古董', rare: '活動限定', from: '午夜古董店的最裡面那一櫃', story: '故'.repeat(100) });
    Object.keys(j(L.KINDS)).forEach((k) => { for (let i = 0; i < 31; i++) L.works.add(k, { n: '作'.repeat(24), data: '資'.repeat(1498), score: 99, where: '地'.repeat(16) }); });
    for (let i = 0; i < 400; i++) L.life.add('成就', '記'.repeat(60), 'once.' + i);
    for (let i = 0; i < 210; i++) L.album.add({ n: '照'.repeat(20), where: '地'.repeat(16), who: '人'.repeat(16), tone: 'x'.repeat(10) });
    for (let i = 0; i < 650; i++) L.stat.inc('s' + String(i).padStart(4, '0') + '.' + 'z'.repeat(34), 123456789.12);
    const ids = allExt(w), sizes = ids.map((id) => [id, extLen(w, id)]), worst = sizes.slice().sort((a, b) => b[1] - a[1])[0];
    t.eq(ids.filter((id) => !/^lib\./.test(id)), [], '只用 lib. 開頭的 store');
    t.eq(ids.length, 6 + 22 * 2 + 3, '一共 53 個 store（圖鑑 6 片、作品 22 類各 2 個、人生紀錄、相簿、計數器）');
    t.ok(sizes.every((s) => s[1] <= 40000), '全部塞滿：每個 store 都在 40,000 字元以內（最大的是 ' + worst[0] + '：' + worst[1] + '）');
    t.eq(w.L.works.count(), 22 * 30, '作品一共 660 件');
    t.eq(w.warns.filter((x) => /太大/.test(x)), [], '沒有任何一次存檔被拒絕');
    const total = sizes.reduce((n, s) => n + s[1], 0);
    t.ok(total < 1400000, '（全部塞滿的總量 ' + total + ' 字元）');
  }

  // ---------------------------------------------------------------- 畫面
  t.section('畫面：入口、圖鑑、作品（改名、刪除）、人生紀錄、相簿（刪除）');
  {
    const w = mk({ day: 5, coin: 500 }), L = w.L, ui = w.ui;
    let h = L.open();
    t.eq([ui.count(), ui.title()], [1, '收藏與紀錄'], '入口打開');
    t.eq(ui.rows().map((r) => [r.title, r.sub]), [['城市物品圖鑑', '已收集 0 件'], ['我的作品', '0 件'], ['人生紀錄', '0 則'], ['相簿', '0 張']], '入口四列，顯示目前的數量');
    t.ok(/市民元年 4月11日/.test(ui.text()), '入口顯示遊戲裡的日期');
    // 空的時候每一頁都有說明
    [['城市物品圖鑑', '還沒有收集到東西'], ['我的作品', '還沒有作品'], ['人生紀錄', '還沒有紀錄'], ['相簿', '還沒有照片']].forEach((c) => {
      t.eq(ui.click(c[0]), true, '點「' + c[0] + '」');
      t.ok(ui.count() === 2 && ui.text().indexOf(c[1]) >= 0, c[0] + '：空的時候有說明');
      t.eq(ui.close(), true, '返回'); t.eq(ui.count(), 1, '回到入口');
    });
    ui.closeAll();

    L.coll.add('core.plush.bear', { n: '霓虹小熊', cat: '玩偶', rare: '稀有', from: '虹光百貨', story: '耳朵上有編號。' });
    L.coll.add('alley.food.1', { n: '蔥油餅', cat: '料理', rare: '普通', from: '舊巷夜市' });
    L.coll.add('alley.food.2', { n: '芒果冰', cat: '料理', rare: '季節限定' });
    L.works.add('song', { n: '雨夜的霓虹', score: 88, where: 'Aurora 錄音室', data: { bpm: 96 } });
    L.works.add('song', { n: '晨間電車', data: { bpm: 120 } });
    L.works.add('painting', { n: '窗邊的貓', score: 72 });
    L.life.add('住所', '搬進青禾公寓。'); L.life.add('創作', '完成第一首歌。'); w.nextDay(); L.life.add('旅行', '第一次到海堤。');
    L.album.add({ n: '海月沙灘', where: '海月沙灘', tone: 'sea' }); L.album.add({ n: '夜市的燈', where: '舊巷夜市', who: '室友', tone: 'neon' });
    const before = JSON.stringify(w.saveData());

    h = L.open();
    t.eq(ui.rows().map((r) => r.sub), ['已收集 3 件', '3 件', '3 則', '2 張'], '入口的數量跟著資料走');

    // 圖鑑
    ui.click('城市物品圖鑑');
    t.eq(ui.title(), '城市物品圖鑑', '圖鑑打開');
    t.ok(/已收集 3 件/.test(ui.text()), '圖鑑顯示總數');
    t.eq(ui.top().querySelectorAll('.nui-chip').map((c) => c.textContent), ['全部 3', '料理 2', '玩偶 1'], '分類膠囊：只列有東西的分類，附數量');
    t.ok(/稀有度：普通 1・稀有 1・季節限定 1/.test(ui.text()), '稀有度統計');
    t.eq(ui.rows().map((r) => [r.title, r.right]), [['芒果冰', '季節限定'], ['蔥油餅', '普通'], ['霓虹小熊', '稀有']], '清單：新的在前，右邊是稀有度');
    t.ok(/料理 · 第 5 天 · 舊巷夜市/.test(ui.rows()[1].sub), '清單副標：分類、取得日、地點');
    ui.click('料理 2');
    t.eq(ui.rows().map((r) => r.title), ['芒果冰', '蔥油餅'], '點分類只看那一類');
    t.eq(ui.top().querySelector('.nui-chip[aria-pressed="true"]').textContent, '料理 2', '選到的分類有標示');
    ui.click('全部 3'); ui.click('霓虹小熊');
    t.eq(ui.title(), '霓虹小熊', '點一件看詳細');
    t.ok(/耳朵上有編號。/.test(ui.text()) && /虹光百貨/.test(ui.text()) && /第 5 天/.test(ui.text()) && /稀有/.test(ui.text()), '詳細頁有故事、地點、取得日、稀有度');
    ui.close(); ui.close();
    t.eq(L.coll.open('料理') && ui.rows().map((r) => r.title), ['芒果冰', '蔥油餅'], 'coll.open(分類) 直接開在那一類');
    ui.closeAll();

    // 作品：改名
    L.open(); ui.click('我的作品');
    t.eq(ui.top().querySelectorAll('.nui-chip').map((c) => c.textContent), ['全部 3', '歌曲 2', '畫作 1'], '作品的種類膠囊');
    t.eq(ui.rows().map((r) => [r.title, r.right]), [['晨間電車', '›'], ['雨夜的霓虹', '88 分'], ['窗邊的貓', '72 分']], '作品清單（有分數的顯示分數）');
    ui.click('歌曲 2');
    t.eq(ui.rows().map((r) => r.title), ['晨間電車', '雨夜的霓虹'], '點種類只看那一類');
    ui.click('雨夜的霓虹');
    t.eq(ui.title(), '雨夜的霓虹', '作品詳細頁');
    t.ok(/Aurora 錄音室/.test(ui.text()) && /88 分/.test(ui.text()) && /song\.1/.test(ui.text()), '詳細頁有地點、分數、編號');
    const inp = ui.top().querySelector('input');
    t.eq([inp.value, inp.getAttribute('maxlength'), inp.getAttribute('aria-label')], ['雨夜的霓虹', '24', '作品名稱'], '改名欄位帶著現在的名字');
    ui.click('存下新名字');
    t.ok(/名字沒有變/.test(ui.text()), '名字沒改就按：提示、不動存檔');
    t.eq(JSON.stringify(w.saveData()), before, '存檔沒有變');
    ui.top().querySelector('input').value = '   ';
    ui.click('存下新名字');
    t.ok(/名字不能是空的/.test(ui.text()), '空名字：提示');
    t.eq(L.works.get('song.1').n, '雨夜的霓虹', '空名字不會改到');
    ui.top().querySelector('input').value = '雨夜的霓虹（定稿）';
    t.eq(ui.click('存下新名字'), true, '按「存下新名字」');
    t.eq([L.works.get('song.1').n, w.H.ext('lib.w.song').a[0].n], ['雨夜的霓虹（定稿）', '雨夜的霓虹（定稿）'], '名字真的改了，也寫進存檔');
    t.ok(/改好了：雨夜的霓虹（定稿）/.test(ui.text()) && ui.title() === '雨夜的霓虹（定稿）', '畫面顯示改好了');
    t.eq(ui.top().querySelector('.nlb-msg').getAttribute('role'), 'status', '提示有 role（報讀得到）');
    ui.close();
    t.eq(ui.rows().map((r) => r.title), ['晨間電車', '雨夜的霓虹（定稿）'], '回到清單：名字更新、還停在原本的種類');

    // 作品：刪除（要確認）
    ui.click('晨間電車'); ui.click('刪除這件作品');
    t.eq([ui.count(), ui.title()], [4, '刪除「晨間電車」？'], '刪除前先問一次');
    ui.click('留著');
    t.eq([ui.count(), L.works.get('song.2') !== null], [3, true], '選「留著」：什麼都沒變');
    ui.click('刪除這件作品'); ui.click('刪除');
    t.eq([L.works.get('song.2'), L.works.count('song'), w.H.ext('lib.w.song').a.length], [null, 1, 1], '選「刪除」：真的刪掉，存檔也更新');
    t.eq([ui.count(), ui.title()], [2, '我的作品'], '刪完回到清單');
    t.ok(/已經刪除：晨間電車/.test(ui.text()), '清單上面顯示已經刪除');
    t.eq(ui.rows().map((r) => r.title), ['雨夜的霓虹（定稿）'], '清單少了那一件');
    t.eq(ui.top().querySelectorAll('.nui-chip').map((c) => c.textContent), ['全部 2', '歌曲 1', '畫作 1'], '數量跟著更新');
    ui.close();
    t.eq(ui.rows()[1].sub, '2 件', '回到入口：數量更新');
    ui.closeAll();
    t.eq(L.works.open('painting') && ui.rows().map((r) => r.title), ['窗邊的貓'], 'works.open(種類) 直接開在那一類');
    ui.closeAll();

    // 人生紀錄
    L.life.open();
    t.eq(ui.title(), '人生紀錄', '人生紀錄打開');
    const ents = ui.top().querySelectorAll('.nlb-ent').map((e) => e.textContent);
    t.eq(ents, ['07:30旅行第一次到海堤。', '08:00創作完成第一首歌。', '08:00住所搬進青禾公寓。'], '時間軸：新的在上面，有時間與種類');
    t.eq(ui.top().querySelectorAll('.nlb-sec').map((e) => e.textContent), ['第 6 天 · 市民元年 4月12日 星期六', '第 5 天 · 市民元年 4月11日 星期五'], '照日期分段（遊戲內日曆）');
    t.eq(ui.top().querySelectorAll('.nui-chip').map((c) => c.textContent), ['全部 3', '住所 1', '創作 1', '旅行 1'], '種類膠囊');
    ui.click('旅行 1');
    t.eq(ui.top().querySelectorAll('.nlb-ent').length, 1, '點種類只看那一類');
    ui.closeAll();

    // 相簿：刪除
    L.album.open();
    t.eq(ui.title(), '相簿', '相簿打開');
    const cells = ui.top().querySelectorAll('.nlb-ph');
    t.eq(cells.map((c) => [c.getAttribute('data-id'), c.textContent, c.getAttribute('aria-label')]), [['p2', '夜市的燈', '夜市的燈，第 6 天'], ['p1', '海月沙灘', '海月沙灘，第 6 天']], '照片格：新的在前，有名稱與報讀文字');
    t.ok(cells.every((c) => /<svg/.test(c.querySelector('div').innerHTML)), '每一格都有程式畫的縮圖');
    cells[0].click();
    t.eq(ui.title(), '夜市的燈', '點照片看大圖');
    t.ok(/舊巷夜市/.test(ui.text()) && /室友/.test(ui.text()) && /<svg/.test(ui.top().querySelector('.nlb-big').innerHTML), '大圖頁有地點、同行的人');
    ui.click('刪除這張照片');
    t.eq(ui.title(), '刪除「夜市的燈」？', '刪除前先問一次');
    ui.click('留著');
    t.eq(L.album.count(), 2, '選「留著」：沒有刪');
    ui.click('刪除這張照片'); ui.click('刪除');
    t.eq([L.album.count(), L.album.get('p2'), w.H.ext('lib.album').a.length], [1, null, 1], '選「刪除」：真的刪掉，存檔也更新');
    t.eq([ui.title(), ui.top().querySelectorAll('.nlb-ph').length], ['相簿', 1], '回到相簿：少一張');
    t.ok(/已經刪除：夜市的燈/.test(ui.text()), '顯示已經刪除');
    ui.closeAll();

    // 單獨開（不經過入口）、畫面不會動到數值
    const sv = JSON.stringify(w.saveData());
    L.coll.open(); L.works.open(); L.life.open(); L.album.open(); L.open();
    t.eq(ui.count(), 5, '四個畫面都可以單獨開');
    ui.closeAll();
    t.eq([JSON.stringify(w.saveData()) === sv, w.applied.length], [true, 0], '只是看的時候不會改存檔，也不會動任何遊戲數值');
    t.eq(t.simp(ents.join('')), [], '畫面文字沒有簡體字');
    t.eq(w.errors, [], '整段沒有錯誤');
    t.eq(w.warns, [], '整段沒有警告');
    void h;
  }
};

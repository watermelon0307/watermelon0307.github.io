/* 內建輸入法 · 中文手寫（os/ime/hw.js）：離線辨識的正確率與速度
   測試筆跡是用每個字的筆畫中線加上變形「寫」出來的（ime-lib.js 的 hwWrite，固定亂數種子）：
   ・工整：整體縮放／傾斜／旋轉、每筆各自位移、抖動、重新取樣
   ・潦草：變形加大，再加連筆、兩筆順序對調、某一筆寫反、筆尾沒寫完
   這比真人的字規矩，數字偏樂觀；用另一份獨立字形資料量的結果寫在 docs/ime.md。門檻訂得比量到的低一點。 */
'use strict';
const L = require('./ime-lib.js');

module.exports = async function (t) {
  const H = L.mod('hw'), d = L.data('hw');
  const t0 = Date.now(), rec = H.open(d), openMs = Date.now() - t0;
  const idx = (ch) => d.s.code.indexOf(ch.charCodeAt(0));
  const write = (ch, seed, sloppy) => L.hwWrite(L.hwStrokes(d, idx(ch)), seed, sloppy);

  t.section('資料');
  t.ok(rec.n > 9000, '範本字數 ' + rec.n);
  for (const ch of '你我他的是不了在有人這個們中來上大為和國地到以說時要就出會可也對生能而子那得於著下自之年過發後作裡用道行所然家種事成方多經麼去法學如都同現當沒動面起看定天分還進好小部其些主樣理心她本前開但因只從想實日軍者意無力它與長把機十民第公此已工使情明性知全三又關點正業外將兩高間由問很最重並物手應戰向頭文體政美相見被利什二等產或新己制身果加西斯月話合回特代內信表化老給世位次度門任常先海通教兒原東聲提立及比員解水名真論處走義各入幾口認條平系氣題活爾更別打女變四神總何電數安少報才結反受目太量再感建務做接必場件計管期市直德資命山金指克許統區保至隊形社便空決治展馬科司五基眼書非則聽白卻界達光放強即像難且權思王象完設式色路記南品住告類求據程北邊死張該交規萬取拉格望覺術領共確傳師觀清今切院讓識候帶導爭運笑飛風步改收根干造言聯持組每濟車親極林服快辦議往元英士證近失轉夫令準布始怎呢存未遠叫台單影具羅字愛擊流備兵連調深商算質團集百需價花黨華城石級整府離況亞請技際約示復病息究線似官火斷精滿支視消越器容照須九增研寫稱企八功嗎包片史委乎查輕易早曾除農找裝廣顯吧阿李標談吃圖念六引歷首醫局突專費號盡另周較注語僅考落青隨選列') if (idx(ch) < 0) t.ok(false, '常用字「' + ch + '」沒有範本');
  t.ok(true, '最常用的五百多個繁體字都有範本');
  t.ok(openMs < 3000, '建立辨識器 ' + openMs + ' ms（門檻 3000）');

  t.section('單字');
  for (const ch of '你好我愛想謝天氣電話愛學習龍鬱') { const r = rec.recognize(write(ch, 42, false), { limit: 5, script: 'hant' }); t.eq(r[0].c, ch, '工整地寫「' + ch + '」→ 第一候選（前五：' + r.map((x) => x.c).join('') + '）'); }
  t.eq(rec.recognize([[[20, 100], [180, 102]]], { limit: 3, script: 'hant' })[0].c, '一', '一橫 → 一');
  t.eq(rec.recognize([[[20, 60], [180, 62]], [[10, 150], [190, 152]]], { limit: 3, script: 'hant' })[0].c, '二', '兩橫 → 二');
  t.eq(rec.recognize([[[20, 100], [180, 100]], [[100, 20], [100, 180]]], { limit: 3, script: 'hant' })[0].c, '十', '一橫一豎 → 十');
  t.eq(rec.recognize([[[30, 30], [30, 170], [30, 30], [170, 30], [170, 170], [30, 170], [170, 170]]], { limit: 6, script: 'hant' }).some((x) => x.c === '口'), true, '三筆連成一筆寫的「口」→ 候選裡有 口');
  t.eq(rec.recognize([], {}), [], '沒有筆跡 → 沒有候選');
  t.eq(rec.recognize([[[50, 50]]], { limit: 3 }).length, 3, '只點一下也不會壞');

  t.section('繁／簡');
  const guo = write('国', 7, false), a = rec.recognize(guo, { limit: 8, script: 'hans' }).map((x) => x.c), b = rec.recognize(guo, { limit: 8, script: 'hant' }).map((x) => x.c);
  t.eq(a[0], '国', '輸出簡體時寫「国」→ 国'); t.ok(b.includes('国'), '輸出繁體時寫簡體字「国」仍然認得（只是不優先）');
  t.eq(rec.recognize(write('國', 7, false), { limit: 3, script: 'hant' })[0].c, '國', '輸出繁體時寫「國」→ 國');

  t.section('正確率（合成筆跡）');
  const run = (ids, sloppy, script) => { let top1 = 0, top5 = 0, ms = 0, worst = 0; for (const i of ids) { const st = L.hwWrite(L.hwStrokes(d, i), 1000 + i, sloppy), s = process.hrtime.bigint(), r = rec.recognize(st, { limit: 10, script }), dt = Number(process.hrtime.bigint() - s) / 1e6, ch = String.fromCharCode(d.s.code[i]), k = r.findIndex((x) => x.c === ch); ms += dt; if (dt > worst) worst = dt; if (k === 0) top1++; if (k >= 0 && k < 5) top5++; } return { n: ids.length, top1: top1 / ids.length * 100, top5: top5 / ids.length * 100, avg: ms / ids.length, worst }; };
  const common = L.hwSample(d, { to: 3000, step: 10 }), rare = L.hwSample(d, { from: 3000, to: 9000, step: 40 }), hans = L.hwSample(d, { to: 3000, step: 15, script: 'hans' });
  const A = run(common, false, 'hant'), B = run(common, true, 'hant'), C = run(rare, false, 'hant'), D = run(rare, true, 'hant'), E = run(hans, false, 'hans');
  const say = (x) => 'n=' + x.n + '，第一候選 ' + x.top1.toFixed(1) + '%，前五 ' + x.top5.toFixed(1) + '%';
  t.ok(A.top1 >= 98 && A.top5 >= 99, '常用三千字・工整：' + say(A) + '（門檻 98／99）');
  t.ok(B.top1 >= 93 && B.top5 >= 97, '常用三千字・潦草：' + say(B) + '（門檻 93／97）');
  t.ok(C.top1 >= 97 && C.top5 >= 99, '較少用的字・工整：' + say(C) + '（門檻 97／99）');
  t.ok(D.top1 >= 90 && D.top5 >= 95, '較少用的字・潦草：' + say(D) + '（門檻 90／95）');
  t.ok(E.top1 >= 98 && E.top5 >= 99, '簡體常用字・工整：' + say(E) + '（門檻 98／99）');
  t.ok(A.avg < 60 && B.avg < 60, '辨識一次平均 ' + A.avg.toFixed(1) + ' ms（門檻 60 ms；手機大約慢 4–6 倍）');
  t.ok(Math.max(A.worst, B.worst, C.worst, D.worst) < 400, '最慢的一次 ' + Math.max(A.worst, B.worst, C.worst, D.worst).toFixed(0) + ' ms（門檻 400 ms）');

  t.section('候選與快取');
  const warmed = H.open(d);
  const snapshot = ch => warmed.recognize(write(ch, 93, true), { script: 'hant', limit: 6 });
  warmed.recognize(write('讀', 93, true), { script: 'hant', limit: 6, coarse: true });
  t.eq(warmed.cache.size, 0, '初篩不建立連筆或點雲快取');
  const first = snapshot('讀');
  t.eq(warmed.cache.size, 240, '預設只為初篩的 240 個候選取樣');
  t.eq([...warmed.cache.values()].filter(v => v.pts && v.len).length, 40, '只有前 40 個候選建立逐筆對齊範本');
  // 使用原辨識器及固定筆跡記錄。浮點誤差允許不同平台末位舍入。
  const expected = [
    ['讀讓續護蕷蹟', [0.5287463, 0.7339577, 0.7439295, 0.7446411, 0.7565265, 0.7576642]],
    ['寫窩蒭寓窮騭', [0.4627206, 0.6940586, 0.7074320, 0.7199277, 0.7214907, 0.7259482]],
    ['語詔蠡齬話鑫', [0.6099724, 0.7305725, 0.7340609, 0.7408873, 0.7441680, 0.7514674]],
    ['庫庳厚犀廩廈', [0.6533994, 0.7048945, 0.7153695, 0.7159194, 0.7223588, 0.7291501]]
  ];
  for (const [order, scores] of expected) {
    const list = snapshot(order[0]);
    t.eq(list.map(x => x.c).join(''), order, order[0] + ' 的候選順序和原版一致');
    t.ok(list.length === scores.length && list.every((x, i) => Math.abs(x.score - scores[i]) < 1e-6),
      order[0] + ' 的候選分數和原版一致');
  }
  // 正規化若用作回呼，索引或原陣列不能被當成暫存空間。
  const raw = write('讀', 93, true).map(s => s.flat());
  const [n1, n2] = [raw, raw].map(H.normalize);
  t.eq(n1, n2, '公開的 normalize 可以直接當成陣列回呼');
  n2[0][0] = 1000;
  t.eq(n1, H.normalize(raw), '輸入正規化後各自持有座標');
  const shapes = warmed.shape(idx('語'));
  const stored = shapes.map(s => s.slice());
  const template = warmed.tpl(idx('讀'));
  const points = template.cloud.slice(), distances = template.pts.slice();
  for (const ch of '蘇漢書語聞一鬱') warmed.tpl(idx(ch));
  t.eq(shapes, stored, '後續取樣不改寫公開的筆畫資料');
  t.ok(template.cloud.buffer.byteLength === points.byteLength, '快取只保留實際取樣的點');
  t.eq(template.cloud, points, '不同字不共用點雲結果');
  t.eq(template.pts, distances, '連筆暫存只使用到重新取樣完成');
  const [oldest, second] = warmed.cache.keys();
  const survivor = warmed.cache.get(second);
  let next = 0;
  while (next < warmed.n && warmed.cache.size < 3000) warmed.sample(next++);
  while (next < warmed.n && warmed.cache.has(next)) next++;
  warmed.sample(next);
  t.eq(warmed.cache.size, 3000, '快取達上限後只汰換一個字');
  t.ok(!warmed.cache.has(oldest) && warmed.cache.get(second) === survivor && warmed.cache.has(next),
    '先淘汰最早加入的字，其餘範本保留');
  for (let i = next + 1; i < warmed.n; i++) warmed.sample(i);
  t.eq(warmed.cache.size, 3000, '掃過其餘字庫後快取仍有上限');
  t.eq(snapshot('讀'), first, '多次汰換後重新計算，所有分數不變');
  t.section('逐筆比對的分數上限');
  // 同一份暫存反覆處理筆畫數相差很大的字。連筆、拆筆和換序仍要
  // 與不封頂的除錯結果一致，包括剛好碰到先前最佳分數的情形。
  const scratch = {};
  for (const ch of '一語鬱國你讀寫') {
    const drawing = write(ch, 418, true);
    for (const variant of [drawing, drawing.slice().reverse(), drawing.slice(0, Math.ceil(drawing.length / 2))]) {
      const pre = warmed.prep(H.normalize(variant.map(s => s.flat())));
      for (const other of [ch, '一', '國', '鬱', '語']) {
        const target = idx(other);
        const full = warmed.align2(variant, target);
        const test = (cap) => warmed.align(pre.ip, pre.il, pre.n, warmed.tpl(target), scratch, cap);
        t.ok(Number.isFinite(full) && [0.15, full, 0, full * 0.5, 2].every(cap =>
          test(cap) === Math.min(cap, full)) && test() === full, ch + ' → ' + other + ' 只在最後封頂的結果相同');
      }
    }
  }
  t.section('輸入形式');
  const strokes = write('讀', 93, true);
  const options = { script: 'hant', limit: 6 };
  t.eq(warmed.recognize(strokes.map(s => s.flat()), options), first, '一筆一個扁平座標陣列');
  t.eq(warmed.recognize(strokes.map(s => Float64Array.from(s.flat())), options), first, '一筆一個型別陣列');
  t.eq(warmed.recognize(strokes.map(s => [...s, [NaN, 1], null, [4, Infinity]]), options), first,
    '略過缺少座標的點，不讓無效數字進入距離比較');
  t.eq(warmed.recognize([[1], [null], [], [NaN, 1], [[Infinity, 0]]], options), [], '全部無效時沒有候選');
};

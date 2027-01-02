/* 內建輸入法 · 中文（os/ime/zh.js）：拼音切音節、整句轉換、簡拼、繁／簡、注音與聲調、學習、聯想、上下文詞組
   整句轉換的正確率門檻訂得比實際量到的低一點（量到的數字寫在 docs/ime.md）；句子在 ime-zh-cases.js。
   前半段用「只看詞頻」的詞庫（沒掛 zh-bi.bin：下載不到時就是這個樣子）；最後幾段另外開一份詞庫掛上 zh-bi.bin 再量。 */
'use strict';
const L = require('./ime-lib.js');
const cases = require('./ime-zh-cases.js');

module.exports = async function (t) {
  const Z = L.mod('zh'), lex = Z.open(L.data('zh'));
  const py = (opt) => Z.pinyin(lex, Object.assign({ script: 'hant', learn: false }, opt || {}));
  const zy = (opt) => Z.zhuyin(lex, Object.assign({ script: 'hant', learn: false }, opt || {}));
  const top = (e, keys, n) => L.type(e, keys).last.candidates.slice(0, n || 1).map((c) => c.t);
  const first = (keys, opt) => top(py(opt), keys)[0];

  t.section('簡拼索引：不保存查無此詞的輸入');
  {
    // Simulate a dictionary bucket with two long words. The filter
    // must never replace the exact per-syllable check.
    const letters = ['','a','b','c','d','e','f'];
    const bySize = [];
    bySize[4] = new Map([['b',[0,1]]]);
    let reads = 0;
    const tiny = Object.assign(Object.create(Z.Lexicon.prototype), {
      syl: letters, _ini: new Map(), _pairs: new Map([['a',bySize]]),
      keys: new Proxy(['\x01\x02\x03\x04','\x01\x02\x05\x06'], {
        get(data,key) { reads++; return data[key]; }
      })
    });
    t.eq(tiny.ini('abcd'),[0],'查得第一組簡拼');
    reads = 0;
    t.eq(tiny.ini('abzz'),null,'排除沒有出現的後綴');
    t.eq(reads,0,'重複查詢沒有這個聲母時不必再掃描詞組');
    t.eq(tiny.ini('abcf'),null,'不同詞的聲母不能合併成命中項目');
    t.eq(tiny.ini('abCd'),null,'位元相同也必須再確認聲母');
    t.eq(tiny.ini('abef'),[1],'其他組合仍能查到');
    t.eq([...tiny._ini.keys()],['abcd','abef'],'索引只保留詞庫實際命中的組合');
  }

  t.section('拼音：切音節');
  const SEG = { nihao: "ni'hao", zhongguo: "zhong'guo", xian: 'xian', "xi'an": "xi'an", fangan: "fang'an", pingan: "ping'an", tiananmen: "tian'an'men", changan: "chang'an", xiexie: "xie'xie", woaini: "wo'ai'ni", nver: "nv'er", jintiantianqihenhao: "jin'tian'tian'qi'hen'hao", shuang: 'shuang', zhuangbei: "zhuang'bei", yuanlai: "yuan'lai", erqie: "er'qie", haoa: "hao'a", nhm: "n'h'm", zhgr: "zh'g'r" };
  for (const k in SEG) t.eq(L.type(py(), k).last.preedit, SEG[k], k + ' → ' + SEG[k]);
  t.eq(first('xian'), '先', 'xian 的第一候選是單音節的字');
  t.ok(top(py(), 'xian', 8).includes('西安'), 'xian 的前幾個候選裡也有另一種切法 西安（xi’an）');
  t.eq(first("xi'an"), '西安', "用分隔號指定切法：xi'an → 西安");
  t.eq(first('fangan'), '方案', 'fangan → 方案（fang’an）');
  t.ok(top(py(), 'fangan', 6).includes('反感'), 'fangan 的候選裡也有 反感（fan’gan）');
  t.eq(first("fan'gan"), '反感', "fan'gan → 反感");
  t.eq(first('nver'), '女兒', 'ü 打 v：nver → 女兒');
  t.eq(first('lve'), '略', 'lve → 略');
  let e = py(); L.type(e, "ni''hao'"); t.eq(e.raw, "ni'hao'", '分隔號不能連打兩個'); e = py(); t.eq(e.feed("'").commit, "'", '沒在組字時分隔號就是一般的符號');

  t.section('拼音：簡拼與沒打完的音節');
  t.eq(first('nhm'), '你好嗎', 'nhm → 你好嗎');
  t.eq(first('wxn'), '我想你', 'wxn → 我想你');
  t.eq(first('zhgr'), '中國人', 'zhgr → 中國人');
  t.eq(first('xx'), '謝謝', 'xx → 謝謝');
  t.eq(first('nih'), '你好', '最後一個音節沒打完：nih → 你好');
  t.eq(first('zhongg'), '中國', 'zhongg → 中國');
  t.eq(first('tianqiyuelaiyuere'), '天氣越來越熱', '已經是完整音節（re）就不往更長的（ren）猜');

  t.section('拼音：按鍵');
  e = py(); let r = L.type(e, 'nihao ');
  t.eq([r.out, r.last.preedit], ['你好', ''], '空白＝第一個候選');
  t.ok(r.last.predicting && r.last.candidates.length > 0, '送出之後候選列變成聯想詞');
  r = e.pick(0); t.ok(r.commit.length > 0 && r.handled, '點聯想詞直接送出');
  e = py(); L.type(e, 'woxiangni'); r = e.pick(e.cands.findIndex((c) => c.t === '我'));
  t.eq([r.commit, r.preedit], ['', "我xiang'ni"], '只選前面一個字：還沒送出，後面的拼音留著繼續選');
  r = e.feed('SPACE'); t.eq(r.commit, '我想你', '選完剩下的才一起送出');
  e = py(); L.type(e, 'woxiangni'); e.pick(e.cands.findIndex((c) => c.t === '我')); r = e.feed('BS'); t.eq(r.preedit, "我xiang'n", '倒退：先刪拼音');
  L.type(e, '\b\b\b\b\b\b'); r = e.feed('BS'); t.eq(r.preedit, "wo", '拼音刪光了再倒退：退回上一次選的字，變回拼音');
  e = py(); r = L.type(e, 'nihao\b\b'); t.eq(r.last.preedit, "ni'h", '倒退一次刪一個字母');
  e = py(); r = L.type(e, 'nihao，'); t.eq(r.out, '你好，', '打標點：先送出第一個候選再接標點');
  e = py(); r = L.type(e, 'nihao\n'); t.eq(r.out, 'nihao', 'Enter：送出原本的英文字母');
  e = py(); t.eq([e.feed('SPACE').handled, e.feed('BS').handled, e.feed('ENTER').handled], [false, false, false], '沒在組字時，空白／倒退／Enter 交回鍵盤');
  e = py(); r = L.type(e, 'a'.repeat(60)); t.ok(e.raw.length <= 48, '一次最多組 48 個字母（不會越打越慢）');

  t.section('繁體與簡體（在詞的層級轉，不是逐字換）');
  const TS = [['toufa', '頭髮', '头发'], ['fazhan', '發展', '发展'], ['huanghou', '皇后', '皇后'], ['houlai', '後來', '后来'], ['mianbao', '麵包', '面包'], ['limian', '裡面', '里面'], ['ganjing', '乾淨', '干净'], ['zhiyou', '只有', '只有'], ['yizhi', '一直', '一直'], ['taiwan', '台灣', '台湾'], ['shenme', '什麼', '什么'], ['zhongwen', '中文', '中文'], ['tiaozheng', '調整', '调整'], ['fuza', '複雜', '复杂']];
  for (const [k, a, b] of TS) { if (!a) continue; t.eq(first(k), a, k + ' 繁體 → ' + a); t.eq(first(k, { script: 'hans' }), b, k + ' 簡體 → ' + b); }
  t.ok(top(py(), 'ganbei', 3).includes('乾杯') && top(py({ script: 'hans' }), 'ganbei', 3).includes('干杯'), 'ganbei：乾杯／干杯（乾 不會變成 幹）');
  t.eq(first('lese'), '垃圾', '臺灣讀音：lese → 垃圾'); t.eq(first('laji', { script: 'hans' }), '垃圾', 'laji（簡體）→ 垃圾');
  t.eq(first('jieyun'), '捷運', '臺灣用詞：捷運'); t.eq(first('biandang'), '便當', '臺灣用詞：便當');
  e = py(); L.type(e, 'nihao'); e.conv.setScript('hans'); e.refresh(); t.eq(e.cands[0].t, '你好', '中途切換繁／簡不會壞');
  e = py({ script: 'hans' }); L.type(e, 'ruanjian'); t.eq(e.cands[0].t, '软件', '簡體輸出不會冒出臺灣才有的詞（軟體）');
  for (const c of top(py({ script: 'hans' }), 'jintiantianqihenhao', 30)) t.ok(!/[氣這個們麼為來]/.test(c), '簡體輸出的候選裡沒有繁體字：' + c);

  t.section('注音：組字與聲調');
  const ZY = [['ㄋㄧˇㄏㄠˇ', '你好'], ['ㄓㄨㄥ ㄨㄣˊ', '中文'], ['ㄒㄧㄝˋㄒㄧㄝ˙', '謝謝'], ['ㄨㄛˇㄒㄧㄤˇㄋㄧˇ', '我想你'], ['ㄐㄧㄣ ㄊㄧㄢ ㄊㄧㄢ ㄑㄧˋㄏㄣˇㄏㄠˇ', '今天天氣很好'], ['ㄊㄞˊㄨㄢ ', '台灣'], ['ㄌㄜˋㄙㄜˋ', '垃圾'], ['ㄋㄩˇㄦˊ', '女兒'], ['ㄩˇ', '雨'], ['ㄦˋ', '二'], ['ㄓˋ', '至'], ['ㄇㄚ ', '媽'], ['ㄇㄚˊ', '麻'], ['ㄇㄚˇ', '馬'], ['ㄇㄚˋ', '罵'], ['ㄇㄚ˙', '嗎'], ['ㄉㄜ˙', '的'], ['ㄕˋ', '是'], ['ㄕˊ', '時'], ['ㄒㄧ ㄢ ', '西安']];
  for (const [k, w] of ZY) { const c = top(zy(), k, 6); t.ok(k.length <= 4 ? c.includes(w) : c[0] === w, k + ' → ' + w + '（得到 ' + c.slice(0, 3).join(' ') + '）'); }
  t.eq(top(zy(), 'ㄋㄧㄏㄠ')[0], '你好', '不打聲調也可以：ㄋㄧㄏㄠ → 你好');
  t.eq(top(zy(), 'ㄋㄏㄇ')[0], '你好嗎', '只打聲母：ㄋㄏㄇ → 你好嗎');
  t.ok(top(zy(), 'ㄕˋ', 40).every((c) => !/^[時十石食實]$/.test(c)), '指定了四聲，候選裡就沒有二聲的字');
  e = zy(); L.type(e, 'ㄓㄨㄥ'); t.eq(e.spaceHint(), 'tone1', '音節還沒標聲調：空白鍵是「一聲」'); e.feed('SPACE'); t.eq(e.spaceHint(), 'pick', '標了聲調之後：空白鍵是「選字」');
  t.eq(e.result('', true).preedit, 'ㄓㄨㄥ', '一聲不顯示聲調符號'); r = e.feed('SPACE'); t.eq(r.commit, '中', '再按空白：送出第一個候選');
  e = zy(); L.type(e, 'ㄋㄧˇ'); r = e.feed('BS'); t.eq(r.preedit, 'ㄋㄧ', '倒退：先刪聲調'); r = e.feed('BS'); t.eq(r.preedit, 'ㄋ', '再刪一個符號'); r = e.feed('BS'); t.eq([r.preedit, r.composing], ['', false], '刪光');
  e = zy(); L.type(e, 'ㄅㄆ'); t.eq(e.units.length, 2, '連打兩個聲母：是兩個音節'); e = zy(); L.type(e, 'ㄒㄧㄢ'); t.eq(e.units.length, 1, '聲母＋介音＋韻母：一個音節');
  e = zy(); L.type(e, 'ㄋㄧˇㄏㄠˇ'); r = e.feed('，'); t.eq(r.commit, '你好，', '打標點：先送出第一個候選再接標點');
  e = zy(); t.eq(e.feed('ˇ').commit, 'ˇ', '沒在組字時聲調鍵就是一般的符號'); t.eq(e.feed('SPACE').handled, false, '沒在組字時空白交回鍵盤');
  e = zy({ physical: true }); t.eq(top(e, 'su3cl3')[0], '你好', '實體鍵盤的大千式鍵位：su3cl3 → 你好');
  const seenZy = new Map(); let dup = [];
  for (let i = 1; i < lex.syl.length; i++) { const z = Z.py2zy(lex.syl[i]); if (!z) dup.push(lex.syl[i] + '→無'); else if (seenZy.has(z)) dup.push(lex.syl[i] + '=' + seenZy.get(z)); else seenZy.set(z, lex.syl[i]); }
  t.eq(dup, [], '詞庫裡 ' + (lex.syl.length - 1) + ' 個音節每一個都有唯一的注音拼法');

  t.section('學習：選過的詞下次排前面');
  let user = new Z.MemUser(); e = py({ user, learn: true }); L.type(e, 'nihao'); t.eq(e.cands[1].t, '妳好', '第二候選是 妳好'); e.pick(1);
  L.type(e, 'nihao'); t.eq(e.cands[0].t, '妳好', '選過一次之後 妳好 排第一');
  e.reset(); L.type(e, 'nihaoxiexie'); t.eq(e.cands[0].t, '妳好謝謝', '在句子裡也優先用學過的詞');
  user = new Z.MemUser(); e = py({ user, learn: false }); L.type(e, 'nihao'); e.pick(1); L.type(e, 'nihao'); t.eq(e.cands[0].t, '你好', '關掉「學習」就不記');
  user = new Z.MemUser(); e = py({ user, learn: true }); L.type(e, 'woxiangni'); e.pick(e.cands.findIndex((c) => c.t === '我')); e.pick(e.cands.findIndex((c) => c.t === '像')); e.feed('SPACE');
  L.type(e, 'woxiangni'); t.eq(e.cands[0].t, '我像你', '分好幾次選出來的一句，整句記起來');
  t.eq(L.type(zy({ user, learn: true }), 'ㄨㄛˇㄒㄧㄤˋㄋㄧˇ').last.candidates[0].t, '我像你', '拼音學到的詞，注音也用得到（同一份）');

  t.section('大量候選的排序與去重');
  {
    const probe = new Z.Conv(lex, { script: 'hant' });
    for (const [size, stride, spread] of [[191,1,8], [192,1,8], [3105,1,41], [1299,0.5,57], [327,101,1150], [192,0,1]]) {
      const firsts = Array.from({ length: size }, (_, i) => ({
        user: true, t: '詞' + (i % 337), rank: ((i * 37) % spread - 20) * stride,
        len: 1 + (i * 17 % 9), id: i
      }));
      const bound = new Set([1, 3, 7]);
      const want = firsts.slice().sort((a, b) => Number(bound.has(b.len)) - Number(bound.has(a.len)) ||
        b.len - a.len || a.rank - b.rank);
      probe.search = () => ({ firsts, bound, path: [] });
      const r = probe.candidates({ n: 9 });
      t.ok(r.best.firsts.length === size && r.best.firsts.every((f, i) => f === want[i]),
        size + ' 筆同分、負值或特殊代價仍照原來的切法、長度、代價與學習順序');
      t.eq(r.list.map(c => c.t), Array.from(new Set(want.map(f => f.t))).slice(0, 240),
        size + ' 筆先排好再去重取前 240 個詞');
    }
  }

  t.section('聯想');
  const conv = new Z.Conv(lex, { script: 'hant' });
  t.ok(conv.predict('你', 12).some((p) => p.t === '好'), '「你」後面會建議「好」');
  t.ok(conv.predict('謝', 12).some((p) => p.t === '謝'), '「謝」後面會建議「謝」');
  conv.setScript('hans'); t.ok(conv.predict('谢', 12).some((p) => p.t === '谢'), '簡體也有聯想');
  t.eq(conv.predict('', 12), [], '沒有上文就沒有聯想');

  t.section('整句轉換的正確率與速度（拼音，不帶聲調）');
  const run = (list, script) => { let ok = 0, ms = 0, n = 0, worst = 0; const miss = []; for (const c of list) { const en = py({ script }); let res; for (const ch of c.py) { const t0 = process.hrtime.bigint(); res = en.feed(ch); const dt = Number(process.hrtime.bigint() - t0) / 1e6; ms += dt; n++; if (dt > worst) worst = dt; } if (c[script].includes(res.candidates[0].t)) ok++; else miss.push(c.py + '→' + res.candidates[0].t); } return { ok, miss, avg: ms / n, worst }; };
  const A = run(cases, 'hant'), B = run(cases, 'hans'), C = run(cases.holdout, 'hant'), D = run(cases.fresh, 'hant'), E = run(cases.fresh, 'hans');
  t.ok(A.ok >= 96, '調校用的 100 句（繁體）：第一候選整句正確 ' + A.ok + '（門檻 96）；沒中的：' + A.miss.join(' '));
  t.ok(B.ok >= 96, '同 100 句（簡體）：' + B.ok + '（門檻 96）；沒中的：' + B.miss.join(' '));
  t.ok(C.ok >= 34, '第二份 40 句（看過一次錯誤後補了常見搭配）：' + C.ok + '（門檻 34）；沒中的：' + C.miss.join(' '));
  t.ok(D.ok >= 21, '第三份 30 句（完全沒調過，最接近實際）：' + D.ok + '（門檻 21）；沒中的：' + D.miss.join(' '));
  t.ok(E.ok >= 21, '第三份 30 句（簡體）：' + E.ok + '（門檻 21）');
  t.ok(A.avg < 6, '每按一鍵平均 ' + A.avg.toFixed(2) + ' ms（門檻 6 ms；手機大約慢 4–6 倍）');
  t.ok(Math.max(A.worst, B.worst, C.worst) < 250, '最慢的一鍵 ' + Math.max(A.worst, B.worst, C.worst).toFixed(0) + ' ms（門檻 250 ms）');

  /* ================= 上下文詞組（zh-bi.bin） ================= */
  t.section('上下文詞組：資料檔');
  const biData = L.data('zh-bi'), biRaw = L.raw('zh-bi'), lexB = Z.open(L.data('zh'));
  t.eq(biRaw.subarray(0, 8).toString('latin1'), L.raw('zh').subarray(0, 8).toString('latin1'), '檔頭跟其他資料檔一樣');
  t.ok(biRaw.length < 1024 * 1024, '檔案 ' + (biRaw.length / 1024).toFixed(0) + ' KB（上限 1024 KB）');
  t.eq([biData.meta.kind, biData.meta.v, biData.meta.bos], ['zh-bi', 1, 1], '種類與版本');
  t.ok(biData.meta.pairs > 300000 && biData.meta.vocab > 20000 && biData.meta.vocab <= 65535, biData.meta.pairs + ' 對、' + biData.meta.vocab + ' 個詞（編號放得進 16 位元）');
  t.eq([biData.meta.lex.words, biData.meta.lex.groups, biData.meta.lex.sig], [lex.W, lex.G, lex.sig()], '是照現在這份 zh.bin 建的（詞數、組數、指紋都對得上）');
  t.eq(lexB.setBigram(biData), true, '掛得上去'); t.ok(lexB.bi && !lex.bi, '只影響掛上去的那份詞庫');
  const pyB = (opt) => Z.pinyin(lexB, Object.assign({ script: 'hant', learn: false }, opt || {}));
  const zyB = (opt) => Z.zhuyin(lexB, Object.assign({ script: 'hant', learn: false }, opt || {}));
  const firstB = (keys, opt) => top(pyB(opt), keys)[0];

  t.section('上下文詞組：同音字照前後文選');
  const BI = [['tazaishuijiao', '他再睡覺', '他在睡覺'], ['xiacizaiyue', '下次在月', '下次再約'], ['tashuodetaikuaile', '他說的太快樂', '他說得太快了'], ['haohaodexiuxi', '好好的休息', '好好地休息'], ['wozuogongchequ', '我做公車去', '我坐公車去'], ['nayigebijiaohao', '那一個比較好', '哪一個比較好'], ['zheshizhendema', '這時真的嗎', '這是真的嗎'], ['wandekaixin', '萬的開心', '玩得開心'], ['yizhixiangqianzou', '一直想前奏', '一直向前走'], ['tapaodehenkuai', '他跑的很快', '他跑得很快']];
  for (const [k, a, b] of BI) { t.eq(first(k), a, k + '：只看詞頻 → ' + a); t.eq(firstB(k), b, k + '：加上下文 → ' + b); t.eq(firstB(k, { script: 'hans' }), lex.toHans(b), k + '：簡體 → ' + lex.toHans(b)); }
  const BIZ = [['ㄊㄚ ㄗㄞˋㄕㄨㄟˋㄐㄧㄠˋ', '他在睡覺'], ['ㄊㄚㄗㄞㄕㄨㄟㄐㄧㄠ', '他在睡覺'], ['ㄒㄧㄚˋㄘˋㄗㄞˋㄩㄝ ', '下次再約'], ['ㄏㄠˇㄏㄠˇㄉㄜ˙ㄒㄧㄡ ㄒㄧˊ', '好好地休息'], ['ㄨㄛˇㄗㄨㄛˋㄍㄨㄥ ㄔㄜ ㄑㄩˋ', '我坐公車去'], ['ㄨㄢˊㄉㄜ˙ㄎㄞ ㄒㄧㄣ ', '玩得開心']];
  for (const [k, w] of BIZ) t.eq(top(zyB(), k)[0], w, '注音 ' + k + ' → ' + w);
  for (const [k, w] of [['nhm', '你好嗎'], ['wxn', '我想你'], ['zhgr', '中國人'], ['xx', '謝謝'], ['nih', '你好'], ['tashiwopengyou', '他是我朋友'], ['zhoumoyukuai', '週末愉快'], ['tianqiyuelaiyuere', '天氣越來越熱']]) t.eq(firstB(k), w, '原本就對的不會被改掉：' + k + ' → ' + w);
  t.eq(firstB('zhoumoyukuai', { script: 'hans' }), '周末愉快', '簡體：周末愉快');
  t.eq(first('tazaishuijiao', { bigram: false }), first('tazaishuijiao'), '選項 bigram:false 等於沒掛'); t.eq(top(pyB({ bigram: false }), 'tazaishuijiao')[0], '他再睡覺', '掛了也可以關掉（bigram:false）');

  t.section('上下文詞組：前面接的是什麼');
  t.eq([lexB.ctxOf(''), lexB.ctxOf('好，'), lexB.ctxOf('abc'), lex.ctxOf('我')], [1, 1, 0, 0], '空的／標點後面＝句首；英文後面＝不知道；沒掛的詞庫一律 0');
  t.ok(lexB.ctxOf('我') > 1 && lexB.ctxOf('等一下') > 1 && lexB.ctxOf('今天要等一下') === lexB.ctxOf('等一下'), '取結尾最長的那個詞');
  t.eq([lexB.ctxOf('她') === lexB.ctxOf('他'), lexB.ctxOf('妳') === lexB.ctxOf('你'), lexB.ctxOf('周末') === lexB.ctxOf('週末')], [true, true, true], '他／她、你／妳、週末／周末 共用同一份搭配（不會因為上下文把 他 改成 她）');
  t.eq([lexB.ctxOf('湯姆'), lexB.ctxOf('幹')], [0, 0], '不收的詞（例句裡的人名、粗話）沒有搭配資料');
  e = pyB(); L.type(e, 'dengyixiazai'); e.pick(e.cands.findIndex((c) => c.t === '等一下')); t.eq(e.cands[0].t, '再', '先選了前面的「等一下」：剩下的 zai 用它當上下文 → 再');
  e = py(); L.type(e, 'dengyixiazai'); e.pick(e.cands.findIndex((c) => c.t === '等一下')); t.eq(e.cands[0].t, '在', '（沒掛的話是 在）');
  e = pyB(); L.type(e, 'tapaodehenkuai'); e.pick(e.cands.findIndex((c) => c.t === '他')); t.eq(e.cands[0].t, '跑得很快', '選了「他」之後剩下的整句照樣看上下文');
  e = pyB(); L.type(e, 'dengyixia '); L.type(e, 'zai'); t.eq(e.cands[0].t, '再', '剛送出的詞是下一段的上下文');
  e = pyB(); L.type(e, 'dengyixia，'); L.type(e, 'zai'); t.eq(e.cands[0].t, '在', '中間隔了標點就是新的一句');
  e = pyB(); e.setContext('我今天會晚一點，你等一下'); L.type(e, 'zai'); t.eq(e.cands[0].t, '再', '輸入框裡游標前的字也算（setContext）');
  e = pyB(); e.setContext('等一下 ok'); L.type(e, 'zai'); t.eq(e.cands[0].t, '在', '游標前是英文：不猜');
  e = zyB(); e.setContext('等一下'); t.eq(L.type(e, 'ㄗㄞˋ').last.candidates[0].t, '再', '注音也一樣');
  user = new Z.MemUser(); e = pyB({ user, learn: true }); L.type(e, 'nihao'); e.pick(1); L.type(e, 'nihaoxiexie'); t.eq(e.cands[0].t, '妳好謝謝', '學過的詞照樣優先');

  const lexD = Z.open(L.data('zh')), lexE = Z.open(L.data('zh')); lexD.setBigram(biData); lexE.setBigram(biData);
  let slices = 1; while (!lexD.biWarm(1)) slices++;
  t.ok(slices > 1 && lexD.bi.txt.size === lexB.bi.txt.size && lexD.ctxOf('等一下') === lexB.ctxOf('等一下'), '「寫法→詞」的索引可以分段建（這次 ' + slices + ' 段），結果一樣');
  t.eq([lexE.biWarm(1), lexE.ctxOf('等一下'), lexE.ctxOf(''), top(Z.pinyin(lexE, { learn: false }), 'tazaishuijiao')[0]], [false, 0, 1, '他在睡覺'], '分段建到一半：游標前的字先當作不知道（不卡住），句首與整句裡的搭配照常');
  while (!lexE.biWarm(1)) { /* 繼續建 */ } t.eq([lexE.ctxOf('等一下'), lexE.ctxOf('周末')], [lexB.ctxOf('等一下'), lexB.ctxOf('週末')], '建完就認得了');

  t.section('上下文詞組：跟「學習」一起用不會互相帶歪');
  for (const [name, mk, good] of [['只看詞頻', py, ['我在家', '你在哪裡', '我在公司', '現在幾點']], ['加上下文', pyB, ['我在家', '你在哪裡', '他在睡覺', '我在公司', '現在幾點']]]) {
    const KEYS = { '我在家': 'wozaijia', '你在哪裡': 'nizainali', '他在睡覺': 'tazaishuijiao', '我在公司': 'wozaigongsi', '現在幾點': 'xianzaijidian' };
    user = new Z.MemUser(); e = mk({ user, learn: true });
    for (let k = 0; k < 3; k++) for (const keys of ['xiacizaiyue', 'wanyidianzaishuo', 'zaijian', 'tashuodetaikuaile']) { L.type(e, keys); e.feed('SPACE'); }
    t.ok(!user.get('zai') && !user.get('de') && !user.get('ta'), name + '：送出整句不會把裡面的單字（再、得、他）記成「學過的詞」');
    t.eq(good.map((w) => { e.reset(); return L.type(e, KEYS[w]).last.candidates[0].t; }), good, name + '：送出過好幾句有「再」的句子之後，該是「在」的還是「在」');
    user = new Z.MemUser(); e = mk({ user, learn: true });
    for (let k = 0; k < 4; k++) { L.type(e, 'zai'); e.pick(e.cands.findIndex((c) => c.t === '再')); e.reset(); }
    t.eq(L.type(e, 'zai').last.candidates[0].t, '再', name + '：自己挑過「再」→ 單獨打 zai 時 再 排第一'); e.reset();
    t.eq(good.map((w) => { e.reset(); return L.type(e, KEYS[w]).last.candidates[0].t; }), good, name + '：但是句子裡照樣看前後文（不會整句都變成 再）');
  }
  user = new Z.MemUser(); e = pyB({ user, learn: true });
  for (let k = 0; k < 4; k++) { L.type(e, 'ni'); e.pick(e.cands.findIndex((c) => c.t === '妳')); e.reset(); }
  t.eq(L.type(e, 'nijintianlaima').last.candidates[0].t, '妳今天來嗎', '你／妳 這種前後文分不出來的：挑過幾次就照使用者的');

  t.section('上下文詞組：檔案不能用就退回只看詞頻');
  const lexC = Z.open(L.data('zh')), bad = (m, sec) => ({ meta: Object.assign({}, biData.meta, m || {}), s: Object.assign({}, biData.s, sec || {}) });
  const BAD = { '沒有資料': null, '不是這種檔': bad({ kind: 'zh' }), '版本不認得': bad({ v: 2 }), '跟詞庫對不上（指紋）': bad({ lex: Object.assign({}, biData.meta.lex, { sig: 1 }) }), '跟詞庫對不上（詞數）': bad({ lex: Object.assign({}, biData.meta.lex, { words: lex.W - 1 }) }), '少了一段': bad(null, { bon: undefined }), '內容被截斷': bad(null, { bon: biData.s.bon.subarray(0, 1000) }), '列的長度不對': bad(null, { rowN: biData.s.rowN.map((x) => x + 1) }), '編號超出範圍': bad(null, { vids: biData.s.vids.map(() => 65535) }) };
  for (const name in BAD) { lexC.setBigram(biData); t.eq([lexC.setBigram(BAD[name]), lexC.bi], [false, null], name + ' → 掛不上，原本掛著的也拿掉'); }
  t.eq(top(Z.pinyin(lexC, { learn: false }), 'tazaishuijiao')[0], '他再睡覺', '掛不上之後打字照常（只看詞頻的結果）');
  t.eq(new Z.Conv(lexC, {}).predict('今天', 12).map((p) => p.t), new Z.Conv(lex, {}).predict('今天', 12).map((p) => p.t), '聯想也照常');

  t.section('上下文詞組：聯想');
  const convB = new Z.Conv(lexB, { script: 'hant' }), pred = (w) => convB.predict(w, 12).map((p) => p.t);
  t.ok(pred('今天').includes('晚上') && pred('今天').includes('早上') && !pred('今天').includes('安門'), '「今天」後面：' + pred('今天').join(' '));
  t.ok(pred('明天').includes('見') && pred('明天').includes('要'), '「明天」後面：補完（見）和常接的詞（要）排在一起');
  t.ok(pred('你').includes('好') && pred('謝').includes('謝') && pred('謝謝')[0] === '你', '單字的補完照舊排前面（你→好、謝→謝、謝謝→你）');
  t.ok(!pred('你好').includes('像') && pred('你好').includes('嗎'), '語料斷詞切錯邊的不拿來聯想（你好｜像 其實是 你｜好像）');
  t.ok(['你', '他', '我', '想你'].every((w) => !pred(w).includes('媽') && !pred(w).includes('娘')), '擋掉的搭配不會出現');
  convB.setScript('hans'); t.ok(convB.predict('今天', 12).some((p) => p.t === '天气') && convB.predict('我们', 12).some((p) => p.t === '应该'), '簡體也有'); convB.setScript('hant');
  t.eq(convB.predict('', 12), [], '沒有上文就沒有聯想');

  t.section('上下文詞組：正確率與速度（拼音，不帶聲調）');
  const runB = (list, script) => { let ok = 0, ms = 0, n = 0, worst = 0; const miss = []; for (const c of list) { const en = pyB({ script }); let res; for (const ch of c.py) { const t0 = process.hrtime.bigint(); res = en.feed(ch); const dt = Number(process.hrtime.bigint() - t0) / 1e6; ms += dt; n++; if (dt > worst) worst = dt; } if (c[script].includes(res.candidates[0].t)) ok++; else miss.push(c.py + '→' + res.candidates[0].t); } return { ok, miss, avg: ms / n, worst }; };
  const A2 = runB(cases, 'hant'), B2 = runB(cases, 'hans'), C2 = runB(cases.holdout, 'hant'), D2 = runB(cases.fresh, 'hant'), E2 = runB(cases.fresh, 'hans'), F1 = run(cases.ctx, 'hant'), F2 = runB(cases.ctx, 'hant'), G2 = runB(cases.ctx, 'hans');
  t.ok(A2.ok >= 98 && A2.ok >= A.ok, '100 句（繁體）：' + A.ok + ' → ' + A2.ok + '（門檻 98，而且不能比沒掛的少）；沒中的：' + A2.miss.join(' '));
  t.ok(B2.ok >= 98 && B2.ok >= B.ok, '100 句（簡體）：' + B.ok + ' → ' + B2.ok + '（門檻 98）；沒中的：' + B2.miss.join(' '));
  t.ok(C2.ok >= 36 && C2.ok >= C.ok, '第二份 40 句：' + C.ok + ' → ' + C2.ok + '（門檻 36）；沒中的：' + C2.miss.join(' '));
  t.ok(D2.ok >= 27 && E2.ok >= 27, '第三份 30 句：繁 ' + D.ok + ' → ' + D2.ok + '、簡 ' + E.ok + ' → ' + E2.ok + '（門檻 27）；沒中的：' + D2.miss.join(' '));
  t.ok(F2.ok >= 51 && G2.ok >= 51 && F2.ok >= F1.ok + 15, '同音字 63 句（動工前先寫好、沒拿來調）：' + F1.ok + ' → 繁 ' + F2.ok + '、簡 ' + G2.ok + '（門檻 51）；沒中的：' + F2.miss.join(' '));
  t.ok(A2.avg < 6, '每按一鍵平均 ' + A2.avg.toFixed(2) + ' ms（沒掛 ' + A.avg.toFixed(2) + ' ms；門檻 6 ms）');
  t.ok(Math.max(A2.worst, B2.worst, C2.worst, F2.worst) < 250, '最慢的一鍵 ' + Math.max(A2.worst, B2.worst, C2.worst, F2.worst).toFixed(0) + ' ms（門檻 250 ms）');
};

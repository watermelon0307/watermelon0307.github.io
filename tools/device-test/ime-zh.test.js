/* 內建輸入法 · 中文（os/ime/zh.js）：拼音切音節、整句轉換、簡拼、繁／簡、注音與聲調、學習、聯想
   整句轉換的正確率門檻訂得比實際量到的低一點（量到的數字寫在 docs/ime.md）；句子在 ime-zh-cases.js。 */
'use strict';
const L = require('./ime-lib.js');
const cases = require('./ime-zh-cases.js');

module.exports = async function (t) {
  const Z = L.mod('zh'), lex = Z.open(L.data('zh'));
  const py = (opt) => Z.pinyin(lex, Object.assign({ script: 'hant', learn: false }, opt || {}));
  const zy = (opt) => Z.zhuyin(lex, Object.assign({ script: 'hant', learn: false }, opt || {}));
  const top = (e, keys, n) => L.type(e, keys).last.candidates.slice(0, n || 1).map((c) => c.t);
  const first = (keys, opt) => top(py(opt), keys)[0];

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
};

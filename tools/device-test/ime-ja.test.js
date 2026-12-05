/* 內建輸入法 · 日文（os/ime/ja.js）：羅馬字 → 假名、假名 → 漢字／片假名、按鍵行為
   轉換正確率的門檻訂得比實際量到的低一點（量到的數字寫在 docs/ime.md）；清單在 ime-ja-cases.js。 */
'use strict';
const L = require('./ime-lib.js');
const cases = require('./ime-ja-cases.js');

module.exports = async function (t) {
  const J = L.mod('ja'), dict = J.open(L.data('ja'));
  const kana = (s) => { const r = J.romaji(s, true); return r.kana + r.rest; };

  t.section('羅馬字表：五十音、濁音、拗音都有');
  const GOJUON = 'あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほまみむめもやゆよらりるれろわをんがぎぐげござじずぜぞだぢづでどばびぶべぼぱぴぷぺぽ';
  const out = new Set(Object.values(J.TABLE));
  t.eq([...GOJUON].filter((c) => !out.has(c)), [], '清音、濁音、半濁音每一個都打得出來');
  const YOON = 'きゃ きゅ きょ しゃ しゅ しょ ちゃ ちゅ ちょ にゃ にゅ にょ ひゃ ひゅ ひょ みゃ みゅ みょ りゃ りゅ りょ ぎゃ ぎゅ ぎょ じゃ じゅ じょ びゃ びゅ びょ ぴゃ ぴゅ ぴょ ふぁ ふぃ ふぇ ふぉ てぃ でぃ うぃ うぇ'.split(' ');
  t.eq(YOON.filter((c) => !out.has(c)), [], '拗音與外來語用的音');
  for (const c of 'ぁぃぅぇぉゃゅょっゎ') t.ok(out.has(c), '小假名 ' + c);
  let round = 0; const wrong = []; for (const k in J.TABLE) if (/^[a-z']+$/.test(k)) { round++; if (kana(k) !== J.TABLE[k]) wrong.push(k); }
  t.eq(wrong, [], '表裡每一種拼法單獨打都得到對的假名（' + round + ' 種）');
  t.ok(round >= 220, '拼法夠多（' + round + ' 種）');

  t.section('羅馬字 → 假名：容易錯的地方');
  const R = { konnnichiha: 'こんにちは', konnichiha: 'こんいちは', "kon'nichiha": 'こんにちは', kanji: 'かんじ', kannji: 'かんじ', "kan'i": 'かんい', kani: 'かに', sannpo: 'さんぽ', sanpo: 'さんぽ', honnya: 'ほんや', "hon'ya": 'ほんや', honya: 'ほにゃ',
    kitte: 'きって', gakkou: 'がっこう', zasshi: 'ざっし', matcha: 'まっちゃ', maccha: 'まっちゃ', icchi: 'いっち', happyou: 'はっぴょう', xtu: 'っ', ltu: 'っ', xtsu: 'っ', atxtu: 'あtっ', sha: 'しゃ', sya: 'しゃ', shi: 'し', si: 'し', chi: 'ち', ti: 'ち', tsu: 'つ', tu: 'つ', fu: 'ふ', hu: 'ふ', ji: 'じ', zi: 'じ', jya: 'じゃ', ja: 'じゃ', zya: 'じゃ',
    'ko-hi-': 'こーひー', 'ra-men': 'らーめん', 'su-pa-': 'すーぱー', xa: 'ぁ', la: 'ぁ', xyu: 'ゅ', thi: 'てぃ', dhi: 'でぃ', fa: 'ふぁ', vu: 'ゔ', wo: 'を', nn: 'ん', n: 'ん', toukyou: 'とうきょう', oneesan: 'おねえさん', ookii: 'おおきい', shinbun: 'しんぶん', shimbun: 'しmぶん', kyouto: 'きょうと', ryokou: 'りょこう', 'a,i.u': 'あ、い。う' };
  for (const k in R) t.eq(kana(k), R[k], k + ' → ' + R[k]);
  t.eq(J.romaji('kon', false), { kana: 'こ', rest: 'n' }, '打到一半的 n 先留著（後面接母音是な行，接子音才是ん）');
  t.eq(J.romaji('ky', false), { kana: '', rest: 'ky' }, '打到一半的拗音先留著');
  t.eq(J.toKata('こんにちは、らーめん'), 'コンニチハ、ラーメン', '平假名 → 片假名');
  t.eq(J.toHira('コーヒー'), 'こーひー', '片假名 → 平假名');

  t.section('按鍵：空白變換、Enter 確定、倒退');
  let e = J.create(dict, { learn: false });
  let r = L.type(e, 'nihongo');
  t.eq([r.last.preedit, r.out], ['にほんご', ''], '邊打邊變假名，還沒送出');
  t.ok(r.last.candidates.length > 3 && r.last.candidates.some((c) => c.t === 'ニホンゴ') && r.last.candidates.some((c) => c.t === 'にほんご'), '候選裡有漢字、平假名與片假名');
  r = e.feed('SPACE'); t.eq([r.preedit, r.sel, r.commit], ['日本語', 0, ''], '空白：變成第一個候選（還沒送出）');
  r = e.feed('SPACE'); t.eq(r.sel, 1, '再按空白：下一個候選');
  r = e.feed('BS'); t.eq([r.preedit, r.sel], ['にほんご', -1], '倒退：回到假名');
  r = e.feed('BS'); t.eq(r.preedit, 'にほん', '再倒退：刪一個假名');
  e.feed('SPACE'); r = e.feed('ENTER'); t.eq([r.commit, r.preedit], ['日本', ''], 'Enter：送出選到的候選');
  e = J.create(dict, { learn: false }); L.type(e, 'arigatou'); r = e.feed('ENTER'); t.eq(r.commit, 'ありがとう', '沒變換就按 Enter：送出假名');
  e = J.create(dict, { learn: false }); r = L.type(e, 'hon'); t.eq(r.last.preedit, 'ほn', '結尾的 n 還沒定'); r = e.feed('ENTER'); t.eq(r.commit, 'ほん', '送出時結尾的 n 變成 ん');
  e = J.create(dict, { learn: false }); L.type(e, 'gakkou'); e.feed('SPACE'); r = e.feed('n'); t.eq([r.commit, r.preedit], ['学校', 'n'], '變換中直接打下一個字：先確定目前選的');
  e = J.create(dict, { learn: false }); t.eq(e.feed('SPACE').handled, false, '沒在組字時，空白交回鍵盤'); t.eq(e.feed('BS').handled, false, '沒在組字時，倒退交回鍵盤'); t.eq(e.feed('ENTER').handled, false, '沒在組字時，Enter 交回鍵盤');
  t.eq(e.feed(',').commit, '、', '沒在組字時的標點直接送全形');
  e = J.create(dict, { learn: false }); L.type(e, 'watashiha'); r = e.pick(e.cands.findIndex((c) => c.t === '私')); t.eq([r.commit, r.preedit], ['私', 'は'], '只選前面一段：剩下的假名留著繼續');

  t.section('ひらがな／カタカナ／英数');
  e = J.create(dict, { learn: false }); e.setMode('kata'); r = L.type(e, 'terebi'); t.eq(r.last.preedit, 'テレビ', '片假名模式：顯示片假名'); t.eq(e.feed('ENTER').commit, 'テレビ', '片假名模式：Enter 送出片假名');
  e.setMode('latin'); t.eq(e.feed('a').commit, 'a', '英數模式：直接送出字母'); t.eq(e.feed('SPACE').handled, false, '英數模式：空白交回鍵盤');
  e.setMode('hira'); L.type(e, 'neko'); r = e.setMode('kata'); t.eq(r.commit, 'ねこ', '切換模式時先把組到一半的送出');

  t.section('學習：選過的寫法下次排前面（只在這次建立的引擎裡，不寫到任何地方）');
  const user = new J.MemUser(); e = J.create(dict, { user, learn: true }); L.type(e, 'kiku');
  const first = e.cands[0].t, alt = e.cands.find((c) => c.t !== first && !c.kana && c.len === 2);
  e.pick(e.cands.indexOf(alt)); L.type(e, 'kiku'); t.eq(e.cands[0].t, alt.t, 'きく：選過「' + alt.t + '」之後它排第一（原本是「' + first + '」）');
  e = J.create(dict, { user: new J.MemUser(), learn: false }); L.type(e, 'kiku'); e.pick(1); L.type(e, 'kiku'); t.eq(e.cands[0].t, first, '關掉學習就不記');

  t.section('轉換正確率');
  const score = (list) => { let top1 = 0, top5 = 0; const miss = []; for (const c of list) { const en = J.create(dict, { learn: false }), a = L.type(en, c.ro).last.candidates.slice(0, 5).map((x) => x.t); if (c.want.includes(a[0])) top1++; else miss.push(c.ro + '→' + a[0]); if (a.some((x) => c.want.includes(x))) top5++; } return { top1, top5, miss }; };
  const a = score(cases), b = score(cases.fresh);
  t.ok(a.top1 >= 60, '調校用的 ' + cases.length + ' 個常用詞與短句：第一候選正確 ' + a.top1 + '（門檻 60）；沒中的：' + a.miss.join(' '));
  t.ok(a.top5 >= 62, '同上，前五個候選裡有正確答案 ' + a.top5 + '（門檻 62）');
  t.ok(b.top1 >= 18, '事後才寫、沒調過的 ' + cases.fresh.length + ' 個：第一候選正確 ' + b.top1 + '（門檻 18）；沒中的：' + b.miss.join(' '));
  t.ok(b.top5 >= 23, '同上，前五個候選裡有正確答案 ' + b.top5 + '（門檻 23）');
};

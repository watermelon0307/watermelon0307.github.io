// 詞庫的純邏輯：羅馬字、注音與拼音互換、字上面的讀音、出題
import test from 'node:test';
import assert from 'node:assert/strict';
import { toRomaji, toPinyin, toZhuyin, fillReading } from '../../chizu/modules/lexicon/read.mjs';
import { furigana, readingBefore } from '../../chizu/modules/cards/ruby.mjs';
import { buildQuiz, asked, distractors, random } from '../../chizu/modules/cards/quiz-logic.mjs';

test('假名 → 羅馬字：拗音、促音、長音、撥音、外來語', () => { for (const [a, b] of [['しゅうかん', 'shuukan'], ['がっこう', 'gakkou'], ['マッチ', 'matchi'], ['テーブル', 'tēburu'], ['きんようび', "kin'youbi"], ['ファイル', 'fairu'], ['パーティー', 'pātī'], ['じゃ', 'ja'], ['りょこう', 'ryokou'], ['漢字', '']]) assert.equal(toRomaji(a), b, a); });
test('注音 ↔ 拼音：聲調位置、ü、零聲母、輕聲，來回一樣', () => {
  for (const [z, p] of [['ㄧㄣˊ ㄏㄤˊ', 'yín háng'], ['ㄗ ㄗ ㄅㄨˋ ㄐㄩㄢˋ', 'zī zī bù juàn'], ['ㄌㄩˇ ㄒㄧㄥˊ', 'lǚ xíng'], ['ㄉㄨㄟˋ', 'duì'], ['ㄐㄧㄡˇ', 'jiǔ'], ['ㄕ', 'shī'], ['ㄨㄥ', 'wēng'], ['ㄒㄩㄥˊ', 'xióng'], ['˙ㄇㄚ', 'ma'], ['ㄦˋ', 'èr'], ['ㄍㄨㄥ', 'gōng'], ['ㄋㄩˇ ㄏㄞˊ', 'nǚ hái']]) { assert.equal(toPinyin(z), p, z); assert.equal(toZhuyin(p), z, p); }
  assert.equal(toZhuyin('yínháng'), 'ㄧㄣˊ ㄏㄤˊ'); assert.equal(toZhuyin('lv3 xing2'), 'ㄌㄩˇ ㄒㄧㄥˊ'); assert.equal(toZhuyin('hello'), ''); assert.deepEqual(fillReading({ lang: 'zh', title: '銀行', reading: 'yín háng' }), { reading: 'ㄧㄣˊ ㄏㄤˊ', roman: 'yín háng' }); assert.deepEqual(fillReading({ lang: 'ja', title: 'ねこ' }), { reading: '', roman: 'neko' });
});
test('讀音標在對的字上面', () => { const f = (a, b) => furigana(a, b)?.map((x) => (x.r ? `${x.t}(${x.r})` : x.t)).join(''); assert.equal(f('食べる', 'たべる'), '食(た)べる'); assert.equal(f('取り引き', 'とりひき'), '取(と)り引(ひ)き'); assert.equal(f('お母さん', 'おかあさん'), 'お母(かあ)さん'); assert.equal(f('銀行', 'ㄧㄣˊ ㄏㄤˊ'), '銀(ㄧㄣˊ)行(ㄏㄤˊ)'); assert.equal(furigana('テレビ', 'てれび'), null); assert.equal(furigana('食べる', 'のむ'), null); assert.equal(readingBefore('毎日食べる', 'たべる').skip, 2); assert.equal(readingBefore('お母さん', 'おかあさん').parts[1].r, 'かあ'); assert.equal(readingBefore('と友達', 'ともだち').parts[0].r, 'ともだち'); });
test('出題：干擾選項不重複、不會剛好也對，題目數量對，種類都有', () => {
  const items = Array.from({ length: 14 }, (_, i) => ({ id: 'w' + i, term: 'word' + String.fromCharCode(97 + i), meaning: '意思' + i, lang: 'en-US' })), q = buildQuiz(items, { types: ['choice', 'dictation', 'spell', 'match'], count: 12, seed: 0.42 }); assert.equal(asked(q), 12); assert.deepEqual(new Set(q.map((x) => x.type)), new Set(['choice', 'dictation', 'spell', 'match'])); assert.equal(q.at(-1).type, 'match');
  for (const x of q.filter((k) => k.type === 'choice')) { assert.equal(new Set(x.options).size, x.options.length); assert.equal(x.options.filter((o) => x.right.includes(o)).length, 1); } assert.ok(!distractors('蘋果', ['蘋果', '**蘋果**', '香蕉', '梨'], 3, random(0.3)).some((x) => /蘋果/.test(x)));
  const only = buildQuiz(items.slice(0, 1), { types: ['choice'], count: 5, seed: 0.1 }); assert.equal(only[0].type, 'spell', '只有一個字，做不出選擇題就改拼字'); const m = buildQuiz(items, { types: ['match'], count: 10, seed: 0.7 }); assert.ok(m.every((x) => x.type === 'match')); assert.equal(asked(m), 10); const cl = buildQuiz([{ id: 'c', term: '', ask: '\uE000\uE001最高', meaning: '玉山' }], { types: ['choice'], count: 1 }); assert.equal(cl[0].type, 'spell');
});

// 學院題庫：每一題都要有唯一的正確答案、四個不同的選項與說明；題號不重複，重開考卷選項不換位置
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { LANGS, SKILLS, TESTABLE, expand, practice, rawBank, sizeOf } from '../../chizu/modules/academy/bank/index.mjs';
import { convert } from '../../chizu/modules/academy/bank/yuwen.mjs';

test('每個語言、每一級、每種題型都有題目，而且寫得完整', async () => {
  const ids = new Set();
  for (const lang of Object.keys(LANGS)) {
    const raw = await rawBank(lang); assert.deepEqual(Object.keys(raw), LANGS[lang].levels.map(String), lang);
    for (const level of LANGS[lang].levels) for (const skill of Object.keys(SKILLS)) {
      assert.ok(raw[level][skill]?.length, `${lang} ${level} 缺 ${skill}`);
      if (TESTABLE.includes(skill)) for (const q of expand(raw, lang, level, skill)) {
        assert.ok(!ids.has(q.id), '題號重複 ' + q.id); ids.add(q.id);
        assert.equal(new Set(q.options).size, 4, `選項要四個不同的：${q.id} ${q.q}`); assert.ok(q.options.every((o) => o.trim()), q.id);
        assert.ok(q.answer >= 0 && q.explain.length > 5 && q.q.length > 3, q.id);
        if (skill === 'reading') assert.ok(q.passage.text.length > 60 && q.passage.zh, q.id);
        if (skill === 'listening') assert.ok(q.say.every(([who, line]) => who && line) && q.zh, q.id);
      }
      if (skill === 'writing') for (const w of raw[level][skill]) { const size = sizeOf(w.sample, lang); assert.ok(w.points.length >= 3 && size >= w.min, `${lang} ${level} 範例短於自己要求的長度：${size}/${w.min}`); }
      if (skill === 'speaking') for (const s of raw[level][skill]) assert.ok(s[0] && s[1] && (lang !== 'ja' || s[2]), s[0]);
    }
  }
  assert.ok(ids.size > 380, '題數 ' + ids.size);
});

test('選項順序固定，正確答案不會都在同一格', async () => {
  const raw = await rawBank('ja'), a = expand(raw, 'ja', 'N3', 'grammar'), b = expand(raw, 'ja', 'N3', 'grammar');
  assert.deepEqual(a, b);
  const all = Object.keys(raw).flatMap((lv) => expand(raw, 'ja', lv, 'vocab')), spread = [0, 1, 2, 3].map((n) => all.filter((q) => q.answer === n).length);
  assert.ok(Math.min(...spread) >= 4, spread.join('/'));
  assert.equal((await practice('ko', '3', 'speaking')).length, 5);
});

test('餘溫題庫轉得過來，答案沒有跑掉', () => {
  for (const lang of ['ja', 'ko', 'en']) {
    const data = JSON.parse(readFileSync(new URL(`../../os/academy/${lang}.json`, import.meta.url))), list = convert(data, lang), src = new Map(data.q.map((q) => ['yw.' + q.id, q]));
    assert.ok(list.length > 60, lang + list.length);
    for (const q of list) { const o = src.get(q.id); assert.equal(q.options[q.answer], o.o[o.a]); if (q.skill === 'reading') assert.ok(q.passage?.text, q.id); }
  }
});

// A translated label, full-width spelling or alternate name must map back
// to the same interest, even when the rest of the app uses another language.
import assert from 'node:assert/strict';
import {
  tags,
  planets,
  selectionKey,
  official,
  searchTags,
  warmSearch,
  tagKey,
  maxInterests,
} from '../../os/social/stars/catalog.mjs';
import { language, languages, tr, setLanguage } from '../../os/social/stars/tag-language.mjs';

const headings = planets.flatMap(({ title, sections }) => [title, ...sections.map((s) => s.title)]);
const terms = [...new Set([...tags.values()].map((t) => t.label).concat(headings))];
assert.equal(maxInterests, 50);
assert.equal(languages.length, 4);
assert(terms.length >= 5000);

// Browsing must not do all 5,000+ rows at once. Stop work when the picker
// closes. A search made before the next idle slot must still be complete.
const idle = [];
let visible = true;
const previousIdle = globalThis.requestIdleCallback;
try {
  globalThis.requestIdleCallback = (fn) => idle.push(fn);
  warmSearch(() => visible);
  warmSearch(() => visible);
  assert.equal(idle.length, 1);
  idle.shift()({ timeRemaining: () => 0 });
  const indexed = () => [...tags.values()].filter((t) => t.q).length;
  const first = indexed();
  assert(first > 0 && first < tags.size);
  visible = false;
  idle.shift()({ timeRemaining: () => 50 });
  assert.equal(indexed(), first);
  assert.equal(idle.length, 0);
  assert.equal(searchTags('drawing')[0].id, 'art/素描');
  assert.equal(indexed(), tags.size);
} finally {
  if (previousIdle) globalThis.requestIdleCallback = previousIdle;
  else delete globalThis.requestIdleCallback;
}
for (const [locale] of languages) {
  setLanguage(locale);
  assert.equal(language(), locale);
  for (const term of terms) {
    assert(tr(term).trim(), term);
    if (locale === 'en')
      assert.doesNotMatch(tr(term), /[\p{Script=Han}\p{Script=Katakana}\p{Script=Hiragana}]/u, term);
  }
  for (const t of tags.values()) {
    const found = official(tr(t.label));
    assert(found, locale + ' ' + t.label);
    assert.equal(selectionKey(found.id), selectionKey(t.id), locale + ' ' + t.id + ' → ' + tr(t.label));
  }
}
// The common-label shortcut and the Unicode path must agree on equivalent input.
for (const [plain, alternate] of [
  ['AI角色3D', 'ＡＩ 角色・３Ｄ'],
  ['日語', '日　語'],
  ['JPOP', 'ｊ-Ｐｏｐ'],
  ['C++', 'Ｃ＋＋'],
  ['C#', 'Ｃ＃'],
  ['ねこ', 'ﾈｺ'],
]) {
  assert.equal(tagKey(plain), tagKey(alternate));
}
assert.notEqual(tagKey('C'), tagKey('C++'));
assert.notEqual(tagKey('C#'), tagKey('C++'));
assert.notEqual(selectionKey('tech/Go'), selectionKey('gaming/圍棋'));
for (const [id, values] of [
  ['nature/貓咪', ['貓咪', '猫咪', '猫', 'ねこ', 'ﾈｺ', 'cat', 'ＣＡＴＳ']],
  ['language/日語', ['日语', '日本語', 'にほんご', 'Japanese']],
  ['food/日式料理', ['日本料理', 'Japanese cuisine']],
  ['art/插畫', ['插画', 'イラスト', 'illustration']],
  ['art/素描', ['drawing', 'デッサン']],
  ['music/J-POP', ['ｊＰＯＰ', 'じぇいぽっぷ', 'Japanese Pop']],
  ['gaming/Minecraft', ['麥塊', '我的世界', 'マイクラ', 'Minecraft']],
  ['gaming/寶可夢', ['ポケモン', 'Pokemon', 'Pokémon', 'Poke\u0301mon']],
  ['gaming/太鼓達人', ['太鼓之達人', '太鼓の達人', 'Taiko no Tatsujin']],
  ['study/學習搭子', ['study buddies', '勉強仲間']],
  ['tech/AI', ['AI', 'Artificial intelligence']],
  ['study/星系', ['銀河の研究', 'Galaxies']],
  ['garden/銀河', ['天の川', 'Milky way']],
]) {
  for (const q of values) {
    const hits = searchTags(q);
    assert.equal(selectionKey(hits[0].id), selectionKey(id), q);
    assert.equal(selectionKey('custom/' + q), selectionKey(id), q);
    assert.equal(new Set(hits.map((t) => selectionKey(t.id))).size, hits.length, q);
  }
}
assert.equal(official('J'), undefined);
console.log(
  'PASS',
  tags.size,
  'catalog IDs and',
  terms.length,
  'distinct names and headings in four languages, aliases, priorities and selection equivalence',
);

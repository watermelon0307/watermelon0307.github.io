// 作品比對：同一部不同寫法要認得，不同改編不能合併，不確定不能亂猜。node tools/den-test/works.test.mjs
import { strict as assert } from 'node:assert';
import { loadWorks, norm, find, suggest, keyOf, season, bare, kin, works, baseKey } from '../../os/den/works.mjs';
await loadWorks();
const id = (t, c) => find(t, c)?.work.id;

for (const [a, b] of [['ＢＡＮＧ　Ｄｒｅａｍ！', 'bang dream'], ['進撃の巨人', '進擊の巨人'], ['ＭＩＬＧＲＡＭ', 'milgram'], ['カゲロウデイズ', 'かげろうでいず'], ['Re:ゼロ', 're ゼロ'], ['K-ON!', 'kon']]) assert.equal(norm(a), norm(b), a + ' / ' + b);
console.log('✓ 正規化：全半形、大小寫、繁簡日漢字、假名、標點');

for (const [t, want] of Object.entries({ 魔法少女小圓: 'madoka', 魔法少女小圆: 'madoka', '魔法少女まどか☆マギカ': 'madoka', 'puella magi MADOKA magica': 'madoka', 小圓: 'madoka', '《進擊的巨人》': 'aot', 进击的巨人: 'aot', 進撃の巨人: 'aot', 'attack on titan': 'aot', AOT: 'aot',
  '孤獨搖滾!': 'bocchi', 孤独摇滚: 'bocchi', ぼざろ: 'bocchi', MILGRAM: 'milgram', ミルグラム: 'milgram', 陽炎project: 'kagepro', 阳炎Project: 'kagepro', カゲプロ: 'kagepro', 魔法少女網站: 'mahou-site', 魔法少女サイト: 'mahou-site', 實況主的逃脫遊戲: 'naka-genome' })) assert.equal(id(t), want, t);
console.log('✓ 使用者原文裡的六部，用中、日、英、簡稱、繁簡都找得到');

assert.equal(id('魔法少女'), undefined); assert.equal(id('巨人的進擊'), undefined); assert.equal(id('一部不存在的作品'), undefined); assert.equal(find(''), null);
assert.ok(suggest('魔法少女').length >= 3);
console.log('✓ 只對得上一部分的不算找到，只當提示');

assert.deepEqual(season('孤獨搖滾 第二季'), { base: '孤獨搖滾', season: 2 }); assert.deepEqual(season('進撃の巨人 3期'), { base: '進撃の巨人', season: 3 }); assert.deepEqual(season('Mob Psycho 100 S2'), { base: 'Mob Psycho 100', season: 2 }); assert.equal(season('86').season, 0); assert.equal(season('第一部').season, 0);
assert.equal(find('孤獨搖滾 第二季').season, 2); assert.equal(id('孤獨搖滾 第二季'), 'bocchi');
assert.equal(bare('1. 《孤獨搖滾！》'), '孤獨搖滾！'); assert.equal(bare('- 86'), '86'); assert.equal(bare('100萬個我'), '100萬個我');
console.log('✓ 季數、清單編號、書名號');

const anime = keyOf({ title: '孤獨搖滾！', cat: 'anime' }), manga = keyOf({ title: 'ぼっち・ざ・ろっく！', cat: 'manga' });
assert.notEqual(anime, manga); assert.equal(baseKey(anime), baseKey(manga));
assert.notEqual(baseKey(keyOf({ title: '陽炎Project' })), baseKey(keyOf({ title: '目隱都市的演繹者' }))); assert.ok(kin('kagepro').some((w) => w.id === 'mekakucity'));
assert.notEqual(baseKey(keyOf({ title: '魔法少女小圓' })), baseKey(keyOf({ title: '劇場版 魔法少女小圓 [新篇] 叛逆的物語' })));
assert.equal(keyOf({ title: '我自己寫的小說', cat: 'oc' }), keyOf({ title: '我自己写的小说 ', cat: 'oc' })); assert.match(keyOf({ title: '我自己寫的小說', cat: 'oc' }), /^t:/); assert.equal(keyOf({ title: ' ' }), '');
console.log('✓ 不同改編是不同的一筆；同系列連得起來；對照表沒有的也能對照');

const seen = new Set(), cats = new Set('anime film manga novel game project vocaloid vtuber stage doujin oc live trpg'.split(' '));
for (const w of works()) { assert.ok(!seen.has(w.id), '編號重複 ' + w.id); seen.add(w.id); assert.ok(cats.has(w.cat), w.id + ' 分類'); assert.ok(w.title && [...w.title].length <= 120, w.id); assert.ok(!w.year || (w.year > 1800 && w.year < 2030), w.id + ' 年份'); assert.ok(w.topic.length <= 12, w.id + ' 題材不能是一段簡介'); }
// 同一大類裡兩部作品不能有同一個名字，不然會認錯
const dup = new Map(); for (const w of works()) for (const n of new Set([w.title, w.ja, w.en, ...w.alt].filter(Boolean).map(norm))) { const k = n + '@' + w.cat; if (dup.has(k)) console.log('  同名：', n, dup.get(k), w.id); dup.set(k, w.id); }
console.log('✓ 對照表 ' + works().length + ' 部：編號不重複、分類正確、沒有塞簡介');

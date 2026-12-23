// 筆記開頭的 YAML：讀對、寫回去一樣、只改動到的欄位
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseYaml, toYaml, patchYaml, sameValue, YamlError } from '../../chizu/fmt/yaml.mjs';

test('Obsidian 會用到的每一種寫法', () => {
  assert.deepEqual(parseYaml('title: 微積分\ntags: [數學, 大一, "a, b"]\ndate: 2026-12-24\naliases:\n  - 微積\n  - Calculus I\npublished: true\ncount: 12\nratio: 0.5\nempty:\nnothing: null\nurl: https://example.com/a?b=1#frag\ntime: 12:30\nphone: "0912345678"\n中文鍵: 值 # 註解\n"含 空白": 甲'),
    { title: '微積分', tags: ['數學', '大一', 'a, b'], date: '2026-12-24', aliases: ['微積', 'Calculus I'], published: true, count: 12, ratio: 0.5, empty: null, nothing: null, url: 'https://example.com/a?b=1#frag', time: '12:30', phone: '0912345678', 中文鍵: '值', '含 空白': '甲' });
  assert.deepEqual(parseYaml('tags:\n- a\n- b\ntext: |\n  第一行\n    縮排\n  第三行\n\nfolded: >-\n  one\n  two\n\n  three\nmulti: this is\n  a long\n  line'), { tags: ['a', 'b'], text: '第一行\n  縮排\n第三行\n', folded: 'one two\nthree', multi: 'this is a long line' });
  assert.deepEqual(parseYaml('a:\n  - - 1\n    - 2\n  - [3, 4]\nb: "[[筆記]]"\nc: ["[[A]]", "[[B|x]]"]\nd: -5\ne: "-5"\nf: \'it\'\'s\'\ng: {x: 1, y: [2, 3]}\nh: "第一\\n第二\\u4E2D"\nlist:\n  - name: 甲\n    age: 3\n  - name: 乙'),
    { a: [[1, 2], [3, 4]], b: '[[筆記]]', c: ['[[A]]', '[[B|x]]'], d: -5, e: '-5', f: "it's", g: { x: 1, y: [2, 3] }, h: '第一\n第二中', list: [{ name: '甲', age: 3 }, { name: '乙' }] });
  assert.deepEqual(parseYaml(''), {}); assert.deepEqual(parseYaml('# 只有註解\n\n'), {}); assert.equal(parseYaml('a: 0912345678').a, '0912345678', '開頭有零的是電話'); assert.deepEqual(parseYaml('a: [1,\n  2]\r\nb: 1'), { a: [1, 2], b: 1 });
  assert.equal(Object.getPrototypeOf(parseYaml('__proto__: {x: 1}')), Object.prototype); assert.equal({}.x, undefined);
});

test('壞掉的 YAML：說得出第幾行、哪裡不對', () => {
  for (const [text, line, says] of [['a: [1, 2\nb: 3', 1, /括號沒有關起來/], ['a: 1\nb: "x', 2, /引號沒有關起來/], ['a: 1\n  b: 2\n c: 3', 2, /縮排|名稱/], ['a: &x 1', 1, /不支援/], ['一段文字\n第二段: 1', 2, /./]]) assert.throws(() => parseYaml(text), (e) => e instanceof YamlError && says.test(e.message) && e.message.startsWith(`第 ${line} 行`), text);
});

test('寫出去：需要的才加引號，讀回來一樣', () => {
  assert.equal(toYaml({ title: '甲', tags: ['a', 'b'], n: 3, ok: true, none: null, empty: [], phone: '0912', yes: 'yes', colon: 'a: b', date: '2026-12-24', long: '一\n二\n', link: '[[筆記]]' }), 'title: 甲\ntags:\n  - a\n  - b\nn: 3\nok: true\nnone:\nempty: []\nphone: "0912"\n"yes": "yes"\ncolon: "a: b"\ndate: 2026-12-24\nlong: |\n  一\n  二\nlink: "[[筆記]]"');
  let seed = 7; const rnd = (n) => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return (seed >> 8) % n; };
  const texts = ['甲', 'a b', '- x', '# 註', 'a: b', 'a #b', '[x]', '{y}', '"q"', "it's", 'true', 'No', '12', '1.5', '0912', '1e3', '~', 'null', '', ' 前', '後 ', '一\n二', '一\n\n二\n', '\t', '|', '>', '%', '@', '`', '&a', '*b', '!c', '?', ':', 'a:', '-', '--- ', '2026-12-24', '12:30', '\\', '\\n', '：', '\u0007', '😀', ' \n x'];
  const value = (d) => { const k = rnd(10); return k < 5 || !d ? texts[rnd(texts.length)] : k === 5 ? rnd(1000) / 10 : k === 6 ? rnd(2) === 1 : k === 7 ? null : k === 8 ? Array.from({ length: rnd(4) }, () => value(d - 1)) : Object.fromEntries(Array.from({ length: rnd(4) }, () => [texts[rnd(texts.length)] || 'k', value(d - 1)])); };
  for (let i = 0; i < 6000; i++) { const v = Object.fromEntries(Array.from({ length: 1 + rnd(4) }, (_, j) => ['k' + j, value(3)])), text = toYaml(v); assert.ok(sameValue(parseYaml(text), v), JSON.stringify(v) + '\n' + text); }
});

test('只改有變的欄位：順序、引號、註解、清單寫法都留著', () => {
  const src = '# 開頭的說明\ntitle: "甲"   # 標題\ntags: [a, "b"] # 分類\n\n# 下面是狀態\nstatus: 進行中 # 註解\nlist:\n- 一\n- 二\nnote: |\n  多行\n  文字\nlast: 1';
  const data = parseYaml(src), patch = (change) => patchYaml(src, { ...data, ...change });
  assert.equal(patch({}), src); assert.equal(patch({ status: '完成' }), src.replace('進行中', '完成')); assert.equal(patch({ title: '乙' }), src.replace('"甲"   #', '乙   #')); assert.equal(patch({ tags: ['a', 'c, d'] }), src.replace('"b"', '"c, d"'));
  assert.equal(patch({ list: ['一', '三'] }), src.replace('- 二', '- 三')); assert.equal(patch({ tags: undefined }), src.replace('tags: [a, "b"] # 分類\n', '')); assert.equal(patch({ 新的: 5 }), src + '\n新的: 5'); assert.equal(patch({ note: '一行' }), src.replace('|\n  多行\n  文字', '一行'));
  assert.equal(patchYaml('壞掉: [', { a: 1 }), 'a: 1');
  for (const [k, v] of Object.entries({ status: null, last: [1, 2], tags: [], title: 'a: b', list: { x: 1 } })) assert.deepEqual(parseYaml(patch({ [k]: v })), { ...data, [k]: v });
});

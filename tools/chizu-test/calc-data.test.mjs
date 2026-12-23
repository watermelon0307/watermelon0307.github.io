// 資料互轉：CSV ↔ JSON（含攤平）、YAML ↔ JSON、從貼上的文字認出表格、JSON 寫錯時說哪裡錯。
import test from 'node:test';
import assert from 'node:assert/strict';
import { DataError, YamlError, csvToJson, detectTable, jsonToCsv, jsonToRows, jsonToYaml, readJson, yamlToJson } from '../../chizu/calc/data.mjs';

test('CSV → JSON：型別、編號、空白、重複與沒有名字的欄', () => {
  assert.deepEqual(csvToJson('編號,名稱,數量,單價,有貨,日期,電話,比例\n001,筆,3,"1,200.50",true,2026-12-24,0912345678,5%\n100,紙,,1e3,FALSE,,0223456789,\n\n,,,\n'), [
    { 編號: '001', 名稱: '筆', 數量: 3, 單價: 1200.5, 有貨: true, 日期: '2026-12-24', 電話: '0912345678', 比例: '5%' },
    { 編號: '100', 名稱: '紙', 數量: null, 單價: 1000, 有貨: false, 日期: null, 電話: '0223456789', 比例: null }]);
  assert.deepEqual(csvToJson('a,a,\n1,2,3,4'), [{ a: 1, a_2: 2, 欄3: 3, 欄4: 4 }]);
  assert.deepEqual(csvToJson('a\tb\n1\t12345678901234567890', { typed: false }), [{ a: '1', b: '12345678901234567890' }]);
  assert.deepEqual(csvToJson('1,2\n3,x', { header: false }), [[1, 2], [3, 'x']]);
  assert.deepEqual([csvToJson(''), csvToJson('只有標題')], [[], []]);
  const odd = csvToJson('__proto__,constructor\n1,2');
  assert.deepEqual([Object.keys(odd[0]), ({}).polluted, Object.getPrototypeOf(odd[0]) === Object.prototype], [['__proto__', 'constructor'], undefined, true]);
});

test('JSON → CSV：巢狀攤平、清單、指定欄位、防算式', () => {
  const data = [{ 名稱: '王', 地址: { 城市: '台北', 區: '大安' }, 標籤: ['a', 'b'], n: 0.1 + 0.2, ok: true, no: null }, { 名稱: '李', 地址: { 城市: '高雄', 郵遞區號: '800' }, 標籤: ['a;b'], 明細: [{ x: 1 }] }];
  assert.equal(jsonToCsv(data, { newline: '\n' }), '名稱,地址.城市,地址.區,地址.郵遞區號,標籤,n,ok,no,明細\n王,台北,大安,,a; b,0.30000000000000004,true,,\n李,高雄,,800,"[""a;b""]",,,,"[{""x"":1}]"\n'); // 第二筆才有的郵遞區號放在地址旁邊
  assert.deepEqual(jsonToRows([{ a: 1 }, { b: 2 }]), { columns: ['a', 'b'], rows: [[1, null], [null, 2]] });
  assert.equal(jsonToCsv([{ a: 1, b: 2 }], { columns: ['b', { key: 'a', title: '甲' }, '沒有'], newline: '\n' }), 'b,甲,沒有\n2,1,\n');
  assert.equal(jsonToCsv('[{"a":[1,2]},{"a":[3]}]', { arrays: 'index', newline: '\n' }), 'a.0,a.1\n1,2\n3,\n');
  assert.equal(jsonToCsv([{ a: '=1+1', b: -5, c: '-x' }], { guard: true, header: false, newline: '\n' }), "'=1+1,-5,'-x\n");
  assert.deepEqual([jsonToCsv([]), jsonToCsv([{}]), jsonToCsv({ a: 1 }, { newline: '\n' }), jsonToCsv([[1, 2], [3, null]], { newline: '\n' }), jsonToCsv([{ a: 1 }], { bom: true })[0]], ['', '', 'a\n1\n', '1,2\n3,\n', '\ufeff']);
  assert.throws(() => jsonToCsv('[1,'), (e) => e instanceof DataError && /第 1 行/.test(e.message));
  const loop = {}; loop.me = loop;
  assert.throws(() => jsonToCsv([loop]), /自己包著自己/);
});

test('攤平再還原：nested 會把點換回一層一層', () => {
  const data = [{ id: 1, 客戶: { 姓名: '王', 地址: { 城市: '台北' } }, 明細: [{ 品名: '筆', 數量: 3 }, { 品名: '紙', 數量: 5 }] }, { id: 2, 客戶: { 姓名: '李', 地址: { 城市: '高雄' } }, 明細: [{ 品名: '刀', 數量: 1 }] }];
  assert.deepEqual(csvToJson(jsonToCsv(data, { arrays: 'json' }), { nested: true }), data);
  assert.deepEqual(csvToJson(jsonToCsv(data, { arrays: 'index' }), { nested: true }), data);
  assert.deepEqual(csvToJson('a.b,a.c[0],a.c[1]\n1,2,3', { nested: true }), [{ a: { b: 1, c: [2, 3] } }]);
  csvToJson('__proto__.x,constructor.prototype.y\n1,2', { nested: true });
  assert.deepEqual([({}).x, ({}).y], [undefined, undefined]);
});

const COMPOSE = `# 一份常見的設定檔
version: "3.8"
services:
  web:
    image: nginx:1.25   # 後面有註解
    ports:
      - "80:80"
      - 443:443
    environment:
      - KEY=value with spaces
      - EMPTY=
    deploy: {replicas: 2, limits: [0.5, 512M]}
  db:
    image: 'postgres'
    command: >-
      postgres
      -c shared_buffers=256MB

      -c max_connections=200
volumes: {}
nothing:
tilde: ~
`, WORKFLOW = `name: 部署
on:
  push: {branches: [main, 'release/**']}
jobs:
  build:
    runs-on: ubuntu-latest
    steps:
    - uses: actions/checkout@v4
    - name: 測試
      run: |
        npm ci
        npm test -- --reporter="dot"

        echo "完成: $?"
    - {name: 結束, if: "always()"}
`, MIXED = `list:
- - 1
  - 2
-
  k: v
- "引號 \\"裡面\\" \\u4e2d\\n換行"
- '單引號 ''兩個'''
- plain text: with colon
- http://example.com/a#b
- multi
  line plain
- [ {a: 1}, [], "x,y", null, true, -0.5, 0x1F ]
keep: |+
  尾巴換行

strip: |-
  沒有換行
indent: |2
    前面兩格
  沒有
`;
test('YAML → JSON：跟 js-yaml 讀出來的一樣', () => {
  for (const [src, want] of [
    [COMPOSE, '{"version":"3.8","services":{"web":{"image":"nginx:1.25","ports":["80:80","443:443"],"environment":["KEY=value with spaces","EMPTY="],"deploy":{"replicas":2,"limits":[0.5,"512M"]}},"db":{"image":"postgres","command":"postgres -c shared_buffers=256MB\\n-c max_connections=200"}},"volumes":{},"nothing":null,"tilde":null}'],
    [WORKFLOW, '{"name":"部署","on":{"push":{"branches":["main","release/**"]}},"jobs":{"build":{"runs-on":"ubuntu-latest","steps":[{"uses":"actions/checkout@v4"},{"name":"測試","run":"npm ci\\nnpm test -- --reporter=\\"dot\\"\\n\\necho \\"完成: $?\\"\\n"},{"name":"結束","if":"always()"}]}}}'],
    [MIXED, '{"list":[[1,2],{"k":"v"},"引號 \\"裡面\\" 中\\n換行","單引號 \'兩個\'",{"plain text":"with colon"},"http://example.com/a#b","multi line plain",[{"a":1},[],"x,y",null,true,-0.5,31]],"keep":"尾巴換行\\n\\n","strip":"沒有換行","indent":"  前面兩格\\n沒有\\n"}']
  ]) { assert.equal(JSON.stringify(yamlToJson(src)), want); assert.deepEqual(yamlToJson(jsonToYaml(yamlToJson(src))), yamlToJson(src)); }
  assert.deepEqual(yamlToJson('base: &b\n  a: 1\n  t: [x]\njob:\n  <<: *b\n  a: 2\ncopy: *b'), { base: { a: 1, t: ['x'] }, job: { a: 2, t: ['x'] }, copy: { a: 1, t: ['x'] } });
  assert.deepEqual([yamlToJson('---\na: 1\n---\n- 2\n'), yamlToJson(''), yamlToJson('# 只有註解'), yamlToJson('一句話')], [[{ a: 1 }, [2]], null, null, '一句話']);
});
test('YAML 容易被改掉的內容都留著：日期、時刻、電話、是非字、很長的編號', () => {
  assert.deepEqual(yamlToJson('d: 2026-12-24\nt: 12:30\np: 0912345678\ny: yes\nn: no\nid: 12345678901234567890\nv: 1.10.0'), { d: '2026-12-24', t: '12:30', p: '0912345678', y: 'yes', n: 'no', id: '12345678901234567890', v: '1.10.0' });
  const tricky = { a: 'yes', b: '12:30', c: '0123', d: '1e3', e: '- x', f: 'a: b', g: 'a #b', h: '', i: ' 前後 ', j: '多行\n文字\n', k: "it's", l: 'null', m: '~', n: '\t', o: '2026-12-24', p: '😀', q: '*x', r: '第一行\n\n  第三行', 'key: x': 1, '': 2, 3: [[], {}, [[1]], [{ a: [] }]] };
  assert.deepEqual(yamlToJson(jsonToYaml(tricky)), tricky);
  for (const line of ["a: 'yes'", "b: '12:30'", "c: '0123'", "o: '2026-12-24'"]) assert.ok(jsonToYaml(tricky).includes(`${line}\n`), `${line} 要加引號，別的軟體才不會看成是非或數字`);
  assert.equal(jsonToYaml({ a: { b: [1, { c: 2, d: [] }] } }), 'a:\n  b:\n    - 1\n    - c: 2\n      d: []\n');
});
test('YAML 寫錯或不支援：說第幾行', () => {
  for (const [src, pattern] of [['a: 1\n\tb: 2', /第 2 行用了 Tab 縮排/], ['a: 1\n? x\n: y', /第 2 行.*不支援/], ['- 1\nb: 2', /第 2 行.*少了「- 」/], ['a: [1, 2', /第 1 行/], ['a: "沒收尾', /第 1 行.*引號/], ['a: 1\na: 2', /第 2 行/], ['a: *沒有', /第 1 行/], ['a: !custom x', /第 1 行.*標籤/], ['a:\n  b: 1\n c: 2', /第 3 行.*縮排/]]) assert.throws(() => yamlToJson(src), (e) => e instanceof YamlError && pattern.test(e.message), src);
  const bomb = 'a: &a [x,x,x,x,x,x,x,x,x]\n' + 'bcdefgh'.split('').map((k, i) => `${k}: &${k} [${Array(9).fill(`*${'abcdefgh'[i]}`).join()}]`).join('\n');
  assert.throws(() => yamlToJson(bomb), YamlError); // 用別名層層放大的檔案
});

test('認出表格：試算表、Markdown、資料庫、終端機、CSV、網頁', () => {
  const t = (text) => { const r = detectTable(text); return r && [r.kind, r.header, r.rows, r.align]; };
  const goods = [['品項', '數量'], ['筆', '3'], ['紙', '5']];
  assert.deepEqual(t('品項\t數量\n筆\t3\n紙\t5\n'), ['tsv', true, goods, [null, 'right']]);
  assert.deepEqual(t('項目\t說明\n甲\t"第一行\n第二行"\n乙\t一行\n')[2], [['項目', '說明'], ['甲', '第一行\n第二行'], ['乙', '一行']]);
  assert.deepEqual(t('| 品項 | 數量 |\n|:---|---:|\n| 筆 | 3 |\n| 紙 | 5 |'), ['markdown', true, goods, ['left', 'right']]);
  assert.deepEqual(t('+------+------+\n| 品項 | 數量 |\n+------+------+\n| 筆   |    3 |\n| 紙   |    5 |\n+------+------+\n2 rows in set').slice(0, 3), ['box', true, goods]);
  assert.deepEqual(t(' id | name \n----+------\n  1 | a\n  2 | b\n(2 rows)')[2], [['id', 'name'], ['1', 'a'], ['2', 'b']]);
  assert.deepEqual(t('日期,項目,金額\n2026-12-01,午餐,120\n2026-12-02,晚餐,"1,250"\n').slice(0, 3), ['csv', true, [['日期', '項目', '金額'], ['2026-12-01', '午餐', '120'], ['2026-12-02', '晚餐', '1,250']]]);
  assert.deepEqual(t('NAME        READY   STATUS    AGE\nweb-abc     1/1     Running   3d\ndb-xyz      0/1     Pending   10m').slice(0, 3), ['spaces', true, [['NAME', 'READY', 'STATUS', 'AGE'], ['web-abc', '1/1', 'Running', '3d'], ['db-xyz', '0/1', 'Pending', '10m']]]);
  assert.deepEqual(t('<table><tr><th>品項</th><th>數量</th></tr><tr><td>筆</td><td>3</td></tr><tr><td>紙</td><td>5</td></tr></table>').slice(0, 3), ['html', true, goods]);
  assert.deepEqual(t('[{"品項":"筆","數量":3},{"品項":"紙","數量":5}]').slice(0, 2), ['json', true]);
  assert.deepEqual(t('1,2,3\n4,5,6\n7,8,9')[1], false);
  const around = detectTable('2026 年 12 月報表\n\n品項\t數量\n筆\t3\n紙\t5\n\n合計 8 件');
  assert.deepEqual([around.rows, around.before.trim(), around.after.trim()], [goods, '2026 年 12 月報表', '合計 8 件']);
  for (const text of ['Hello, world is nice.\nI like cats, and dogs are fine too.\nBye, see you.', '今天天氣很好，我們去公園玩。\n後來下雨了，就回家了。', '- 買牛奶\n- 寄包裹\n- 繳電話費', 'function a() {\n\tif (x) {\n\t\treturn 1;\n\t}\n}', '我 今天 很累\n他 昨天 很累', '床前明月光，疑是地上霜。\n舉頭望明月，低頭思故鄉。', '一行', '', 'a,b,c']) assert.equal(detectTable(text), null, text);
});

test('JSON 寫錯：第幾行、為什麼、怎麼改', () => {
  assert.deepEqual(readJson('{"a":[1,2]}'), { ok: true, value: { a: [1, 2] } });
  for (const [src, pattern, line] of [['{"a":1,}', /多了一個逗號/, 1], ['{\n  "a": 1\n  "b": 2\n}', /少了逗號/, 3], ["{'a':1}", /雙引號/, 1], ['{a:1}', /名稱「a」要用雙引號/, 1], ['[1,2', /沒有對應的「\]」/, 1], ['{"a":01}', /不能有多的 0/, 1], ['{"a"：1}', /全形的「：」/, 1], ['[True]', /要寫成「true」/, 1], ['{"a":1} {"b":2}', /一次只能放一份/, 1], ['["a\nb"]', /引號沒有關起來/, 1], ['', /沒有內容/, 1], ['[1, // x\n2]', /註解/, 1], ['{"路徑":"C:\\路"}', /反斜線/, 1]]) { const r = readJson(src); assert.deepEqual([r.ok, r.line, pattern.test(r.error)], [false, line, true], `${src} → ${r.error}`); }
});

test('大資料與刁鑽的內容都很快', () => {
  const many = Array.from({ length: 50000 }, (_, i) => ({ id: i, name: `項目${i}`, info: { a: i / 3, b: [i, i + 1] } })), t = performance.now(), back = csvToJson(jsonToCsv(many));
  assert.deepEqual([back.length, back[49999].name, back[49999]['info.b']], [50000, '項目49999', '49999; 50000']);
  assert.ok(performance.now() - t < 4000, `${Math.round(performance.now() - t)} 毫秒`);
  for (const bad of ['<table'.repeat(20000), '|'.repeat(100000), '-'.repeat(100000), '- '.repeat(50000) + 'x', '|-'.repeat(50000) + 'x', ' '.repeat(100000) + 'x', '"'.repeat(100000), '{'.repeat(100000), '\t'.repeat(50000), 'a,"'.repeat(30000), 'a  '.repeat(50000), '[['.repeat(50000), 'a: '.repeat(30000), 'a:'.repeat(50000), '- '.repeat(20000), '&a '.repeat(30000)]) {
    const t2 = performance.now();
    detectTable(bad); readJson(bad); try { yamlToJson(bad); } catch (e) { assert.ok(e instanceof YamlError, e.stack); }
    assert.ok(performance.now() - t2 < 1500, `${JSON.stringify(bad.slice(0, 8))} ${Math.round(performance.now() - t2)} 毫秒`);
  }
});

// 沒有被註解吃掉的程式：這裡的程式一行很長，在一行中間插一句 // 註解，同一行後面的程式就全部變成註解。
// 語法沒錯、頁面也打得開，別的測試都抓不到；上一輪就這樣弄丟了「做成自動化之後換頁」和「來源換了就清掉自己打的字」。
// 同一類的也一起看：/* 沒有關、return 之後還寫著不會跑的程式。讀法與規則在 swallowed-kit.mjs。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { read, check, looksEaten, looksDragged } from './swallowed-kit.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const kinds = (src) => check(src).map((x) => x.kind);
const LOST = '括號或引號對不起來';

test('讀得懂字串、樣板字串、正規式：裡面的 // 不是註解', () => {
  const src = [
    "const u = 'https://example.com/a', v = \"//不是\"; go(u);   // 一",
    'const re = /\\/\\/ 不是註解/g, set = /[/]\\/\\//; f(re);   // 二',
    'const t = `網址 https://x ${a /* 三 */ + `裡面 // 也不是 ${b}`} // 這也不是`;',
    'const d = a / b / c;   // 四',
    'if (x) /^\\/\\/ 開頭/.test(s) && g();   // 五',
    'const n = (a + b) / 2, m = list[0] / 3, k = 1e-3 / 2;   // 六',
    '/* 七',
    '   第二行 */ h();',
    'const w = html`<a href="//x">${list.map((i) => html`<b>${i /* 八 */}</b>`)}</a>`;   // 九',
  ].join('\n');
  const r = read(src);
  assert.equal(r.ok, true);
  assert.deepEqual(r.comments.map((c) => `${c.line}${c.block ? '*' : '/'}${c.text.trim().replace(/\s+/g, ' ')}`), ['1/一', '2/二', '3*三', '4/四', '5/五', '6/六', '7*七 第二行', '9*八', '9/九']);
  assert.deepEqual(check(src), []);
});

test('抓得到：行尾註解把同一行後面的程式吃掉', () => {
  // 上一輪真的寫壞的兩行（4e1eaf55 的 genesis/kit/late/sheets.mjs:39、modules/agents/team.mjs:68）
  const a = "function TextDiff(v) {\n  const { p } = v, [a, setA] = useState(null), edit = p.edit !== false;                    // out 是 null＝還沒比過（比對的程式用到才下載），這時候不能先說「一模一樣」 useEffect(() => { setA(null); setB(null); }, [p.a, p.b]);\n}";
  const b = "const make = async () => {\n  const o = store.create('flow', followSteps(r.flow), { label: '做自動化' });   // 多了一步，執行方式照步驟再看一次 pane.go('#/flow/edit/' + o.id); toast('做成自動化了，設定什麼時候開始就能用', { undo: true });\n};";
  assert.deepEqual(check(a).map((x) => [x.line, x.kind]), [[2, '行尾註解裡有程式']]);
  assert.deepEqual(check(b).map((x) => [x.line, x.kind]), [[2, '行尾註解裡有程式']]);
  // 修好的樣子：註解自己一行
  assert.deepEqual(check("function TextDiff(v) {\n  // out 是 null＝還沒比過，這時候不能先說「一模一樣」\n  const { p } = v, [a, setA] = useState(null); useEffect(() => { setA(null); }, [p.a]);\n}"), []);
  for (const text of [
    "之後再說 x = 1; }",
    "先放這個 { name: 'b', run: () => 2 },",
    "下一項 { id: 'b', title: '乙' },",
    '錯了就算了 if (!ok) return null;',
    "說明 const m = await import('./late.mjs'), list = m.tools;",
    '重畫 draw(); }',
  ]) assert.equal(looksEaten(text), true, text);
  // 搬註解的時候把程式一起拖上去
  assert.deepEqual(kinds("const o = make();\n// 多了一步，執行方式照步驟再看一次 pane.go('#/flow/edit/' + o.id); toast('做成自動化了', { undo: true });\n"), ['註解後半是程式']);
});

test('不會誤報：說明、形狀、用法範例都不是被吃掉的程式', () => {
  // 都是程式庫裡真的有的寫法
  for (const text of [
    '視窗要在任何 await 之前開', 'sin( 是一顆鍵打的，一次刪掉', '{ data, x, y, title, icon }', 'normalize() 從這裡開始會照步驟決定；執行、編輯、存檔都經過它',
    '2π、3(4+5)', '<b>粗體</b> 開頭的一般段落', '現在用的那一格：側欄、go()、返回都是對它', 'PAUSE：{ from, until } 毫秒；SKIP：{ 提醒的 key: 那一次的時間 }',
    "{ state:'pick'|'count'|'on'|'pause'|'done', left, ms, blob, url, video, name }", 'null：沒開；{ q, i, hits:[{ id, from, to }], same（分大小寫）}', '「120 * 3 =」', '1 twip = 635 EMU',
    '見 useTalk()', '等 await moreReady() 再拿', '回傳 (值) => 字串', '登記 (connId) => [{ id, title, route }]', "save('png'|'svg'|'md') 直接下載", '先確認這支測試真的看得到',
  ]) assert.equal(looksEaten(text), false, text);
  for (const text of [
    "const f = compile('{單價} * {數量}', { mode: 'field' });", "s.set('A1', '1,200'); s.set('B1', '=A1*1.05');", 'const book = new Book(data);', "const pen = new SvgPen(); 畫圖(pen); pen.toString({ x, y });",
    '用法：const [看得到, 按鈕屬性] = usePeek()', '舊格式（vCalendar 1.0）會只寫 ;QUOTED-PRINTABLE', "Content-Type: text/plain; charset=\"utf-8\"; name*0*=UTF-8''%E8…（檔名可能切成好幾段）",
    "s.add({ type: 'sticky', data: { text: '買牛奶放進冰箱' } });   s.fit();   s.destroy();", '這裡只是一句普通的說明；',
  ]) assert.equal(looksDragged(text), false, text);
  assert.deepEqual(check("const START = `// input 裡是前面每一步的結果\n// 最後 return 的東西會交給後面的步驟\nreturn input;\nfoo();\n`;\nexport const x = { return: 1, break: 2 }, y = x.return;\n"), []);
});

test('抓得到：/* 沒關好、return 之後還有程式、括號對不起來', () => {
  assert.deepEqual(kinds('const a = 1; /* 說明\nconst b = 2;\n'), ['/* 沒有關']);
  assert.deepEqual(kinds('/* 說明\nrun();\n/* 另一段 */\nconst c = 3;\n'), ['/* 裡面又有一個 /*，前一個沒關好']);
  assert.deepEqual(kinds('const a = 1; /* 說明\nb();\n*/ c();\n'), ['/* 從一行中間開始，一路包到後面幾行']);
  assert.deepEqual(kinds('function f(x) { if (x) { return 1; g(); } return 2; }'), ['return 之後還有程式，不會跑到']);
  assert.deepEqual(kinds('function f(x) {\n  return\n    x + 1;\n}'), ['return 後面直接換行，下一行不會跑、也不會被回傳']);
  assert.deepEqual(kinds('switch (x) { case 1: a(); break; b(); case 2: c(); break; default: d(); }'), ['break 之後還有程式，不會跑到']);
  assert.deepEqual(kinds("const g = () => { throw new Error('x'); g(); };"), ['throw 之後還有程式，不會跑到']);
  assert.deepEqual(kinds('const s = `a ${b`;\nfoo();\n'), [LOST]);
  // 這些是對的
  assert.deepEqual(check([
    'function f(x) { if (x) return 1; g(); if (!x) { return 2; } else h(); for (const i of x) { if (i) continue; k(i); }',
    '  switch (x) { case 1: return a(); case 2: { b(); break; } default: return c(); }',
    '  try { return html`<a onClick=${() => { if (x) return; go(); }}>${x}</a>`; } catch (e) { throw e; } finally { done(); }',
    '  return helper(x); function helper(y) { return y; } }',
  ].join('\n')), []);
});

const walk = (dir, out = []) => {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) { if (e.name !== 'node_modules' && e.name !== 'vendor') walk(p, out); } else if (/\.(mjs|js)$/.test(e.name)) out.push(p);
  }
  return out;
};

test('全站沒有被註解吃掉的程式', (t) => {
  const dirs = ['chizu', ...readdirSync(join(ROOT, 'tools')).filter((d) => d.startsWith('chizu-')).map((d) => join('tools', d))];
  const files = dirs.flatMap((d) => walk(join(ROOT, d))), bad = [];
  for (const f of files) {
    const found = check(readFileSync(f, 'utf8')), name = relative(ROOT, f);
    if (found.some((x) => x.kind === LOST)) {
      // 括號對不起來：問 Node 這個檔的語法是不是真的壞了。語法沒壞就是這裡的讀法看不懂，這個檔先不判，不亂報
      const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' });
      if (r.status) bad.push(`${name}　語法錯了　${String(r.stderr).split('\n').slice(0, 5).join(' ').slice(0, 200)}`); else t.diagnostic(`${name} 這支測試讀不懂，先跳過`);
      continue;
    }
    for (const x of found) bad.push(`${name}:${x.line}　${x.kind}　${x.text.slice(0, 160)}`);
  }
  assert.ok(files.length > 3000, `看了 ${files.length} 個檔`);
  assert.deepEqual(bad, [], '這幾行的註解後面接著程式，那段程式不會跑了。把註解搬到上一行、程式留在原地；真的只是範例的，也請寫在自己的一行（句尾不要加分號）');
});

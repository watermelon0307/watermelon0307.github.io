// 新表格從哪裡開始。範本只帶欄位，不塞假資料；預覽上的例子只在挑的時候看得到。
import { Sheet } from './model.mjs';
export const TEMPLATES = [
  { k: 'books', n: '書單', t: '書名', cols: [['作者', 'text'], ['狀態', 'one', { opts: ['想讀', '在讀', '讀完', '放下了'] }], ['評分', 'star'], ['誰推薦', 'who'], ['頁數', 'num', { u: '頁', a: 'sum' }], ['讀完那天', 'date'], ['封面', 'pic'], ['一句話', 'text']], demo: [['複眼人', '吳明益', '讀完', '5'], ['鹿川有許多糞', '李滄東', '在讀', ''], ['房思琪的初戀樂園', '林奕含', '想讀', '']] },
  { k: 'money', n: '記帳', t: '項目', cols: [['金額', 'num', { u: '元', a: 'sum' }], ['類別', 'one', { opts: ['吃飯', '交通', '住宿', '玩', '雜支'] }], ['日期', 'date'], ['誰付的', 'who'], ['收據', 'pic'], ['備註', 'text']], demo: [['火鍋', '1,860', '吃飯'], ['高鐵票兩張', '2,980', '交通'], ['展覽門票', '700', '玩']] },
  { k: 'names', n: '名單', t: '名字', cols: [['會到', 'check', { a: 'yes' }], ['幾個人', 'tally', { a: 'sum' }], ['吃的', 'many', { opts: ['吃素', '不吃牛', '不吃海鮮', '不喝酒'] }], ['電話', 'text'], ['備註', 'text']], demo: [['阿哲', '✓', '2'], ['小艾', '✓', '1'], ['Mina', '', '3']] },
  { k: 'stock', n: '庫存', t: '品名', cols: [['有幾個', 'tally', { a: 'sum' }], ['至少要有', 'num'], ['要補', 'calc', { f: '最大(至少要有 − 有幾個、0)', a: 'sum' }], ['放哪裡', 'one', { opts: ['冰箱', '櫃子', '倉庫'] }], ['到期', 'date', { a: 'min' }], ['照片', 'pic']], demo: [['咖啡豆', '2', '4'], ['濾紙', '60', '40'], ['燕麥奶', '1', '6']] },
  { k: 'versus', n: '比較表', t: '選項', cols: [['價格', 'num', { u: '元', a: 'min' }], ['優點', 'text'], ['缺點', 'text'], ['幾分', 'star', { a: 'avg' }], ['連結', 'link'], ['照片', 'pic'], ['就這個', 'check']], demo: [['中山站套房', '18,500', '離捷運近'], ['永和兩房', '21,000', '有廚房'], ['北投雅房', '9,800', '有溫泉']] }
];
/** 範本 → sheet.data。欄名換成編號之後，公式才對得上 */
export function sheetData(tpl) {
  const ids = Object.fromEntries(tpl.cols.map(([n], i) => [n, 'k' + (i + 1)])), names = Object.keys(ids).sort((a, b) => b.length - a.length), d = { 'c:t': { n: tpl.t } };
  tpl.cols.forEach(([n, t, x = {}], i) => { const { opts, f, ...more } = x, id = ids[n]; d['c:' + id] = { n, t, o: (i + 1) * 1024, ...more, ...(f && { f: names.reduce((s, m) => s.split(m).join('{' + ids[m] + '}'), f).replace(/最大/g, 'max').replace(/ − /g, '-').replace(/、/g, ',') }) }; (opts || []).forEach((o, j) => { d['o:' + id + ':' + 'abcdefgh'[j]] = { n: o, c: [1, 0, 2, 7, 3, 4, 5, 6][j % 8], o: (j + 1) * 1024 }; }); });
  return d;
}
/** 只給預覽用的假表格：跟真的走同一套畫法 */
export function demoSheet(tpl, room) {
  const item = { id: 'demo', kind: 'sheet', title: tpl.n, data: sheetData(tpl) }, rows = [], store = { on: () => () => {}, get: () => item, list: () => rows, line: new Map() }, sh = new Sheet({ store, room }, 'demo');
  tpl.demo.forEach((r, i) => { const v = {}; r.slice(1).forEach((t, j) => { const c = sh.cols[j + 1], x = c.t === 'check' ? !!t : sh.parse(c, t); if (x) v[c.id] = x; }); rows.push({ id: 'd' + i, title: r[0], data: v, pos: i, made: 0, state: '' }); }); sh.stale = true; return sh;
}

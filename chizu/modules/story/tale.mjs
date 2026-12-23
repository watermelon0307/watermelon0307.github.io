// 範例劇情《晚潮郵局》第一章。純資料：範例和測試用同一份。who 是角色代號，建立時換成真的 id。
import { link, makeNode, tidy } from './model.mjs';

export const VARS = [{ id: 'trust', name: '信任', type: 'number', init: 0, who: 'egret' }, { id: 'oil', name: '燈油', type: 'number', init: 0 }, { id: 'read', name: '看過那封信', type: 'flag', init: false }];
let n = 0; const L = (who, text, face = '') => ({ id: 'l' + ++n, who, text, face });
const PARTS = [
  ['a1', 'talk', { place: '退潮的海灘', music: '遠遠的潮聲', save: true, lines: [L(null, '十月的第一個退潮日，海水退到看不見的地方。'), L(null, '平常淹在水底的石板路露了出來。路的盡頭有一間郵局，燈已經亮了。'), L('shen', '第一天上班，千萬不要遲到。')] }],
  ['a2', 'talk', { place: '晚潮郵局', music: '老時鐘', lines: [L('egret', '你遲到了四分鐘。'), L('shen', '可是牆上的鐘還沒……', '驚訝'), L('egret', '這裡的鐘看的是潮水，不是太陽。'), L('egret', '規矩只有一條。信只能寄到十年以前，寄出去就不能反悔。')] }],
  ['p1', 'pick', { ask: '局長在等你開口', options: [{ id: 'o1', text: '「那如果寄錯了呢？」', set: [{ v: 'trust', op: '+', x: 1 }] }, { id: 'o2', text: '「十年以前，是從今天算起嗎？」', set: [{ v: 'trust', op: '+', x: 2 }] }, { id: 'o3', text: '先把門口的燈擦乾淨', set: [{ v: 'oil', op: '+', x: 1 }] }] }],
  ['a3', 'talk', { lines: [L('egret', '會問問題的人，做得久。', '微笑'), L(null, '門上的鈴響了。今天的第一位客人站在門口，鞋子是乾的。')] }],
  ['a4', 'talk', { lines: [L('egret', '……手倒是勤快。燈油在櫃子裡，省著點用。'), L(null, '門上的鈴響了。今天的第一位客人站在門口，鞋子是乾的。')] }],
  ['a5', 'talk', { save: true, lines: [L('zhou', '我想寄一封信。收件的人，是十年前的我自己。', '難過'), L('shen', '寄件地址呢？'), L('zhou', '就是這裡。')] }],
  ['p2', 'pick', { ask: '信很輕，信封被捏得有點皺', options: [{ id: 'o4', text: '收下，蓋章' }, { id: 'o5', text: '先問她信裡寫了什麼', set: [{ v: 'read', op: '=', x: true }] }, { id: 'o6', text: '點一盞燈，照清楚地址', if: [{ v: 'oil', op: '>=', x: 1 }], set: [{ v: 'oil', op: '-', x: 1 }, { v: 'read', op: '=', x: true }] }] }],
  ['a6', 'talk', { lines: [L(null, '你沒有多問。印章落得很準，像練習過很多次。')] }],
  ['a7', 'talk', { lines: [L('zhou', '「不要去港口。」就這一句。'), L('shen', '那天港口發生了什麼事？'), L('zhou', '有一個人替我去了。', '難過')] }],
  ['a8', 'talk', { lines: [L('deng', '燈給你。看清楚了，再決定要不要蓋。', '微笑'), L(null, '燈一照，信封背面慢慢浮出另一行字。'), L('shen', '收件人……沈渡？', '驚訝')] }],
  ['d1', 'do', { sets: [{ v: 'trust', op: '+', x: 1 }] }],
  ['c1', 'if', { rules: [{ v: 'read', op: '=', x: true }, { v: 'trust', op: '>=', x: 1 }] }],
  ['a9', 'talk', { place: '郵局後面的防波堤', lines: [L('shen', '那個替她去港口的人，是誰？'), L('egret', '你等一下就會知道了。所以我才一直等你遲到。', '難過'), L(null, '海平線上，水開始往回走。')] }],
  ['p3', 'pick', { ask: '漲潮之前，只夠寄一封', options: [{ id: 'o7', text: '把周晚的信寄出去' }, { id: 'o8', text: '把信收進自己的口袋' }] }],
  ['c2', 'if', { rules: [{ v: 'trust', op: '>=', x: 1 }] }],
  ['e1', 'end', { title: '寄給十年前的自己', tone: 'true', text: '郵戳上的日期是十年前的今天。沈渡的鞋子，慢慢乾了。' }], ['e2', 'end', { title: '沒有寄出的信', tone: 'secret', text: '他每次退潮都會帶著它來上班，從來沒有拿出來。' }],
  ['e3', 'end', { title: '明天見', tone: 'good', text: '「明天不要再遲到了。」局長把鐘撥慢了四分鐘。' }], ['e4', 'end', { title: '漲潮', tone: 'normal', text: '海回來得比平常快。郵局的燈在水底下，還亮了一會兒。' }]
];
const WIRES = 'a1>a2 a2>p1 p1.o1>a3 p1.o2>a3 p1.o3>a4 a3>a5 a4>a5 a5>p2 p2.o4>a6 p2.o5>a7 p2.o6>a8 a8>d1 a6>c2 a7>c1 d1>c1 c1.yes>a9 c1.no>c2 a9>p3 p3.o7>e1 p3.o8>e2 c2.yes>e3 c2.no>e4';
/** who：{ shen, egret, zhou, deng } → 真的角色 id；pics：場景名 → 背景圖 */
export function tale({ who = {}, pics = {} } = {}) {
  const at = (k) => (k ? who[k] || k : null), start = makeNode('start'), nodes = new Map(PARTS.map(([key, type, d]) => [key, makeNode(type, { ...d, ...(d.lines && { lines: d.lines.map((l) => ({ ...l, who: at(l.who) })) }), ...(d.place && pics[d.place] && { bg: [pics[d.place]] }) })]));
  const edges = [link(start.id, 'out', nodes.get('a1').id), ...WIRES.split(' ').map((w) => { const [a, to] = w.split('>'), [from, port = 'out'] = a.split('.'); return link(nodes.get(from).id, port, nodes.get(to).id); })];
  return { vars: VARS.map((v) => ({ ...v, who: at(v.who) })), doc: tidy({ nodes: [start, ...nodes.values()], edges }), seen: [] };
}

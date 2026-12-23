// 模板：文章的大綱、小說與劇本常用的骨架。只放標題與一句提示，內容留給寫的人。
import { newBlock } from '../../fmt/blocks.mjs';

const h = (level, content) => newBlock('heading', { level, content }), p = (content = '') => newBlock('paragraph', { content }), outline = (rows) => () => rows.flatMap(([level, text]) => [h(level, text), p()]);
export const OUTLINES = [
  { id: 'blank', name: '空白', icon: 'file', sub: '自己來', make: () => [p()] },
  { id: 'report', name: '報告', icon: 'file-text', sub: '前言到結論', make: outline([[1, '前言'], [1, '背景'], [1, '現況與分析'], [2, '主要發現'], [2, '問題'], [1, '建議'], [1, '結論']]) },
  { id: 'paper', name: '論文', icon: 'graduation-cap', sub: '方法、結果、討論', make: outline([[1, '摘要'], [1, '緒論'], [2, '研究背景'], [2, '研究目的'], [1, '文獻探討'], [1, '研究方法'], [2, '研究對象'], [2, '資料分析'], [1, '研究結果'], [1, '討論'], [1, '結論與建議']]) },
  { id: 'plan', name: '企劃書', icon: 'target', sub: '目標、做法、預算', make: outline([[1, '一句話說明'], [1, '為什麼要做'], [1, '要達成什麼'], [1, '怎麼做'], [1, '時程'], [1, '人力與預算'], [1, '風險與備案']]) },
  { id: 'review', name: '讀書心得', icon: 'book-open', sub: '內容與想法', make: outline([[1, '這本書在說什麼'], [1, '印象最深的地方'], [1, '我的想法'], [1, '會推薦給誰']]) },
  { id: 'essay', name: '散文', icon: 'feather', sub: '不分段落標題', make: () => [p()] }
];
const beats = (rows) => rows.map(([title, line]) => ({ type: 'chapter', title, line, status: 'idea' }));
const PLOTS = [
  { id: 'three', title: '三幕小說', desc: '開頭、中段、結尾各三章，每章先寫一句要發生什麼', form: 'novel', parts: [{ type: 'volume', title: '開頭', kids: beats([['平常的一天', '主角平常怎麼過日子、缺了什麼'], ['那件事發生了', '什麼事讓日子回不去'], ['決定出發', '主角選了哪一條路']]) }, { type: 'volume', title: '中段', kids: beats([['新的世界', '遇到誰、學會什麼'], ['越來越難', '代價開始出現'], ['最壞的時刻', '失去了什麼、為什麼幾乎放棄']]) }, { type: 'volume', title: '結尾', kids: beats([['再站起來', '想通了什麼'], ['最後的對決', '用學會的事面對它'], ['新的平常', '日子和開頭有什麼不一樣']]) }] },
  { id: 'short', title: '短篇小說', desc: '四段起承轉合', form: 'novel', parts: beats([['起', '誰、在哪裡、想要什麼'], ['承', '事情怎麼變麻煩'], ['轉', '沒想到的事'], ['合', '最後留下什麼']]) }
];
export const list = [
  ...PLOTS.map((t) => ({ id: 'writer-' + t.id, title: t.title, desc: t.desc, icon: 'book-open-text', kind: 'manuscript', group: '寫作', vars: [{ id: 'title', label: '書名', type: 'text', default: '' }], make: (v = {}) => import('./data.mjs').then((m) => m.createBook({ title: v.title || t.title, form: t.form, parts: t.parts }, { label: '從模板建立作品' })) })),
  ...OUTLINES.filter((o) => ['report', 'paper', 'plan', 'review'].includes(o.id)).map((o) => ({ id: 'writer-' + o.id, title: o.name, desc: o.sub, icon: o.icon, kind: 'manuscript', group: '寫作', vars: [{ id: 'title', label: '題目', type: 'text', default: '' }], make: (v = {}) => import('./data.mjs').then((m) => m.createBook({ title: v.title || o.name, form: 'article', parts: [{ type: 'chapter', blocks: o.make() }] }, { label: '從模板建立作品' })) }))
];
export const PLOT_LIST = PLOTS;

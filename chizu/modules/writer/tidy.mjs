// 整理標點與錯字。只改寫法有共識的地方，不碰用詞與句子；改之前一律先看差異，由寫的人決定。
// tidyText(文字, 規則 id 的集合) → 新文字　tidyBlocks(blocks, 規則) → { blocks, count }（沒有要改的那一塊維持原本的物件）
const HAN = '\\u3005-\\u3007\\u3040-\\u30ff\\u3400-\\u9fff\\uf900-\\ufaff', END = '，。、；：？！」』）》〉】…—';
const re = (s, f = 'g') => new RegExp(s, f);

export const RULES = [
  { id: 'half', name: '半形標點改全形', eg: '好,走吧! → 好，走吧！', on: true },
  { id: 'quote', name: '引號改成「」『』', eg: '"你好" → 「你好」', on: true },
  { id: 'dots', name: '刪節號與破折號', eg: '... → ……　-- → ——', on: true },
  { id: 'space', name: '中文之間多的空格', eg: '你 好 → 你好', on: true },
  { id: 'width', name: '全形英數改半形', eg: '１０ＡＭ → 10AM', on: true },
  { id: 'typo', name: '常見錯字', eg: '因該 → 應該', on: true },
  { id: 'again', name: '重複的逗號句號', eg: '，， → ，', on: true }
];
// 只收「另一種寫法一定不對」的；兩種都有人用的（部分／部份、身分／身份）交給一致性檢查，由寫的人選
const TYPOS = Object.entries({
  因該: '應該', 以經: '已經', 己經: '已經', 既使: '即使', 必竟: '畢竟', 在也不: '再也不', 在也沒: '再也沒', 按耐不住: '按捺不住', 莫明其妙: '莫名其妙', 迫不急待: '迫不及待', 不加思索: '不假思索', 一愁莫展: '一籌莫展', 甘敗下風: '甘拜下風', 一股作氣: '一鼓作氣',
  變本加利: '變本加厲', 默守成規: '墨守成規', 再接再勵: '再接再厲', 無精打彩: '無精打采', 興高彩烈: '興高采烈', 神彩: '神采', 曆害: '厲害', 穿流不息: '川流不息', 振憾: '震撼', 振撼: '震撼', 覺的: '覺得', 變的很: '變得很', 顯的很: '顯得很', 顯的有: '顯得有', 捨不的: '捨不得', 恨不的: '恨不得', 巴不的: '巴不得',
  忍俊不住: '忍俊不禁', 鬆了口氣: null, 走頭無路: '走投無路', 如火如荼: null, 病入膏盲: '病入膏肓', 別出新裁: '別出心裁', 破斧沉舟: '破釜沉舟', 相形見拙: '相形見絀', 針貶: '針砭', 膾灸人口: '膾炙人口', 罄竹難書: null, 按步就班: '按部就班', 一諾千斤: '一諾千金', 名符其實: '名副其實', 金壁輝煌: '金碧輝煌',
  飲鳩止渴: '飲鴆止渴', 明查秋毫: '明察秋毫', 不徑而走: '不脛而走', 徇私舞蔽: '徇私舞弊', 草管人命: '草菅人命', 委屈求全: '委曲求全', 出奇不意: '出其不意', 談笑風聲: '談笑風生', 記憶尤新: '記憶猶新', 渡假: '度假', 渡過難關: null, 坐落於: null, 連袂: null, 震耳欲襲: '震耳欲聾', 痲煩: '麻煩', 麻凡: '麻煩', 做夢都想不到: null
}).filter(([, v]) => v);
const TYPO = re(TYPOS.map(([k]) => k).join('|')), RIGHT = new Map(TYPOS);
const FULL = { ',': '，', '.': '。', '?': '？', '!': '！', ':': '：', ';': '；', '(': '（', ')': '）' };

// 網址、連結、程式碼、公式、雙括號裡面不動
const HOLD = /`[^`\n]*`|\$[^$\n]+\$|\[\[[^\]\n]*\]\]|\]\([^)\n]*\)|\(\([^)\n]*\)\)|\{\{[^}\n]*\}\}|\[\^[^\]\n]+\]|https?:\/\/[^\s\u3000-\uffef]+|[\w.+-]+@[\w-]+\.[\w.-]+|<[^>\n]+>/g;
function aside(text, fn) {
  const kept = [], s = text.replace(HOLD, (m) => { kept.push(m); return `\ue000${String.fromCharCode(0xe100 + kept.length - 1)}\ue001`; });
  if (kept.length > 6000) return text;
  return fn(s).replace(/\ue000([\ue100-\uf8ff])\ue001/g, (_, c) => kept[c.charCodeAt(0) - 0xe100]);
}
const FIX = {
  width: (s) => s.replace(/[０-９Ａ-Ｚａ-ｚ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)),
  dots: (s) => s.replace(re(`([${HAN}${END}「『"”'’]|^)\\s*(?:\\.{3,}|。{3,}|・{3,}|⋯+|…)(?!…)`), (m, a) => (/…$/.test(a) ? m : a + '……')).replace(/⋯+/g, '……').replace(/…{3,}/g, '……').replace(re(`([${HAN}${END}])\\s*(?:-{2,}|—(?!—)|－{1,2}|─{1,2})\\s*(?=[${HAN}「『])`), (m, a) => (a === '—' ? m : a + '——')).replace(/——{2,}/g, '——'),
  half: (s) => s.replace(re(`([${HAN}」』）》…”][*_~]*)\\s*([,.?!:;]+)(?=\\s|$|[${HAN}「『（《“"'—…*_~])`), (m, a, marks) => (/^\.{2,}$/.test(marks) ? m : a + [...marks].map((c) => FULL[c]).join('')))
    .replace(re(`([，。、；：？！])[ \\t]+(?=[${HAN}「『（])`), '$1').replace(re(`\\(([^()\\n]*[${HAN}][^()\\n]*)\\)`), '（$1）'),
  quote: (s) => quotes(s),
  space: (s) => { const r = re(`([${HAN}，。、；：？！」』）])[ \\t]+(?=[${HAN}「『（，。、；：？！」』）])`); return s.replace(r, '$1').replace(/[ \t]+$/gm, ''); },
  again: (s) => s.replace(/，{2,}/g, '，').replace(/、{2,}/g, '、').replace(/。{2}(?!。)/g, (m, i, all) => (all[i - 1] === '。' ? m : '。')).replace(/([，、])([。？！])/g, '$2'),
  typo: (s) => s.replace(TYPO, (m) => RIGHT.get(m))
};
// 彎引號照開合換；直引號一開一合成對的才換，落單的不猜。整句是英文的不動。
function quotes(s) {
  const cjk = re(`[${HAN}]`, '');
  return s.split('\n').map((line) => {
    if (!cjk.test(line)) return line;
    let t = line.replace(/“([^“”\n]*)”/g, (m, a) => `「${a}」`).replace(/‘([^‘’\n]*)’/g, (m, a) => (cjk.test(a) ? `『${a}』` : m));
    if ((t.match(/"/g) || []).length % 2 === 0) t = t.replace(/"([^"\n]*)"/g, (m, a) => (cjk.test(a) || !a ? `「${a}」` : m));
    return t.replace(/「([^「」]*)「([^「」]*)」/g, '「$1『$2』');                      // 引號裡面的引號用另一種
  }).join('\n');
}
const ORDER = ['width', 'dots', 'half', 'quote', 'space', 'again', 'typo'];
export const defaultRules = () => new Set(RULES.filter((r) => r.on).map((r) => r.id));
export function tidyText(text, rules = defaultRules()) { return aside(String(text ?? ''), (s) => ORDER.reduce((t, id) => (rules.has(id) ? FIX[id](t) : t), s)); }
const SKIP = new Set(['code', 'terminal', 'json', 'math', 'calc', 'diagram', 'raw', 'divider']);
export function tidyBlocks(blocks, rules) {
  let count = 0;
  const out = (blocks || []).map((b) => { if (SKIP.has(b.type) || typeof b.content !== 'string') return b; const content = tidyText(b.content, rules); if (content === b.content) return b; count++; return { ...b, content }; });
  return { blocks: count ? out : blocks, count };
}

// 自我介紹卡上的字：用途、欄位的種類、時段和進度怎麼寫。伺服器只認欄位的種類（warmth_link__cards_fields），這裡決定名字和順序。
//
// 一個欄位是 { k: 種類, l: 小標, v: 內容 }：
//   text 一句話 '…' · tags / like / nope 好幾個詞 ['…'] · bar 進度 { t, n, of, u } · when 時段 { d:'1111100', a:21, b:24 }（b 可以到 30，算隔天凌晨）
//   link 連結 { t, u } · rows 對照（價目、行程）[['頭貼', '800'], …]

/** 用途 → 名字（印在卡上不一樣的另外寫 print）、章上的兩個字、報紙上的大字、一開始有哪些欄位、一開始的版型與配色 */
export const PURPOSES = {
  daily: { name: '日常擴列', word: '擴列', seek: '徵友', look: ['letter', 'zhu'], fields: [['tags', '圈子'], ['like', '喜歡'], ['nope', '雷'], ['when', '在線'], ['text', '想認識']] },
  watch: { name: '追番看劇', word: '追番', seek: '徵同好', look: ['obi', 'red'], fields: [['bar', '正在追'], ['tags', '想補'], ['like', '喜歡'], ['nope', '雷'], ['when', '常看時段'], ['text', '劇透']] },
  game: { name: '遊戲搭子', word: '組隊', seek: '徵隊友', look: ['ticket', 'red'], fields: [['text', '遊戲'], ['text', 'ID'], ['text', '區服'], ['text', '段位'], ['text', '語音'], ['when', '時段'], ['tags', '位置'], ['nope', '雷']] },
  oc: { name: 'OC 自介', word: '設定', seek: '徵關係', look: ['guide', 'blue'], fields: [['text', '身分'], ['tags', '性格'], ['text', '設定'], ['like', '喜歡'], ['nope', '不喜歡'], ['text', '關係']] },
  rp: { name: '語C 與劇情', word: '劇情', seek: '徵搭檔', look: ['news', 'grey'], fields: [['tags', '文風'], ['text', '篇幅'], ['tags', '題材'], ['text', '人稱'], ['text', '回覆'], ['nope', '雷點'], ['when', '時段']] },
  cos: { name: 'Cosplay', word: '出場', seek: '徵攝影', look: ['mag', 'white'], fields: [['tags', '出過'], ['text', '出場'], ['tags', '想出'], ['text', '找攝影'], ['nope', '請避免'], ['link', '作品']] },
  work: { name: '接稿', word: '接稿', seek: '接稿', look: ['press', 'cotton'], fields: [['tags', '類型'], ['rows', '價目'], ['text', '排期'], ['text', '使用範圍'], ['nope', '不接'], ['link', '作品集']] },
  read: { name: '讀書寫作', word: '閱讀', seek: '徵書友', look: ['slip', 'manila'], fields: [['bar', '正在讀'], ['tags', '書架'], ['text', '在寫'], ['text', '抄一句'], ['like', '喜歡'], ['when', '寫作時段']] },
  blank: { name: '空白', print: '自我介紹', word: '自介', seek: '自介', look: ['wall', 'green'], fields: [] }
};
export const purposeOf = (id) => PURPOSES[id] || PURPOSES.blank;

/** 欄位的種類 → [名字, 圖示, 填的時候的說明, 空的內容] */
export const KINDS = {
  text: ['一句話', 'text-quote', '', ''],
  tags: ['好幾個詞', 'tags', '一次輸入一個', []],
  like: ['喜歡', 'heart', '一次輸入一個', []],
  nope: ['雷', 'ban', '一次輸入一個', []],
  bar: ['進度', 'gauge', '', { t: '', n: 0, of: 12, u: '集' }],
  when: ['時段', 'clock', '', { d: '0000000', a: 21, b: 24 }],
  rows: ['對照表', 'list', '例如價目、行程', []],
  link: ['連結', 'link', '', { t: '', u: '' }]
};
export const MAX_FIELDS = 14, MAX_TEXT = 700, LABEL = 10;
export const LIMIT = { text: 160, item: 16, items: 10, bar: 24, unit: 4, link: 24, url: 200, cell: 18, rows: 8, name: 24, alt: 28, line: 60 };

const DAYS = ['一', '二', '三', '四', '五', '六', '日'], two = (n) => String(n).padStart(2, '0'), clock = (n) => two(n % 24) + ':00';
/** '1111100' → 平日；連著三天以上寫「週一至四」 */
export function daysText(d) {
  if (d === '1111111') return '每天'; if (d === '1111100') return '平日'; if (d === '0000011') return '週末';
  const on = [...String(d)].flatMap((x, i) => (x === '1' ? [i] : [])); if (!on.length) return '';
  return '週' + (on.length > 2 && on.at(-1) - on[0] === on.length - 1 ? DAYS[on[0]] + '至' + DAYS[on.at(-1)] : on.map((i) => DAYS[i]).join('、'));
}
/** 21、24 → 21:00–24:00；整天 → 全天 */
export const hoursText = (a, b) => (a === 0 && b === 24 ? '全天' : clock(a) + '–' + (b === 24 ? '24:00' : clock(b)));
export const whenText = (v) => [daysText(v.d), hoursText(v.a, v.b)].filter(Boolean).join(' ');
export const barText = (v) => v.n + (v.of ? ' / ' + v.of : '') + (v.u ? ' ' + v.u : '');
export const hostOf = (u) => { try { return new URL(u).host.replace(/^www\./, ''); } catch { return ''; } };
export const linkText = (v) => v.t || hostOf(v.u);

const texts = (f) => (Array.isArray(f.v) ? f.v.flat() : typeof f.v === 'object' && f.v ? [f.v.t, f.v.u] : [f.v]).filter(Boolean).map(String);
/** 這個欄位有沒有寫東西：空的不印在卡上 */
export const filled = (f) => (f.k === 'when' ? /1/.test(f.v?.d || '') : f.k === 'bar' ? !!f.v?.t : f.k === 'link' ? !!f.v?.u : f.k === 'rows' ? !!f.v?.some((r) => r[0] || r[1]) : f.k === 'text' ? !!String(f.v || '').trim() : !!f.v?.length);
/** 一行寫完：編輯清單、讀屏、報紙上接著排的字 */
export const plain = (f) => (f.k === 'text' ? String(f.v || '') : f.k === 'bar' ? f.v.t + ' ' + barText(f.v) : f.k === 'when' ? whenText(f.v) : f.k === 'link' ? linkText(f.v) : f.k === 'rows' ? f.v.map((r) => r.filter(Boolean).join(' ')).join('、') : (f.v || []).join('、'));
/** 卡片上一共幾個字（伺服器同一種算法） */
export const weight = (c) => [c.title, c.alt, c.line, ...(c.fields || []).flatMap((f) => [f.l, ...texts(f)])].reduce((n, t) => n + [...String(t || '')].length, 0);
/** 分享碼四個一組 */
export const spaced = (code) => (code || '').replace(/(.{4})(?=.)/g, '$1 ');

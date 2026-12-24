// 創作工坊聽得懂的說法（沒有模型時用）。名字、作品要真的存在才接，不搶別的模組的句子。
import { LORE_TYPES, works } from './data.mjs';

const NUM = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6 }, TASTE = [['d', /日常|校園|生活/], ['f', /奇幻|魔法|架空|童話/], ['s', /科幻|未來|賽博|太空/], ['m', /懸疑|推理|恐怖|驚悚/]], USE = [['b', /分鏡|漫畫|鏡頭/], ['p', /海報|封面|主視覺/], ['h', /人像|頭像|人物|肖像|角色/]];
const WANT = /抽|給我|幫我想|幫忙想|想|來|推薦|建議|隨機|出|有(?:哪些|什麼)|靈感/, hit = (list, t) => list.find(([, re]) => re.test(t))?.[0] || '';
// 「主題」很多地方都用得到：報告的主題、佈景主題、派對主題都不是要抽畫圖的題目
const OTHER_THEME = /報告|論文|簡報|會議|派對|活動|演講|讀書會|作文|辯論|旅行|婚禮|網站|佈景|外觀|桌布|顏色|深色|淺色|討論|專題|讀書/, DRAWING = /插畫|插圖|畫圖|畫畫|繪圖|繪畫|塗鴉|作畫|創作|同人|漫畫|世界|故事|奇幻|科幻|懸疑|日常|魔法|架空|練習/;
// 有這些字就不是現在要抽一組新的：靈感瓶是拿以前自己丟進去的；提醒、記下來、想到了、要看以前的、整理、加標籤，都是別的事。「以前沒畫過的」「跟之前不一樣的」是要新的，不擋
const NOT_NOW = /靈感瓶|瓶子|瓶裡|提醒|記得|想到|記下|先記|記起來|丟進|存進|放進|上次|上回|昨天|(?:之前|以前)(?!沒|不|未|還沒|從沒|從未)|剛剛|整理|標籤|刪/;
// 抽故事的句子整句就只有這件事：「(我想)(幫我)(隨機)抽／給我／來／想 (幾)個 (奇幻的) 故事靈感」。開頭結尾都要對，中間不能夾別的話；數字旁邊可以有空白
// 動詞分三種：抽、給我、來、出前面可以有「我想、我要」；「想」自己就是動詞，前面不再收「我、要」（「我要想一個故事開頭」是在說自己要做的事）；「我想要、我要」後面直接接幾個
const VERB = '(?:(?:我)?(?:想要?|要)?(?:再)?(?:幫我|幫忙)?(?:隨便|隨機)?(?:抽|給我來|給我|來|出)|(?:再)?(?:幫我|幫忙)?(?:隨便|隨機)?想|(?:我)?(?:還)?(?:想要|要))(?:出)?';
const ASK = '^(?:請|麻煩|可以|能不能|可不可以)*' + VERB + '\\s*(?:幾|\\d+|[一二兩三四五六])?\\s*(?:個|張|組|種|些|點)?\\s*(?:新的?)?(?:(?:日常|校園|生活|奇幻|魔法|架空|童話|科幻|未來|賽博|太空|懸疑|推理|恐怖|驚悚)(?:系|風|類)?的?)?', END = '(?:吧|看看|好嗎|好不好)?$';
const STORY = new RegExp(ASK + '(?:故事(?:的)?(?:開頭|點子|概念|題材|靈感)|(?:創作|寫作)(?:題目|靈感))' + END), LOOSE = new RegExp(ASK + '靈感' + END);
// 「可以…嗎」「能不能…嗎」是客氣的請求；沒有「可以」的「…嗎」是在問，不接
const CAN = /^(?:請|麻煩)*(?:可以|能不能|可不可以)/, polite = (t) => (CAN.test(t) ? t.replace(/嗎$/, '') : t);
/** 「給我三個角色靈感」「想一個奇幻世界的主題」「給我一個構圖建議」「今天要畫什麼」 */
export function spark(text) {
  const t = text.trim().replace(/[。！!？?～~]+$/, ''); if (t.length > 30 || /[，,]\s*(?:然後|再)/.test(t) || NOT_NOW.test(t)) return null;
  const n = /(\d+|[一二兩三四五六])\s*(?:個|組|種|位|張)/.exec(t), count = n ? Math.min(6, NUM[n[1]] || +n[1] || 1) : 1, taste = hit(TASTE, t), as = (type, score, more) => ({ score, args: { type, ...(taste && { taste }), ...(count > 1 && { count }), ...more } });
  if (/構圖/.test(t)) { if (!WANT.test(t) || /改|修|調整|檢查|這張|刪|完成|寫/.test(t)) return null; const use = hit(USE, t); return { score: 0.9, args: { type: 'frame', ...(use && { use }), ...(count > 1 && { count }) } }; }
  if (/(?:角色|人設|OC)(?:的)?(?:靈感|點子|題目)/i.test(t) && WANT.test(t)) return as('who', 0.92);
  if (/^(?:請|幫我|麻煩)*(?:隨便|隨機)?(?:抽|想|來|給我|生)(?:出)?(?:幾|\d+|[一二兩三四五六])?(?:個|位|種)?(?:新的?)?(?:日常|校園|奇幻|魔法|科幻|未來|懸疑|推理|有趣|特別|古怪)?(?:系)?的?(?:原創)?(?:角色|人設)$/.test(t)) return as('who', 0.88);
  if (/(?:不知道|想不到|今天|現在|該|要).{0,3}畫(?:什麼|啥|些什麼)/.test(t)) return as('theme', 0.88);
  if (/主題|題材|題目/.test(t) && !OTHER_THEME.test(t) && WANT.test(t) && (DRAWING.test(t) || /抽|隨機/.test(t)) && !/創作題目|寫作題目/.test(t)) return as('theme', DRAWING.test(t) ? 0.9 : 0.84);
  // 有說是故事、創作的就比較確定；只說「抽個靈感」的讓給靈感瓶（那是拿以前自己丟進去的點子）
  const q = polite(t); return STORY.test(q) ? as('story', 0.9) : LOOSE.test(q) ? as('story', 0.86) : null;
}

const LORE_WORD = [['nation', '國家|王國|帝國|城邦'], ['civ', '文明'], ['race', '種族'], ['group', '組織|陣營|勢力|公會'], ['event', '歷史事件|歷史'], ['tongue', '語言'], ['rule', '世界規則']], ALL = LORE_WORD.map((x) => x[1]).join('|');
const inName = (t) => works().find((w) => t.includes(w.title)) || null;
/** 「新增國家：潮汐聯邦」「在《晚潮郵局》加一個文明叫燈塔人」：手上有作品才接 */
export function lore(text) {
  const t = text.trim().replace(/[。！!]+$/, ''); if (t.length > 60 || !works().length) return null;
  const m = new RegExp(`(?:新增|加|建立|寫|多)(?:上|入|進)?(?:一?[個種條段])?(?:新的?)?(${ALL})\\s*(?:叫做?|名叫|[：:「『《]|\\s)+\\s*([^」』》\\n，,。：:]{1,20})`).exec(t); if (!m) return null;
  const w = inName(t.slice(0, m.index)), type = LORE_WORD.find(([, re]) => new RegExp(`^(?:${re})$`).test(m[1]))[0]; return { score: w ? 0.9 : 0.88, args: { title: m[2].trim(), type, ...(w && { work: w.title }) } };          // 連作品都說了就更確定：作品同時也是專案，不要變成專案裡的一件待辦
}
export const LORE_HELP = LORE_TYPES.map((t) => `${t.id} ${t.name}`).join('、');

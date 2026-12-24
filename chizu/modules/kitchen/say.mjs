// 廚房聽得懂的話：一句話 → 用哪個工具、帶什麼參數。規則用繁體寫，簡體會先換好。
import { today } from '../../core/time.mjs';
import { dateIn, foodInfo, foodText, isKnown, numberOf, parseFoods, readFoods } from './foods.mjs';
import { parseWhen } from '../../nl/index.mjs';
import { N } from '../../nl/number.mjs';
import { recipes, shelf, wants, wantsNamed } from './data.mjs';
import { supplyNamed } from '../pets/data.mjs';
import { readRecipe, sameFood } from './recipe-text.mjs';

const eats = (t) => parseFoods(t, today()).some((x) => foodInfo(x.name).aisle !== 'home');             // 衛生紙、貓砂不進冰箱
const known = (t) => { const l = parseFoods(t, today()); return l.length ? l.filter((x) => isKnown(x.name)).length / l.length : 0; };
const tidy = (s) => s.replace(/^[：:，,\s]+|[。．！!？?\s]+$/g, '').replace(/(?:了|吧|喔|哦|啦)$/, '').trim();

const PUT = /(?:放|丟|收|存|冰|塞|加)(?:進|到|在|入)?(?:了)?\s*(?:冰箱|冷凍庫?|冷藏室?|冰庫)(?!上|旁|門|下|後|外)/;
/** 到期日也可以說「下週三」「月底」「28 號」：先換成日期，後面才讀得懂 */
function withDate(s, now) {
  const m = /[^，,。；;]*(?:到期|過期|期限|前(?:要)?(?:吃|喝|用)完)[^，,。；;]*/.exec(s); if (!m || dateIn(m[0], today())) return s;
  const w = parseWhen(m[0], { now, prefs: {} }); return w?.date ? s.replace(m[0], m[0].slice(0, w.span[0]) + ' ' + w.date + ' ' + m[0].slice(w.span[1])) : s;
}
const NOT_FOOD = /鑰匙|手機|錢包|遙控|眼鏡|保養品|面膜|文件|磁鐵|便條|藥/;
export function addFood(t, ctx) {
  const by = /到期|過期|期限|前(?:要)?(?:吃|喝|用)完/.test(t), s = withDate(t.trim().replace(/[。！!]+$/, ''), ctx?.now), hit = (text, score) => { const l = readFoods(text, today()); return l.length ? { args: { text: foodText(l) }, score } : null; };
  if (/[嗎？?]|什麼|哪些|提醒|記得|要不要|可以放|不要|別|還沒|忘了|忘記|明天要|多少/.test(s) || NOT_FOOD.test(s)) return null;
  const into = /^(?:冰箱|冷凍庫?)(?:裡)?(?:新增|加|放|多了|記)(?:了|入|進)?[:：\s]*(.+)$/.exec(s); if (into) return hit((/^冷凍/.test(s) ? '冷凍 ' : '') + into[1], 0.92);
  if (PUT.test(s) && eats(s)) return hit(s, 0.92);
  const got = /^(?:我)?(?:剛剛?|剛才|今天|昨天)*(?:[在去]\S{1,6}?)?買了(.+)$/.exec(s); if (got && known(got[1]) >= 0.6 && eats(got[1]) && !/元|塊|\$|花了/.test(s)) return hit(got[1], by ? 0.9 : 0.78);
  return by && known(s) >= 0.6 ? hit(s, 0.8) : null;
}
export function useFood(t) {
  if (/(?:快|差不多|要)(?:用|喝|吃|沒)/.test(t)) return null;                                     // 「牛奶快沒了」還沒用完，是要補貨
  const m = /^(?:我)?(?:把)?(?:剛剛?)?(?:用掉|用完|喝掉|吃掉|喝完|吃完|煮掉)(?:了)?\s*(?:(\d+|[一二兩三四五六七八九十])\s*[^\s\d]?\s*)?(.+?)(?:了)?$/.exec(t.trim()) || (() => { const x = /^(.+?)(?:用完|喝完|吃完|沒有?)了$/.exec(t.trim()); if (x) return [x[0], null, x[1]]; const y = /^(.+?)(?:用掉|喝掉|吃掉|煮掉|少了?)(?:了)?\s*(\d+|[一二兩三四五六七八九十])\s*[^\s\d]?(?:了)?$/.exec(t.trim()); return y && [y[0], y[2], y[1]]; })(); if (!m) return null;
  const x = parseFoods(m[2], today())[0], name = x?.name, own = name && shelf().find((f) => f.title.includes(name) || sameFood(name, f.title)); if (!own) return null;
  return { args: { name: own.title, qty: /用完|喝完|吃完|沒有?了/.test(t) ? own.qty || 1 : m[1] ? numberOf(m[1]) || 1 : x.qty || 1 }, score: 0.88 };
}
export function look(t) {
  if (/(?:快|要|哪些|什麼).{0,4}(?:過期|到期)|先吃/.test(t) && /冰箱|食物|食材|東西|過期/.test(t)) return { args: {}, score: 0.84 };
  if (/冰箱.{0,3}(?:有|剩)(?:什麼|哪些|啥)|(?:看|打開)(?:一下)?冰箱/.test(t)) return { args: {}, score: 0.9 };
  const m = /(?:冰箱|家裡)?(?:裡)?還?有(?:沒有)?(.+?)嗎|還剩(?:多少|幾\S?)(.+)/.exec(t), n = m && tidy(m[1] || m[2]); return n && n.length < 9 && (isKnown(n) || /冰箱/.test(t)) ? { args: { name: n }, score: 0.82 } : null;
}
export const cook = (t) => (/(?:能|可以|要|該)?煮(?:什麼|甚麼|啥)|(?:今天|今晚|晚餐|午餐|中午|晚上).{0,3}(?:吃|煮)(?:什麼|啥)|用冰箱.{0,6}煮/.test(t) ? { args: {}, score: 0.9 } : null);
export function list(t) { return /照?菜單.{0,6}(?:購物清單|要買)/.test(t) ? { args: { from_menu: true }, score: 0.92 } : /^(?:看|打開|列出|給我)?(?:一下)?(?:我的)?(?:購物清單|要買的?東西|要買什麼)(?:有(?:什麼|哪些))?[？?]?$|(?:要|該)買(?:什麼|哪些)/.test(t.trim()) ? { args: {}, score: 0.9 } : null; }
const using = () => wants.all().some((w) => !w.done && !w.sample);
// 「購物清單加牛奶和蛋」「在購物清單加上牛奶」「購物清單上再加兩盒蛋」。清單後面直接接東西也算，但「的牛奶買好了」「有什麼」不是
const ADDED = '(?:再|多|幫我|順便)*(?:加上|加入|加進|新增|增加|補上|寫上|寫下|記上|記下|放上|放進|加|寫|記|放|補)(?:了|一下)?', ON_LIST = new RegExp(`^(?:請|麻煩|幫我|再)*(?:在|到|往|幫)?(?:我的)?(?:購物|採買)清單(?:上面?|裡面?)?(?:${ADDED}|(?=[:：\\s])|(?!上|裡|有|是|的|都|全部|在|給|分享|傳|清空|還|少|怎|多少|幾))[:：，,\\s]*(?!(?:的|都|全部)*買(?:好|完|到|齊))(.+)$`);
export function addWant(t) {
  const s = t.trim(), m = /^(?:把)?(.+?)(?:加|放|寫|記)(?:到|進|在|入)?(?:了)?(?:購物清單|要買的?|採買清單)(?:裡|上)?$/.exec(s) || ON_LIST.exec(s); if (m && tidy(m[1])) return { args: { text: tidy(m[1]) }, score: 0.94 };
  // 「衛生紙快沒了」「咪咪的飼料吃完了」：要補貨。冰箱裡有的由 useFood 先扣掉
  const low = /^(?:家裡(?:的)?|我(?:們)?家(?:的)?)?(?:(?:都|已經|好像)*(?:快)?沒(?:有)?(.{1,8}?)|(.{1,12}?)(?:都|已經|好像)*(?:(?:快|要|差不多)+(?:用|吃|喝|沒)?(?:完|沒有?|光|不夠)|(?:用|吃|喝)(?:完|光)|見底|不夠|沒))了?[。！!]?$/.exec(s), said = low && (low[1] || low[2]);
  if (said && /了|見底|不夠/.test(s)) { const pet = supplyNamed(said), what = pet ? pet.title : tidy(said.replace(/^.{1,6}的/, '')); if (pet || (what.length < 9 && known(what) >= 0.5)) return { args: { text: what }, score: 0.87 }; }
  // 只說「買牛奶」：清單正在用的人才放進清單，其他人照平常記成待辦，免得在待辦裡找不到
  const b = using() && /^(?:記得|要|需要|幫我|該|等等|順便)?(?:去)?買(?!了)(.+)$/.exec(s); return b && s.length < 40 && known(tidy(b[1])) >= 0.5 && !/[點:：]\d|明天|後天|下午|早上|晚上|禮物|股票|機票/.test(s) ? { args: { text: tidy(b[1]) }, score: 0.86 } : null;
}
/** 「買了衛生紙」「牛奶買到了」「清單上的都買好了」：清單上真的有才算 */
export function bought(t) {
  const s = tidy(t.trim()); if (!wants.all().some((w) => !w.done || /清單/.test(s)) || /[嗎？?]|\d+\s*(?:元|塊)|\$/.test(t)) return null;
  if (/^(?:我)?(?:把)?(?:購物|採買)?清單(?:上|裡)?(?:的)?(?:東西)?(?:都|全部?)?買(?:好|完|到|齊)?(?:了)?$|^(?:東西|要買的)(?:都|全部?)買(?:好|完|到|齊)$/.test(s)) return { args: {}, score: 0.93 };
  const m = /^(?:我)?(?:今天|剛剛?|剛才|已經)*(?:[在去]\S{1,8}?)?買(?:好|到|完)?了?(?!菜單)(.{1,40})$/.exec(s), n = /^(.{1,40}?)(?:都|已經)*買(?:好|到|完|齊)?(?:了)?$/.exec(s), what = (/了/.test(t) && ((m && m[1]) || (n && n[1]))) || ''; if (!what) return null;
  return wantsNamed(what).some((w) => !w.done) ? { args: { items: what }, score: 0.93 } : null;
}
// 不是菜名：量詞、指著眼前的那一道（VAGUE，回頭問菜名）；食譜的分類與附件、在說物件種類的（「新增一種物件叫食譜」），不接
// 數量不只「一」：「加兩道食譜」「新增十道食譜」也是還沒說菜名，不是一道叫「兩道」的菜
const HOW_MANY = `(?:${N}|幾)`, UNIT = '[道個份則篇種項本]';
const BARE = new RegExp(`^(?:請|幫我|麻煩|我想?要?)*(?:收藏|收|存|記|加|新增)(?:下|一下)?(?:${HOW_MANY}?[道個份則篇])?(?:新的?)?食譜$`), VAGUE = new RegExp(`^(?:${HOW_MANY}?${UNIT}|新的?|[這那](?:[道個份則篇些種]菜?)?|我的|一些|菜)$`);
const NOT_DISH = /^(?:[一1幾][道個份則篇種項本]|[這那][道個份則篇些種]|我的|所有|全部|一些|分類|類別|標籤|資料夾|網站|網頁|照片|圖片|影片|連結|清單|到.{0,6}(?:菜單|清單|裡)$|過的?$)|物件|種類|欄位|叫做?$|的$/;
// 菜名前面的數量（「一道滷肉飯」「兩份牛排」「個蛋糕」）和「叫、叫做、名稱是」不是菜名的一部分，拿掉。
// 「三個蛋的蛋糕」的三個是在說蛋，留著；「叫化雞」「叫花雞」「道口燒雞」是菜名，也留著
const COUNT = new RegExp(`^(?:[一1]?個|${N}[道份則篇])`), CALLED = /^(?:叫做|叫(?![化花])|取名叫?|(?:名字|名稱|菜名)(?:叫做?|是|為)?)\s*[:：，,]?\s*/;
const WHOSE = /(?:老闆|老師|主管|同事|同學|客戶|廠商|對方|別人|大家|人家|公司|政府|學校|醫生|律師|[你我他她它](?:們|自己)?|自己|上次|之前|以前|原本|這樣|那樣|一般|正確|標準|最好|更好|比較好)的?$/;
const dish = (raw) => raw.replace(/^[《「『]|[》」』]$/g, '').trim().replace(COUNT, '').replace(CALLED, '').replace(/^[《「『]|[》」』]$/g, '').trim();
export function recipe(t) {
  // 「收藏一道食譜：番茄炒蛋」「把滷肉飯的食譜存起來」：先收菜名，材料步驟之後再補
  const s = t.trim().replace(/[。！!]+$/, ''), m = /^(?:請|幫我|麻煩|我想?|把)*(?:收藏|收|存|記|加|新增)(?:下|起來|一下)?(?:一)?(?:[道個份則篇])?(?:新的?)?食譜\s*[:：，,\s]*(.{2,24})$/.exec(s) || /^(?:請|幫我|麻煩|我想?|把)*(?:收藏|收(?!藏)|存|記(?![錄得住帳])|加(?![入上到])|新增)(?:下|一下)?(.{2,16}?)的?(?:食譜|作法|做法)$/.exec(s) || /^(?:把)?(.{2,16}?)的?(?:食譜|作法|做法)(?:收藏?|存|記)(?:下|起)來?$/.exec(s);
  // 「收藏 1 道食譜」：數字和量詞中間的空白不算
  const raw = m ? m[1].replace(/^[《「『]|[》」』]$/g, '').trim().replace(/^(\d{1,2})\s+(?=[道個份則篇種項本])/, '$1') : '', name = raw && dish(raw), plain = !/[嗎？?]|https?:|什麼|哪|冰箱|清單/.test(s);
  // 「加一道食譜」「把這道菜的食譜存起來」：要收，但沒說菜名。以前會把「一道」當菜名直接收進去
  if (plain && (BARE.test(s.replace(/\s+/g, '')) || (raw && (VAGUE.test(raw) || VAGUE.test(name) || !name)))) return { args: {}, score: 0.86, ask: [{ field: 'title', text: '這道菜叫什麼？' }] };
  // 拿掉數量之後只剩一個字（「一個人的做法」）、「老闆的做法」「他們的作法」說的是人怎麼做事：看不出是菜名，不接
  if (name.length > 1 && plain && !NOT_DISH.test(name) && !(/[作做]法/.test(s) && WHOSE.test(name))) return { args: { title: name }, score: 0.94 };
  if (t.length < 24 || !/材料|食材|作法|做法|步驟/.test(t)) return null; const r = readRecipe(t); return r.items.length > 1 && r.steps.length ? { args: { text: t }, score: r.found ? 0.93 : 0.7 } : null;
}
export function meal(t, ctx) {
  const m = /(早餐|午餐|中午|晚餐|晚上|今晚).{0,2}(?:要)?(?:吃|煮|做|改成)(?!什麼|啥|掉|完)(.+)$/.exec(t.trim()); if (!m) return null; const title = tidy(m[2]), own = recipes.all().find((r) => r.title === title || (title.length > 1 && r.title.includes(title)));
  if (!title || title.length > 16) return null; const date = ctx?.date || whenIn(t);
  return { args: { title: own?.title || title, date, meal: /早/.test(m[1]) ? 'breakfast' : /午/.test(m[1]) ? 'lunch' : 'dinner' }, score: own ? 0.9 : 0.66 };
}
function whenIn(t) {
  const now = new Date(), d = new Date(now), w = /(?:下?下?(?:週|禮拜|星期))([一二三四五六日天])/.exec(t); if (/後天/.test(t)) d.setDate(d.getDate() + 2); else if (/明天|明晚/.test(t)) d.setDate(d.getDate() + 1);
  else if (w) { const to = '一二三四五六日'.indexOf(w[1] === '天' ? '日' : w[1]), cur = (now.getDay() + 6) % 7; d.setDate(d.getDate() + to - cur + (/下/.test(w[0]) ? 7 : to < cur ? 7 : 0)); }
  return d.toLocaleDateString('sv');
}

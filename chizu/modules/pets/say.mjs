// 寵物聽得懂的話：體重、疫苗驅蟲看診、餵過了、幾歲與下次什麼時候。都要認得出名字，或家裡只有一隻。
import { addDays, today } from '../../core/time.mjs';
import { family, onePet, supplyNamed, todayFor } from './data.mjs';
import { SUPPLIES } from './facts.mjs';
import { numberOf } from '../kitchen/foods.mjs';

const who = (t) => family().find((p) => t.includes(p.title)) || null, day = (t) => (/昨天/.test(t) ? addDays(today(), -1) : /前天/.test(t) ? addDays(today(), -2) : undefined);
const animal = (t) => /貓|狗|兔|毛孩|寵物/.test(t);
const PLAN = /要|該|明天|後天|下週|下禮拜|下個月|預約|記得|提醒|打算|準備|還沒|沒有?打/, SHOT = /狂犬|([三四五六七八九十]合一)|(萊姆病|兔瘟|貓白血病)/;
/** 花了多少：有寫元，或說「花了 1200」「看醫生 1200」。3 公斤、2 包這種不是錢 */
function costIn(s) { const m = /(?:nt\$|\$)\s*(\d[\d,]*)|(\d[\d,]*)\s*(?:元|塊)|(?:花了?|付了?|共|總共)\s*(\d[\d,]*)(?!\s*(?:公斤|kg|包|罐|次|天))|\s(\d{2,6})$/i.exec(s), n = m && Number((m[1] || m[2] || m[3] || m[4]).replace(/,/g, '')); return n > 0 ? n : null; }
export function record(t) {
  const s = t.trim(), named = who(s), p = named || (animal(s) ? onePet('') : null); if (!p) return stranger(s); if (/[嗎？?]|什麼時候|多久|幾/.test(s)) return null;
  // 叫得出名字的一定是牠的事，要排在健康、記帳前面
  const date = day(s), cost = costIn(s), sure = (n) => (named ? 0.97 : n), base = { pet: p.title, ...(date && { date }), ...(cost && { cost, book: true }) }, hit = (args, n) => ({ args: { ...base, ...args }, score: sure(n) });
  const kg = THING.test(s) || /(?:胖|瘦|重|輕|少|多)了\s*\d/.test(s) ? null : /(\d+(?:\.\d+)?)\s*(公斤|kg|kilo|公克|克|g(?![a-z]))/i.exec(s) || /(?:體重|重)\D{0,4}?(\d+(?:\.\d+)?)\s*$/.exec(s);
  if (kg && !PLAN.test(s)) { const { cost: _, book, ...rest } = base; return { args: { ...rest, kind: 'weight', weight: /^(?:公克|克|g)$/i.test(kg[2] || '') ? +kg[1] / 1000 : +kg[1] }, score: sure(0.95) }; }
  if (PLAN.test(s)) return null;                                                        // 還沒做的事排進日程、待辦
  const shot = SHOT.exec(s); if (shot || /打(?:了|完|過)?(?:疫苗|預防針)/.test(s)) return hit({ kind: 'vaccine', title: !shot ? '疫苗' : shot[1] || shot[2] || '狂犬病' }, 0.93);
  if (/驅蟲|除蚤|滴劑/.test(s)) return hit({ kind: 'deworm', title: /體內|吃/.test(s) ? '體內驅蟲' : '體外驅蟲' }, 0.92);
  if (/看(?:了|過|完)?(?:醫生|獸醫|診)|回診/.test(s)) return hit({ kind: 'visit', title: '看診', note: s }, 0.88);
  if (/洗(?:了|過|完)?澡|剪(?:了|過|完)?(?:指甲|毛)|美容/.test(s)) return hit({ kind: 'groom', title: /指甲/.test(s) ? '剪指甲' : /剪/.test(s) ? '剪毛' : '洗澡' }, 0.88);
  return /吐|拉肚子|軟便|沒精神|不吃|咳|抓癢|跛|喝很多水|喝(?:了|掉)?.{0,8}(?:水|ml|cc|毫升)|(?:胖|瘦|重|輕)了/i.test(s) && !cost ? { args: { ...base, kind: 'note', title: '觀察', note: s }, score: named ? 0.9 : 0.84 } : null;
}
/** 「幫咪咪記體重 4.2 公斤」但還沒有咪咪的護照：說清楚缺什麼，不要當成待辦。家人、我自己不算 */
function stranger(s) { const m = /^(?:請|麻煩)?(?:幫|替)(?!我|忙|爸|媽|爺|奶|阿|外|老|兒|女|小孩|孩子|寶|弟|妹|哥|姊|姐|他|她)(.{1,6}?)(?:記錄?|紀錄|量|秤)(?:一下)?體重\D{0,4}?(\d+(?:\.\d+)?)\s*(?:公斤|kg)?$/i.exec(s); return m ? { args: { pet: m[1], kind: 'weight', weight: +m[2] }, score: 0.8 } : null; }
export function done(t) { const s = t.trim(), p = who(s) || onePet(''); if (!p || !/(?:餵|吃|散步|遛|清貓砂|吃藥).{0,8}(?:了|過|好)$/.test(s) || !(who(s) || animal(s))) return null; const x = todayFor(p).find((y) => s.includes(y.name) || (/餵|吃過|吃飯/.test(s) && /餐|餵|飯/.test(y.name) && !y.done) || (/遛|散步/.test(s) && /散步|遛/.test(y.name)) || (/藥/.test(s) && y.med && !y.done)); return x ? { args: { pet: p.title, what: x.name }, score: 0.9 } : null; }
export function info(t) { const s = t.trim(), p = who(s) || (animal(s) ? onePet('') : null); return p && /(?:幾歲|多大|多重|體重|下次|什麼時候|疫苗|驅蟲|吃什麼|不能吃|怕什麼|獸醫|電話).{0,8}[？?]?$/.test(s) && /[嗎呢？?]|幾|多|什麼|下次|哪/.test(s) ? { args: { pet: p.title }, score: 0.92 } : null; }
export function add(t) { const m = /^(?:家裡|我家|我們)?(?:新)?(?:來了|領養了?|養了?|帶回)(?:一?[隻條個])?(貓|狗|兔子|鳥|魚|烏?龜|倉鼠|天竺鼠)?.{0,4}?(?:叫|名字(?:是|叫))\s*(.{1,8}?)[。！!]?$/.exec(t.trim()); return m ? { args: { name: m[2], ...(m[1] && { kind: { 貓: 'cat', 狗: 'dog', 兔子: 'rabbit', 鳥: 'bird', 魚: 'fish', 烏龜: 'turtle', 龜: 'turtle' }[m[1]] || 'mouse' }) }, score: 0.9 } : null; }

// ---------- 用品 ----------
const THING = new RegExp(SUPPLIES.map((k) => k.word.source).filter((x) => x !== '(?!)').join('|')), NUM = '(\\d+(?:\\.\\d+)?|[一二兩三四五六七八九十]+)', count = (x) => numberOf(x) || Number(x) || null;
const named = (s) => { const x = supplyNamed(s); return x ? x.title : null; }, about = (s) => { const w = THING.exec(s)?.[0], p = who(s); return w ? `${p ? p.title + '的' : ''}${w}` : null; };
/** 問還剩多少：「貓砂還剩多少」「飼料還可以吃幾天」「寵物用品夠嗎」 */
export function stock(t) {
  const s = t.trim(), asks = /還?剩(?:下)?(?:多少|幾|嗎)|還有(?:多少|幾|嗎)|還(?:可以|能|夠)?(?:吃|用|撐)(?:幾|多久)|夠不夠|夠嗎|什麼時候(?:會)?(?:用完|吃完|沒)/.test(s); if (!asks) return null;
  const n = about(s); return n ? { args: supplyNamed(n) ? { name: n } : {}, score: 0.93 } : /寵物|毛孩|用品/.test(s) ? { args: {}, score: 0.9 } : null;
}
/** 「開了一包新的貓砂」「買了兩包飼料」「罐頭剩 8 罐」。沒記過這樣用品的，不搶別人的話 */
export function restock(t) {
  const s = t.trim(), n = about(s); if (!n || !named(n) || /[嗎？?]/.test(s)) return null; const base = { name: n };
  if (/(?:開|拆|換)(?:了|過)?\s*(?:新的?)?(?:一|1)?[包袋罐盒瓶]?/.test(s) && /[開拆換]了|新的?一?[包袋]/.test(s)) return { args: { ...base, opened: true }, score: 0.94 };
  const b = new RegExp(`買了?\\s*${NUM}?\\s*[包袋罐盒瓶片顆箱]?`).exec(s); if (b && /買了|補了|到貨/.test(s) && !/\d+\s*(?:元|塊)|\$/.test(s)) return { args: { ...base, bought: count(b[1]) || 1 }, score: 0.94 };
  const l = new RegExp(`(?:還?剩|只剩|還有)(?:下)?\\s*${NUM}\\s*[包袋罐盒瓶片顆個]`).exec(s); return l ? { args: { ...base, left: count(l[1]) }, score: 0.93 } : null;
}
/** 「咪咪的飼料一包可以吃 30 天」「罐頭一天吃兩罐」 */
export function supply(t) {
  const s = t.trim(), w = THING.exec(s)?.[0]; if (!w || /[嗎？?]/.test(s)) return null; const p = who(s), base = { name: w, ...(p && { pet: p.title }) };
  const got = !named(about(s)) && family().length && !/\d+\s*(?:元|塊)|\$|送/.test(s) && new RegExp(`^(?:我)?(?:剛剛?|今天|昨天)?(?:幫?.{1,6}?)?買了\\s*${NUM}\\s*[包袋罐盒瓶片顆箱]`).exec(s); if (got) return { args: { ...base, stock: count(got[1]) || 1 }, score: 0.9 };
  const pack = new RegExp(`一?[包袋罐盒瓶](?:大約|大概|差不多)?(?:可以|能)?(?:吃|用|撐)(?:得了|到)?(?:大約|大概)?\\s*${NUM}\\s*(天|週|個?星期|個?禮拜|個?月)`).exec(s); if (pack) return { args: { ...base, lasts: count(pack[1]) * (/天/.test(pack[2]) ? 1 : /月/.test(pack[2]) ? 30 : 7) }, score: 0.94 };
  const day = new RegExp(`一天(?:大約|大概)?(?:吃|用|換)\\s*${NUM}\\s*[包袋罐盒瓶片顆個]`).exec(s); return day ? { args: { ...base, per_day: count(day[1]) }, score: 0.94 } : null;
}

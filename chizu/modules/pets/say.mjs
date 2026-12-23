// 寵物聽得懂的話：體重、疫苗驅蟲看診、餵過了、幾歲與下次什麼時候。都要認得出名字，或家裡只有一隻。
import { addDays, today } from '../../core/time.mjs';
import { family, onePet, todayFor } from './data.mjs';

const who = (t) => family().find((p) => t.includes(p.title)) || null, day = (t) => (/昨天/.test(t) ? addDays(today(), -1) : /前天/.test(t) ? addDays(today(), -2) : undefined);
const animal = (t) => /貓|狗|兔|毛孩|寵物/.test(t);
export function record(t) {
  const s = t.trim(), p = who(s) || (animal(s) ? onePet('') : null); if (!p || /[嗎？?]|什麼時候|多久|幾/.test(s)) return null; const date = day(s), base = { pet: p.title, ...(date && { date }) };
  const kg = /(\d+(?:\.\d+)?)\s*(?:公斤|kg|kilo)/i.exec(s); if (kg) return { args: { ...base, kind: 'weight', weight: +kg[1] }, score: 0.95 };
  const shot = /(狂犬病|三合一|五合一|八合一|十合一|萊姆病)/.exec(s); if (shot || /打(?:了)?疫苗|打預防針/.test(s)) return /要|明天|後天|下週|預約/.test(s) ? null : { args: { ...base, kind: 'vaccine', title: shot?.[1] || '疫苗' }, score: 0.93 };
  if (/驅蟲|除蚤|滴劑/.test(s) && !/要|明天|後天|下週/.test(s)) return { args: { ...base, kind: 'deworm', title: /體內|吃/.test(s) ? '體內驅蟲' : '體外驅蟲' }, score: 0.92 };
  if (/看(?:了)?(?:醫生|獸醫|診)/.test(s) && !/要|明天|後天|下週|預約/.test(s)) return { args: { ...base, kind: 'visit', title: '看診', note: s }, score: 0.88 };
  if (/洗(?:了|過|完)?澡|剪(?:了|過|完)?(?:指甲|毛)|美容/.test(s) && !/要|明天|後天|下週/.test(s)) return { args: { ...base, kind: 'groom', title: /指甲/.test(s) ? '剪指甲' : /剪/.test(s) ? '剪毛' : '洗澡' }, score: 0.88 };
  return /吐|拉肚子|沒精神|不吃|咳|抓癢|跛/.test(s) ? { args: { ...base, kind: 'note', title: '觀察', note: s }, score: 0.84 } : null;
}
export function done(t) { const s = t.trim(), p = who(s) || onePet(''); if (!p || !/(?:餵|吃|散步|遛|清貓砂|吃藥).{0,8}(?:了|過|好)$/.test(s) || !(who(s) || animal(s))) return null; const x = todayFor(p).find((y) => s.includes(y.name) || (/餵|吃過|吃飯/.test(s) && /餐|餵|飯/.test(y.name) && !y.done) || (/遛|散步/.test(s) && /散步|遛/.test(y.name)) || (/藥/.test(s) && y.med && !y.done)); return x ? { args: { pet: p.title, what: x.name }, score: 0.9 } : null; }
export function info(t) { const s = t.trim(), p = who(s) || (animal(s) ? onePet('') : null); return p && /(?:幾歲|多大|多重|體重|下次|什麼時候|疫苗|驅蟲|吃什麼|不能吃|怕什麼|獸醫|電話).{0,8}[？?]?$/.test(s) && /[嗎呢？?]|幾|多|什麼|下次|哪/.test(s) ? { args: { pet: p.title }, score: 0.92 } : null; }
export function add(t) { const m = /^(?:家裡|我家|我們)?(?:新)?(?:來了|領養了?|養了?|帶回)(?:一?[隻條個])?(貓|狗|兔子|鳥|魚|烏?龜|倉鼠|天竺鼠)?.{0,4}?(?:叫|名字(?:是|叫))\s*(.{1,8}?)[。！!]?$/.exec(t.trim()); return m ? { args: { name: m[2], ...(m[1] && { kind: { 貓: 'cat', 狗: 'dog', 兔子: 'rabbit', 鳥: 'bird', 魚: 'fish', 烏龜: 'turtle', 龜: 'turtle' }[m[1]] || 'mouse' }) }, score: 0.9 } : null; }

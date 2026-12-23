// 家聽得懂的話：做好了、輪到誰、加一件、家裡的電話與 Wi-Fi、濾網、維修。
import { oneChore, oneGear, info, people } from './data.mjs';
import { COMMON, readChore } from './facts.mjs';

const tidy = (s) => String(s || '').replace(/^[：:，,\s]+|[。．！!？?\s]+$/g, '').trim();
const VERB = '洗|拖|吸|掃|倒|換|擦|刷|清|摺|曬|收';
/** 「地拖好了」「倒完垃圾了」跟「拖地」「倒垃圾」比：順序不同也算 */
function choreIn(s) { const own = oneChore(tidy(s)); if (own) return own; const k = new RegExp(`^(.{1,6}?)(${VERB})(?:好|完|過)*$`).exec(s), r = new RegExp(`^(${VERB})(?:好|完|過)+(.{1,8})$`).exec(s), name = k ? k[2] + k[1] : r ? r[1] + r[2] : null; return name ? oneChore(name) : null; }
export function done(t) {
  let s = tidy(t); if (/[嗎？?]|什麼|誰|哪|要|該/.test(t) || !/(?:好|完|過|了)$/.test(s)) return null; const who = people().find((n) => n.length > 1 && s.startsWith(n)); if (who) s = s.slice(who.length); s = s.replace(/^(?:我|剛剛?|今天|已經|把|都)+/, '').replace(/了$/, '');
  const c = choreIn(s) || choreIn(s.replace(/(?:做|弄|處理)?(?:好|完|過)+$/, '')); return c ? { args: { name: c.title, ...(who && { who }) }, score: 0.93 } : null;
}
export function today(t) { const s = t.trim(); if (/(?:今天|現在|這週)?.{0,4}(?:有)?(?:什麼|哪些|啥).{0,2}家(?:事|務)|家(?:事|務).{0,4}(?:有哪些|有什麼|清單|輪到誰)/.test(s)) return { args: {}, score: 0.93 }; const m = /(?:輪到誰|誰(?:要|該)?)(.{1,10}?)[？?]?$/.exec(s) || /^(.{1,10}?)(?:輪到誰|是誰(?:做|洗|倒)?|下次什麼時候)[？?]?$/.exec(s), c = m && oneChore(tidy(m[1])); return c ? { args: { name: c.title }, score: 0.93 } : null; }
export function add(t) { const s = t.trim(), r = readChore(s); if (!(r.every || r.days) || !r.title || r.title.length > 14 || !/每|半年/.test(s) || /[？?]|花|元|塊|會議|開會|運動|跑步/.test(s)) return null; const known = COMMON.some((c) => c.title === r.title) || /家事|家務/.test(s) || new RegExp(`^(?:${VERB})`).test(r.title); return known ? { args: { title: tidy(s) }, score: /家事|家務/.test(s) ? 0.95 : 0.86 } : null; }
export function ask(t) { const s = t.trim(); if (/(?:家裡?|我家|客廳)?.{0,3}(?:wi-?fi|無線網路).{0,6}(?:密碼|名稱|是|多少|什麼|怎麼連)/i.test(s)) return { args: { what: 'Wi-Fi' }, score: 0.93 }; const m = /^(.{1,12}?)(?:的)?電話(?:是?(?:多少|幾號|什麼))?[？?]?$/.exec(s), x = m && (info.all().find((y) => y.kind === 'phone' && (y.title.includes(tidy(m[1])) || tidy(m[1]).includes(y.title))) || oneGear(tidy(m[1]))); return x ? { args: { what: x.title }, score: 0.92 } : null; }
export function part(t) { const s = tidy(t); if (/[嗎？?]|什麼|要|該/.test(t)) return null; const m = /^(?:我)?(?:剛剛?|今天)?(?:把)?(.{1,10}?)(?:的)?(濾網|濾心|濾芯|衣槽|水垢|油網|邊刷)(?:洗|換|清|除)(?:好|過|完)?了?$/.exec(s) || (() => { const x = /^(?:我)?(?:剛剛?|今天)?(?:洗|換|清|除)(?:好|過|完)?了?(.{1,10}?)(?:的)?(濾網|濾心|濾芯|衣槽|水垢|油網|邊刷)了?$/.exec(s); return x; })(), g = m && oneGear(tidy(m[1])); return g ? { args: { gear: g.title, item: m[2].replace('濾芯', '濾心') }, score: 0.95 } : null; }
export function repair(t) { const s = tidy(t), m = /^(?:我家|家裡)?(?:的)?(冷氣|洗衣機|冰箱|熱水器|除濕機|電視|烤箱|抽油煙機|馬桶|水龍頭|電燈|門鎖|飲水機|濾水器|.{1,8}機)(?:壞了|修好了?|修了|送修|請人修)(.{0,30})$/.exec(s); if (!m) return null; const cost = /(\d[\d,]*)\s*(?:元|塊)/.exec(s); return { args: { gear: m[1], what: s, ...(cost && { cost: +cost[1].replace(/,/g, '') }) }, score: 0.86 }; }

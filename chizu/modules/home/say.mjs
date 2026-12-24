// 家聽得懂的話：做好了、輪到誰、加一件、家裡的電話與 Wi-Fi、濾網、維修。
import { tools } from '../../core/registry.mjs';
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

// ---------- 我們家 ----------
const HOME = '(?:我們家|我家|家裡|家庭|全家人?|家人)', WEEK = '這(?:一)?(?:週|周|禮拜|星期|幾天)', WHAT = '(?:有(?:什麼|哪些|沒有)|的?(?:事情?|行程|安排|日程|計畫)|要做什麼)', DIARY = /(?:在|到|進)?(?:我們|我)?(?:家庭|家裡|全家|我們家)的?(?:行事曆|日曆|日程)(?:裡|上)?/;
/** 「我們家這週有什麼事」「家裡這週的安排」「這週輪到誰做家事」「打開家庭日曆」 */
export function week(t) {
  const s = tidy(t); if (new RegExp(`^(?:打開|開啟|看一?下?|顯示)?${DIARY.source}(?:有(?:什麼|哪些).{0,3})?$`).test(s)) return { args: {}, score: 0.94 };
  if (/傳|分享|給.{0,4}看|買|花|吃|煮/.test(s) || (DIARY.test(s) && /加|新增|排|記|放|[:：]/.test(s))) return null;
  const turns = new RegExp(WEEK).test(s) && /輪到誰|誰(?:要|該)?(?:做|負責)/.test(s) && /家(?:事|務)/.test(s), plans = [`${HOME}(?:的)?.{0,4}(?:${WEEK}|最近|接下來).{0,3}${WHAT}`, `(?:${WEEK}|最近|接下來).{0,2}${HOME}(?:的)?${WHAT}`].some((r) => new RegExp(r).test(s));
  return turns || plans ? { args: {}, score: 0.94 } : null;
}
// 沒說清楚哪天、幾點：問的話和選項都跟日程自己問的一樣，不要等做了才說「說清楚再新增」
const askLike = async (text, ctx) => ((await tools.get('create_event')?.match?.(`新增日程 ${text}`, ctx || {}))?.ask || []).filter((q) => ['title', 'date', 'start'].includes(q.field));
/** 「家庭日曆加週六中午聚餐」「把帶阿嬤回診排進家裡的行事曆，下週二三點」。說了是家裡的行事曆才算 */
export async function ourEvent(t, ctx) {
  const s = tidy(t); if (!DIARY.test(s) || /[嗎？?]$|什麼|哪些|傳給|分享|刪|取消|打開|看一下/.test(t)) return null;
  const text = s.replace(/^(?:請|幫我|麻煩)+/, '').replace(DIARY, ' ').replace(/^\s*(?:裡|上)?\s*[:：，,]?\s*(?:新增|加上|加入|加|排進|排|記一下|記下|記|放)?(?:一個|一件)?\s*[:：，,]?/, '').replace(/^把(.+?)(?:排|加|放|記)(?:進去?|到|入|上)?\s*/, '$1 ').replace(/\s+/g, ' ').replace(/ (?=[，,])/g, '').trim();
  if (text.length < 2) return null; const ask = await askLike(text, ctx);
  return { args: { text }, score: 0.985, ...(ask.length && { ask }) };
}
/** 「把這週的安排傳給家人」「分享家裡的行程給家人看」 */
export function share(t) {
  const s = tidy(t); if (/[嗎？?]$/.test(t) || !/傳|分享|給/.test(s) || !/(?:給|和|跟)(?:我的)?(?:家人|全家|家裡的?人|爸媽)/.test(s)) return null;
  return new RegExp(`${WEEK}|家裡|我們家|家庭|家事|家務`).test(s) && /安排|行程|日程|行事曆|日曆|家事|家務|計畫|分工/.test(s) ? { args: {}, score: 0.93 } : null;
}

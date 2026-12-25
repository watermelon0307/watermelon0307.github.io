// 一句話 → 要記什麼。只認「已經發生」的說法；提醒、計畫、問句都不碰，留給待辦和芝芝。
//   read('喝了兩杯水') → { type:'water', ml:500, date }｜{ type:'sleep', start, end }｜{ type:'mood', value, note }｜{ type:'bp', value, low, beat } …｜null
import { chineseNumber } from '../../nl/number.mjs';
import { today, addDays } from '../../core/time.mjs';
import { ACHES, cup } from './data.mjs';

const N = '(\\d+(?:\\.\\d+)?|[零〇一二兩三四五六七八九十百千]+)', p2 = (n) => String(n).padStart(2, '0');
const num = (s) => (s == null ? null : /^[\d.]+$/.test(s) ? +s : chineseNumber(s));
const NOT_YET = /[？?]|多少|幾|提醒|記得|記住|要(?:喝|睡|吃|去|運動)|想|打算|明天|後天|下週|每天|每週|每晚|目標|習慣|買/;
export const dayIn = (t) => (/大前天/.test(t) ? addDays(today(), -3) : /前天|前晚/.test(t) ? addDays(today(), -2) : /昨/.test(t) ? addDays(today(), -1) : today());

const PART = '(凌晨|半夜|晚上|早上|清晨|中午|下午|傍晚)?', CLOCK = `${PART}\\s*(\\d{1,2}|[一二兩三四五六七八九十]{1,3})\\s*(?:[:：]\\s*(\\d{2})|點\\s*(半|整|\\d{1,2}|[一二三四五]?十[一二三四五六七八九]?)?\\s*分?)`;
const SLEEP = new RegExp(`${CLOCK}.{0,6}?(?:睡|上床|就寢|躺).{0,6}?${CLOCK}`), SLEEP2 = new RegExp(`(?:睡|上床|就寢).{0,3}?${CLOCK}.{0,4}?(?:到|至|–|-|~|～|，|,)\\s*${CLOCK}`), LONG = new RegExp(`睡(?:了|滿|足)?\\s*(?:大概|大約|約|差不多)?\\s*${N}\\s*(個半)?\\s*(?:個)?(?:小時|鐘頭)(半)?`);
const min = (m, half) => (m ? +m : half === '半' ? 30 : !half || half === '整' ? 0 : num(half));
const bed = (p, h, m) => { h = num(h); if (h == null || h > 24 || m > 59) return null; h %= 24; if (p === '下午' || p === '傍晚') h = h < 12 ? h + 12 : h; else if (h >= 6 && h < 12 && !/凌晨|半夜|早上|清晨/.test(p || '')) h += 12; else if (h === 12 && p !== '中午') h = 0; return `${p2(h)}:${p2(m)}`; };
const wake = (p, h, m) => { h = num(h); if (h == null || h > 24 || m > 59) return null; h %= 24; if (/下午|傍晚|晚上/.test(p || '') && h < 12) h += 12; return `${p2(h)}:${p2(m)}`; };
const rated = (t) => (/沒睡好|睡不好|睡得(?:很|超|好)?(?:差|爛|淺)|失眠|一直醒/.test(t) ? 1 : /睡得(?:很|超|蠻|滿|非常)?(?:好|熟|香|飽)|睡很好/.test(t) ? 3 : /睡得(?:還好|還可以|普通|一般)/.test(t) ? 2 : undefined);
function sleep(t) {
  if (!/睡|就寢|上床/.test(t)) return null;
  const date = /前天|前晚/.test(t) ? addDays(today(), -1) : today(), q = rated(t), m = SLEEP.exec(t) || SLEEP2.exec(t), more = q ? { q } : {};     // 「昨晚睡」記在今天：看醒來是哪一天
  if (m) { const start = bed(m[1], m[2], min(m[3], m[4])), end = wake(m[5], m[6], min(m[7], m[8])); if (start && end) return { type: 'sleep', date, start, end, ...more }; }
  const l = LONG.exec(t), h = l && num(l[1]); return h > 0 && h <= 20 ? { type: 'sleep', date, value: Math.round(h * 60 + (l[2] || l[3] ? 30 : 0)), ...more } : null;
}
const WATER = new RegExp(`喝(?:了|完|掉)?\\s*(?:大概|大約|約)?\\s*(?:${N}|(半))?\\s*(毫升|ml|cc|公升|l|大杯|杯|瓶|罐|壺|口)?\\s*(?:的)?\\s*(?:白開|溫開|開|溫|冰|熱|冷|礦泉|檸檬)?水(?![果餃煎族彩電管準平])\\s*(?:${N}\\s*(毫升|ml|cc|公升|l|杯|瓶)?)?$`, 'i');
function water(t) {
  const m = WATER.exec(t.replace(/[。！!，,]?(?:昨天|前天|今天|剛剛)?$/, '')); if (!m || (!m[1] && !m[2] && !m[4] && !/喝(?:了|完)/.test(t)) || (m[4] && !m[5] && num(m[4]) < 50)) return null; const n = m[2] ? 0.5 : num(m[1] || m[4]) || 1, u = (m[1] || m[2] ? m[3] : m[4] ? m[5] : m[3]) || '';
  const ml = /毫升|ml|cc/i.test(u) || (!u && n >= 50) ? n : /公升|^l$/i.test(u) ? n * 1000 : /瓶|罐/.test(u) ? n * 600 : u === '壺' ? n * 1000 : u === '大杯' ? n * 500 : u === '口' ? n * 30 : n * cup(); return ml > 0 && ml <= 8000 ? { type: 'water', ml: Math.round(ml), date: dayIn(t) } : null;
}
const FEEL = [[1, /很糟|糟透|崩潰|超差|超爛|爛透|絕望|很難受/], [2, /不好|不太好|不佳|低落|難過|沮喪|鬱悶|悶|差|糟|爛|煩|焦慮|想哭|生氣|委屈|累/], [5, /很好|超好|非常好|超棒|很棒|極好|開心|快樂|幸福|興奮|大好/], [4, /不錯|好|還行|滿好|蠻好|輕鬆|平靜|放鬆/], [3, /普通|一般|還好|還可以|平平|沒什麼/]];
function mood(t) {
  const m = /心情\s*(?:是|有點|有些|真的|整個|：|:|，|,)*\s*([^，,。；;！!]{1,8})(?:[，,。；;！!]\s*(.+))?$/.exec(t); if (!m) return null;
  const s = m[1], hit = /還好|還可以/.test(s) ? 3 : FEEL.find(([, r]) => r.test(s))?.[0]; return hit ? { type: 'mood', value: hit, note: (m[2] || '').trim(), date: dayIn(t) } : null;
}
const BODY = [
  ['bp', /血壓\s*(?:是|為|量了|：|:)?\s*(\d{2,3})\s*(?:\/|／|、|，|,|和|-|\s)\s*(\d{2,3})(?:[^\d]{0,8}?(\d{2,3}))?/, (m) => ({ value: +m[1], low: +m[2], ...(m[3] && { beat: +m[3] }) })],
  ['weight', new RegExp(`體重\\s*(?:是|為|剩|到|降到|升到|：|:)*\\s*${N}\\s*(公斤|kg|斤|磅)?`, 'i'), (m) => ({ value: +(num(m[1]) * (m[2] === '斤' ? 0.6 : m[2] === '磅' ? 0.4536 : 1)).toFixed(1) })],
  ['temp', /(?:體溫|額溫|耳溫|發燒(?:到)?|燒到)\s*(?:是|為|：|:|了)?\s*(3[3-9]|4[0-3])(?:[.．點](\d))?/, (m) => ({ value: +`${m[1]}.${m[2] || 0}` })],
  ['heart', /(?:心率|心跳|脈搏)\s*(?:是|為|：|:)?\s*(\d{2,3})/, (m) => ({ value: +m[1] })],
  ['sugar', /血糖\s*(?:是|為|：|:)?\s*(\d{2,3})(?!\s*\.)/, (m) => ({ value: +m[1] })],
  ['steps', /(?:走了?|步數)\s*(?:是|有|大概|約|：|:)?\s*([\d,]{2,7})\s*步?(?!\s*(?:分|小時|公里|km))/i, (m) => ({ value: +m[1].replace(/,/g, '') })]
];
const MOVES = '跑步|慢跑|健走|散步|走路|重訓|健身|瑜珈|瑜伽|游泳|騎車|騎腳踏車|單車|飛輪|跳繩|有氧|打球|籃球|羽球|網球|桌球|排球|爬山|登山|皮拉提斯|伸展|拉筋|跳舞|運動', MOVE = new RegExp(`(${MOVES})(?:了|大概|約|\\s)*${N}\\s*(個半|個)?\\s*(分鐘?|小時|鐘頭)(半)?`), MOVE2 = new RegExp(`${N}\\s*(個半|個)?\\s*(分鐘?|小時|鐘頭)(半)?\\s*的?\\s*(${MOVES})`);
function move(t) {
  const a = MOVE.exec(t), b = !a && MOVE2.exec(t), m = a ? { what: a[1], n: a[2], k: a[3], u: a[4], h: a[5] } : b && { what: b[5], n: b[1], k: b[2], u: b[3], h: b[4] }; if (!m || (!a && !/了/.test(t))) return null;
  const n = num(m.n), value = Math.round(/小時|鐘頭/.test(m.u) ? n * 60 + (m.k === '個半' || m.h ? 30 : 0) : n); return value > 0 && value <= 1440 ? { type: 'move', value, what: m.what === '運動' ? '' : m.what, date: dayIn(t) } : null;
}
function ache(t) { const w = ACHES.find((x) => t.includes(x)) || (/頭好痛/.test(t) ? '頭痛' : /喉嚨好痛/.test(t) ? '喉嚨痛' : /(?:肚子|胃)(?:好|很)?痛/.test(t) ? '肚子痛' : null); return w && /^(?:今天|昨天|剛剛|現在|早上|下午|晚上|有點|我|又|覺得|開始|\s)*(?:頭|肚子|胃|喉嚨|鼻塞|咳嗽|疲倦|腰痠|過敏)/.test(t) && t.length <= 14 ? { type: 'ache', what: w, value: /很|超|好痛|嚴重/.test(t) ? 3 : /有點|微/.test(t) ? 1 : 2, date: dayIn(t) } : null; }
function cycle(t) { const m = /(?:月經|生理期|經期|大姨媽|姨媽|那個)\s*(?:今天|昨天|前天)?\s*(來了?|開始了?|報到|結束了?|走了|沒了|乾淨了)$/.exec(t.replace(/[。.！!]$/, '')); return m && !/快|還沒|晚|延/.test(t) ? { type: 'cycle', done: /結束|走了|沒了|乾淨/.test(m[1]), date: dayIn(t) } : null; }

export function read(text) {
  const t = String(text).trim().replace(/[。.]$/, ''); if (!t || t.length > 60 || NOT_YET.test(t.replace(/(?:[一二兩三四五六七八九十\d]+)幾/, ''))) return null;
  const c = cycle(t); if (c) return c; for (const [type, r, f] of BODY) { const m = r.exec(t); if (m) return { type, ...f(m), date: dayIn(t) }; }
  return sleep(t) || water(t) || mood(t) || move(t) || ache(t);
}
/** 吃了什麼藥：句子裡有藥名就是那一種，只說「吃藥了」就是現在該吃的那幾種 */
export function readTaken(t, meds) { const s = String(t).trim(); if (s.length > 30 || NOT_YET.test(s) || !/吃了|吃過|吃完|已經吃|服用了|吞了|沒吃|跳過/.test(s + (/^吃.{1,12}了$/.test(s) ? '吃了' : ''))) return null; const m = meds.filter((x) => x.title && s.includes(x.title)); return m.length ? { ids: m.map((x) => x.id), skip: /沒吃|跳過/.test(s) } : /藥|保健品/.test(s) && meds.length ? { ids: null, skip: /沒吃|跳過/.test(s) } : null; }

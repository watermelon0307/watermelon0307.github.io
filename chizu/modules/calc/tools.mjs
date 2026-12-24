// 計算、換算、報價單：芝芝和自動化可以叫的工具。
import { calculate, looksLikeSum, pretty } from './expr.mjs';
import { rateValues, rateNote, hasRates } from './rates.mjs';
import { readQuoteText } from './quote-text.mjs';
import { readZoneText, readClock } from './zone-text.mjs';
import { findCity, cityOf, shiftZone, offsetText } from './cities.mjs';
import { today, localTz, nowISO, hm } from '../../core/time.mjs';
import { quoteTotals, money } from './money.mjs';
import { parseWhen } from '../../nl/index.mjs';

const ASK = /^(?:請|幫我|麻煩)?(?:算一?下|算算|計算|算)?[\s:：]*/, TAIL = /\s*(?:等於|是)?(?:多少|幾)?\s*(?:元|塊)?\s*[=＝?？嗎呢]*\s*$/;
const bare = (t) => t.trim().replace(ASK, '').replace(TAIL, '').trim();
/** 算式先用計算器讀；有單位、打折、日期的交給公式筆記的引擎 */
async function solve(text) {
  const sum = calculate(text); if (sum.ok && !sum.plain) return { text: `${pretty(text)} ＝ ${sum.text}`, value: sum.value };
  const { evaluateNote } = await import('../../calc/calcnote.mjs'), rows = evaluateNote(text, { now: nowISO(), rates: rateValues() }).filter((r) => r.kind === 'value' || r.kind === 'error'), last = rows.at(-1);
  if (last?.kind === 'value') return { text: `${text.includes('\n') ? '' : text.trim() + ' ＝ '}${last.display}`, value: last.value?.n ?? last.value ?? null, rows: rows.map((r) => r.display || r.error) };
  throw new Error(last?.error || (sum.error && !sum.error.startsWith('看不懂') ? sum.error : '') || '看不懂這條算式。可以寫成「1200 * 3」「1200 打 85 折」「300 是 1200 的幾 %」。');
}
function place(word) {
  const found = findCity(word) || (/^[A-Z][A-Za-z_]+\/[A-Za-z_/]+$/.test(word || '') ? { tz: word } : null); if (!found) throw new Error(`不認得「${word}」是哪個城市，換附近的大城市試試，例如東京、倫敦、紐約。`);
  return found;
}

function zoneAnswer({ from, to, time, date }) {
  const a = from ? place(from) : { tz: localTz() }, b = place(to);
  const clock = time ? readClock(time) || (/^\d\d:\d\d$/.test(time) ? time : null) : hm(new Date()), day = date || today(); if (!clock) throw new Error('看不懂時間，寫成「15:00」或「下午三點」。');
  const r = shiftZone(day, clock, a.tz, b.tz), there = `${r.days ? (r.days > 0 ? '隔天' : '前一天') : ''} ${r.time}`, on = date && date !== today() ? `${+date.slice(5, 7)}/${+date.slice(8, 10)} ` : '', name = cityOf(b.tz).name, here = cityOf(a.tz).name, gap = `${r.diff ? '比' : '和'}${here}${offsetText(r.diff)}`;
  return { message: time ? `${on}${here} ${clock} 的時候，${name}是${there}（${gap}）。` : `${name}現在是${there}，${gap}。`, data: { from: a.tz, to: b.tz, time: r.time, date: r.date } };
}

// 「美金換台幣」「日圓匯率多少」：沒說數字就當 1
const COIN = '新台幣|台幣|美金|美元|日圓|日幣|日元|歐元|人民幣|港幣|港元|韓元|韓圜|韓幣|英鎊|新加坡幣|新幣|澳幣|泰銖|越南盾', MONEY = new RegExp(`^(?:請|幫我|查|看|問|一下|現在|今天|目前|的)*(${COIN})(?:的?匯率|(?:換|兌|對|轉)(?:成|換)?(${COIN})(?:的?匯率)?)(?:是)?(?:多少錢?|幾塊?|怎麼算)?\\s*[?？]?$`);

export const calcTools = [
  {
    name: 'calculate', title: '計算', icon: 'calculator', perm: 'read', desc: '算數學算式、百分比、打折、日期加減、帶單位的算式。可以一次給多行，後面的行能用前面的變數。',
    params: { type: 'object', properties: { expression: { type: 'string', description: '例如 123*4、1200 打 85 折、今天 + 30 天' } }, required: ['expression'] },
    brief: (a) => `算 ${String(a.expression).split('\n')[0]}`,
    match(text) {
      const t = bare(text); if (!/\d/.test(t) || t.length > 160) return null;
      if (looksLikeSum(t)) return { args: { expression: t }, score: .94 };
      return /^[\d,.]+\s*(?:元)?\s*打\s*[\d.]+\s*折$|^[\d,.]+\s*是\s*[\d,.]+\s*的\s*(?:幾|百分之)?/.test(t) ? { args: { expression: /幾/.test(text) && /是.*的$/.test(t) ? t + '幾 %' : t }, score: .88 } : null;
    },
    async run({ expression }) { const r = await solve(String(expression || '')); return { message: r.text, data: { value: r.value, rows: r.rows } }; }
  },
  {
    name: 'convert_unit', title: '換算', icon: 'arrow-left-right', perm: 'read', desc: '換算長度、重量、溫度、面積、容量、速度、資料量、時間、幣別，也能問某個城市現在幾點、兩地時差。幣別用使用者自己存的匯率，不是即時行情。',
    params: { type: 'object', properties: { text: { type: 'string', description: '例如 3 公斤 換 磅、100 美金 換 台幣' }, city: { type: 'string', description: '問時間時：想知道哪個城市' }, from: { type: 'string', description: '問時間時：從哪個城市的時間換，省略就是這台裝置的時區' }, time: { type: 'string', description: '問時間時：HH:mm，省略就是現在' }, date: { type: 'string', description: 'YYYY-MM-DD' } } },
    brief: (a) => (a.city ? `看${a.city}的時間` : `換算 ${a.text}`),
    match(text, ctx) {
      const zone = readZoneText(text.trim()); if (zone) return { args: { city: zone.to, from: zone.from || undefined, time: zone.time || undefined, date: (zone.time && parseWhen(text, { now: nowISO(), ...ctx })?.date) || undefined }, score: .93 };   // 說了哪一天就用那一天：夏令時間會差一小時
      const t = text.trim(), money = MONEY.exec(t); if (money) return { args: { text: `1 ${money[1]} 換 ${money[2] || '台幣'}` }, score: .86 };
      const m = /^(?:請|幫我|算一下|算)*(?:換算|匯率)?\s*([\d.,一二兩三四五六七八九十百千萬半]+\s*[^\d\s]{1,8})\s*(?:換成|換|轉成|轉|等於|是|to|in|=)\s*(?:多少|幾)?\s*([^\d\s?？]{1,8})\s*[?？]?$/i.exec(t);
      return m ? { args: { text: `${m[1]} 換 ${m[2].replace(/[嗎呢]$/, '')}` }, score: .86 } : null;
    },
    async run(a) {
      if (a.city) return zoneAnswer({ from: a.from, to: a.city, time: a.time, date: a.date });
      const { parseUnit } = await import('../../calc/units.mjs'), r = parseUnit(String(a.text || ''), { rates: rateValues() });
      if (!r) throw new Error('看不懂要換什麼。寫成「3 公斤 換 磅」這樣，數字、原本的單位、想要的單位。');
      if (r.error || (r.kind === 'currency' && r.result === null)) throw new Error(r.kind === 'currency' && !hasRates() ? '還沒有匯率。先到「計算 › 換算 › 幣別」填一次或從網路抓，之後就能直接換。' : r.error);
      return { message: r.text + (r.kind === 'currency' ? `（${rateNote()}）` : ''), data: { value: r.value, result: r.result, others: (r.others || []).map((o) => o.text) }, open: '#/calc/convert/' + r.kind };
    }
  },
  {
    name: 'make_quote', title: '開報價單', icon: 'receipt-text', perm: 'create', desc: '開一張報價單：客戶、品項（名稱、數量、單位、單價）、折扣、稅。做好之後可以列印、存 PDF 或 Excel。',
    params: { type: 'object', properties: { client: { type: 'string', description: '客戶或公司名稱' }, title: { type: 'string', description: '這張報價單的名稱' }, items: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, qty: { type: 'number' }, unit: { type: 'string' }, price: { type: 'number', description: '單價' }, note: { type: 'string' } }, required: ['name', 'price'] } }, discount: { type: 'number', description: '折扣百分比，打九折是 10' }, taxRate: { type: 'number', description: '外加稅率百分比，預設 5；不計稅給 0' }, currency: { type: 'string' }, validDays: { type: 'number' }, terms: { type: 'string' }, pay: { type: 'string', description: '付款方式' } }, required: ['items'] },
    brief: (a) => `開一張報價單${a.client ? '給' + a.client : ''}${a.items?.length ? `，${a.items.length} 項，共 ${money(quoteTotals(shape(a)).total, a.currency)}` : ''}`,
    preview: (a) => (a.items || []).map((i) => `${i.name}　${i.qty || 1}${i.unit || '式'} × ${money(i.price, a.currency)}`),
    match(text) {
      if (!/報價單|估價單|(?:幫|替).*報價/.test(text) || !/做|開|建|新增|產生|寫|準備|列|給/.test(text)) return null;
      const q = readQuoteText(text); return { args: { client: q.client, items: q.items, ...(q.discount ? { discount: q.discount } : {}) }, score: q.items.length ? .9 : .76 };
    },
    async run(a) {
      const { newQuote } = await import('./quote-data.mjs'), data = shape(a), o = newQuote({ ...data, items: data.items }), total = quoteTotals(o).total;
      return { message: a.items?.length ? `報價單 ${o.no} 開好了，${a.client ? `給${a.client}，` : ''}總共 ${money(total, o.currency)}。` : `報價單 ${o.no} 開好了，把品項填進去就可以印。`, ids: [o.id], data: { id: o.id, no: o.no, total }, open: '#/calc/quote/' + o.id };
    }
  }
];
function shape(a) {
  return { title: a.title || '', currency: a.currency || 'TWD', items: (a.items || []).map((i) => ({ name: String(i.name || ''), note: i.note || '', qty: Number(i.qty) || 1, unit: i.unit || '式', price: Number(i.price) || 0 })), discount: { kind: 'percent', value: Number(a.discount) || 0 }, tax: a.taxRate === 0 ? { mode: 'none', rate: 0 } : { mode: 'add', rate: Number(a.taxRate) || 5 }, ...(a.client ? { client: { name: a.client } } : {}), ...(a.validDays ? { validDays: Number(a.validDays) } : {}), ...(a.terms ? { terms: a.terms } : {}), ...(a.pay ? { pay: a.pay } : {}) };
}

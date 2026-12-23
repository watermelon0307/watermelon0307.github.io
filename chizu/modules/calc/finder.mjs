// 搜尋列直接出答案：「123*4」「3 公斤 換 磅」「100 美金」。按下去就複製。
import { calculate, looksLikeSum, pretty } from './expr.mjs';
import { rateValues, rateNote, hasRates } from './rates.mjs';
import { go } from '../../core/router.mjs';

async function copyAnswer(text) { const { copyText, toast } = await import('../../core/ui.mjs'); toast(await copyText(text) ? `複製了 ${text}` : '這個瀏覽器不讓網頁複製，請自己選起來'); }
const openPair = (r) => async () => { const { settings } = await import('../../core/settings.mjs'); settings.set('calc.conv.' + r.kind, { a: String(r.value), b: null, from: r.from.id, to: (r.to || r.others[0]?.unit)?.id || r.from.id }); go('#/calc/convert/' + r.kind); };

export async function findAnswers(q) {
  const text = q.trim(); if (text.length > 80 || !/\d/.test(text)) return [];
  if (looksLikeSum(text)) { const r = calculate(text); return [{ id: 'sum', icon: 'equal', title: r.text, sub: pretty(text) + '・按下去就複製', run: async () => { const { keepSum } = await import('./pad.mjs'); keepSum(text.replace(/\*/g, '×').replace(/\//g, '÷').replace(/-/g, '−'), r); copyAnswer(r.raw); } }]; }
  const { parseUnit, CURRENCIES } = await import('../../calc/units.mjs'), rates = rateValues();
  let r = parseUnit(text, { rates });
  if (r?.kind === 'currency' && !r.to) r = parseUnit(`${text} 換 ${r.from.code === 'TWD' ? '美金' : '台幣'}`, { rates }) || r;       // 只打「100 美金」多半是想知道台幣
  if (!r) return [];
  if (r.kind === 'currency' && (r.error || r.result === null)) return hasRates() && !r.needsRate ? [] : [{ id: 'rate', icon: 'coins', title: '先填匯率', sub: '填過一次，之後打「100 美金」就會直接換算', run: () => go('#/calc/convert/currency') }];
  const main = r.text ? [{ id: 'unit', icon: r.kind === 'currency' ? 'coins' : 'arrow-left-right', title: r.text, sub: r.kind === 'currency' ? rateNote() : '按下去就複製', run: () => copyAnswer(r.result === null ? r.text : String(Number(r.result.toPrecision(12)))) }] : [];
  const others = (r.others || []).slice(0, 2).filter((o) => !r.text.includes(o.text)).map((o, i) => ({ id: 'other' + i, icon: 'equal', title: o.text, sub: `${r.value.toLocaleString('en-US')} ${r.from.name}`, run: () => copyAnswer(String(Number(o.value.toPrecision(12)))) }));
  return [...main, ...others, ...(main.length && CURRENCIES ? [{ id: 'more', icon: 'calculator', title: '看其他單位', sub: '在換算裡打開', run: openPair(r) }] : [])];
}

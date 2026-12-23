// 匯率：使用者自己填，或按一下從公開的匯率網站抓。一律記得是哪一天的，畫面上看得到。
// 存法 settings 'calc.rates' = { at:'2026-12-23', source:'自己填的', values:{ USD: 32.1 } }，values 是「1 單位值多少台幣」。
import { settings } from '../../core/settings.mjs';
import { today, fmtShort, diffDays } from '../../core/time.mjs';
import { CURRENCIES } from '../../calc/units.mjs';

const KEY = 'calc.rates', SITE = 'open.er-api.com';
const EMPTY = { at: null, source: '', values: {} };
/** 元件裡讀會自動更新 */
export const rateBook = () => settings.get(KEY, EMPTY);
export const rateValues = () => settings.peek(KEY, EMPTY).values || {};
export const hasRates = () => Object.keys(rateValues()).length > 0;
export const nameOfMoney = (code) => CURRENCIES.find((c) => c.code === code)?.name || code;

/** 1 單位 from 等於多少 to；沒有匯率回 null */
export function rateOf(from, to, book = rateBook()) {
  const worth = (code) => (code === 'TWD' ? 1 : Number(book.values?.[code]) || null), a = worth(from), b = worth(to);
  return a && b ? a / b : null;
}
/** 「匯率：12/23・自己填的」，太久沒更新會說 */
export function rateNote(book = rateBook()) {
  if (!book.at) return '還沒有匯率';
  const days = diffDays(book.at, today());
  return `匯率 ${fmtShort(book.at)}・${book.source || '自己填的'}${days > 7 ? `，已經 ${days} 天沒更新` : ''}`;
}
export function setRate(code, value, at = today()) {
  const n = Number(value), info = CURRENCIES.find((c) => c.code === String(code).toUpperCase());
  if (!info || info.code === 'TWD') throw new Error('沒有這種貨幣。可以填的有：' + CURRENCIES.slice(1).map((c) => c.name).join('、'));
  if (!(n > 0)) throw new Error('匯率要是大於 0 的數字，例如 1 美金換 32.1 元就填 32.1。');
  settings.set(KEY, (b = EMPTY) => ({ at, source: '自己填的', values: { ...b.values, [info.code]: n } }));
  return info;
}

/** 從公開網站抓。只會送出「台幣的匯率」這個請求，不帶任何自己的資料；第一次要先同意。 */
export async function fetchRates({ signal } = {}) {
  const { request } = await import('../../connect/index.mjs');
  const r = await request(`https://${SITE}/v6/latest/TWD`, { signal, name: '匯率網站', timeout: 15 }), list = r.data?.rates;
  if (r.data?.result !== 'success' || !list) throw new Error('匯率網站回來的內容看不懂，等一下再試，或先自己填。');
  const values = {};
  for (const { code } of CURRENCIES) if (code !== 'TWD' && list[code] > 0) values[code] = Number((1 / list[code]).toPrecision(8));
  const when = r.data.time_last_update_unix ? new Date(r.data.time_last_update_unix * 1000) : new Date();
  const at = `${when.getFullYear()}-${String(when.getMonth() + 1).padStart(2, '0')}-${String(when.getDate()).padStart(2, '0')}`;
  settings.set(KEY, { at, source: SITE, values });
  return { at, values };
}
export async function updateRates({ confirm, toast }) {
  if (!settings.peek('calc.rates.ok')) {
    const yes = await confirm({ title: '從網路抓匯率？', text: `會連到 ${SITE} 讀今天的公開匯率，不會送出你的任何資料。之後按「更新」就直接抓。`, ok: '抓匯率', icon: 'coins' });
    if (!yes) return false; settings.set('calc.rates.ok', true);
  }
  try { const r = await fetchRates(); toast(`匯率更新好了（${fmtShort(r.at)}）`, { icon: 'check-circle' }); return true; }
  catch (e) { toast(`${e.message}${/填/.test(e.message) ? '' : '。可以先自己填。'}`, { tone: 'bad' }); return false; }
}

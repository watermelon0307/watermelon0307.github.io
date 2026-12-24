// 沒有接上模型時，聽懂「每兩小時提醒我喝水」「早上九點到晚上九點每小時叫我喝水」「不要再提醒我喝水」「每八小時提醒我吃藥」。純函式。
import { chineseNumber, parseWhen } from '../../nl/index.mjs';
import { minsToTime } from '../../core/time.mjs';
import { forOthers } from './say.mjs';

const ASKING = /[?？]|嗎$|多少|幾點|幾次|什麼時候|有沒有|怎麼|如何/, SELF = /提醒(?:我|一下|喝水)|叫我|通知我|鬧我|盯我|喝水(?:的)?(?:提醒|鬧鐘|通知)/;
const NUM = '(\\d+(?:\\.\\d+)?|[一二兩三四五六七八九十]+|半)', EVERY = new RegExp(`每(?:隔|過)?\\s*${NUM}?\\s*個?(半)?\\s*(小時|鐘頭|分鐘?)|隔\\s*${NUM}\\s*個?(半)?\\s*(小時|鐘頭|分鐘)|${NUM}\\s*個?(半)?\\s*(小時|鐘頭|分鐘)(?:提醒我?喝水)?一次|整點`);
const count = (w) => (w === '半' ? 0.5 : w === undefined ? null : /\d/.test(w) ? Number(w) : chineseNumber(w));
/** 「每兩小時」「每隔 90 分鐘」「一個半小時一次」→ { every 分鐘, rest 拿掉這幾個字 }；沒說回 null */
export function everyIn(text) {
  const m = EVERY.exec(text); if (!m) return null; const rest = text.replace(m[0], ' '); if (m[0] === '整點') return { every: 60, rest };
  const [n, half, unit] = [m[1] ?? m[4] ?? m[7], m[2] ?? m[5] ?? m[8], m[3] ?? m[6] ?? m[9]], k = (count(n) ?? (half ? 0 : 1)) + (half ? 0.5 : 0);
  return { every: Math.round(k * (/分/.test(unit) ? 1 : 60)), rest };
}
const daysIn = (t) => (/平日|上班日|週一到週五|周一到周五/.test(t) ? [1, 2, 3, 4, 5] : /週末|周末|假日/.test(t) ? [6, 7] : /每天|天天/.test(t) ? [1, 2, 3, 4, 5, 6, 7] : null);

/** 喝水提醒：打開、改時段與間隔、關掉、今天先不要。說好某一個時間的（八點提醒我喝水）是一件待辦，不在這裡 */
export function waterReminder(text, ctx) {
  const t = String(text).trim().replace(/[。！!]+$/, ''); if (t.length > 60 || !/喝水/.test(t) || ASKING.test(t) || /習慣|問卷|挑戰|計畫|表格/.test(t) || forOthers(t, ctx) || /提醒(?!我|一下|喝水|的|$|關|停|打|調|改|，|,|\s|每|先)/.test(t)) return null;
  const hit = (args, score = 0.95) => ({ args, score });
  if (/(?:不要|不用|別|停止|關掉|關閉|取消|暫停|停掉|不必|不需要)(?:再|一直|了)?.{0,6}(?:提醒|叫|通知|吵)?.{0,3}喝水|(?:喝水)(?:的)?(?:提醒|通知|鬧鐘).{0,4}(?:關掉|關閉|停掉|取消|不要|先停|停|關)/.test(t)) return hit(/今天|今晚|現在|先不要|暫時|這兩天/.test(t) && !/以後|永遠|再也/.test(t) ? { skip_today: true } : { on: false });
  if (!SELF.test(t) && !/(?:打開|開啟|設定|設|調整|改).{0,4}喝水/.test(t)) return null;
  const e = everyIn(t), w = parseWhen(e ? e.rest : t, { now: ctx?.now, prefs: {} }), days = daysIn(t), only = w?.time && !w.end && !e;
  if (only || /分鐘後|小時後|等一下|待會|明天|後天|下週|下個月/.test(t)) return null;                       // 只說一個時間：就提醒那一次
  return hit({ on: true, ...(w?.time && { from: w.time }), ...(w?.end && { to: w.end }), ...(e && { every: e.every }), ...(days && { days }) });
}

/** 「每八小時提醒我吃藥」「每 4 小時提醒我滴眼藥水」→ 用藥：每天的時間從早上八點排起 */
export function medEvery(text, ctx) {
  const t = String(text).trim().replace(/[。！!]+$/, ''), e = everyIn(t); if (!e || t.length > 40 || ASKING.test(t) || !/提醒|叫我|通知/.test(t) || forOthers(t, ctx)) return null;
  const m = /(?:吃|服用?|滴|點|擦|抹|塗|噴|含|打|量)\s*(.{0,10}?(?:藥(?:水|膏|丸|片|布)?|眼藥水|人工淚液|維他命|益生菌|止痛藥|抗生素|噴劑|胰島素|錠|膠囊))/.exec(e.rest); if (!m || e.every < 120 || e.every > 1440) return null;
  const start = parseWhen(e.rest, { now: ctx?.now, prefs: {} })?.time, first = start ? +start.slice(0, 2) * 60 + +start.slice(3) : 480, n = Math.max(1, Math.floor(1440 / e.every));
  const times = Array.from({ length: n }, (_, i) => minsToTime((first + i * e.every) % 1440)).sort(), day = times.filter((x) => x >= '06:00' && x < '23:30');
  return { args: { name: m[1].replace(/^(?:一次|一顆|一點|我的)/, ''), times: e.every < 360 ? day : times, remind: true }, score: 0.95 };   // 四小時一次的眼藥水不用半夜起來滴
}

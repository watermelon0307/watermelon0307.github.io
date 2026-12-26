// 不用 AI 的拆法：從一句話看出要做什麼、幾段、多久，再照那一類常見的順序排。純函式。
import { chineseNumber } from '../../nl/number.mjs';
import { tr, lang } from '../../core/lang.mjs';
import { guess } from './acts.mjs';

const N = '([\\d.]+|[一二兩三四五六七八九十]+)', num = (x) => (/^[\d.]+$/.test(x) ? +x : chineseNumber(x));
const WAY = {
  read: ['先讀一段', '接著讀', '記下三個重點'], study: ['複習上次的', '學新的內容', '闔上書回想一次'], write: ['列大綱', '寫初稿', '從頭順一次'], code: ['想清楚要改哪裡', '動手寫', '跑一次測試'], draw: ['構圖和草稿', '細修', '上色'],
  music: ['暖身', '練難的那一段', '從頭走一遍'], work: ['列出要做的事', '做最難的那件', '收尾和檢查'], other: ['先開始一小步', '繼續做', '收尾']
};
/** 總共幾分鐘該切成幾段：先求加起來剛好，再求每段接近平常的長度 */
function fit(total, len) { const x = total / Math.min(len, total), off = (n) => Math.abs(Math.round(total / n / 5) * 5 * n - total); return [Math.max(1, Math.floor(x)), Math.max(1, Math.ceil(x))].sort((a, b) => off(a) - off(b) || Math.abs(a - x) - Math.abs(b - x))[0]; }
/** 「今天想讀日文，幫我安排三輪番茄鐘」→ { title:'讀日文', rest, steps } */
export function splitUp(text, p = {}) {
  let s = String(text).trim(), n = null, each = null, total = null, m; const cut = (re) => { m = re.exec(s); if (m) s = s.slice(0, m.index) + '，' + s.slice(m.index + m[0].length); return m; };
  if (cut(new RegExp(`${N}\\s*(?:個|顆|次)?\\s*(?:輪|段|番茄鐘?|回合)(?:的?番茄鐘?|的?專注)?`))) n = num(m[1]); if (cut(new RegExp(`每\\s*(?:一|1)?\\s*[段輪次個]\\s*${N}\\s*分鐘?`))) each = num(m[1]);
  // 英日韓的說法：3 rounds、25 min、2 hours、3回、25分、3회
  if (!n && cut(/(\d+)\s*(?:rounds?|sessions?|parts?|pomodoros?|回|セット|회|세트)/i)) n = +m[1]; if (cut(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|時間|시간)/i)) total = +m[1] * 60; if (cut(/(\d+)\s*(?:min(?:ute)?s?\b|分間|분)/i)) { const v = +m[1]; if (n && total == null) each = v; else total = (total || 0) + v; }
  if (cut(/半(?:個)?小時/)) total = 30; else if (cut(new RegExp(`${N}\\s*(?:個)?(半)?\\s*(?:小時|鐘頭)`))) total = num(m[1]) * 60 + (m[2] ? 30 : 0); if (cut(new RegExp(`${N}\\s*分鐘?`))) { const v = num(m[1]); if (n && v <= 60 && total == null) each = v; else total = (total || 0) + v; }
  const title = s.replace(/番茄鐘|專注計時/g, '').replace(/^(?:我)?(?:今天|今晚|等一下|待會|下午|晚上|早上)?\s*(?:我)?(?:想要|想|要|打算)?/, '').replace(/(?:請)?(?:幫我|替我)?(?:安排|排成?|規劃|計畫|拆成?|分成?)/g, '').replace(/\s*[，,。.、；;]+\s*/g, '，').replace(/\s+/g, ' ').replace(/^[，\s]+|[，\s]+$/g, '').slice(0, 30) || '專注';
  const len = each || p.minutes || 25; if (!n) n = total ? fit(total, len) : 3; n = Math.min(12, Math.max(1, Math.round(n))); const min = each || (total ? Math.min(180, Math.max(5, Math.round(total / n / 5) * 5)) : len), act = guess(title), way = WAY[act].map(tr);
  const at = (i) => (n === 1 ? '' : i === 0 ? way[0] : i === n - 1 ? way[2] : n > 3 ? `${way[1]}（${i}）` : way[1]); return { title, rest: p.rest || 5, steps: Array.from({ length: n }, (_, i) => ({ title: at(i) ? `${title}${/^(en|ko)$/.test(lang) ? ': ' : '：'}${at(i)}` : title, minutes: min, act })) };
}

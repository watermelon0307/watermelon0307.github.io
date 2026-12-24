// 心情的資料。和健康模組共用同一種紀錄，所以私密的規則也一樣。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { aimOf } from '../../ai/aim.mjs';
import { helpHere, needsCare } from '../../text/care.mjs';
import { addDays, at, dateOf, nowISO, timeOf, toISO, today } from '../../core/time.mjs';

export const LEVELS = [{ v: 1, name: '很低落', tone: 'taro' }, { v: 2, name: '不太好', tone: 'sea' }, { v: 3, name: '普通', tone: 'gray' }, { v: 4, name: '不錯', tone: 'matcha' }, { v: 5, name: '很好', tone: 'cheese' }];
export const levelOf = (v) => LEVELS[Math.min(5, Math.max(1, Math.round(v || 3))) - 1];
export const WHY = ['睡眠', '身體', '學校', '工作', '家人', '朋友', '感情', '錢', '天氣', '獨處', '說不上來'];
export const allMoods = () => store.all('health').filter((o) => o.type === 'mood' && o.date).sort((a, b) => (a.at || a.date).localeCompare(b.at || b.date));
export function addMood(value, { date = today(), note = '', why = [] } = {}) {
  if (!(value >= 1 && value <= 5)) throw new Error('心情是 1 到 5'); if (date > today()) throw new Error('這一天還沒到');
  return store.create('health', { type: 'mood', title: '', value: Math.round(value), date, at: date === today() ? nowISO() : toISO(at(date, '21:00')), note, why }, { label: '記心情' });
}
/** 日期 → 那天的紀錄（依時間）；一天記好幾次時，格子的顏色用最後一次 */
export function byDay(list) { const m = new Map(); for (const o of list) { if (!m.has(o.date)) m.set(o.date, []); m.get(o.date).push(o); } return m; }
/** 最近連續幾天都在「不太好」以下（今天還沒記就從昨天看） */
export function lowDays(list, T = today()) {
  const days = byDay(list); let d = days.has(T) ? T : addDays(T, -1), n = 0;
  while (days.has(d) && Math.max(...days.get(d).map((o) => o.value)) <= 2) { n++; d = addDays(d, -1); } return n;
}
// 連續三天低落才問一次；按過「先不用」就安靜七天
export const shouldAsk = (list, T = today()) => lowDays(list, T) >= 3 && (settings.peek('mood.quiet', '') || '') <= T;
export const stayQuiet = () => settings.set('mood.quiet', addDays(today(), 7));
// 專線照所在的地方給，不認得的地方就不放
export const hotline = () => helpHere()?.life[0] || null;
export const contacts = () => settings.get('mood.contacts', null) || [hotline()].filter(Boolean);
// 這兩天寫的話裡有讓人擔心的
export const worried = (list, T = today()) => list.filter((o) => o.note && o.date >= addDays(T, -1)).map((o) => needsCare(o.note)).find(Boolean) || null;
export const timeText = (o) => (o.at && dateOf(o.at) === o.date ? timeOf(o.at) : '');

export function fromTool({ value, note = '' }) { const o = addMood(value, { note: String(note).slice(0, 500) }); return { message: `記到心情盒了：${LEVELS.find((l) => l.v === o.value)?.name || ''}`.replace(/：$/, ''), open: '#/mood', undo: () => store.remove(o.id, { undo: false }) }; }
const WORDS = [[1, /很低落|超難過|很難過|崩潰|撐不住|受不了|想哭|非常糟|很糟/], [2, /不太好|不好|低落|難過|煩|累|沮喪|焦慮|生氣|悶|糟|壓力|緊張|害怕|擔心|孤單|寂寞|無聊|空虛/], [5, /很好|超開心|很開心|超好|非常開心|太棒/], [4, /不錯|開心|高興|快樂|幸福|感動|興奮|還好好|愉快|輕鬆|平靜/], [3, /普通|還好|一般|沒什麼/]];
// 「好煩喔」「我壓力好大」：沒有說要記，但就是在講心情。分數低一點，接了模型時讓芝芝先聽你說
const PLAIN = /煩|難過|傷心|低落|沮喪|想哭|焦慮|緊張|害怕|擔心|生氣|孤單|寂寞|無聊|空虛|開心|高興|快樂|興奮|幸福|感動|壓力|崩潰|撐不住|受不了/;
export function matchMood(text) {
  const t = text.trim(); if (!/心情/.test(t) && PLAIN.test(t) && aimOf(t)?.kind === 'feel') { const v = /不(?:太)?(?:開心|高興|快樂)/.test(t) ? 2 : WORDS.find(([, re]) => re.test(t))?.[0]; return v ? { args: { value: v, note: t }, score: 0.7 } : null; }
  const m = /^(?:請|幫我)?(?:記(?:一下|錄)?|今天|現在)*(?:的)?心情[：:是]?\s*(.+)$/.exec(text.trim()); if (!m || /(怎麼樣|如何|多少|紀錄|\?|？|嗎)/.test(m[1])) return null;
  const n = /^[1-5](?=$|[\s，,分])/.exec(m[1]), hit = WORDS.find(([, re]) => re.test(m[1])), value = n ? +n[0] : hit?.[0]; if (!value) return null;
  const note = m[1].replace(/^[1-5]分?[\s，,]*/, '').trim(); return { args: { value, ...(note.length > 4 && { note }) }, score: 0.93 };
}

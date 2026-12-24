// 自動化規則的樣子與白話句子。規則存在 flow/rule 的 data：
//   when { t: 'word', w } | { t: 'join' } | { t: 'done' } | { t: 'event' } | { t: 'time', at:'20:00', days:[1–7] 或 date:'2027-01-01', tz }
//   then { t: 'say', loud } | { t: 'todo', days } | { t: 'event', days, at } | { t: 'news' }，都有 text；{誰}、{什麼} 執行時才換成名字
// state：''＝開著、'off'＝關著。什麼時候執行、能不能執行，全部由伺服器決定（0425 的 warmth_link__flow_*）。
export const WHEN = { word: ['訊息出現', 'message'], time: ['到了時間', 'clock'], join: ['有人加入', 'user-plus'], done: ['待辦完成', 'circle-check'], event: ['有新活動', 'calendar-plus'] };
export const THEN = { say: ['聊天提醒', 'bell'], todo: ['新增待辦', 'list-checks'], event: ['提議活動', 'calendar-plus'], news: ['發公告', 'megaphone'] };
export const groupOnly = new Set(['join', 'news']);
export const WEEK = '一二三四五六日';
export const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; } };
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
export function daysText(d = []) { const a = [...d].sort(); return a.length === 7 ? '每天' : same(a, [1, 2, 3, 4, 5]) ? '平日' : same(a, [6, 7]) ? '週末' : '每週' + a.map((n) => WEEK[n - 1]).join('、'); }
export function whenText(w) {
  if (!w) return '還沒設定時機';
  if (w.t === 'word') return w.w ? '訊息出現「' + w.w + '」' : '訊息出現關鍵字'; if (w.t === 'time') { const d = w.date?.split('-').map(Number); return (d ? d[1] + ' 月 ' + d[2] + ' 日' : w.days?.length ? daysText(w.days) : '到了') + ' ' + (w.at || ''); }
  return { join: '有人加入', done: '有待辦完成', event: '有新的活動' }[w.t] || '';
}
export function thenText(t) { return t ? { say: '在聊天提醒', todo: '新增待辦', event: (t.days || 7) + ' 天後 ' + (t.at || '') + ' 提議活動', news: '發公告' }[t.t] : '還沒設定動作'; }
/** 清單裡的一行：短一點，一行放得下 */
export const brief = (d) => whenText(d.when) + '，' + (d.then?.t === 'event' ? '提議 ' + (d.then.days || 7) + ' 天後的活動' : thenText(d.then));
/** 句子裡的 {誰} {什麼} 換成看得懂的字 */
export const plain = (s) => String(s || '').replace(/ ?\{誰\} ?/g, '（名字）').replace(/ ?\{什麼\} ?/g, '（內容）');
/** 寫的時候欄位裡看到的是（名字）（內容），存進去才換成 {誰} {什麼} */
const SLOTS = [['{誰}', '（名字）'], ['{什麼}', '（內容）']], turn = (s, from, to) => SLOTS.reduce((t, p) => t.replaceAll(p[from], p[to]), String(s || ''));
export const shown = (s) => turn(s, 0, 1), codes = (s) => turn(s, 1, 0);
/** 這個時機有沒有人、有沒有事情的名字可以放進句子 */
export const slots = (w) => ({ word: ['{誰}'], join: ['{誰}'], done: ['{誰}', '{什麼}'], event: ['{誰}', '{什麼}'] })[w] || [];
export const STARTS = [
  { when: { t: 'join' }, then: { t: 'say', text: '歡迎 {誰}，先看看公告吧' }, group: true },
  { when: { t: 'time', at: '20:00', days: [5] }, then: { t: 'say', text: '週末有空的人舉個手', loud: true } },
  { when: { t: 'event' }, then: { t: 'todo', text: '準備：{什麼}', days: 3 } },
  { when: { t: 'word', w: '聚餐' }, then: { t: 'say', text: '要約時間可以開投票' } },
  { when: { t: 'done' }, then: { t: 'say', text: '{誰} 完成了「{什麼}」' } }
];

// 一條規則念起來是什麼。句子分成一段一段：純文字，或 { slot, text } 可以點的格子；清單、編輯頁、卡片上的標題用同一份。
// ctx：{ name(人的 id), item(日程或筆記的 id) → 標題, channel(頻道的 id) → 名字, group }
const WEEK = ['日', '一', '二', '三', '四', '五', '六'];
export const WHEN = [['time', '固定時間', 'clock', '每天、每週或每個月'], ['date', '某個日子', 'calendar', '日程、生日、紀念日，可以提前幾天'], ['late', '待辦過期', 'list-checks', '過了期限還沒打勾'], ['poll', '投票要截止', 'vote', '截止的時候，或提前幾小時'], ['word', '有人說到', 'message', '訊息裡出現你選的字'], ['join', '有人加入', 'user-plus', '新成員進群的時候']];
export const DO = [['say', '說一句話', 'message', '用自動化的名義說，看得出來不是人說的'], ['remind', '提醒', 'bell', '會推播到手機'], ['todo', '開一件待辦', 'list-checks', '放進共同待辦'], ['event', '排一個日程', 'calendar-plus', '放進共同日程'], ['poll', '開一個投票', 'vote', '題目和選項先寫好'], ['note', '寫進筆記', 'notebook', '加在某一頁的最後面']];
/** 每一種時機能用的詞 */
export const TOKENS = { all: [['日期', '12 月 23 日'], ['星期', '星期三']], date: [['日子', '那天的名字'], ['天數', '還有幾天'], ['幾年', '第幾年']], join: [['名字', '新成員']], late: [['待辦', '哪一件'], ['名字', '負責的人']], poll: [['投票', '哪一個'], ['結果', '最多人選的'], ['名字', '還沒投的人']], word: [['名字', '說話的人'], ['這句話', '整句'], ['後面的話', '關鍵字後面的']] };
export const tokens = (on) => [...(TOKENS[on?.t] || []), ...TOKENS.all];
const slot = (k, text, on = true) => ({ slot: k, text, on });
export const day = (key) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key || ''); return m ? (+m[1] === new Date().getFullYear() ? '' : m[1] + ' 年 ') + +m[2] + ' 月 ' + +m[3] + ' 日' : ''; };
export const days = (list) => { const d = [...list].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7)).join(''); return d === '12345' ? '週一到週五' : d === '60' ? '週末' : d.length === 7 ? '每天' : '每週' + d.split('').map((x) => WEEK[+x]).join('、'); };
const hours = (n) => (n % 24 === 0 ? n / 24 + ' 天' : n + ' 小時');

/** 什麼時候 */
export function when(o, c) {
  switch (o?.t) {
    case 'time': return [slot('every', o.every === 'day' ? '每天' : o.every === 'month' ? '每個月 ' + o.day + ' 號' : o.days?.length ? days(o.days) : '選星期幾', o.every !== 'week' || o.days?.length > 0), slot('at', o.at || '選時間', !!o.at)];
    case 'date': return [slot('day', o.item ? c.item(o.item) || o.name || '那個日程' : o.name || day(o.day) || '選一個日子', !!(o.item || o.day)), slot('before', o.before ? '的 ' + o.before + ' 天前' : '當天'), slot('at', o.at || '選時間', !!o.at)];
    case 'late': return ['有待辦', slot('after', o.after ? '過期 ' + hours(o.after) : '一過期')];
    case 'poll': return ['有投票', slot('before', o.before ? '再 ' + hours(o.before) + '截止' : '截止')];
    case 'word': return ['有人說到', slot('words', o.words?.length ? o.words.map((w) => '「' + w + '」').join('、') : '選關鍵字', o.words?.length > 0)];
    case 'join': return ['有人加入群組'];
    default: return [slot('when', '什麼時候', false)];
  }
}
const them = { late: '負責的人', poll: '還沒投的人', word: '說話的人', join: '新成員' };
export const themOf = (on) => them[on?.t] || '';
const people = (w, on, c) => (w === 'all' ? '大家' : w === 'them' ? them[on?.t] || '那個人' : Array.isArray(w) && w.length ? w.slice(0, 3).map(c.name).join('、') + (w.length > 3 ? '等 ' + w.length + ' 個人' : '') : '選一下是誰');
const ahead = (d, at) => (d === 0 ? '當天' : d === 1 ? '隔天' : d + ' 天後') + (at ? ' ' + at : '');
/** 引號裡面又有引號：照中文的規矩，裡面那一層換成雙引號『』。只有念出來的時候換，存的還是原本的字 */
export const quoted = (t) => '「' + String(t).replace(/「/g, '『').replace(/」/g, '』') + '」';
/** 把幾段接起來，中文和數字之間留一格 */
export const glue = (l) => l.reduce((a, b) => a + (a && b && (/[0-9]$/.test(a) ? /^[^\s，、。」』]/.test(b) : /^[0-9]/.test(b) && /[^\s「『]$/.test(a)) ? ' ' : '') + b, '');
/** 做什麼。quote＝要說的字，自己一段，編輯頁會放大 */
export function act(d, on, c) {
  const text = (k, hint) => ({ ...slot(k, d.text ? quoted(d.text) : hint, !!d.text), quote: true });
  switch (d?.t) {
    case 'say': return [...(c.channel(d.at) ? ['在', slot('channel', c.channel(d.at))] : c.channels ? [slot('channel', '在大廳')] : []), '說', text('text', '寫一句話'), ...(d.ring ? [slot('ring', '並且推播給大家')] : [])];
    case 'remind': return ['提醒', slot('who', people(d.who, on, c), !!d.who?.length), text('text', '提醒什麼')];
    case 'todo': return ['開一件待辦', text('text', '要做什麼'), ...(d.duty ? ['交給', slot('duty', d.duty === 'them' ? them[on?.t] || '那個人' : c.name(d.duty))] : [slot('duty', '不指定誰做')]), slot('due', d.days == null ? '沒有期限' : ahead(d.days, d.at) + '要好')];
    case 'event': return ['排一個日程', text('text', '叫什麼名字'), slot('due', '在' + ahead(d.days ?? 0, d.at) + (d.at ? '' : '，整天'))];
    case 'poll': return ['開投票', text('text', '問什麼'), slot('options', d.options?.length ? d.options.join('、') : '寫選項', d.options?.length > 1), slot('hours', '投 ' + hours(d.hours || 24)), slot('many', d.many ? '可以選好幾個' : '選一個')];
    case 'note': return ['寫進筆記', slot('page', c.item(d.page) || '選一頁', !!d.page), text('text', '加上什麼')];
    default: return [slot('do', '做什麼', false)];
  }
}
/** 短的說法：清單、標題、讀屏用。[什麼時候, 做什麼] */
export function short(r, c) {
  const { on: o = {}, do: d = {} } = r, q = d.text ? quoted(d.text.replace(/\s+/g, ' ')) : '';
  const a = { time: () => (o.every === 'day' ? '每天' : o.every === 'month' ? '每個月 ' + o.day + ' 號' : days(o.days || [])) + ' ' + o.at, date: () => (c.item(o.item) || o.name || day(o.day) || '重要的日子') + (o.before ? '的 ' + o.before + ' 天前 ' : ' 當天 ') + o.at, late: () => (o.after ? '待辦過期 ' + hours(o.after) : '待辦一過期'), poll: () => (o.before ? '投票截止前 ' + hours(o.before) : '投票截止'), word: () => '有人說到' + (o.words || []).map((w) => '「' + w + '」').join('、'), join: () => '有人加入' }[o.t]?.() || '';
  const b = { say: () => (c.channel(d.at) ? '在 ' + c.channel(d.at) + ' ' : '') + '說' + q, remind: () => '提醒' + people(d.who, o, c) + q, todo: () => '開待辦' + q + (d.duty ? '，交給' + (d.duty === 'them' ? themOf(o) : c.name(d.duty)) : ''), event: () => '排日程' + q, poll: () => '開投票' + q, note: () => '在筆記' + (c.item(d.page) ? '《' + c.item(d.page) + '》' : '') + '加上' + q }[d.t]?.() || '';
  return [a, b];
}
export const line = (r, c) => { const t = [...short(r, c).join('，')]; return t.length > 110 ? t.slice(0, 109).join('') + '…' : t.join(''); };
/** 還缺什麼；寫完整了就是 null。真正的檢查在伺服器（warmth_link__flow_check） */
export function lack(r, c) { const p = [...when(r.on, c), ...act(r.do, r.on, c)].find((x) => x.slot && !x.on); return p ? p.slot : null; }

/** 開頭的例子：[說明, 規則]。group＝群組才有意義的 */
export const SAMPLES = [
  { on: { t: 'time', every: 'day', at: '22:30' }, do: { t: 'say', text: '時間差不多了，早點睡。' } },
  { on: { t: 'time', every: 'week', days: [5], at: '12:00' }, do: { t: 'poll', text: '這個週末要做什麼', options: ['出去走走', '在家看片', '找好吃的'], hours: 24 } },
  { on: { t: 'late', after: 24 }, do: { t: 'remind', who: 'them', text: '「{待辦}」過期一天了' } },
  { on: { t: 'poll', before: 3 }, do: { t: 'remind', who: 'them', text: '「{投票}」快截止了，還沒投' } },
  { on: { t: 'join' }, do: { t: 'say', text: '歡迎 {名字}，先跟大家打個招呼。' }, group: true },
  { on: { t: 'word', words: ['想吃'] }, do: { t: 'note', text: '{名字}想吃{後面的話}' } },
  { on: { t: 'date', before: 3, at: '20:00' }, do: { t: 'remind', who: 'all', text: '再 {天數} 天就是{日子}' } }
];

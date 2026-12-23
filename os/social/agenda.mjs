// 我在各個聊天室約好的日程、指派給我的待辦：疊在「日程總表」（os/daybook.js）和工作空間的一週（os/workspace.js）上面。
// 只畫在畫面上：不寫進這台裝置的行事曆、不會進 .ics，角色也讀不到。
// 這兩頁沒有載入 link-api.js，用外殼的那一份；沒登入、伺服器還沒更新、連不上都當成沒有，不打擾原本的行程。
import { times } from '../mini/calendar/days.mjs';
import { clock, dayKey, fromKey } from './time.mjs';

const api = () => window.top.WarmthLink || window.WarmthLink, KEY = 'warmth.acct.social.agenda';
const saved = (who, span) => { try { const x = JSON.parse(localStorage.getItem(KEY) || 'null'); return x?.u === who && x.span === span ? x.v : []; } catch { return []; } };
let last = null;   // 同一段日子一分鐘內不重問（換篩選、換檢視會一直重畫）

/** 從 a 到 b（日期鍵，含頭尾）：[{ id, date, time, title, room, task, repeat, late, go }]，照時間排。回答「不能去」的不列。
    carry：連過期還沒做的待辦一起給（late，日期是原本那天），從今天開始的清單用 */
export async function mine(a, b, { carry = false } = {}) {
  const L = api(), who = L?.session?.()?.id; if (!who) return [];
  const span = a + '~' + b; let items = last?.who === who && last.span === span && Date.now() - last.at < 60000 ? last.items : null;
  if (!items) {
    try {
      items = (await L.rpc('mini_mine', { p_from: new Date(fromKey(a)).toISOString(), p_to: new Date(fromKey(b) + 864e5 - 1).toISOString() })).items || [];
      if (L.session()?.id !== who) return [];
      last = { who, span, at: Date.now(), items };
      try { localStorage.setItem(KEY, JSON.stringify({ u: who, span, v: items })); } catch { /* 空間不夠：離線時就看不到 */ }
    } catch { items = saved(who, span); }
  }
  const out = [];
  for (const x of items) {
    if (x.answer === 'no') continue;
    const task = x.kind === 'task', go = 'Mini.html#room=' + x.room + '&app=' + x.app + '&item=' + x.id;
    if (task) {
      const at = new Date(x.due), day = dayKey(at), late = day < a; if (late && !carry) continue;
      out.push({ id: x.id, date: day, time: at.getHours() + at.getMinutes() ? clock(at) : '', late, title: x.title, room: x.name, task, go }); continue;
    }
    const seen = new Set();
    for (const o of times({ ...x, due: Date.parse(x.due) }, a, b, 60)) { const date = o.from < a ? a : o.from; if (seen.has(date)) continue; seen.add(date); out.push({ id: x.id + ':' + o.on, date, time: o.all || o.from < a ? '' : clock(o.start), title: x.title, room: x.name, task, repeat: !!x.data.repeat, go }); }
  }
  return out.sort((p, q) => (p.date + p.time < q.date + q.time ? -1 : 1));
}
